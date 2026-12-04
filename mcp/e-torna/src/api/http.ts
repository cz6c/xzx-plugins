import { createHash } from "node:crypto";
import { config, refreshEnv } from "../config.js";

/** Torna 统一返回外壳：code "0" 成功 */
export interface TornaResult<T> {
  code: string | number;
  data: T;
  msg?: string;
  message?: string;
}

export class LoginError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoginError";
  }
}

export class TornaApiError extends Error {
  readonly code: string | number;

  constructor(message: string, code: string | number) {
    super(message);
    this.name = "TornaApiError";
    this.code = code;
  }
}

function formatMessage(result: TornaResult<unknown>): string {
  return (result.msg ?? result.message ?? "接口调用失败").toString();
}

type TokenProvider = () => Promise<string>;

let tokenProvider: TokenProvider | null = null;

/** 由 api/torna.ts 注册：懒登录 + 失效重登 */
export function setTokenProvider(provider: TokenProvider): void {
  tokenProvider = provider;
}

async function resolveToken(): Promise<string> {
  if (!tokenProvider) {
    throw new Error("token provider 未初始化");
  }
  return tokenProvider();
}

function buildUrl(path: string, query?: Record<string, string | number | undefined>): string {
  const base = config.baseUrl;
  const url = new URL(`${base}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function request<T>(
  method: "GET" | "POST",
  path: string,
  options: { query?: Record<string, string | number | undefined>; body?: unknown; retryOnLoginError?: boolean } = {},
): Promise<T> {
  const token = await resolveToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    // 定制版服务端认 token 头；兼容原版 X-Token
    token,
    "X-Token": token,
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(options.body ?? {}) : undefined,
      signal: controller.signal,
    });
    const raw = await response.text();
    let parsed: TornaResult<T> | null = null;
    try {
      parsed = raw ? (JSON.parse(raw) as TornaResult<T>) : null;
    } catch {
      throw new TornaApiError(raw || `HTTP ${response.status}`, response.status);
    }
    const code = parsed?.code;
    if (code === "0" || code === 0) {
      return parsed!.data as T;
    }
    // 登录失效：重登一次后重试
    if (String(parsed!.code) === "1000" && options.retryOnLoginError !== false) {
      setCachedToken("");
      await resolveToken();
      return request<T>(method, path, { ...options, retryOnLoginError: false });
    }
    throw new TornaApiError(formatMessage(parsed!), code ?? "unknown");
  } catch (error) {
    if (error instanceof TornaApiError || error instanceof LoginError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`请求超时（${config.timeoutMs}ms）：${path}`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

let cachedToken = "";

export function getCachedToken(): string {
  return cachedToken;
}

export function setCachedToken(token: string): void {
  cachedToken = token;
}

/** 只允许只读白名单路径，防止误调用调试/编辑/删除类接口 */
const GET_PATHS = new Set([
  "/module/list",
  "/module/info",
  "/module/infoByDocId",
  "/doc/list",
  "/doc/detail",
  "/doc/folder/list",
  "/doc/view",
  "/doc/viewShow",
]);

export function tornaGet<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T> {
  if (!GET_PATHS.has(path)) {
    return Promise.reject(new Error(`非只读白名单接口，禁止调用：${path}`));
  }
  return request<T>("GET", path, { query });
}

/**
 * 登录（POST /system/login）。定制版约定：
 * - source 固定 "register"（缺省会 NPE → 系统错误）
 * - 该分支密码需 md5 后提交（与前端 login chunk 行为一致）
 */
export function tornaLoginPost<T>(body: { username: string; password: string }): Promise<T> {
  const md5 = createHash("md5")
    .update(body.password, "utf8")
    .digest("hex");
  const url = new URL(`${config.baseUrl}/system/login`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  return (async () => {
    try {
      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ username: body.username, password: md5, source: "register" }),
        signal: controller.signal,
      });
      const raw = await response.text();
      let parsed: TornaResult<T> | null = null;
      try {
        parsed = raw ? (JSON.parse(raw) as TornaResult<T>) : null;
      } catch {
        throw new TornaApiError(raw || `HTTP ${response.status}`, response.status);
      }
      const code = parsed?.code;
      if (code === "0" || code === 0) {
        return parsed!.data as T;
      }
      throw new TornaApiError(formatMessage(parsed!), code ?? "unknown");
    } finally {
      clearTimeout(timer);
    }
  })();
}

/** 登录前刷新 .env（账号可能刚补上） */
export function refreshConfig(): typeof config {
  const next = refreshEnv();
  Object.assign(config, next);
  return config;
}
