import { findApplication, HALL_APPLICATIONS, HALL_CLIENT_TYPES, requireApplication, requireClientType, } from "../applications/systems.js";
import { withAuthRetry } from "./auth.js";
import { assertSuccess, postJson } from "./http.js";
const OP_PAGE = "应用管理-应用权限";
export async function listApplicationTypes() {
    return withAuthRetry(async (token) => {
        const result = await postJson("/admin/Application/GetAppTypeList", {}, { token, pageTitle: "应用管理", useTitle: "查询" });
        return assertSuccess(result, "查询应用列表");
    });
}
export async function resolveApplicationRoleId(application) {
    const meta = requireApplication(application);
    const rows = await listApplicationTypes();
    const match = rows.find((row) => row.code === meta.code);
    if (!match?.id) {
        throw new Error(`后台未找到应用「${meta.name}」（code=${meta.code}），请先在应用管理确认。`);
    }
    return Number(match.id);
}
export function flattenMenuModules(rows) {
    const acc = [];
    const walk = (list) => {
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
export async function listMenuModules(input) {
    const client = requireClientType(input.clientType);
    const roleId = await resolveApplicationRoleId(input.application);
    return withAuthRetry(async (token) => {
        const result = await postJson("/admin/Application/AppTypeByID", {
            id: roleId,
            type: client.id,
            keyWord: input.keyWord ?? "",
            isEnabled: input.isEnabled ?? "",
        }, {
            token,
            pageTitle: input.keyWord ? OP_PAGE : "",
            useTitle: "查询",
        });
        return assertSuccess(result, "查询应用菜单");
    });
}
export function findMenuModule(tree, moduleId) {
    return flattenMenuModules(tree).find((row) => String(row.id) === String(moduleId));
}
export async function prepareAddPermission(input) {
    requireApplication(input.application);
    requireClientType(input.clientType);
    const appMeta = findApplication(input.application);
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
        uiPath: "系统设置 → 应用管理 → 菜单管理 → 应用权限设置 → 对应端 Tab → 目标菜单 → 添加功能",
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
export async function addAppPermission(input) {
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
        const result = await postJson("/admin/Application/AddAppPermission", {
            moduleId: input.moduleId,
            name: input.name,
            code: input.code,
            isEnabled: input.isEnabled ?? true,
            roleId,
            type: client.id,
        }, { token, pageTitle: OP_PAGE, useTitle: "新增功能" });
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
export function buildMenuPayload(menu, input) {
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
/** 修改应用菜单（含 apiCodeJoins 应用权限码列） */
export async function updateAppMenu(payload) {
    return withAuthRetry(async (token) => {
        const result = await postJson("/admin/Application/UptAppMenu", payload, { token, pageTitle: OP_PAGE, useTitle: "编辑" });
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
//# sourceMappingURL=permission.js.map