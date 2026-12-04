import { z } from "zod";
import { getAuthStatus, login, sendLoginVerificationCode } from "../api/auth.js";
import { addRemoteLexicon, getRemoteLexiconById, listAllRemoteLexicon, listAppTypes, listRemoteLexicon, removeRemoteLexicon, updateRemoteLexicon, } from "../api/lexicon.js";
import { diffLexicon } from "../lexicon/diff.js";
import { analyzeSimilar } from "../lexicon/similar.js";
import { LEXICON_TYPES } from "../api/types.js";
import { config, DEFAULT_VERIFICATION_CODE } from "../config.js";
import { LEXICON_SYSTEMS, PC_TYPE, requireInsertSystem, requireSystem } from "../lexicon/systems.js";
const insertSystemSchema = z
    .enum(["showroom", "trade", "new_trade"])
    .describe("必须先询问用户后传入：showroom=展厅(14)，trade=贸易(16)，new_trade=新外贸(17，可用 .env 配置)。");
const optionalSystemSchema = insertSystemSchema.optional();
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
function resolveQueryRoleId(system, roleId) {
    if (system) {
        return requireSystem(system).roleId;
    }
    if (typeof roleId === "number") {
        return roleId;
    }
    return config.defaultRoleId;
}
const writeFields = {
    pageTitle: z.string().describe("操作页面，对应后台「操作页面」"),
    useTitle: z.string().describe("操作功能，如查询、新增、编辑、删除"),
    routineTitle: z.string().optional().describe("常规标题"),
    regexTitle: z.string().optional().describe("正式匹配"),
    regexTitle1: z.string().optional().describe("正式匹配1"),
    isSplit: z.boolean().optional().describe("是否逗号分隔，默认 false"),
    isRepeat: z.boolean().optional().describe("是否重复匹配，默认 false"),
    isMany: z.boolean().optional().describe("是否多值，默认 false"),
    isKeyWord: z.boolean().optional().describe("是否关键词搜索，默认 false"),
};
export function registerLexiconTools(server) {
    server.registerTool("lexicon_send_login_sms", {
        title: "Send Login SMS",
        description: "向手机号发送真实短信验证码。日常 MCP 自动登录用固定验证码 123456 即可，一般不必调用本工具。",
        inputSchema: {
            mobile: z.string().optional().describe("可选，默认使用 .env 的 ACTION_LOG_ACCOUNT"),
        },
    }, async ({ mobile }) => {
        try {
            await sendLoginVerificationCode(mobile);
            return toolJson({ sent: true, mobile: mobile ?? config.account });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_login", {
        title: "Login Action Log Admin",
        description: "验证码登录展厅后台。未传 verificationCode 时使用默认 123456（与 .env 的 ACTION_LOG_VERIFICATION_CODE 一致）。配置 ACTION_LOG_ACCOUNT 后，其它词库工具会自动登录。",
        inputSchema: {
            verificationCode: z
                .string()
                .optional()
                .describe(`验证码，默认 ${DEFAULT_VERIFICATION_CODE}`),
        },
    }, async ({ verificationCode }) => {
        try {
            const state = await login({
                force: true,
                loginType: "VerificationCode",
                verificationCode: verificationCode ?? DEFAULT_VERIFICATION_CODE,
            });
            return toolJson({
                loggedIn: true,
                mobile: state.mobile,
                name: state.name,
                userId: state.userId,
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_auth_status", {
        title: "Action Log Auth Status",
        description: "查看当前登录状态，不返回 token 或密码",
        inputSchema: {},
    }, async () => toolJson(getAuthStatus()));
    server.registerTool("lexicon_list_systems", {
        title: "List Lexicon Systems",
        description: "列出可插入的系统：展厅 / 贸易 / 新外贸。插入固定 PC 端，不考虑其他端。",
        inputSchema: {},
    }, async () => toolJson({
        systems: LEXICON_SYSTEMS,
        type: { id: PC_TYPE, name: "PC端" },
        types: LEXICON_TYPES,
        insertRule: "插入前必须先询问用户选择展厅或贸易；默认且仅插入 PC 端。",
        apiBaseUrl: config.actionLogApiBaseUrl,
    }));
    server.registerTool("lexicon_list_apps", {
        title: "List App Types",
        description: "查询后台应用管理列表。插入允许 showroom / trade / new_trade。",
        inputSchema: {
            keyWord: z.string().optional().describe("应用名称关键词"),
        },
    }, async ({ keyWord }) => {
        try {
            return toolJson({ apps: await listAppTypes(keyWord) });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_list", {
        title: "List Remote Lexicon",
        description: "分页查询后台操作日志词库。只查 PC 端。",
        inputSchema: {
            system: optionalSystemSchema,
            roleId: z.number().optional().describe("应用/角色 Id，查询可用；插入必须用 system"),
            keyWord: z.string().optional().describe("关键词，对应后台搜索框"),
            skipCount: z.number().optional().describe("页码，从 1 开始，默认 1"),
            maxResultCount: z.number().optional().describe("每页条数，默认 100"),
        },
    }, async ({ system, roleId, keyWord, skipCount, maxResultCount }) => {
        try {
            const resolvedRoleId = resolveQueryRoleId(system, roleId);
            const page = await listRemoteLexicon({
                roleId: resolvedRoleId,
                type: PC_TYPE,
                keyWord,
                skipCount,
                maxResultCount,
            });
            return toolJson({ roleId: resolvedRoleId, type: PC_TYPE, ...page });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_search", {
        title: "Search Remote Lexicon",
        description: "按关键词检索后台操作日志词库。只查 PC 端。",
        inputSchema: {
            keyword: z.string().describe("检索关键词，如页面标题、操作名"),
            system: optionalSystemSchema,
            roleId: z.number().optional().describe("应用/角色 Id"),
        },
    }, async ({ keyword, system, roleId }) => {
        try {
            const resolvedRoleId = resolveQueryRoleId(system, roleId);
            const page = await listRemoteLexicon({
                roleId: resolvedRoleId,
                type: PC_TYPE,
                keyWord: keyword,
                skipCount: 1,
                maxResultCount: 100,
            });
            return toolJson({ keyword, roleId: resolvedRoleId, type: PC_TYPE, ...page });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_list_all", {
        title: "List All Remote Lexicon",
        description: "拉取指定系统全部 PC 端词库。插入分析请优先用 lexicon_analyze，避免把全量数据塞进对话。",
        inputSchema: {
            system: insertSystemSchema,
        },
    }, async ({ system }) => {
        try {
            const { roleId } = requireInsertSystem(system);
            const page = await listAllRemoteLexicon(roleId);
            return toolJson({
                system,
                roleId,
                type: PC_TYPE,
                totalCount: page.totalCount,
                fetched: page.items.length,
                items: page.items.map((item) => ({
                    id: item.id,
                    pageTitle: item.pageTitle,
                    useTitle: item.useTitle,
                    routineTitle: item.routineTitle,
                    regexTitle: item.regexTitle,
                    regexTitle1: item.regexTitle1,
                    isSplit: item.isSplit,
                    isRepeat: item.isRepeat,
                    isMany: item.isMany,
                    isKeyWord: item.isKeyWord,
                })),
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_analyze", {
        title: "Analyze Similar Lexicon",
        description: "插入前必调：拉取该系统全部 PC 词库，分析与本次 pageTitle/useTitle 相似的词条。有相似则列出参考草稿，必须再询问用户：参考相似插入，或不参考由用户自行提供。",
        inputSchema: {
            system: insertSystemSchema,
            pageTitle: z.string().optional().describe("本次要插入的操作页面"),
            useTitle: z.string().optional().describe("本次要插入的操作功能"),
            items: z
                .array(z.object({
                pageTitle: z.string(),
                useTitle: z.string(),
            }))
                .optional()
                .describe("批量插入时传入多条，逐条分析相似词库"),
        },
    }, async ({ system, pageTitle, useTitle, items }) => {
        try {
            const drafts = items && items.length > 0
                ? items.map((item) => ({
                    pageTitle: item.pageTitle.trim(),
                    useTitle: item.useTitle.trim(),
                }))
                : pageTitle && useTitle
                    ? [{ pageTitle: pageTitle.trim(), useTitle: useTitle.trim() }]
                    : [];
            if (drafts.length === 0) {
                return toolError("请提供 pageTitle + useTitle，或 items 列表，才能分析相似词库");
            }
            const { roleId, name } = requireInsertSystem(system);
            const all = await listAllRemoteLexicon(roleId);
            const analyses = drafts.map((draft) => {
                const result = analyzeSimilar(draft, all.items);
                return {
                    draft,
                    exactDuplicates: result.exactDuplicates,
                    similar: result.similar,
                    ask: result.similar.length > 0
                        ? "发现相似词条。请询问用户：参考其中一条插入，或不参考、由用户自行提供字段。"
                        : "未发现可参考的相似词条。请询问用户自行提供插入内容。",
                };
            });
            return toolJson({
                system,
                systemName: name,
                roleId,
                type: PC_TYPE,
                totalCount: all.totalCount,
                fetched: all.items.length,
                mustAsk: true,
                askOptions: [
                    { id: "reference", label: "参考相似词条插入" },
                    { id: "custom", label: "不参考，按我提供的内容插入" },
                ],
                analyses,
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_add", {
        title: "Add Remote Lexicon",
        description: "新增 PC 端词条。调用前必须：1) 已确认展厅或贸易；2) 已调用 lexicon_analyze 拉全量并分析相似；3) 已询问用户参考相似插入或不参考自行提供。未完成这三步不得插入。",
        inputSchema: {
            system: insertSystemSchema,
            ...writeFields,
        },
    }, async (input) => {
        try {
            const { roleId } = requireInsertSystem(input.system);
            const data = await addRemoteLexicon({
                roleId,
                pageTitle: input.pageTitle.trim(),
                useTitle: input.useTitle.trim(),
                routineTitle: input.routineTitle,
                regexTitle: input.regexTitle,
                regexTitle1: input.regexTitle1,
                isSplit: input.isSplit,
                isRepeat: input.isRepeat,
                isMany: input.isMany,
                isKeyWord: input.isKeyWord,
                type: PC_TYPE,
            });
            return toolJson({
                ok: true,
                system: input.system,
                roleId,
                pageTitle: input.pageTitle.trim(),
                useTitle: input.useTitle.trim(),
                type: PC_TYPE,
                data,
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_add_batch", {
        title: "Add Remote Lexicon Batch",
        description: "批量新增 PC 端词条。调用前必须：1) 已确认展厅或贸易；2) 已调用 lexicon_analyze；3) 已询问用户参考相似插入或不参考自行提供。",
        inputSchema: {
            system: insertSystemSchema,
            items: z
                .array(z.object({
                pageTitle: z.string().describe("操作页面"),
                useTitle: z.string().describe("操作功能"),
                routineTitle: z.string().optional(),
                regexTitle: z.string().optional(),
                regexTitle1: z.string().optional(),
                isSplit: z.boolean().optional(),
                isRepeat: z.boolean().optional(),
                isMany: z.boolean().optional(),
                isKeyWord: z.boolean().optional(),
            }))
                .min(1)
                .describe("待新增词条列表"),
        },
    }, async ({ system, items }) => {
        try {
            const { roleId } = requireInsertSystem(system);
            const results = [];
            let success = 0;
            let failed = 0;
            for (const item of items) {
                try {
                    const data = await addRemoteLexicon({
                        roleId,
                        pageTitle: item.pageTitle.trim(),
                        useTitle: item.useTitle.trim(),
                        routineTitle: item.routineTitle,
                        regexTitle: item.regexTitle,
                        regexTitle1: item.regexTitle1,
                        isSplit: item.isSplit,
                        isRepeat: item.isRepeat,
                        isMany: item.isMany,
                        isKeyWord: item.isKeyWord,
                        type: PC_TYPE,
                    });
                    success += 1;
                    results.push({
                        ok: true,
                        pageTitle: item.pageTitle.trim(),
                        useTitle: item.useTitle.trim(),
                        data,
                    });
                }
                catch (error) {
                    failed += 1;
                    results.push({
                        ok: false,
                        pageTitle: item.pageTitle.trim(),
                        useTitle: item.useTitle.trim(),
                        error: error instanceof Error ? error.message : String(error),
                    });
                }
                await new Promise((resolve) => setTimeout(resolve, 100));
            }
            return toolJson({
                system,
                roleId,
                type: PC_TYPE,
                total: items.length,
                success,
                failed,
                results,
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_prepare_update", {
        title: "Prepare Lexicon Update",
        description: "编辑前必调：拉取当前词条，列出为什么要编辑以及每个字段的具体变更。然后必须询问用户确认，未确认不得调用 lexicon_update。",
        inputSchema: {
            system: insertSystemSchema,
            id: z.number().describe("后台词条 id"),
            reason: z.string().describe("为什么要编辑，需用中文写明原因"),
            pageTitle: z.string().optional().describe("拟改为的操作页面"),
            useTitle: z.string().optional().describe("拟改为的操作功能"),
            routineTitle: z.string().optional(),
            regexTitle: z.string().optional(),
            regexTitle1: z.string().optional(),
            isSplit: z.boolean().optional(),
            isRepeat: z.boolean().optional(),
            isMany: z.boolean().optional(),
            isKeyWord: z.boolean().optional(),
        },
    }, async (input) => {
        try {
            const { roleId, name } = requireInsertSystem(input.system);
            const current = await getRemoteLexiconById(roleId, input.id);
            const diff = diffLexicon(current, input);
            return toolJson({
                system: input.system,
                systemName: name,
                roleId,
                type: PC_TYPE,
                id: input.id,
                reason: input.reason.trim(),
                why: diff.why,
                hasChanges: diff.changes.length > 0,
                changes: diff.changes,
                current,
                next: diff.next,
                mustAsk: true,
                ask: "请向用户列出编辑原因和具体字段变更，并询问是否确认编辑。",
                askOptions: [
                    { id: "confirm", label: "确认编辑" },
                    { id: "cancel", label: "取消编辑" },
                ],
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_update", {
        title: "Update Remote Lexicon",
        description: "编辑 PC 端词条。调用前必须：1) 已确认展厅或贸易；2) 已调用 lexicon_prepare_update 列出原因和具体变更；3) 用户已确认编辑。confirmed 必须为 true。",
        inputSchema: {
            id: z.number().describe("后台词条 id"),
            system: insertSystemSchema,
            reason: z.string().describe("为什么要编辑，需与询问用户时一致"),
            confirmed: z.boolean().describe("用户确认编辑后才可传 true"),
            ...writeFields,
        },
    }, async (input) => {
        try {
            if (input.confirmed !== true) {
                return toolError("编辑前必须先列出原因和具体变更，并询问用户确认。confirmed 不能为 false。");
            }
            if (!input.reason.trim()) {
                return toolError("编辑必须提供 reason：为什么要编辑");
            }
            const { roleId } = requireInsertSystem(input.system);
            const current = await getRemoteLexiconById(roleId, input.id);
            const diff = diffLexicon(current, input);
            if (diff.changes.length === 0) {
                return toolError("没有字段变化，无需编辑");
            }
            const data = await updateRemoteLexicon({
                id: input.id,
                roleId,
                pageTitle: input.pageTitle.trim(),
                useTitle: input.useTitle.trim(),
                routineTitle: input.routineTitle,
                regexTitle: input.regexTitle,
                regexTitle1: input.regexTitle1,
                isSplit: input.isSplit,
                isRepeat: input.isRepeat,
                isMany: input.isMany,
                isKeyWord: input.isKeyWord,
                type: PC_TYPE,
            });
            return toolJson({
                ok: true,
                id: input.id,
                system: input.system,
                roleId,
                type: PC_TYPE,
                reason: input.reason.trim(),
                changes: diff.changes,
                data,
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_prepare_remove", {
        title: "Prepare Lexicon Remove",
        description: "删除前必调：拉取将删除词条的完整信息。然后必须询问用户确认，未确认不得调用 lexicon_remove。",
        inputSchema: {
            system: insertSystemSchema,
            id: z.number().describe("后台词条 id"),
            reason: z.string().describe("为什么要删除，需用中文写明原因"),
        },
    }, async ({ system, id, reason }) => {
        try {
            const { roleId, name } = requireInsertSystem(system);
            const current = await getRemoteLexiconById(roleId, id);
            return toolJson({
                system,
                systemName: name,
                roleId,
                type: PC_TYPE,
                id,
                reason: reason.trim(),
                current,
                mustAsk: true,
                ask: "请向用户列出将删除的词条具体信息，并询问是否确认删除。",
                askOptions: [
                    { id: "confirm", label: "确认删除" },
                    { id: "cancel", label: "取消删除" },
                ],
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("lexicon_remove", {
        title: "Remove Remote Lexicon",
        description: "删除后台词条。调用前必须：1) 已确认展厅或贸易；2) 已调用 lexicon_prepare_remove 列出将删除的具体信息；3) 用户已确认删除。confirmed 必须为 true。",
        inputSchema: {
            system: insertSystemSchema,
            id: z.number().describe("后台词条 id"),
            reason: z.string().describe("为什么要删除，需与询问用户时一致"),
            confirmed: z.boolean().describe("用户确认删除后才可传 true"),
        },
    }, async ({ system, id, reason, confirmed }) => {
        try {
            if (confirmed !== true) {
                return toolError("删除前必须先列出将删除的具体信息，并询问用户确认。confirmed 不能为 false。");
            }
            if (!reason.trim()) {
                return toolError("删除必须提供 reason：为什么要删除");
            }
            const { roleId } = requireInsertSystem(system);
            const current = await getRemoteLexiconById(roleId, id);
            const data = await removeRemoteLexicon(id);
            return toolJson({
                ok: true,
                system,
                roleId,
                id,
                reason: reason.trim(),
                removed: current,
                data,
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
}
//# sourceMappingURL=lexicon.js.map