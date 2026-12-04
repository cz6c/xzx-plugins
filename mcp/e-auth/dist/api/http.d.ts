import type { ApiResult } from "./types.js";
export declare class ApiError extends Error {
    readonly status: number;
    readonly body: unknown;
    constructor(message: string, status: number, body?: unknown);
}
export interface RequestOptions {
    token?: string;
    pageTitle?: string;
    useTitle?: string;
}
export declare function postJson<T>(path: string, data?: unknown, options?: RequestOptions): Promise<ApiResult<T>>;
export declare function assertSuccess<T>(result: ApiResult<T>, action: string): T;
//# sourceMappingURL=http.d.ts.map