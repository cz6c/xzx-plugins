/**
 * e-dingtalk：钉钉文档链接内容读取 MCP Server
 *
 * 无需管理员权限、无需企业应用密钥：每次读取启动带独立 Chrome profile 的可见窗口，
 * 用户首次扫码登录公司钉钉文档，登录态持久化到 profile；读取正文后关闭窗口，
 * 下次复用登录态。输出以「AI 可读理解」为目标的结构化 Markdown。
 *
 * 工具：
 *  - dingtalk_doc_read(url)  读取文档正文，返回干净 Markdown
 *  - dingtalk_doc_status()   查看专用 profile 与登录态元信息
 *  - dingtalk_doc_probe(url) 诊断页面 DOM 结构（登录态/候选容器）
 */
import { openDedicatedChrome, profileInfo, findChrome, getProfileDir } from "./browser.mjs";
import { LOGIN_PROBE_SCRIPT, buildExtractScript, buildScrollExtractScript } from "./extract.mjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const TOOLS = [
  {
    name: "dingtalk_doc_read",
    description:
      "读取钉钉文档链接正文，返回 AI 可直接理解的 Markdown（保留标题层级、段落、列表、表格、代码块，剔除工具栏噪声）。" +
      "自动逐屏滚动加载长文档并累积全文，返回完整度与章节目录；结果缓存到仓库外，支持按章节/关键词补读。" +
      "首次调用会弹出独立 Chrome 窗口，请用户扫码登录公司钉钉文档；登录态保存在专用 profile，后续调用自动复用。",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "钉钉文档链接，如 https://alidocs.dingtalk.com/document/preview?...&docKey=...&dentryKey=..." },
        waitLoginSeconds: { type: "number", description: "等待用户扫码登录的秒数，默认 120，最大 300" },
        maxChars: { type: "number", description: "正文最大字符数，默认 60000，超出截断" },
        section: { type: "string", description: "只返回指定章节（如 '3.2.1' 或 '3.2.1 计划单主'），从缓存或全文抓取结果中切片" },
        keyword: { type: "string", description: "只返回包含关键词的段落及其上下文（如 '计划单主'）" },
        refresh: { type: "boolean", description: "忽略缓存重新完整抓取文档，默认 false" },
      },
      required: ["url"],
    },
  },
  {
    name: "dingtalk_doc_status",
    description: "查看钉钉文档 MCP 的专用浏览器 profile 与登录态缓存情况，不输出任何凭证内容。",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "dingtalk_doc_probe",
    description: "诊断钉钉文档页面 DOM 结构（是否已登录、正文容器候选与文本长度），用于排查读取失败原因。",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "钉钉文档链接" },
        waitLoginSeconds: { type: "number", description: "等待用户扫码登录的秒数，默认 60" },
      },
      required: ["url"],
    },
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function cachePath(url) {
  const m = /[?&]docKey=([^&]+)/.exec(url);
  const key = m ? decodeURIComponent(m[1]) : crypto.createHash("sha256").update(url).digest("hex").slice(0, 24);
  const dir = path.join(getProfileDir(), "cache");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, key.replace(/[^a-zA-Z0-9_-]/g, "_") + ".json");
}

function readCache(url) {
  try {
    const d = JSON.parse(fs.readFileSync(cachePath(url), "utf8"));
    if (Date.now() - d.fetchedAt > CACHE_TTL_MS) return null;
    return d;
  } catch {
    return null;
  }
}

function writeCache(url, data) {
  try {
    fs.writeFileSync(cachePath(url), JSON.stringify({ ...data, fetchedAt: Date.now() }, null, 2), "utf8");
  } catch {
    // 缓存失败不影响本次读取
  }
}

function headingLevel(line) {
  const m = /^(#{1,6})\s/.exec(line.trim());
  return m ? m[1].length : 0;
}

function sliceBySection(markdown, section) {
  const lines = markdown.split("\n");
  const key = section.trim();
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (headingLevel(lines[i]) && lines[i].includes(key)) { start = i; break; }
  }
  if (start < 0) return null;
  const level = headingLevel(lines[start]);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const lv = headingLevel(lines[i]);
    if (lv && lv <= level) { end = i; break; }
  }
  return lines.slice(start, end).join("\n").trim();
}

function sliceByKeyword(markdown, keyword, maxChars = 20000) {
  const paras = markdown.split(/\n{2,}/);
  const hits = [];
  for (let i = 0; i < paras.length; i++) {
    if (paras[i].includes(keyword)) hits.push(i);
  }
  if (!hits.length) return null;
  const picked = new Set();
  for (const h of hits.slice(0, 3)) {
    for (let j = Math.max(0, h - 2); j <= Math.min(paras.length - 1, h + 3); j++) picked.add(j);
  }
  return Array.from(picked).sort((a, b) => a - b).map((i) => paras[i]).join("\n\n").slice(0, maxChars);
}

function isDingtalkDocUrl(url) {
  return /alidocs\.dingtalk\.com|dingtalk\.com\/document|dingtalk\.com\/i\/nodes/i.test(url || "");
}

/** 等待页面离开登录墙并进到可读正文 */
async function waitForDoc(page, originalUrl, waitMs) {
  const deadline = Date.now() + waitMs;
  let lastProbe = null;
  let stable = 0;
  let navigatedBack = false;
  while (Date.now() < deadline) {
    let probe;
    try {
      probe = await page.evaluate(LOGIN_PROBE_SCRIPT);
    } catch {
      await sleep(1000);
      continue;
    }
    lastProbe = probe;
    const onLoginWall = probe.loginUrl || (probe.loginHint && probe.bodyLength < 500);
    if (onLoginWall) {
      stable = 0;
      await sleep(1500);
      continue;
    }
    // 登录后可能停在钉钉首页，需重新导航回目标文档
    if (!isDingtalkDocUrl(probe.href) && !navigatedBack) {
      navigatedBack = true;
      try {
        await page.send("Page.navigate", { url: originalUrl }, 10000);
      } catch {
        // 下一轮重试探测
      }
      await sleep(2500);
      continue;
    }
    const best = Math.max(0, ...(probe.candidates || []).map((c) => c.len));
    if (best > 30 || probe.bodyLength > 80) {
      stable++;
      if (stable >= 2) return probe;
    } else {
      stable = 0;
    }
    await sleep(1200);
  }
  return lastProbe;
}

async function withSession(url, waitSeconds, fn) {
  const session = await openDedicatedChrome(url);
  try {
    const page = await session.attachPage();
    await page.send("Page.enable", {}).catch(() => {});
    await page.send("Runtime.enable", {}).catch(() => {});
    const probe = await waitForDoc(page, url, Math.max(5, Math.min(waitSeconds, 300)) * 1000);
    return await fn(page, probe);
  } finally {
    await session.close();
  }
}

async function callTool(name, args) {
  if (name === "dingtalk_doc_status") {
    const info = profileInfo();
    return {
      chrome: findChrome(),
      profile: info.profile,
      loginStatePersisted: info.exists,
      lastCookiesWrite: info.cookiesMtime,
      hint: info.exists
        ? "专用 profile 已有登录态缓存；若读取时仍弹登录墙，说明登录态已过期，扫码一次即可。"
        : "尚无登录态缓存；首次调用 dingtalk_doc_read 时会弹出 Chrome 窗口请用户扫码登录。",
    };
  }

  const url = String(args.url || "").trim();
  if (!/^https?:\/\//i.test(url)) throw new Error("请提供完整的钉钉文档 http(s) 链接");

  if (name === "dingtalk_doc_probe") {
    return await withSession(url, Number(args.waitLoginSeconds ?? 60), async (page, probe) => {
      const live = await page.evaluate(LOGIN_PROBE_SCRIPT);
      return { ...live, waitedProbe: probe };
    });
  }

  if (name === "dingtalk_doc_read") {
    let data = args.refresh === true ? null : readCache(url);
    let fromCache = !!data;
    if (!data) {
      data = await withSession(url, Number(args.waitLoginSeconds ?? 120), async (page, probe) => {
        const result = await page.evaluate(buildScrollExtractScript());
        if (result.loginRequired) {
          throw new Error(
            "仍在登录墙：请在弹出的 Chrome 窗口中扫码登录公司钉钉文档后重试（可提高 waitLoginSeconds）。" +
            ` 当前页面：${result.href}`,
          );
        }
        if (!result.markdown || result.markdown.length < 10) {
          const fallback = await page.evaluate(buildExtractScript());
          if (fallback.markdown && fallback.markdown.length >= 10) {
            return { ...fallback, complete: false, coverage: null, chapters: [], lastHeading: "", scrollSteps: 0, degraded: true };
          }
          const hint = probe?.candidates?.slice(0, 5).map((c) => `${c.selector}:${c.len}`).join(", ") || "无";
          throw new Error(`未提取到正文，请用 dingtalk_doc_probe 检查 DOM。候选容器：${hint}`);
        }
        return result;
      });
      // 只缓存完整读取结果，避免不完整内容污染后续调用
      if (data.complete) writeCache(url, data);
    }

    const titleLine = (data.title || "").trim();
    let body = data.markdown || "";
    if (titleLine && body.startsWith(titleLine)) body = body.slice(titleLine.length).replace(/^\s*\n+/, "");

    let sliceNote = "";
    if (args.section) {
      const s = sliceBySection(body, String(args.section));
      if (s) { body = s; sliceNote = `切片：章节 ${args.section}`; }
      else {
        body = "";
        sliceNote = `已读取内容中未找到章节「${args.section}」，可用章节见上方目录；未找到不等于文档中不存在，请核对完整度。`;
      }
    } else if (args.keyword) {
      const k = sliceByKeyword(body, String(args.keyword));
      if (k) { body = k; sliceNote = `切片：关键词「${args.keyword}」命中段落及上下文`; }
      else {
        body = "";
        sliceNote = `已读取内容中未命中关键词「${args.keyword}」；若完整度未读到底，不能据此断言文档中无此内容。`;
      }
    }

    const maxChars = Math.max(1000, Number(args.maxChars ?? 60000));
    const truncated = body.length > maxChars;
    const out = truncated ? body.slice(0, maxChars) + "\n\n[...内容已截断...]" : body;
    const coveragePct = data.coverage == null ? "未知" : Math.round(data.coverage * 100) + "%";
    const allChapters = data.chapters || [];
    const chapterLimit = (args.section || args.keyword) ? 12 : 25;
    const chapterHint = allChapters.length > chapterLimit
      ? ` …共 ${allChapters.length} 条，可用 section 按需切取`
      : "";
    const meta = [
      `# ${titleLine || "钉钉文档"}`,
      `来源：${data.href || url}`,
      `完整度：${data.complete ? "已完整读取到底" : "未读到底（可能缺失后半部分）"}；滚动覆盖：${coveragePct}；滚动步数：${data.scrollSteps ?? 0}`,
      `章节目录：${allChapters.slice(0, chapterLimit).join(" / ") || "无"}${chapterHint}`,
      `字符数：${data.charCount || 0}；读取方式：${fromCache ? "缓存" : "实时抓取"}；抓取时间：${new Date(data.fetchedAt || Date.now()).toISOString()}`,
    ];
    if (!data.complete) {
      meta.push("注意：文档未完整读取，不得据此断言后文无相关规则；可传 refresh: true 重新抓取。");
    }
    return {
      text: `${meta.join("\n")}\n${sliceNote ? sliceNote + "\n" : ""}\n${out || "(无正文)"}`,
      truncated,
      complete: !!data.complete,
      coverage: data.coverage,
      chapters: data.chapters || [],
      fromCache,
      section: args.section || null,
      keyword: args.keyword || null,
    };
  }

  throw new Error(`未知工具：${name}`);
}

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => {
  buf += d;
  let idx;
  while ((idx = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    handle(msg).catch(() => {});
  }
});

async function handle(msg) {
  const { id, method, params } = msg;
  const reply = (result) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");
  const replyErr = (code, message) =>
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + "\n");

  if (method === "initialize") {
    return reply({
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "e-dingtalk", version: "1.0.0" },
    });
  }
  if (method === "notifications/initialized" || method === "notifications/cancelled") return;
  if (method === "ping") return reply({});
  if (method === "tools/list") return reply({ tools: TOOLS });
  if (method === "tools/call") {
    try {
      const r = await callTool(params.name, params.arguments || {});
      const text = typeof r === "string" ? r : r && r.text ? r.text : JSON.stringify(r, null, 2);
      return reply({ content: [{ type: "text", text }] });
    } catch (err) {
      return reply({ content: [{ type: "text", text: `读取失败：${err.message}` }], isError: true });
    }
  }
  if (id != null) replyErr(-32601, `方法不存在：${method}`);
}
