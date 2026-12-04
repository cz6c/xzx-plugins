import { config } from "../config.js";
/** Torna 统一返回外壳：code "0" 成功 */
export interface TornaResult<T> {
    code: string | number;
    data: T;
    msg?: string;
    message?: string;
}
export declare class LoginError extends Error {
    constructor(message: string);
}
export declare class TornaApiError extends Error {
    readonly code: string | number;
    constructor(message: string, code: string | number);
}
type TokenProvider = () => Promise<string>;
/** 由 api/torna.ts 注册：懒登录 + 失效重登 */
export declare function setTokenProvider(provider: TokenProvider): void;
export declare function getCachedToken(): string;
export declare function setCachedToken(token: string): void;
export declare function tornaGet<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T>;
/**
 * 登录（POST /system/login）。定制版约定：
 * - source 固定 "register"（缺省会 NPE → 系统错误）
 * - 该分支密码需 md5 后提交（与前端 login chunk 行为一致）
 */
export declare function tornaLoginPost<T>(body: {
    username: string;
    password: string;
}): Promise<T>;
/** 登录前刷新 .env（账号可能刚补上） */
export declare function refreshConfig(): typeof config;
export {};
//# sourceMappingURL=http.d.ts.map