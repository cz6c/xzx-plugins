import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Minimal .env reader: KEY=VALUE, # comments, single/double quotes.
 * Real environment variables always win over the file.
 */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const rawLine of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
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
  return out;
}

const fileEnv = loadEnvFile(path.join(projectRoot, ".env"));
const pick = (key, fallback = "") => process.env[key] ?? fileEnv[key] ?? fallback;

/**
 * 多 profile 支持：
 * - 默认 profile：读 ZENTAO_* 变量
 * - 设置 ZENTAO_PROFILE=<NAME>（如 xuanpin）后，改读 ZENTAO_<NAME>_URL / ZENTAO_<NAME>_ACCOUNT / ZENTAO_<NAME>_PASSWORD 等
 *   （其余可选项缺失时回退到默认 ZENTAO_* 的值，如超时/并发/只读开关）
 * 同一份代码可在 mcp.json 里注册多个服务实例，各自指向不同的禅道服务器。
 */
const profile = String(pick("ZENTAO_PROFILE", "")).trim();
const varName = (suffix) =>
  profile && profile.toLowerCase() !== "default" ? `ZENTAO_${profile.toUpperCase()}_${suffix}` : `ZENTAO_${suffix}`;

const rawUrl = pick(varName("URL")).replace(/\/+$/, "");
const readOnly =
  process.argv.includes("--read-only") ||
  ["1", "true", "yes"].includes(String(pick(varName("READ_ONLY"), pick("ZENTAO_READ_ONLY", ""))).toLowerCase());

export const config = {
  projectRoot,
  profile,
  baseUrl: rawUrl,
  /** API root, e.g. http://host/zentao/api.php/v1 */
  apiRoot: rawUrl ? `${rawUrl}/api.php/v1` : "",
  account: pick(varName("ACCOUNT"), pick("ZENTAO_ACCOUNT")),
  password: pick(varName("PASSWORD"), pick("ZENTAO_PASSWORD")),
  token: pick(varName("TOKEN"), pick("ZENTAO_TOKEN")),
  timeoutMs: Number(pick("ZENTAO_TIMEOUT_MS", "30000")),
  /** seconds; how long the full task index stays warm */
  cacheTtlSec: Number(pick("ZENTAO_CACHE_TTL_SEC", "120")),
  /** how many HTTP requests run in parallel while indexing */
  concurrency: Number(pick("ZENTAO_CONCURRENCY", "6")),
  pageSize: Number(pick("ZENTAO_PAGE_SIZE", "100")),
  /** optional comma list of project ids; empty = every visible project */
  bugProjectIDs: pick("ZENTAO_BUG_PROJECT_IDS", "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  /** 禅道项目名/ID → 本地代码目录；JSON 对象字符串，可被 project-map.json 补充 */
  projectMap: (() => {
    const raw = pick("ZENTAO_PROJECT_MAP", "").trim();
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      process.stderr.write("[zentao-mcp] ZENTAO_PROJECT_MAP 不是合法 JSON，已忽略\n");
      return null;
    }
  })(),
  /** API 客户端模式：'v1'（默认，自动检测）或 'classic'（老版本 12.x session API） */
  mode: String(pick(varName("MODE"), pick("ZENTAO_MODE", ""))).trim().toLowerCase() || "",
  readOnly,
  serverName: profile && profile.toLowerCase() !== "default" ? `zentao-mcp-${profile}` : "zentao-mcp",
  serverVersion: "0.1.0",
};

export function assertConfigured() {
  if (!config.baseUrl) {
    throw new Error(
      profile && profile.toLowerCase() !== "default"
        ? `缺少 ZENTAO_${profile.toUpperCase()}_URL（profile=${profile}）`
        : "缺少 ZENTAO_URL，例如 http://hallzd.internal.tsb.com/zentao",
    );
  }
  if (!config.token && !(config.account && config.password)) {
    throw new Error("缺少凭证：请配置 ZENTAO_ACCOUNT + ZENTAO_PASSWORD，或直接配置 ZENTAO_TOKEN");
  }
}
