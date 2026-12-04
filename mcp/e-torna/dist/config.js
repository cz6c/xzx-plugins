import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
/** MCP 启动时 cwd 可能不是包根目录，固定以本包根目录为准 */
export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export function loadDotEnv() {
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
/** 用户约定的系统 → projectId 映射（可用 TORNA_PROJECTS JSON 覆盖/追加） */
export const DEFAULT_PROJECTS = [
    { system: "trade", name: "贸易系统", projectId: "RqXBwzEl", docUrl: "http://docs.internal.tsb.com/#/project/doc/RqXBwzEl" },
    { system: "trade_v2", name: "贸易系统V2.0", projectId: "jP81wzqA", docUrl: "http://docs.internal.tsb.com/#/project/doc/jP81wzqA" },
    { system: "exhibition", name: "展厅系统", projectId: "kpX9MXr1", docUrl: "http://docs.internal.tsb.com/#/project/doc/kpX9MXr1" },
    { system: "xzbear_mall", name: "小竹熊平台-商城系统", projectId: "57zLZ8Qw", docUrl: "http://docs.internal.tsb.com/#/project/doc/57zLZ8Qw" },
    { system: "xzbear_platform", name: "小竹熊平台-平台系统", projectId: "m32QA20r", docUrl: "http://docs.internal.tsb.com/#/project/doc/m32QA20r" },
];
function envFirst(keys, fallback = "") {
    for (const key of keys) {
        const value = process.env[key];
        if (value !== undefined && value !== "") {
            return value;
        }
    }
    return fallback;
}
function readConfig() {
    return {
        name: "e-torna",
        version: "0.1.0",
        baseUrl: envFirst(["TORNA_BASE_URL"], "http://docs.internal.tsb.com").replace(/\/$/, ""),
        timeoutMs: Number(process.env.API_TIMEOUT_MS ?? 30_000),
        account: envFirst(["TORNA_ACCOUNT"]),
        password: envFirst(["TORNA_PASSWORD"]),
        token: envFirst(["TORNA_TOKEN"]),
    };
}
/** 登录失败/失效时重新读 .env，避免 MCP 工作目录变化导致读不到账号 */
export function refreshEnv() {
    loadDotEnv();
    return readConfig();
}
export function readProjects() {
    const raw = process.env.TORNA_PROJECTS;
    if (!raw) {
        return DEFAULT_PROJECTS;
    }
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length === 0) {
            return DEFAULT_PROJECTS;
        }
        // 约定：外部 JSON 可覆盖同 system 项，也可追加新项目
        const bySystem = new Map(DEFAULT_PROJECTS.map((item) => [item.system, item]));
        for (const item of parsed) {
            if (item?.system && item?.projectId) {
                bySystem.set(item.system, { ...item, name: item.name ?? item.system, docUrl: item.docUrl ?? "" });
            }
        }
        return [...bySystem.values()];
    }
    catch {
        return DEFAULT_PROJECTS;
    }
}
export const config = readConfig();
//# sourceMappingURL=config.js.map