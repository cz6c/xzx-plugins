/**
 * moke-rp：摹客原型（RP）读取 MCP Server
 *
 * 官方 moke-mcp 只支持 DT 设计稿，本服务补齐 RP 原型能力：
 *  - rp_list_pages    列出原型全部页面（含分组层级）
 *  - rp_get_artboard  读取页面画板结构（画板列表 / 文本节点 / 表格行列）
 *  - rp_screenshot    用本机 Chrome 对页面截图
 *
 * 认证：复用 login.mjs（.env 账号密码自动登录 + Cookie 缓存）
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv, resolveCookie } from "./login.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const CHROME_CANDIDATES = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
];

for (const [k, v] of Object.entries(loadEnv())) {
  if (process.env[k] === undefined) process.env[k] = v;
}

// ---------- 工具实现 ----------

/** 解析摹客 URL：/app/<appID>/preview/<moduleID>/<pageID?> */
function parseMockplusUrl(url) {
  const m = url.match(/app\.mockplus\.cn\/app\/([A-Za-z0-9]+)\/preview\/([A-Za-z0-9]+)(?:\/([A-Za-z0-9]+))?/);
  if (!m) throw new Error("无法识别的摹客链接，形如 https://app.mockplus.cn/app/<appID>/preview/<moduleID>/<pageID>");
  return { appID: m[1], moduleID: m[2], pageID: m[3] || "" };
}

async function getCookie() {
  try {
    return await resolveCookie({ verbose: true });
  } catch (err) {
    throw new Error(
      `摹客凭证不可用：${err.message}。请在 C:/Users/chenzhibin/.cursor/plugins/local/t-zentao-workflow/mcp/moke-rp/.env 中配置 MOKE_ACCOUNT + MOKE_PASSWORD（或有效的 MOKE_COOKIE）`,
    );
  }
}

/** 用 playwright 加载页面并拦截 JSON 响应，提取页面树 */
async function fetchPageTree(url) {
  const { chromium } = await import("playwright-core");
  const cookie = await getCookie();
  const cookies = cookie
    .split(";")
    .map((kv) => {
      const i = kv.indexOf("=");
      return i > 0 ? { name: kv.slice(0, i).trim(), value: kv.slice(i + 1).trim(), domain: ".mockplus.cn", path: "/" } : null;
    })
    .filter(Boolean);

  const exe = CHROME_CANDIDATES.find(existsSync);
  if (!exe) throw new Error("未找到本机 Chrome/Edge，无法加载原型预览页");
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addCookies(cookies);
    const page = await ctx.newPage();
    const found = { tree: null, pages: [] };
    page.on("response", async (r) => {
      try {
        const ct = r.headers()["content-type"] || "";
        if (!/json/i.test(ct) && !r.url().includes("/api/")) return;
        const t = await r.text();
        if (!/"name"/.test(t)) return;
        const j = JSON.parse(t);
        const p = j?.payload ?? j;
        // 页面树特征：payload 里含 pages 或 children 的数组
        const cand = p?.pages || p?.children || (Array.isArray(p) ? p : null);
        if (cand) {
          const s = JSON.stringify(cand);
          if (/"name"/.test(s) && (/"_id"/.test(s) || /"id"/.test(s))) {
            found.tree = found.tree || cand;
          }
        }
        // 兜底：正则抓 name+_id 对
        const re = /"_id"\s*:\s*"([A-Za-z0-9_-]+)"[^{}]*?"name"\s*:\s*"([^"]{1,80})"/g;
        const re2 = /"name"\s*:\s*"([^"]{1,80})"[^{}]*?"_id"\s*:\s*"([A-Za-z0-9_-]+)"/g;
        let m;
        while ((m = re.exec(t))) if (!found.pages.some((x) => x.id === m[1])) found.pages.push({ id: m[1], name: m[2] });
        while ((m = re2.exec(t))) if (!found.pages.some((x) => x.id === m[2])) found.pages.push({ id: m[2], name: m[1] });
      } catch {
        /* 忽略非目标响应 */
      }
    });
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(5000);
    return found;
  } finally {
    await browser.close();
  }
}

/** 拉取画板数据 */
async function fetchArtboard(moduleID, pageID) {
  const cookie = await getCookie();
  const res = await fetch(`https://rp.mockplus.cn/api/v1/artboard/preview/all/${pageID}?prototypeID=${moduleID}`, {
    headers: {
      Cookie: cookie,
      "X-Mockplus-App": "rp-for-web|1.26|windows",
      Referer: "https://rp.mockplus.cn/",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0",
    },
  });
  const j = await res.json();
  if (j.code !== 0) throw new Error(`画板接口返回异常：${j.message || j.code}`);
  return j.payload || [];
}

function cleanText(s) {
  return String(s).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

/** 从画板 payload 提取摘要：画板列表 + 文本 + 表格 */
function summarizeArtboard(payload, { maxTexts = 300 } = {}) {
  const seenText = new Set();
  // 文本收集（通用）
  const collectTexts = (n, out) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const v of n) collectTexts(v, out);
      return;
    }
    for (const key of ["value", "text", "content"]) {
      const v = n[key];
      if (typeof v === "string" && v.trim()) {
        const s = cleanText(v);
        if (s && !seenText.has(s)) {
          seenText.add(s);
          out.push(s);
        }
      }
    }
    for (const v of Object.values(n)) collectTexts(v, out);
  };

  // 表格解析（tabel 组件，row/column 索引）
  const parseTable = (tbl) => {
    const cells = [];
    const walk = (n, row = null, col = null) => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) {
        for (const v of n) walk(v, row, col);
        return;
      }
      const r = typeof n.row === "number" ? n.row : row;
      const c = typeof n.column === "number" ? n.column : col;
      const v = n.value;
      if (typeof v === "string" && v.trim() && r != null && c != null) {
        const s = cleanText(v);
        if (s) cells.push({ r, c, s });
      }
      for (const v2 of Object.values(n)) walk(v2, r, c);
    };
    walk(tbl);
    const rows = {};
    for (const { r, c, s } of cells) (rows[r] ??= {})[c] = s;
    return rows;
  };

  const findTables = (n, out) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const v of n) findTables(v, out);
      return;
    }
    if (n.type === "tabel") out.push(n);
    for (const v of Object.values(n)) findTables(v, out);
  };

  const artboards = [];
  for (const a of payload) {
    const ab = {
      name: a.name || "",
      size: a.size || null,
      position: a.position || null,
      texts: [],
      tables: [],
    };
    const t = [];
    collectTexts(a.components || [], t);
    ab.texts = t.slice(0, maxTexts);
    const tbls = [];
    findTables(a.components || [], tbls);
    for (const tbl of tbls) ab.tables.push(parseTable(tbl));
    artboards.push(ab);
  }
  return artboards;
}

/** 截图 */
async function shoot(url, savePath) {
  const { chromium } = await import("playwright-core");
  const cookie = await getCookie();
  const cookies = cookie
    .split(";")
    .map((kv) => {
      const i = kv.indexOf("=");
      return i > 0 ? { name: kv.slice(0, i).trim(), value: kv.slice(i + 1).trim(), domain: ".mockplus.cn", path: "/" } : null;
    })
    .filter(Boolean);
  const exe = CHROME_CANDIDATES.find(existsSync);
  if (!exe) throw new Error("未找到本机 Chrome/Edge");
  const out = resolve(savePath || ROOT + "/out/screenshot-" + Date.now() + ".png");
  mkdirSync(dirname(out), { recursive: true });
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1000 }, deviceScaleFactor: 2 });
    await ctx.addCookies(cookies);
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "networkidle", timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(6000);
    await page.screenshot({ path: out, fullPage: false });
    return out;
  } finally {
    await browser.close();
  }
}

// ---------- MCP stdio 服务 ----------

const TOOLS = [
  {
    name: "rp_list_pages",
    description:
      "列出摹客原型（RP 链接）的全部页面。输入设计稿/原型预览页 URL，返回页面树（页面 ID + 名称 + 层级）。用于后续 rp_get_artboard / rp_screenshot 定位页面 ID。",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "摹客原型预览页链接，形如 https://app.mockplus.cn/app/xxx/preview/yyy/zzz" },
      },
      required: ["url"],
    },
  },
  {
    name: "rp_get_artboard",
    description:
      "读取摹客原型页面的画板结构化数据：画板列表（名称/尺寸/位置）、全部文本节点、表格（按行列解析，含表头）。适合提取列表页字段、表单字段、按钮文案等。",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "摹客原型预览页链接（app.mockplus.cn/app/<appID>/preview/<moduleID>[/<pageID>]）" },
        pageID: { type: "string", description: "页面 ID；URL 已含 pageID 时可省略" },
        maxTexts: { type: "number", description: "每个画板最多返回的文本节点数，默认 300" },
      },
      required: ["url"],
    },
  },
  {
    name: "rp_screenshot",
    description: "对摹客原型页面整页截图（本机 Chrome 无头渲染，@2x），保存为 PNG 并返回路径。",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "摹客原型预览页链接（含 pageID 则截对应页面）" },
        savePath: { type: "string", description: "截图保存路径（PNG），可省略" },
      },
      required: ["url"],
    },
  },
];

async function callTool(name, args) {
  switch (name) {
    case "rp_list_pages": {
      const found = await fetchPageTree(args.url);
      const tree = found.tree ? found.tree : null;
      return { tree, flatPages: found.pages.slice(0, 200) };
    }
    case "rp_get_artboard": {
      const u = parseMockplusUrl(args.url);
      const pageID = args.pageID || u.pageID;
      if (!pageID) throw new Error("URL 中未含 pageID，请用 rp_list_pages 先查页面 ID 后通过 pageID 参数传入");
      const payload = await fetchArtboard(u.moduleID, pageID);
      const summary = summarizeArtboard(payload, { maxTexts: args.maxTexts ?? 300 });
      return {
        pageID,
        artboardCount: payload.length,
        artboards: summary,
      };
    }
    case "rp_screenshot": {
      const out = await shoot(args.url, args.savePath);
      return { savedTo: out };
    }
    default:
      throw new Error(`未知工具：${name}`);
  }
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
  const reply = (result) => {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n");
  };
  const replyErr = (code, message) => {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + "\n");
  };

  if (method === "initialize") {
    return reply({
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "moke-rp", version: "1.0.0" },
    });
  }
  if (method === "notifications/initialized" || method === "notifications/cancelled") return;
  if (method === "ping") return reply({});
  if (method === "tools/list") return reply({ tools: TOOLS });
  if (method === "tools/call") {
    try {
      const r = await callTool(params.name, params.arguments || {});
      return reply({ content: [{ type: "text", text: JSON.stringify(r, null, 2) }] });
    } catch (err) {
      return reply({ content: [{ type: "text", text: `❌ ${err.message}` }], isError: true });
    }
  }
  if (id != null) replyErr(-32601, `方法不存在：${method}`);
}
