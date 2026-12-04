/**
 * 应用权限码（apiCodeJoins）扫描-合并-同步编排。
 * 串联：后台菜单（AppTypeByID）→ 前端扫描（apicode.ts）→ 合并 → UptAppMenu 写入 + 回读校验。
 */
import {
  mergeApiCodes,
  scanApiCodes,
  type ApiCodeScanResult,
  type MergeResult,
} from "./apicode.js";
import {
  buildMenuPayload,
  findMenuModule,
  listMenuModules,
  resolveApplicationRoleId,
  updateAppMenu,
} from "./permission.js";
import {
  findApplication,
  requireApplication,
  requireClientType,
  type HallApplicationId,
  type HallClientTypeKey,
} from "../applications/systems.js";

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

async function loadMenuContext(input: ApiCodeSyncInput): Promise<MenuContext> {
  const appMeta = requireApplication(input.application);
  const client = requireClientType(input.clientType);
  const tree = await listMenuModules({
    application: input.application,
    clientType: input.clientType,
  });
  const menu = findMenuModule(tree, input.moduleId);
  if (!menu) {
    throw new Error(
      `未找到菜单 moduleId=${input.moduleId}，请用 app_permission_list_menus 重新选择。`,
    );
  }
  // 注意：顶级菜单（parentId=0）本身也承载 apiCodeJoins（如分组型「客户管理」），不拦截；
  // 仅 AddAppPermission（加功能点）才要求子菜单。
  const roleId = await resolveApplicationRoleId(input.application);
  return { menu, roleId, typeId: client.id, application: appMeta, clientType: client };
}

function normalizeJoins(raw?: string | null): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .sort();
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
export async function scanMenuApiCodes(
  input: ApiCodeSyncInput,
): Promise<MenuApiCodeScanOutput> {
  const ctx = await loadMenuContext(input);
  if (!ctx.menu.name) {
    throw new Error(`菜单 ${ctx.menu.id} 缺少组件名（name），无法定位前端视图。`);
  }
  const scan = scanApiCodes({
    frontendRoot: input.frontendRoot,
    componentName: ctx.menu.name,
    includeSharedComponents: input.includeSharedComponents,
  });
  return {
    application: ctx.application,
    clientType: ctx.clientType,
    menu: {
      id: ctx.menu.id,
      menu: ctx.menu.menu ?? ctx.menu.name ?? "",
      name: ctx.menu.name,
      parentId: ctx.menu.parentId ?? 0,
      apiCodeJoins: normalizeJoins(ctx.menu.apiCodeJoins),
      pListCodes: (ctx.menu.pList ?? []).map((p) => p.code),
    },
    scan,
  };
}

export interface MenuApiCodePrepareOutput extends MenuApiCodeScanOutput {
  merged: MergeResult;
  payload: Record<string, unknown>;
  uiPath: string;
  api: { path: string; fields: Record<string, unknown> };
}

/** 合并权限码并生成 UptAppMenu 预览载荷（不写库） */
export async function prepareApiCodeSync(
  input: ApiCodeSyncInput,
): Promise<MenuApiCodePrepareOutput> {
  const base = await scanMenuApiCodes(input);
  const merged = mergeApiCodes({
    existingApiCodeJoins: base.menu.apiCodeJoins.join(","),
    pageCodes: base.scan.pageCodes,
    sharedCodes: base.scan.sharedCodes,
    includeSharedCodes: input.includeSharedCodes,
    extraCodes: input.extraCodes,
    ignoreCodes: input.ignoreCodes,
  });
  const ctx = await loadMenuContext(input);
  const payload = buildMenuPayload(ctx.menu, {
    roleId: ctx.roleId,
    type: ctx.typeId,
    apiCodeJoins: merged.mergedApiCodeJoins,
  });
  return {
    ...base,
    merged,
    payload,
    uiPath: "系统设置 → 应用管理 → 菜单管理 → 应用权限设置 → 目标菜单 → 编辑 → app权限",
    api: {
      path: "/admin/Application/UptAppMenu",
      fields: payload,
    },
  };
}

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
export async function syncMenuApiCodes(
  input: ApiCodeSyncInput & { confirmed: boolean },
): Promise<MenuApiCodeSyncOutput> {
  if (!input.confirmed) {
    throw new Error(
      "同步前必须先 app_api_code_prepare_sync 并向用户展示 diff，确认后传入 confirmed=true。",
    );
  }
  const preview = await prepareApiCodeSync(input);
  await updateAppMenu(preview.payload);
  // 回读校验
  const tree = await listMenuModules({
    application: input.application,
    clientType: input.clientType,
  });
  const after = findMenuModule(tree, input.moduleId);
  const afterCodes = normalizeJoins(after?.apiCodeJoins);
  const expected = normalizeJoins(preview.merged.mergedApiCodeJoins);
  return {
    updated: true,
    application: preview.application,
    clientType: preview.clientType,
    menu: preview.menu,
    merged: preview.merged,
    verification: {
      apiCodeJoinsAfter: afterCodes,
      expected,
      match:
        afterCodes.length === expected.length &&
        afterCodes.every((c, i) => c === expected[i]),
    },
  };
}
