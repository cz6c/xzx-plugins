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
export interface LexiconRemoteItem {
    id?: number;
    pageTitle?: string;
    useTitle?: string;
    routineTitle?: string;
    regexTitle?: string;
    regexTitle1?: string;
    isSplit?: boolean;
    isRepeat?: boolean;
    isMany?: boolean;
    isKeyWord?: boolean;
    roleId?: number;
    type?: number;
}
export interface LexiconPageData {
    totalCount?: number;
    items?: LexiconRemoteItem[];
}
export interface LexiconWritePayload {
    id?: number;
    pageTitle: string;
    useTitle: string;
    routineTitle?: string;
    regexTitle?: string;
    regexTitle1?: string;
    isSplit?: boolean;
    isRepeat?: boolean;
    isMany?: boolean;
    isKeyWord?: boolean;
    roleId: number;
    type?: number;
}
export declare const LEXICON_PAGE_TITLE = "\u5E94\u7528\u7BA1\u7406-\u64CD\u4F5C\u65E5\u5FD7\u8BCD\u5E93\u7BA1\u7406";
export declare const LEXICON_TYPES: readonly [{
    readonly id: 0;
    readonly name: "PC端";
}];
//# sourceMappingURL=types.d.ts.map