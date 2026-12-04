import { config } from "../config.js";
export class ApiError extends Error {
    status;
    body;
    constructor(message, status, body) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.body = body;
    }
}
function compactBody(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return data ?? {};
    }
    const next = {};
    for (const [key, value] of Object.entries(data)) {
        if (value !== null && value !== undefined && value !== "") {
            next[key] = value;
        }
    }
    return next;
}
function formatMessage(message) {
    if (typeof message === "string" && message.trim()) {
        return message;
    }
    if (message && typeof message === "object") {
        return JSON.stringify(message);
    }
    return "接口调用失败";
}
export async function postJson(path, data, options = {}) {
    const headers = {
        Accept: "application/json",
        "Content-Type": "application/json",
    };
    if (options.token) {
        headers.Authorization = `Bearer ${options.token}`;
    }
    if (options.pageTitle) {
        headers.PageTitle = encodeURIComponent(options.pageTitle);
        if (options.useTitle) {
            headers.UseTitle = encodeURIComponent(options.useTitle);
        }
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
        const response = await fetch(`${config.actionLogApiBaseUrl}${path}`, {
            method: "POST",
            headers,
            body: JSON.stringify(compactBody(data ?? {})),
            signal: controller.signal,
        });
        const raw = await response.text();
        let parsed = null;
        try {
            parsed = raw ? JSON.parse(raw) : null;
        }
        catch {
            throw new ApiError(raw || `HTTP ${response.status}`, response.status, raw);
        }
        if (!response.ok) {
            throw new ApiError(formatMessage(parsed?.message) || `HTTP ${response.status}`, response.status, parsed);
        }
        return parsed ?? {};
    }
    catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }
        if (error instanceof Error && error.name === "AbortError") {
            throw new Error(`请求超时（${config.timeoutMs}ms）：${path}`);
        }
        throw error;
    }
    finally {
        clearTimeout(timer);
    }
}
export function assertSuccess(result, action) {
    if (result.code !== 200) {
        throw new Error(`${action}失败：${formatMessage(result.message)}（code=${result.code ?? "unknown"}）`);
    }
    return result.data;
}
//# sourceMappingURL=http.js.map