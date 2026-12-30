import {
  findApplication,
  HALL_APPLICATIONS,
  HALL_CLIENT_TYPES,
  requireApplication,
  requireClientType,
  type HallApplicationId,
  type HallClientTypeKey,
} from "../applications/systems.js";
import { withAuthRetry } from "./auth.js";
import { assertSuccess, postJson } from "./http.js";

export interface AppTypeRow {
  id?: number | string;
  appName?: string;
  code?: string;
  orderSort?: number;
  isDefault?: boolean;
}

export interface PermissionRow {
  id: string | number;
  name: string;
  code: string;
  isEnabled?: boolean | string;
  moduleId?: string | number;
}

export interface MenuModuleRow {
  id: string | number;
  parentId?: number;
  menu?: string;
  name?: string;
  icon?: string;
  component?: string;
  isDisplayDataScope?: boolean;
  orderSort?: number;
  isCache?: boolean;
  isIcon?: boolean;
  iconName?: string;
  isEnabled?: boolean | string;
  /** 应用权限列：逗号分隔的 8 位权限码 */
  apiCodeJoins?: string;
  pList?: PermissionRow[];
  children?: MenuModuleRow[];
}

const OP_PAGE = "应用管理-应用权限";

export async function listApplicationTypes(): Promise<AppTypeRow[]> {
  return withAuthRetry(async (token) => {
    const result = await postJson<AppTypeRow[]>(
      "/admin/Application/GetAppTypeList",
      {},
      { token, pageTitle: "应用管理", useTitle: "查询" },
    );
    return assertSuccess(result, "查询应用列表");
  });
}

export async function resolveApplicationRoleId(application: HallApplicationId): Promise<number> {
  const meta = requireApplication(application);
  const rows = await listApplicationTypes();
  const match = rows.find((row) => row.code === meta.code);
  if (!match?.id) {
    throw new Error(`后台未找到应用「${meta.name}」（code=${meta.code}），请先在应用管理确认。`);
  }
  return Number(match.id);
}

export function flattenMenuModules(rows: MenuModuleRow[]): MenuModuleRow[] {
  const acc: MenuModuleRow[] = [];
  const walk = (list: MenuModuleRow[]) => {
    for (const row of list) {
      acc.push(row);
      if (row.children?.length) {
        walk(row.children);
      }
    }
  };
  walk(rows);
  return acc;
}

export async function listMenuModules(input: {
  application: HallApplicationId;
  clientType: HallClientTypeKey;
  keyWord?: string;
  isEnabled?: string | boolean;
}): Promise<MenuModuleRow[]> {
  const client = requireClientType(input.clientType);
  const roleId = await resolveApplicationRoleId(input.application);
  return withAuthRetry(async (token) => {
    const result = await postJson<MenuModuleRow[]>(
      "/admin/Application/AppTypeByID",
      {
        id: roleId,
        type: client.id,
        keyWord: input.keyWord ?? "",
        isEnabled: input.isEnabled ?? "",
      },
      {
        token,
        pageTitle: input.keyWord ? OP_PAGE : "",
        useTitle: "查询",
      },
    );
    return assertSuccess(result, "查询应用菜单");
  });
}

export function findMenuModule(
  tree: MenuModuleRow[],
  moduleId: string | number,
): MenuModuleRow | undefined {
  return flattenMenuModules(tree).find((row) => String(row.id) === String(moduleId));
}

export async function prepareAddPermission(input: {
  application: HallApplicationId;
  clientType: HallClientTypeKey;
  moduleId: string | number;
  name: string;
  code: string;
}) {
  requireApplication(input.application);
  requireClientType(input.clientType);
  const appMeta = findApplication(input.application)!;
  const client = requireClientType(input.clientType);
  const tree = await listMenuModules({
    application: input.application,
    clientType: input.clientType,
  });
  const menu = findMenuModule(tree, input.moduleId);
  if (!menu) {
    throw new Error(`未找到菜单 moduleId=${input.moduleId}，请用 app_permission_list_menus 重新选择。`);
  }
  if (menu.parentId === 0) {
    throw new Error("不能在顶级菜单上添加功能，请选择子菜单（与后台「添加功能」按钮 disabled 规则一致）。");
  }
  const existing = menu.pList ?? [];
  const duplicateCode = existing.find((item) => item.code === input.code);
  const duplicateName = existing.find((item) => item.name === input.name);
  return {
    application: appMeta,
    clientType: client,
    menu: {
      id: menu.id,
      menu: menu.menu ?? menu.name,
      parentId: menu.parentId,
    },
    proposed: {
      name: input.name,
      code: input.code,
      isEnabled: true,
    },
    existingPermissions: existing.map((item) => ({
      id: item.id,
      name: item.name,
      code: item.code,
    })),
    warnings: [
      duplicateCode ? `同菜单已存在调用参数「${input.code}」` : null,
      duplicateName ? `同菜单已存在功能名称「${input.name}」` : null,
    ].filter(Boolean),
    uiPath:
      "系统设置 → 应用管理 → 菜单管理 → 应用权限设置 → 对应端 Tab → 目标菜单 → 添加功能",
    api: {
      path: "/admin/Application/AddAppPermission",
      fields: {
        roleId: "(应用 id，由 application 解析)",
        type: client.id,
        moduleId: menu.id,
        name: input.name,
        code: input.code,
        isEnabled: true,
      },
    },
  };
}

export async function addAppPermission(input: {
  application: HallApplicationId;
  clientType: HallClientTypeKey;
  moduleId: string | number;
  name: string;
  code: string;
  isEnabled?: boolean;
  confirmed: boolean;
}) {
  if (!input.confirmed) {
    throw new Error("新增权限前必须先 app_permission_prepare_add，并向用户确认后传入 confirmed=true。");
  }
  const preview = await prepareAddPermission(input);
  if (preview.warnings.length) {
    throw new Error(`存在冲突：${preview.warnings.join("；")}。请确认是否仍要添加，或修改 name/code。`);
  }
  const client = requireClientType(input.clientType);
  const roleId = await resolveApplicationRoleId(input.application);
  return withAuthRetry(async (token) => {
    const result = await postJson<unknown>(
      "/admin/Application/AddAppPermission",
      {
        moduleId: input.moduleId,
        name: input.name,
        code: input.code,
        isEnabled: input.isEnabled ?? true,
        roleId,
        type: client.id,
      },
      { token, pageTitle: OP_PAGE, useTitle: "新增功能" },
    );
    assertSuccess(result, "新增功能权限");
    return {
      added: true,
      application: preview.application,
      clientType: preview.clientType,
      menu: preview.menu,
      permission: preview.proposed,
    };
  });
}

/** 组装 UptAppMenu 载荷：整行回显 + apiCodeJoins（与后台编辑菜单弹窗提交体一致） */
export function buildMenuPayload(
  menu: MenuModuleRow,
  input: { roleId: number; type: number; apiCodeJoins: string },
) {
  return {
    id: menu.id,
    parentId: menu.parentId ?? 0,
    menu: menu.menu ?? menu.name,
    name: menu.name,
    orderSort: menu.orderSort ?? 0,
    isCache: menu.isCache ?? true,
    isIcon: menu.isIcon ?? false,
    iconName: menu.iconName ?? "",
    isEnabled: menu.isEnabled === false ? false : true,
    roleId: input.roleId,
    type: input.type,
    apiCodeJoins: input.apiCodeJoins,
  };
}

export interface PrepareAddMenuInput {
  application: HallApplicationId;
  clientType: HallClientTypeKey;
  /** 0 = 顶级菜单；否则为父级菜单 id */
  parentId: number | string;
  /** 菜单名，后台表单字段 menu，侧栏标题 */
  menu: string;
  /** 组件名，后台表单字段 name，对应前端 defineOptions.name */
  name: string;
  /** 组件路径，后台表单字段 component */
  component?: string;
  orderSort?: number;
  isCache?: boolean;
  isIcon?: boolean;
  iconName?: string;
  isEnabled?: boolean;
}

function normalizeMenuParentId(parentId: number | string): number {
  const n = Number(parentId);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`parentId 无效：${parentId}`);
  }
  return n;
}

/** 新建菜单预览（对齐后台 AddCom → AddAppModule） */
export async function prepareAddMenu(input: PrepareAddMenuInput) {
  requireApplication(input.application);
  requireClientType(input.clientType);
  const appMeta = findApplication(input.application)!;
  const client = requireClientType(input.clientType);
  const parentId = normalizeMenuParentId(input.parentId);
  const menuTitle = String(input.menu ?? "").trim();
  if (!menuTitle) {
    throw new Error("菜单名 menu 不能为空");
  }
  const componentName = String(input.name ?? "").trim();
  if (!componentName) {
    throw new Error("组件名 name 不能为空（对应前端 defineOptions.name）");
  }
  const componentPath = String(input.component ?? "").trim();

  const tree = await listMenuModules({
    application: input.application,
    clientType: input.clientType,
  });
  const flat = flattenMenuModules(tree);

  let parent: MenuModuleRow | undefined;
  if (parentId !== 0) {
    parent = findMenuModule(tree, parentId);
    if (!parent) {
      throw new Error(`未找到父菜单 parentId=${parentId}，请用 app_permission_list_menus 重新选择。`);
    }
  }

  const siblings =
    parentId === 0
      ? tree.filter((row) => Number(row.parentId ?? 0) === 0)
      : flat.filter((row) => Number(row.parentId ?? 0) === parentId);

  const duplicateMenu = siblings.find(
    (row) => String(row.menu ?? "").trim() === menuTitle,
  );
  const duplicateName = siblings.find(
    (row) => String(row.name ?? "").trim() === componentName,
  );

  const proposed = {
    parentId,
    menu: menuTitle,
    name: componentName,
    component: componentPath,
    orderSort: input.orderSort ?? 0,
    isCache: input.isCache ?? true,
    isIcon: input.isIcon ?? false,
    iconName: input.iconName ?? "",
    isEnabled: input.isEnabled ?? false,
  };

  return {
    application: appMeta,
    clientType: client,
    parent: parent
      ? {
          id: parent.id,
          name: parent.name,
          menu: parent.menu,
          parentId: parent.parentId,
        }
      : { id: 0, name: "(顶级)", menu: "", parentId: 0 },
    proposed,
    siblingCount: siblings.length,
    warnings: [
      duplicateMenu ? `同级已存在菜单名「${menuTitle}」` : null,
      duplicateName ? `同级已存在组件名「${componentName}」` : null,
    ].filter(Boolean) as string[],
    uiPath: "系统设置 → 应用管理 → 菜单管理 → 对应端 Tab → 新增菜单",
    api: {
      path: "/admin/Application/AddAppModule",
      fields: {
        roleId: "(应用 id，由 application 解析)",
        type: client.id,
        ...proposed,
      },
    },
  };
}

/** 新建应用菜单（须 confirmed=true） */
export async function addAppMenu(
  input: PrepareAddMenuInput & { confirmed: boolean },
) {
  if (!input.confirmed) {
    throw new Error("新建菜单前必须先 app_menu_prepare_add，并向用户确认后传入 confirmed=true。");
  }
  const preview = await prepareAddMenu(input);
  if (preview.warnings.length) {
    throw new Error(`存在冲突：${preview.warnings.join("；")}。请确认是否仍要添加，或修改 name/menu。`);
  }
  const client = requireClientType(input.clientType);
  const roleId = await resolveApplicationRoleId(input.application);
  const payload = {
    roleId,
    type: client.id,
    parentId: preview.proposed.parentId,
    menu: preview.proposed.menu,
    name: preview.proposed.name,
    component: preview.proposed.component,
    orderSort: preview.proposed.orderSort,
    isCache: preview.proposed.isCache,
    isIcon: preview.proposed.isIcon,
    iconName: preview.proposed.iconName,
    isEnabled: preview.proposed.isEnabled,
  };

  return withAuthRetry(async (token) => {
    const result = await postJson<unknown>(
      "/admin/Application/AddAppModule",
      payload,
      { token, pageTitle: OP_PAGE, useTitle: "新增菜单" },
    );
    const data = assertSuccess(result, "新增应用菜单");

    const tree = await listMenuModules({
      application: input.application,
      clientType: input.clientType,
    });
    const created =
      flattenMenuModules(tree).find(
        (row) =>
          Number(row.parentId ?? 0) === preview.proposed.parentId &&
          String(row.name ?? "").trim() === preview.proposed.name &&
          String(row.menu ?? "").trim() === preview.proposed.menu,
      ) ?? null;

    return {
      added: true,
      application: preview.application,
      clientType: preview.clientType,
      parent: preview.parent,
      menu: created
        ? {
            id: created.id,
            parentId: created.parentId,
            name: created.name,
            menu: created.menu,
            component: created.component ?? "",
            orderSort: created.orderSort,
            isEnabled: created.isEnabled,
          }
        : preview.proposed,
      apiData: data ?? null,
    };
  });
}

/** 修改应用菜单（含 apiCodeJoins 应用权限码列） */
export async function updateAppMenu(payload: Record<string, unknown>) {
  return withAuthRetry(async (token) => {
    const result = await postJson<unknown>(
      "/admin/Application/UptAppMenu",
      payload,
      { token, pageTitle: OP_PAGE, useTitle: "编辑" },
    );
    assertSuccess(result, "修改应用菜单");
    return true;
  });
}

export function listApplicationCatalog() {
  return {
    applications: HALL_APPLICATIONS,
    clientTypes: HALL_CLIENT_TYPES,
    source: "Tsb.HallErpAdmin.PC thAppManagement / thAppTypeMenuSet",
  };
}

export interface PrepareUpdateMenuInput {
  application: HallApplicationId;
  clientType: HallClientTypeKey;
  moduleId: string | number;
  /** 菜单名，后台表单字段 menu，侧栏标题 */
  menu?: string;
  /** 组件名，后台表单字段 name，对应前端 defineOptions.name */
  name?: string;
  /** 组件路径 */
  component?: string;
  parentId?: number | string;
  orderSort?: number;
  isCache?: boolean;
  isIcon?: boolean;
  icon?: string;
  iconName?: string;
  isEnabled?: boolean;
  isDisplayDataScope?: boolean;
}

function menuSnapshot(menu: MenuModuleRow) {
  return {
    id: menu.id,
    parentId: menu.parentId ?? 0,
    menu: menu.menu ?? "",
    name: menu.name ?? "",
    icon: menu.icon ?? "",
    component: menu.component ?? "",
    orderSort: menu.orderSort ?? 0,
    apiCodeJoins: menu.apiCodeJoins ?? "",
    isCache: menu.isCache ?? true,
    isIcon: menu.isIcon ?? false,
    iconName: menu.iconName ?? "",
    isEnabled: menu.isEnabled === false ? false : true,
    isDisplayDataScope:
      menu.isDisplayDataScope == null ? true : Boolean(menu.isDisplayDataScope),
    pList: (menu.pList ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      code: item.code,
    })),
  };
}

/** 修改菜单预览：只覆盖传入字段，其余按当前行回显。字段含义与后台编辑菜单弹窗一致。 */
export async function prepareUpdateMenu(input: PrepareUpdateMenuInput) {
  requireApplication(input.application);
  const client = requireClientType(input.clientType);
  const appMeta = findApplication(input.application)!;
  const tree = await listMenuModules({
    application: input.application,
    clientType: input.clientType,
  });
  const current = findMenuModule(tree, input.moduleId);
  if (!current) {
    throw new Error(
      `未找到菜单 moduleId=${input.moduleId}，请用 app_permission_list_menus 重新选择。`,
    );
  }

  const before = menuSnapshot(current);
  const proposed = { ...before };
  const changes: Array<{ field: string; label: string; from: unknown; to: unknown }> = [];

  const assign = (
    field: keyof typeof proposed,
    label: string,
    value: unknown,
  ) => {
    if (value === undefined) return;
    const next = typeof value === "string" ? value.trim() : value;
    if (proposed[field] === next) return;
    changes.push({ field, label, from: proposed[field], to: next });
    (proposed as Record<string, unknown>)[field] = next;
  };

  assign("menu", "菜单名", input.menu);
  assign("name", "组件名", input.name);
  assign("component", "组件路径", input.component);
  if (input.parentId !== undefined) {
    assign("parentId", "父级", normalizeMenuParentId(input.parentId));
  }
  assign("orderSort", "排序", input.orderSort);
  assign("isCache", "页面缓存", input.isCache);
  assign("isIcon", "提示NEW", input.isIcon);
  assign("icon", "菜单图标", input.icon);
  assign("iconName", "图标名", input.iconName);
  assign("isEnabled", "是否激活", input.isEnabled);
  assign("isDisplayDataScope", "数据权限", input.isDisplayDataScope);

  if (!changes.length) {
    throw new Error("没有要修改的菜单字段，或传入值与当前值相同。");
  }

  const roleId = await resolveApplicationRoleId(input.application);
  const payload = {
    id: proposed.id,
    parentId: proposed.parentId,
    menu: proposed.menu,
    name: proposed.name,
    icon: proposed.icon,
    component: proposed.component,
    orderSort: proposed.orderSort,
    apiCodeJoins: proposed.apiCodeJoins,
    isCache: proposed.isCache,
    isIcon: proposed.isIcon,
    iconName: proposed.iconName,
    isEnabled: proposed.isEnabled,
    isDisplayDataScope: proposed.isDisplayDataScope,
    roleId,
    type: client.id,
  };

  return {
    application: appMeta,
    clientType: client,
    before: {
      id: before.id,
      parentId: before.parentId,
      menu: before.menu,
      name: before.name,
      component: before.component,
      orderSort: before.orderSort,
      isEnabled: before.isEnabled,
      isCache: before.isCache,
      pList: before.pList,
    },
    proposed: {
      id: proposed.id,
      parentId: proposed.parentId,
      menu: proposed.menu,
      name: proposed.name,
      component: proposed.component,
      orderSort: proposed.orderSort,
      isEnabled: proposed.isEnabled,
      isCache: proposed.isCache,
    },
    changes,
    payload,
    uiPath: "系统设置 → 应用管理 → 菜单管理 → 对应端 Tab → 编辑菜单",
    api: { path: "/admin/Application/UptAppMenu", fields: payload },
  };
}

/** 修改应用菜单（须 confirmed=true），写入后回读校验。 */
export async function updateAppMenuFields(
  input: PrepareUpdateMenuInput & { confirmed: boolean },
) {
  if (!input.confirmed) {
    throw new Error(
      "修改菜单前必须先 app_menu_prepare_update，并向用户确认后传入 confirmed=true。",
    );
  }
  const preview = await prepareUpdateMenu(input);
  await updateAppMenu(preview.payload);
  const tree = await listMenuModules({
    application: input.application,
    clientType: input.clientType,
  });
  const after = findMenuModule(tree, input.moduleId);
  if (!after) {
    throw new Error(`修改后未回读到菜单 moduleId=${input.moduleId}`);
  }
  const saved = menuSnapshot(after);
  const mismatches = preview.changes
    .filter((change) => saved[change.field as keyof typeof saved] !== change.to)
    .map((change) => ({
      field: change.field,
      expected: change.to,
      actual: saved[change.field as keyof typeof saved],
    }));
  const beforeCodes = preview.before.pList.map((item) => item.code).sort();
  const afterCodes = saved.pList.map((item) => item.code).sort();
  return {
    updated: mismatches.length === 0,
    application: preview.application,
    clientType: preview.clientType,
    changes: preview.changes,
    after: {
      id: saved.id,
      parentId: saved.parentId,
      menu: saved.menu,
      name: saved.name,
      component: saved.component,
      orderSort: saved.orderSort,
      isEnabled: saved.isEnabled,
      isCache: saved.isCache,
      pList: saved.pList,
    },
    verification: {
      match: mismatches.length === 0,
      mismatches,
      permissionsPreserved:
        beforeCodes.length === afterCodes.length &&
        beforeCodes.every((code, index) => code === afterCodes[index]),
    },
  };
}
