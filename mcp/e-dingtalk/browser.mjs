/**
 * 专用 Chrome 实例管理 + 原生 CDP 客户端（零第三方依赖，Node 22+）
 *
 * 设计：每次读取启动一个带独立 --user-data-dir 的可见 Chrome，登录态持久化到
 * profile 目录；读取完成后关闭 Chrome。下次调用复用同一 profile，无需重复登录。
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

export const CHROME_CANDIDATES = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  path.join(os.homedir(), "AppData/Local/Google/Chrome/Application/chrome.exe"),
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];

export function findChrome() {
  const found = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!found) throw new Error("未找到本机 Chrome / Edge，无法读取钉钉文档");
  return found;
}

export function getProfileDir() {
  return process.env.DINGTALK_PROFILE_DIR || path.join(os.homedir(), ".workbuddy", "e-dingtalk-profile");
}

export function profileDir() {
  const dir = getProfileDir();
  fs.mkdirSync(dir, { recursive: true });
  // Chrome 异常退出可能残留单例锁，清理后再启动
  for (const name of ["SingletonLock", "SingletonSocket", "SingletonCookie"]) {
    try {
      fs.rmSync(path.join(dir, name), { force: true });
    } catch {
      // 忽略文件占用
    }
  }
  return dir;
}

async function pickPort() {
  return await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function httpJson(url, timeoutMs = 3000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`CDP HTTP ${res.status}: ${url}`);
  return await res.json();
}

/** 极简 CDP WebSocket 客户端，使用 Node 22 原生 WebSocket */
class CdpConnection {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP WebSocket 连接超时")), 10000);
      this.ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
      this.ws.addEventListener("error", (e) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket 错误: ${e.message || "unknown"}`));
      }, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg.id == null) return;
      const item = this.pending.get(msg.id);
      if (!item) return;
      this.pending.delete(msg.id);
      clearTimeout(item.timer);
      if (msg.error) item.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else item.resolve(msg.result);
    });
  }

  send(method, params = {}, timeoutMs = 15000) {
    if (!this.ws || this.ws.readyState !== 1) return Promise.reject(new Error("CDP 连接已断开"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP 调用超时: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, timeoutMs = 180000) {
    const r = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    }, timeoutMs);
    if (r.exceptionDetails) {
      const detail = r.exceptionDetails.exception?.description || r.exceptionDetails.exception?.value || r.exceptionDetails.text;
      throw new Error(`页面脚本执行失败: ${detail || "unknown"}`);
    }
    return r.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

/**
 * 启动专用 Chrome 并打开 url，返回会话句柄
 * @param {string} url 目标钉钉文档链接
 * @param {{timeoutMs?: number}} opts
 */
export async function openDedicatedChrome(url, opts = {}) {
  const chrome = findChrome();
  const dir = profileDir();
  const port = await pickPort();
  const args = [
    `--user-data-dir=${dir}`,
    `--remote-debugging-port=${port}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--window-size=1280,900",
    url,
  ];
  const child = spawn(chrome, args, { stdio: "ignore", windowsHide: false });
  const startedAt = Date.now();
  const deadline = startedAt + (opts.timeoutMs ?? 25000);

  let version = null;
  while (Date.now() < deadline) {
    if (child.exitCode != null) throw new Error(`Chrome 启动即退出（code=${child.exitCode}）`);
    try {
      version = await httpJson(`http://127.0.0.1:${port}/json/version`, 1500);
      break;
    } catch {
      await sleep(300);
    }
  }
  if (!version) throw new Error("等待 Chrome 调试端口超时，请确认自定义 user-data-dir 允许远程调试");

  const browser = new CdpConnection(version.webSocketDebuggerUrl);
  await browser.connect();

  const session = {
    chrome,
    profile: dir,
    port,
    child,
    browser,
    page: null,
    url,
    async attachPage(wantedUrl = null) {
      let targets = [];
      for (let i = 0; i < 20; i++) {
        targets = await httpJson(`http://127.0.0.1:${port}/json/list`, 2000);
        const page = targets.find((t) => t.type === "page" && (!wantedUrl || t.url.includes(wantedUrl)))
          || targets.find((t) => t.type === "page");
        if (page && page.webSocketDebuggerUrl) {
          this.page = new CdpConnection(page.webSocketDebuggerUrl);
          await this.page.connect();
          return this.page;
        }
        await sleep(300);
      }
      throw new Error("未找到可连接的 Chrome 页面标签页");
    },
    async close() {
      try {
        await browser.send("Browser.close", {}, 2000);
      } catch {
        // ignore
      }
      browser.close();
      this.page?.close();
      if (child.exitCode == null) {
        try {
          child.kill();
        } catch {
          // ignore
        }
      }
    },
  };
  return session;
}

/** 检查 profile 里是否已有钉钉登录态的元信息（不读取 cookie 内容） */
export function profileInfo() {
  const dir = profileDir();
  const cookies = path.join(dir, "Default", "Network", "Cookies");
  const localState = path.join(dir, "Local State");
  return {
    profile: dir,
    exists: fs.existsSync(cookies),
    cookiesMtime: fs.existsSync(cookies) ? fs.statSync(cookies).mtime.toISOString() : null,
    localStateExists: fs.existsSync(localState),
  };
}
