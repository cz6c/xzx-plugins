import { config } from "../config.js";
import type { ApiResult } from "./types.js";

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

function compactBody(data: unknown): unknown {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return data ?? {};
  }
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (value !== null && value !== undefined && value !== "") {
      next[key] = value;
    }
  }
  return next;
}

function formatMessage(message: unknown): string {
  if (typeof message === "string" && message.trim()) {
    return message;
  }
  if (message && typeof message === "object") {
    return JSON.stringify(message);
  }
  return "接口调用失败";
}

export interface RequestOptions {
  token?: string;
  pageTitle?: string;
  useTitle?: string;
}

export async function postJson<T>(
  path: string,
  data?: unknown,
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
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
    let parsed: ApiResult<T> | null = null;
    try {
      parsed = raw ? (JSON.parse(raw) as ApiResult<T>) : null;
    } catch {
      throw new ApiError(raw || `HTTP ${response.status}`, response.status, raw);
    }

    if (!response.ok) {
      throw new ApiError(formatMessage(parsed?.message) || `HTTP ${response.status}`, response.status, parsed);
    }

    return parsed ?? {};
  } catch (error) {
    if (error instanceof ApiError) {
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

export function assertSuccess<T>(result: ApiResult<T>, action: string): T {
  if (result.code !== 200) {
    throw new Error(`${action}失败：${formatMessage(result.message)}（code=${result.code ?? "unknown"}）`);
  }
  return result.data as T;
}
