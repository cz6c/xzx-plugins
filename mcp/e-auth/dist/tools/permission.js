import { z } from "zod";
import { addAppMenu, addAppPermission, listApplicationCatalog, listApplicationTypes, listMenuModules, prepareAddMenu, prepareAddPermission, prepareUpdateMenu, updateAppMenuFields, } from "../api/permission.js";
import { prepareApiCodeSync, scanMenuApiCodes, syncMenuApiCodes, } from "../api/apicodeSync.js";
import { HALL_APPLICATIONS } from "../applications/systems.js";
const applicationSchema = z
    .enum(["exhibition", "domestic_sale", "export_sales", "new_export_sales"])
    .describe("必须先 AskQuestion 用户：exhibition=展厅，domestic_sale=内销，export_sales=外贸，new_export_sales=新外贸");
const clientTypeSchema = z
    .enum(["pc", "scanner", "app", "meeting_app"])
    .describe("必须先 AskQuestion 用户：pc / scanner / app / meeting_app");
function toolError(message) {
    return {
        content: [{ type: "text", text: message }],
        isError: true,
    };
}
function toolJson(data, isError = false) {
    return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        isError,
    };
}
export function registerPermissionTools(server) {
    server.registerTool("app_permission_catalog", {
        title: "Hall Application Permission Catalog",
        description: "列出应用管理四个模块与四个端（PC/扫码枪/APP/洽谈室）的枚举，对应 Tsb.HallErpAdmin.PC 应用权限设置页。写操作前 Agent 仍须逐步 AskQuestion。",
        inputSchema: {},
    }, async () => toolJson(listApplicationCatalog()));
    server.registerTool("app_permission_list_applications", {
        title: "List Hall Applications",
        description: "拉取后台应用管理列表（GetAppTypeList），解析菜单管理用的 roleId（实为应用 id）。",
        inputSchema: {},
    }, async () => {
        try {
            const rows = await listApplicationTypes();
            const knownCodes = new Set(HALL_APPLICATIONS.map((item) => item.code));
            return toolJson({
                items: rows,
                knownApplications: HALL_APPLICATIONS,
                unmatched: rows.filter((row) => row.code && !knownCodes.has(row.code)),
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("app_permission_list_menus", {
        title: "List Menus For Application",
        description: "查询指定应用、指定端的菜单树（AppTypeByID）。用于选定 moduleId；仅 parentId≠0 的菜单可添加功能。",
        inputSchema: {
            application: applicationSchema,
            clientType: clientTypeSchema,
            keyWord: z.string().optional().describe("菜单关键词，同后台搜索"),
        },
    }, async ({ application, clientType, keyWord }) => {
        try {
            const tree = await listMenuModules({ application, clientType, keyWord });
            const flat = tree.flatMap(function flatten(row) {
                const menuLabel = row.menu ?? row.name;
                const current = {
                    id: row.id,
                    menu: menuLabel,
                    parentId: row.parentId,
                    canAddPermission: row.parentId !== 0,
                    permissions: (row.pList ?? []).map((p) => ({
                        id: p.id,
                        name: p.name,
                        code: p.code,
                    })),
                };
                const children = (row.children ?? []).flatMap(flatten);
                return [current, ...children];
            });
            return toolJson({
                application,
                clientType,
                tree,
                flatMenus: flat.filter((row) => row.canAddPermission),
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("app_permission_prepare_add", {
        title: "Prepare Add Menu Permission",
        description: "新增功能点前预览：菜单、已有权限、冲突提示。必须先完成 application/clientType/moduleId 的 AskQuestion。",
        inputSchema: {
            application: applicationSchema,
            clientType: clientTypeSchema,
            moduleId: z.union([z.string(), z.number()]).describe("菜单 id，来自 app_permission_list_menus"),
            name: z.string().describe("功能名称（权限名称）"),
            code: z.string().describe("调用参数（权限码，前端 hasAuth/v-auth 使用）"),
        },
    }, async (input) => {
        try {
            return toolJson(await prepareAddPermission(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("app_permission_add", {
        title: "Add Menu Permission",
        description: "调用 AddAppPermission 新增功能点。必须先 prepare、向用户展示 name/code/菜单/端/应用并 confirmed=true。用户说不要问也不能跳过 confirmed。",
        inputSchema: {
            application: applicationSchema,
            clientType: clientTypeSchema,
            moduleId: z.union([z.string(), z.number()]),
            name: z.string(),
            code: z.string(),
            isEnabled: z.boolean().optional().describe("默认 true"),
            confirmed: z
                .boolean()
                .describe("用户已在 AskQuestion 中确认新增，否则不得调用"),
        },
    }, async (input) => {
        try {
            return toolJson(await addAppPermission(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    const menuAddBaseSchema = {
        application: applicationSchema,
        clientType: clientTypeSchema,
        parentId: z
            .union([z.string(), z.number()])
            .describe("父菜单 id；0=顶级菜单。来自 app_permission_list_menus"),
        menu: z.string().describe("菜单名，后台表单字段 menu，侧栏显示这个值"),
        name: z
            .string()
            .describe("组件名，后台表单字段 name，对应前端 defineOptions.name"),
        component: z
            .string()
            .optional()
            .describe("组件路径，后台表单字段 component，例如 tsWarehouseShipment/tsSchedulingPlan/index"),
        orderSort: z.number().optional().describe("排序，默认 0"),
        isCache: z.boolean().optional().describe("是否缓存，默认 true"),
        isIcon: z.boolean().optional().describe("是否图标，默认 false"),
        iconName: z.string().optional().describe("图标名，默认空"),
        isEnabled: z.boolean().optional().describe("是否启用，默认 false（与后台新建一致）"),
    };
    server.registerTool("app_menu_prepare_add", {
        title: "Prepare Add App Menu",
        description: "新建菜单前预览（AddAppModule）：父级、同级冲突、拟提交字段。必须先 AskQuestion 选定 application/clientType/parentId/menu（菜单名）/name（组件名）/component（组件路径）。",
        inputSchema: menuAddBaseSchema,
    }, async (input) => {
        try {
            return toolJson(await prepareAddMenu(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("app_menu_add", {
        title: "Add App Menu",
        description: "调用 AddAppModule 新建菜单。必须先 app_menu_prepare_add、向用户展示载荷并 confirmed=true。用户说不要问也不能跳过 confirmed。",
        inputSchema: {
            ...menuAddBaseSchema,
            confirmed: z
                .boolean()
                .describe("用户已在 AskQuestion 中确认新建菜单，否则不得调用"),
        },
    }, async (input) => {
        try {
            return toolJson(await addAppMenu(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    const apiCodeBaseSchema = {
        application: applicationSchema,
        clientType: clientTypeSchema,
        moduleId: z.union([z.string(), z.number()]).describe("菜单 id，来自 app_permission_list_menus"),
        frontendRoot: z
            .string()
            .optional()
            .describe("前端仓库根目录，默认 E:/TSB/NewTradeErpPC（新外贸 PC）"),
        includeSharedComponents: z
            .boolean()
            .optional()
            .describe("是否扫描页面引用的共享业务组件 src/components/Ts*（默认 true）"),
    };
    const apiCodeMergeSchema = {
        ...apiCodeBaseSchema,
        includeSharedCodes: z
            .boolean()
            .optional()
            .describe("是否把共享组件扫描到的权限码也并入（默认 false；共享码可能被多页面共用，需人工确认）"),
        extraCodes: z
            .array(z.string())
            .optional()
            .describe("额外并入的 8 位权限码（文档/后端约定但前端未标码时手工补充）"),
        ignoreCodes: z
            .array(z.string())
            .optional()
            .describe("从合并结果中剔除的 8 位权限码"),
    };
    server.registerTool("app_api_code_scan", {
        title: "Scan Menu API Codes",
        description: "按后台菜单（组件名=前端 defineOptions.name）定位页面目录，扫描页面及共享组件用到的 API 函数，提取 JSDoc 中的 8 位权限码与 Torna 文档号。只读，返回 items/pageCodes/sharedCodes/missingCode 与菜单现有 apiCodeJoins。写操作前 Agent 仍须 AskQuestion 选定应用/端/菜单。",
        inputSchema: apiCodeBaseSchema,
    }, async (input) => {
        try {
            return toolJson(await scanMenuApiCodes(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("app_api_code_prepare_sync", {
        title: "Prepare API Code Sync",
        description: "合并权限码（保留后台已有 apiCodeJoins，并入页面扫描码，可加 extraCodes/剔除 ignoreCodes），返回 UptAppMenu 完整载荷与 added/removed diff。只读预览；必须向用户展示 diff 并确认后才能调 app_api_code_sync。",
        inputSchema: apiCodeMergeSchema,
    }, async (input) => {
        try {
            return toolJson(await prepareApiCodeSync(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("app_api_code_sync", {
        title: "Sync API Codes To Menu",
        description: "调用 UptAppMenu 写入合并后的 apiCodeJoins 并回读校验。必须先 app_api_code_prepare_sync、向用户展示 diff 并确认，再传 confirmed=true。用户说不要问也不能跳过 confirmed。",
        inputSchema: {
            ...apiCodeMergeSchema,
            confirmed: z
                .boolean()
                .describe("用户已在 AskQuestion 中确认同步，否则不得调用"),
        },
    }, async (input) => {
        try {
            return toolJson(await syncMenuApiCodes(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    const menuUpdateBaseSchema = {
        application: applicationSchema,
        clientType: clientTypeSchema,
        moduleId: z
            .union([z.string(), z.number()])
            .describe("要修改的菜单 id，来自 app_permission_list_menus"),
        menu: z.string().optional().describe("菜单名，后台表单字段 menu，侧栏显示这个值"),
        name: z
            .string()
            .optional()
            .describe("组件名，后台表单字段 name，对应前端 defineOptions.name"),
        component: z.string().optional().describe("组件路径，例如 tsWarehouseShipment/tsSchedulingPlan/index"),
        parentId: z
            .union([z.string(), z.number()])
            .optional()
            .describe("父菜单 id；0=顶级菜单"),
        orderSort: z.number().optional().describe("排序"),
        isCache: z.boolean().optional().describe("是否缓存"),
        isIcon: z.boolean().optional().describe("是否提示 NEW"),
        icon: z.string().optional().describe("菜单图标"),
        iconName: z.string().optional().describe("图标名"),
        isEnabled: z.boolean().optional().describe("是否激活"),
        isDisplayDataScope: z.boolean().optional().describe("是否显示数据权限"),
    };
    server.registerTool("app_menu_prepare_update", {
        title: "Prepare Update App Menu",
        description: "修改菜单前预览（UptAppMenu）。只改传入字段，其余按当前菜单回显。menu=菜单名，name=组件名，component=组件路径，与后台编辑菜单弹窗一致。不写库。",
        inputSchema: menuUpdateBaseSchema,
    }, async (input) => {
        try {
            return toolJson(await prepareUpdateMenu(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("app_menu_update", {
        title: "Update App Menu",
        description: "调用 UptAppMenu 修改菜单并回读校验。必须先 app_menu_prepare_update、向用户展示变更并 confirmed=true。用户说不要问也不能跳过 confirmed。menu=菜单名，name=组件名，component=组件路径。",
        inputSchema: {
            ...menuUpdateBaseSchema,
            confirmed: z
                .boolean()
                .describe("用户已确认修改菜单，否则不得调用"),
        },
    }, async (input) => {
        try {
            return toolJson(await updateAppMenuFields(input));
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
}
//# sourceMappingURL=permission.js.map