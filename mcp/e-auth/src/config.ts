import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** MCP 启动时 cwd 可能不是仓库根目录，固定以本包根目录为准 */
export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadDotEnv(): void {
  const envPath = path.resolve(projectRoot, ".env");
  if (!existsSync(envPath)) {
    return;
  }
  const text = readFileSync(envPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const index = trimmed.indexOf("=");
    if (index < 1) {
      continue;
    }
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

export type AuthLoginType = "Password" | "VerificationCode";

/** 未配置验证码环境变量时用于登录的默认值 */
export const DEFAULT_VERIFICATION_CODE = "123456";

export interface ServerConfig {
  name: string;
  version: string;
  timeoutMs: number;
  apiBaseUrl: string;
  account: string;
  password: string;
  accessToken: string;
  loginType: AuthLoginType;
  verificationCode: string;
}

function envFirst(keys: string[], fallback = ""): string {
  for (const key of keys) {
    const value = process.env[key];
    if (value !== undefined && value !== "") {
      return value;
    }
  }
  return fallback;
}

function readConfig(): ServerConfig {
  const loginTypeRaw = envFirst(["AUTH_LOGIN_TYPE", "ACTION_LOG_LOGIN_TYPE"]);
  return {
    name: "e-auth",
    version: "0.1.0",
    timeoutMs: Number(process.env.API_TIMEOUT_MS ?? 30_000),
    apiBaseUrl: envFirst(
      ["AUTH_API_BASE_URL", "ACTION_LOG_API_BASE_URL"],
      "https://api.tsbsoft.com",
    ).replace(/\/$/, ""),
    account: envFirst(["AUTH_ACCOUNT", "ACTION_LOG_ACCOUNT"]),
    password: envFirst(["AUTH_PASSWORD", "ACTION_LOG_PASSWORD"]),
    accessToken: envFirst(["AUTH_ACCESS_TOKEN", "ACTION_LOG_ACCESS_TOKEN"]),
    loginType: loginTypeRaw === "Password" ? "Password" : "VerificationCode",
    verificationCode: envFirst(
      ["AUTH_VERIFICATION_CODE", "ACTION_LOG_VERIFICATION_CODE"],
      DEFAULT_VERIFICATION_CODE,
    ),
  };
}

/** 登录前重新读 .env，避免 MCP 工作目录变化导致读不到账号 */
export function refreshEnv(): ServerConfig {
  loadDotEnv();
  return readConfig();
}

export const config: ServerConfig = readConfig();
