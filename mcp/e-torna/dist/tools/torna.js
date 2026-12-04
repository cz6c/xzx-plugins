import { z } from "zod";
import { currentAccount, isLoggedIn, listModules, listProjects, logoutLocal, mapDetail, searchApis, } from "../api/torna.js";
const systemSchema = z
    .enum(["trade", "trade_v2", "exhibition", "xzbear_mall", "xzbear_platform"])
    .describe("目标系统：trade=贸易系统(RqXBwzEl)，trade_v2=贸易系统V2.0(jP81wzqA)，exhibition=展厅系统(kpX9MXr1)，xzbear_mall=小竹熊平台-商城系统(57zLZ8Qw)，xzbear_platform=小竹熊平台-平台系统(m32QA20r)。无法唯一确定时必须先 AskQuestion。");
function toolJson(data, isError = false) {
    return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        isError,
    };
}
function toolError(message) {
    return toolJson({ error: message }, true);
}
export function registerTornaTools(server) {
    server.registerTool("torna_status", {
        title: "Torna Status",
        description: "查看 Torna 登录状态、服务地址与已配置的系统→projectId 映射。",
        inputSchema: {},
    }, async () => {
        try {
            const loggedIn = await isLoggedIn();
            return toolJson({
                loggedIn,
                account: currentAccount(),
                baseUrl: process.env.TORNA_BASE_URL ?? "http://docs.internal.tsb.com",
                projects: listProjects(),
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("torna_list_modules", {
        title: "Torna List Modules",
        description: "列出指定系统（projectId）下的应用模块（module），用于 torna_search_api 的 moduleName 参数。",
        inputSchema: {
            system: systemSchema,
            projectId: z.string().optional().describe("直接指定 Torna 项目 hash id（优先于 system）"),
        },
    }, async ({ system, projectId }) => {
        try {
            const projects = listProjects();
            const meta = projectId
                ? projects.find((item) => item.projectId === projectId) ?? { system: "custom", name: `projectId=${projectId}`, projectId, docUrl: "" }
                : projects.find((item) => item.system === system);
            if (!meta) {
                throw new Error(`未知 system「${system}」`);
            }
            const modules = await listModules(meta.projectId);
            return toolJson({
                system: meta.system,
                name: meta.name,
                projectId: meta.projectId,
                modules: modules.map((m) => ({ id: m.id, name: m.name })),
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("torna_search_api", {
        title: "Torna Search API",
        description: "按接口名称/路径（或 docId）在指定 Torna 项目内检索接口。唯一命中返回详情；多命中返回候选表，必须让用户确认业务目录或路径，不得自行选择。只读工具。",
        inputSchema: {
            system: systemSchema,
            query: z.string().describe("检索词：接口名称、路径片段或 docId；必填"),
            moduleName: z.string().optional().describe("应用模块名（模糊匹配），已知时传入可加速"),
            method: z.enum(["GET", "POST", "PUT", "DELETE", "get", "post", "put", "delete"]).optional().describe("HTTP 方法过滤"),
            projectId: z.string().optional().describe("直接指定 Torna 项目 hash id（优先于 system）"),
        },
    }, async ({ system, query, moduleName, method, projectId }) => {
        try {
            const result = await searchApis({
                system,
                query,
                moduleName,
                method: method ? method.toUpperCase() : undefined,
                projectId,
            });
            return toolJson(result);
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("torna_get_api_detail", {
        title: "Torna Get API Detail",
        description: "按真实 docId 拉取接口文档详情：基本信息、Header/Path/Query/Body 请求参数、响应参数、错误码、请求/响应示例。字段原样来自文档。只读工具。",
        inputSchema: {
            docId: z.string().describe("Torna 文档 hash id（来自 torna_search_api 候选表或文档 URL）"),
        },
    }, async ({ docId }) => {
        try {
            const detail = await mapDetail(String(docId));
            return toolJson(detail);
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("torna_logout", {
        title: "Torna Logout",
        description: "清除本地缓存的 Torna 登录 token（下次调用重新登录）。",
        inputSchema: {},
    }, async () => {
        logoutLocal();
        return toolJson({ loggedOut: true });
    });
}
//# sourceMappingURL=torna.js.map