/** 默认前端仓库根目录（贸易系统 V2.0 PC） */
export declare const DEFAULT_FRONTEND_ROOT = "E:/TSB/NewTradeErpPC";
export interface ApiFnInfo {
    fn: string;
    /** 相对 frontendRoot 的 api 文件路径 */
    apiFile: string;
    method: string | null;
    /** 解析后的出网路径（如 /tbs/pc/arearegion/tree） */
    url: string | null;
    code: string | null;
    tornaId: string | null;
}
export interface ScanItem extends ApiFnInfo {
    /** page=页面目录内引用；shared=共享业务组件内引用 */
    source: "page" | "shared";
    refFiles: string[];
}
export interface MissingCodeItem {
    fn: string;
    apiFile: string;
    method: string | null;
    url: string | null;
    source: "page" | "shared";
    refFiles: string[];
}
export interface ApiCodeScanResult {
    frontendRoot: string;
    viewFile: string;
    viewCandidates: string[];
    pageDir: string;
    sharedDirs: string[];
    items: ScanItem[];
    /** 页面自身引用的 API 权限码（去重排序） */
    pageCodes: string[];
    /** 共享组件引用的 API 权限码（去重排序；合并时默认不自动加入） */
    sharedCodes: string[];
    /** 有出网调用但 JSDoc 未标权限码的函数 */
    missingCode: MissingCodeItem[];
    warnings: string[];
}
/** 在 src/views 下按 defineOptions.name 找组件所在文件（index.vue 优先、路径浅优先） */
export declare function findViewFiles(frontendRoot: string, componentName: string): string[];
interface ApiModuleParse {
    gateway: string;
    fns: Map<string, ApiFnInfo & {
        aliasTarget?: string;
    }>;
    error?: string;
}
/** 解析单个 api 模块文件的导出函数（方法/URL/权限码/Torna 文档号） */
export declare function parseApiModule(apiFile: string): ApiModuleParse;
export interface ApiCodeScanInput {
    frontendRoot?: string;
    componentName: string;
    includeSharedComponents?: boolean;
}
export declare function scanApiCodes(input: ApiCodeScanInput): ApiCodeScanResult;
export interface MergeResult {
    existingCodes: string[];
    pageCodes: string[];
    sharedCodes: string[];
    extraCodes: string[];
    ignoreCodes: string[];
    added: string[];
    removed: string[];
    merged: string[];
    mergedApiCodeJoins: string;
}
export declare function isValidCode(code: string): boolean;
export declare function mergeApiCodes(input: {
    existingApiCodeJoins?: string | null;
    pageCodes: string[];
    sharedCodes: string[];
    includeSharedCodes?: boolean;
    extraCodes?: string[];
    ignoreCodes?: string[];
}): MergeResult;
export {};
//# sourceMappingURL=apicode.d.ts.map