/**
 * 摹客登录模块：用账号密码换取 Cookie，供 MCP Server 使用。
 * - 优先使用 MOKE_COOKIE（若存在且非占位值）
 * - 否则用 MOKE_ACCOUNT + MOKE_PASSWORD 登录 https://user.mockplus.cn/signin
 * - 登录结果缓存到 .cookie-cache.json（默认复用 6 小时），失效自动重新登录
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = path.join(ROOT, ".cookie-cache.json");
const PLACEHOLDER = /在此填入|your[_-]?cookie|^\s*$/i;
const CACHE_TTL_MS = 6 * 3600 * 1000;

/** 解析 .env 到对象（不覆盖已有环境变量） */
export function loadEnv() {
  const out = {};
  try {
    for (const raw of readFileSync(path.join(ROOT, ".env"), "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      out[key] = value;
    }
  } catch {
    /* .env 不存在时忽略 */
  }
  return out;
}

function readCache() {
  try {
    const d = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
    if (d?.cookie && Date.now() - (d.savedAt || 0) < CACHE_TTL_MS) return d.cookie;
  } catch {
    /* 无缓存 */
  }
  return null;
}

function writeCache(cookie) {
  try {
    writeFileSync(CACHE_FILE, JSON.stringify({ cookie, savedAt: Date.now() }, null, 2), "utf8");
  } catch {
    /* 缓存写失败不影响使用 */
  }
}

async function loginWithPassword(account, password) {
  const body = new URLSearchParams({ account, password, next: "", source: "" });
  const res = await fetch("https://user.mockplus.cn/signin", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
      Referer: "https://user.mockplus.cn/signin",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36",
    },
    body: body.toString(),
    redirect: "manual",
  });

  const rawCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie")].filter(Boolean);

  const pairs = rawCookies
    .map((c) => String(c).split(";")[0].trim())
    .filter((c) => c && c.includes("="));

  let json = null;
  try {
    json = await res.json();
  } catch {
    /* 可能返回非 JSON */
  }

  if (json && json.code !== 0) {
    throw new Error(`摹客登录失败：${json.message || JSON.stringify(json)}`);
  }
  if (!pairs.length) {
    throw new Error("摹客登录未返回任何 Cookie，请检查账号密码或是否需要验证码");
  }
  return pairs.join("; ");
}

/** 校验 Cookie 是否有效（调用用户信息接口） */
export async function verifyCookie(cookie) {
  const res = await fetch("https://app.mockplus.cn/api/v1/user/info", {
    headers: {
      Cookie: cookie,
      "X-Mockplus-App": "rp-for-web|1.26|windows",
      Referer: "https://app.mockplus.cn/",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0",
    },
  });
  try {
    const j = await res.json();
    return { ok: j.code === 0, code: j.code, message: j.message || "", payload: j.payload };
  } catch {
    return { ok: false, code: res.status, message: "响应非 JSON" };
  }
}

/** 取得可用 Cookie：环境变量 > 缓存 > 账号密码登录 */
export async function resolveCookie({ forceLogin = false, verbose = false } = {}) {
  const env = { ...loadEnv(), ...process.env };
  const log = (m) => verbose && process.stderr.write(`[moke-mcp] ${m}\n`);

  const envCookie = (env.MOKE_COOKIE || "").trim();
  if (!forceLogin && envCookie && !PLACEHOLDER.test(envCookie)) {
    const v = await verifyCookie(envCookie);
    if (v.ok) {
      log("使用 MOKE_COOKIE 环境变量（已校验有效）");
      return envCookie;
    }
    log(`MOKE_COOKIE 已失效（${v.message || v.code}），尝试缓存或重新登录`);
  }

  if (!forceLogin) {
    const cached = readCache();
    if (cached) {
      const v = await verifyCookie(cached);
      if (v.ok) {
        log("使用缓存的登录 Cookie");
        return cached;
      }
      log(`缓存 Cookie 已失效（${v.message || v.code}），重新登录`);
    }
  }

  const account = (env.MOKE_ACCOUNT || "").trim();
  const password = (env.MOKE_PASSWORD || "").trim();
  if (!account || !password) {
    throw new Error(
      "缺少凭证：请在 .env 配置 MOKE_ACCOUNT + MOKE_PASSWORD，或直接配置 MOKE_COOKIE",
    );
  }

  log(`正在登录摹客：${account}`);
  const cookie = await loginWithPassword(account, password);
  const v = await verifyCookie(cookie);
  if (!v.ok) {
    throw new Error(`登录成功但 Cookie 校验未通过（${v.message || v.code}），可能被风控或需要验证码`);
  }
  writeCache(cookie);
  log(`登录成功，Cookie 生效（${v.payload?.email || v.payload?.name || account}）`);
  return cookie;
}

// 直接执行：node login.mjs [--force]
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try {
    const cookie = await resolveCookie({ forceLogin: process.argv.includes("--force"), verbose: true });
    const v = await verifyCookie(cookie);
    console.log(JSON.stringify({ ok: v.ok, account: v.payload?.email || v.payload?.name || "", message: v.message || "", cookieLength: cookie.length }, null, 2));
  } catch (err) {
    console.error("❌", err.message);
    process.exit(1);
  }
}
