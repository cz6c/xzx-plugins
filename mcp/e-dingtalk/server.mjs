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
import { openDedicatedChrome, profileInfo, findChrome } from "./browser.mjs";
import { LOGIN_PROBE_SCRIPT, buildExtractScript } from "./extract.mjs";

const TOOLS = [
  {
    name: "dingtalk_doc_read",
    description:
      "读取钉钉文档链接正文，返回 AI 可直接理解的 Markdown（保留标题层级、段落、列表、表格、代码块，剔除工具栏噪声）。" +
      "首次调用会弹出独立 Chrome 窗口，请用户扫码登录公司钉钉文档；登录态保存在专用 profile，后续调用自动复用。",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "钉钉文档链接，如 https://alidocs.dingtalk.com/document/preview?...&docKey=...&dentryKey=..." },
        waitLoginSeconds: { type: "number", description: "等待用户扫码登录的秒数，默认 120，最大 300" },
        maxChars: { type: "number", description: "正文最大字符数，默认 60000，超出截断" },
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
    return await withSession(url, Number(args.waitLoginSeconds ?? 120), async (page, probe) => {
      const result = await page.evaluate(buildExtractScript());
      if (result.loginRequired) {
        throw new Error(
          "仍在登录墙：请在弹出的 Chrome 窗口中扫码登录公司钉钉文档后重试（可提高 waitLoginSeconds）。" +
          ` 当前页面：${result.href}`,
        );
      }
      if (!result.markdown || result.markdown.length < 10) {
        const hint = probe?.candidates?.slice(0, 5).map((c) => `${c.selector}:${c.len}`).join(", ") || "无";
        throw new Error(`未提取到正文，请用 dingtalk_doc_probe 检查 DOM。候选容器：${hint}`);
      }
      const maxChars = Math.max(1000, Number(args.maxChars ?? 60000));
      let body = result.markdown;
      const titleLine = (result.title || "").trim();
      if (titleLine && body.startsWith(titleLine)) body = body.slice(titleLine.length).replace(/^\s*\n+/, "");
      const truncated = body.length > maxChars;
      const out = truncated ? body.slice(0, maxChars) + "\n\n[...内容已截断...]" : body;
      return {
        text: `# ${titleLine || "钉钉文档"}\n来源：${result.href}\n字符数：${result.charCount}\n\n${out}`,
        truncated,
      };
    });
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
