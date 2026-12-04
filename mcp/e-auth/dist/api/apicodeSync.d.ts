/**
 * 应用权限码（apiCodeJoins）扫描-合并-同步编排。
 * 串联：后台菜单（AppTypeByID）→ 前端扫描（apicode.ts）→ 合并 → UptAppMenu 写入 + 回读校验。
 */
import { type ApiCodeScanResult, type MergeResult } from "./apicode.js";
import { findMenuModule } from "./permission.js";
import { findApplication, requireClientType, type HallApplicationId, type HallClientTypeKey } from "../applications/systems.js";
export interface ApiCodeSyncInput {
    application: HallApplicationId;
    clientType: HallClientTypeKey;
    moduleId: string | number;
    frontendRoot?: string;
    includeSharedComponents?: boolean;
    includeSharedCodes?: boolean;
    extraCodes?: string[];
    ignoreCodes?: string[];
}
interface MenuContext {
    menu: NonNullable<Awaited<ReturnType<typeof findMenuModule>>>;
    roleId: number;
    typeId: number;
    application: ReturnType<typeof findApplication>;
    clientType: ReturnType<typeof requireClientType>;
}
export interface MenuApiCodeScanOutput {
    application: ReturnType<typeof findApplication>;
    clientType: ReturnType<typeof requireClientType>;
    menu: {
        id: MenuContext["menu"]["id"];
        menu: string;
        name: string;
        parentId: number;
        apiCodeJoins: string[];
        pListCodes: string[];
    };
    scan: ApiCodeScanResult;
}
/** 扫描菜单页面用到的 API 权限码（不写库） */
export declare function scanMenuApiCodes(input: ApiCodeSyncInput): Promise<MenuApiCodeScanOutput>;
export interface MenuApiCodePrepareOutput extends MenuApiCodeScanOutput {
    merged: MergeResult;
    payload: Record<string, unknown>;
    uiPath: string;
    api: {
        path: string;
        fields: Record<string, unknown>;
    };
}
/** 合并权限码并生成 UptAppMenu 预览载荷（不写库） */
export declare function prepareApiCodeSync(input: ApiCodeSyncInput): Promise<MenuApiCodePrepareOutput>;
export interface MenuApiCodeSyncOutput {
    updated: true;
    application: ReturnType<typeof findApplication>;
    clientType: ReturnType<typeof requireClientType>;
    menu: MenuApiCodeScanOutput["menu"];
    merged: MergeResult;
    verification: {
        apiCodeJoinsAfter: string[];
        expected: string[];
        match: boolean;
    };
}
/** 写入 UptAppMenu 并回读校验（必须 confirmed=true） */
export declare function syncMenuApiCodes(input: ApiCodeSyncInput & {
    confirmed: boolean;
}): Promise<MenuApiCodeSyncOutput>;
export {};
//# sourceMappingURL=apicodeSync.d.ts.map