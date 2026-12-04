export interface ApiResult<T = unknown> {
    success?: boolean;
    code?: number;
    message?: string | Record<string, unknown>;
    data?: T;
    extras?: unknown;
    timestamp?: number;
}
export interface AuthenticateData {
    accessToken?: string;
    userInfo?: {
        id?: number;
        name?: string;
        nickName?: string;
        mobile?: string;
        roleId?: string | number;
    };
    isLogin?: boolean;
}
//# sourceMappingURL=types.d.ts.map