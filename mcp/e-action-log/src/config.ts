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

export type ActionLogLoginType = "Password" | "VerificationCode";

/** 未配置 ACTION_LOG_VERIFICATION_CODE 时用于验证码登录的默认值 */
export const DEFAULT_VERIFICATION_CODE = "123456";

export interface ServerConfig {
  name: string;
  version: string;
  timeoutMs: number;
  lexiconDataPath: string;
  actionLogApiBaseUrl: string;
  account: string;
  password: string;
  accessToken: string;
  loginType: ActionLogLoginType;
  verificationCode: string;
  defaultRoleId: number;
  newTradeRoleId: number;
}

function readConfig(): ServerConfig {
  return {
    name: "e-action-log",
    version: "0.1.0",
    timeoutMs: Number(process.env.API_TIMEOUT_MS ?? 30_000),
    lexiconDataPath: path.resolve(
      process.env.LEXICON_DATA_PATH ?? path.join(projectRoot, "data", "lexicon.json"),
    ),
    actionLogApiBaseUrl: (process.env.ACTION_LOG_API_BASE_URL ?? "https://api.tsbsoft.com").replace(
      /\/$/,
      "",
    ),
    account: process.env.ACTION_LOG_ACCOUNT ?? "",
    password: process.env.ACTION_LOG_PASSWORD ?? "",
    accessToken: process.env.ACTION_LOG_ACCESS_TOKEN ?? "",
    /** 与 Tsb.HallErpAdmin.PC 登录页一致，默认验证码；仅显式 Password 时用密码 */
    loginType:
      process.env.ACTION_LOG_LOGIN_TYPE === "Password" ? "Password" : "VerificationCode",
    verificationCode: process.env.ACTION_LOG_VERIFICATION_CODE ?? DEFAULT_VERIFICATION_CODE,
    defaultRoleId: Number(process.env.ACTION_LOG_DEFAULT_ROLE_ID ?? 14),
    newTradeRoleId: Number(process.env.ACTION_LOG_NEW_TRADE_ROLE_ID ?? 17),
  };
}

/** 登录前重新读 .env，避免 MCP 工作目录变化导致读不到账号 */
export function refreshEnv(): ServerConfig {
  loadDotEnv();
  return readConfig();
}

export const config: ServerConfig = readConfig();
