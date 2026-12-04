import { config, readProjects, } from "../config.js";
import { getCachedToken, LoginError, setCachedToken, setTokenProvider, tornaGet, tornaLoginPost, refreshConfig, } from "./http.js";
export function listProjects() {
    return readProjects();
}
export function findProject(system, projectId) {
    const projects = readProjects();
    if (projectId) {
        const byId = projects.find((item) => item.projectId === projectId);
        if (byId) {
            return byId;
        }
        return { system: "custom", name: `projectId=${projectId}`, projectId, docUrl: "" };
    }
    const meta = projects.find((item) => item.system === system);
    if (!meta) {
        const known = projects.map((item) => `${item.system}=${item.name}`).join("、");
        throw new Error(`未知 system「${system ?? ""}」，可选：${known}；或直接传 projectId。`);
    }
    return meta;
}
let loggedInAccount = "";
export async function isLoggedIn() {
    if (getCachedToken()) {
        return true;
    }
    try {
        await ensureToken();
        return true;
    }
    catch {
        return false;
    }
}
async function ensureToken() {
    const cached = getCachedToken();
    if (cached) {
        return cached;
    }
    const cfg = refreshConfig();
    // 1) 浏览器复制的 X-Token 优先
    if (cfg.token) {
        setCachedToken(cfg.token);
        return cfg.token;
    }
    // 2) 账号密码登录（POST /system/login，密码明文，仅注册场景 md5）
    if (!cfg.account || !cfg.password) {
        throw new LoginError("Torna 未配置凭证：请在 C:\\Users\\chenzhibin\\.cursor\\plugins\\local\\t-zentao-workflow\\mcp\\e-torna\\.env 配置 TORNA_ACCOUNT / TORNA_PASSWORD（或浏览器复制 X-Token 写入 TORNA_TOKEN）。");
    }
    const data = await tornaLoginPost({
        username: cfg.account,
        password: cfg.password,
    });
    if (data?.mfaEnable === true || data?.mfaEnable === "true") {
        throw new LoginError("该账号开启了 MFA，自动登录不可用；请在浏览器登录后复制 X-Token 写入 TORNA_TOKEN。");
    }
    if (!data?.token) {
        throw new LoginError("登录成功但未返回 token，请检查 Torna 服务版本。");
    }
    loggedInAccount = cfg.account;
    setCachedToken(data.token);
    return data.token;
}
// 注册 token provider（http.ts 在请求前调用）
setTokenProvider(() => ensureToken());
export function logoutLocal() {
    setCachedToken("");
    loggedInAccount = "";
}
export function currentAccount() {
    return getCachedToken() ? (config.account || "TOKEN") : "";
}
export async function listModules(projectId) {
    return tornaGet("/module/list", { projectId });
}
export async function listModuleDocs(moduleId) {
    return tornaGet("/doc/list", { moduleId });
}
export async function getDocDetail(docId) {
    const detail = await tornaGet("/doc/detail", { id: docId });
    if (!detail) {
        throw new Error(`未找到文档 docId=${docId}`);
    }
    return detail;
}
export async function getModuleByDocId(docId) {
    try {
        return await tornaGet("/module/infoByDocId", { docId });
    }
    catch {
        return null;
    }
}
/** 由模块文档列表构建 folderId → 文件夹名（含父链路径） */
export function buildFolderPaths(docs) {
    const byId = new Map();
    for (const doc of docs) {
        byId.set(String(doc.id), doc);
    }
    const cache = new Map();
    const resolve = (id) => {
        if (cache.has(id)) {
            return cache.get(id);
        }
        const doc = byId.get(id);
        if (!doc || doc.isFolder !== 1) {
            cache.set(id, "");
            return "";
        }
        const parentPath = doc.parentId ? resolve(String(doc.parentId)) : "";
        const path = parentPath ? `${parentPath} / ${doc.name}` : (doc.name ?? "");
        cache.set(id, path);
        return path;
    };
    for (const id of byId.keys()) {
        resolve(id);
    }
    return cache;
}
function mapParam(node, parentPath) {
    const name = node.name ?? "";
    const path = parentPath ? `${parentPath}.${name}` : name;
    return {
        path,
        name,
        type: node.type ?? "",
        required: node.required === 1 || node.required === "1" ? "是" : node.required === 0 || node.required === "0" ? "否" : "",
        maxLength: node.maxLength ?? "",
        example: node.example ?? "",
        description: node.description ?? "",
        children: (node.children ?? []).map((child) => mapParam(child, path)),
    };
}
function mapParams(list) {
    return (list ?? []).map((node) => mapParam(node, ""));
}
export async function mapDetail(docId) {
    const [detail, module] = await Promise.all([
        getDocDetail(docId),
        getModuleByDocId(docId),
    ]);
    let folder = "";
    if (detail.moduleId) {
        try {
            const docs = await listModuleDocs(String(detail.moduleId));
            const folders = buildFolderPaths(docs);
            folder = folders.get(String(detail.parentId)) ?? "";
        }
        catch {
            folder = "";
        }
    }
    return {
        docId,
        module: module?.name ?? "",
        folder,
        name: detail.name ?? "",
        method: (detail.httpMethod ?? "").toUpperCase(),
        url: detail.url ?? "",
        contentType: detail.contentType,
        author: detail.author,
        description: detail.description,
        headerParams: mapParams(detail.headerParams),
        pathParams: mapParams(detail.pathParams),
        queryParams: mapParams(detail.queryParams),
        requestParams: mapParams(detail.requestParams),
        responseParams: mapParams(detail.responseParams),
        errorCodeParams: mapParams(detail.errorCodeParams),
        requestExample: detail.requestExample ?? null,
        responseExample: detail.responseExample ?? null,
    };
}
export async function searchApis(input) {
    const project = findProject(input.system, input.projectId);
    const query = (input.query ?? "").trim().toLowerCase();
    if (!query) {
        throw new Error("query 不能为空：支持接口名称、路径或 docId。");
    }
    const moduleName = (input.moduleName ?? "").trim().toLowerCase();
    const method = (input.method ?? "").trim().toUpperCase();
    const modules = await listModules(project.projectId);
    const matchedModules = moduleName
        ? modules.filter((m) => (m.name ?? "").toLowerCase().includes(moduleName))
        : modules;
    if (moduleName && matchedModules.length === 0) {
        return {
            system: project.system,
            name: project.name,
            projectId: project.projectId,
            docUrl: project.docUrl,
            matched: 0,
            items: [],
            hint: `未找到模块名包含「${input.moduleName}」的应用模块；可用 torna_list_modules 查看模块列表。`,
        };
    }
    const items = [];
    for (const module of matchedModules) {
        let docs;
        try {
            docs = await listModuleDocs(String(module.id));
        }
        catch {
            continue;
        }
        const folders = buildFolderPaths(docs);
        for (const doc of docs) {
            if (doc.isFolder === 1) {
                continue;
            }
            const name = (doc.name ?? "").toLowerCase();
            const url = (doc.url ?? "").toLowerCase();
            if (!name.includes(query) && !url.includes(query) && String(doc.id).toLowerCase() !== query) {
                continue;
            }
            if (method && (doc.httpMethod ?? "").toUpperCase() !== method) {
                continue;
            }
            items.push({
                docId: String(doc.id),
                module: module.name ?? "",
                folder: folders.get(String(doc.parentId)) ?? "",
                name: doc.name ?? "",
                method: (doc.httpMethod ?? "").toUpperCase(),
                url: doc.url ?? "",
            });
        }
    }
    if (items.length === 1) {
        const detail = await mapDetail(items[0].docId);
        return {
            system: project.system,
            name: project.name,
            projectId: project.projectId,
            docUrl: project.docUrl,
            matched: 1,
            items,
            detail,
            hint: "唯一命中，已附带详情。",
        };
    }
    const hint = items.length === 0
        ? "未命中接口；请确认系统/模块是否正确，或换关键词（名称、路径片段）。"
        : `命中 ${items.length} 个接口：请向用户展示候选表（应用模块、业务目录、接口名称、方法、路径、文档 ID），由用户确认后再取详情；不得自行选择。`;
    return {
        system: project.system,
        name: project.name,
        projectId: project.projectId,
        docUrl: project.docUrl,
        matched: items.length,
        items: items.slice(0, 50),
        hint,
    };
}
//# sourceMappingURL=torna.js.map