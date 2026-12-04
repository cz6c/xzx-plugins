import { z } from "zod";
import { client } from "./client.js";
import { config } from "./config.js";
import { queryMyTasks, getIndex, statusLabel, priLabel, deadlineHint, cacheInfo } from "./task-index.js";
import { queryMyBugs, bugStatusLabel, severityLabel, resolutionLabel, bugCacheInfo } from "./bug-index.js";
import { listMappings, localPathForProject } from "./project-map.js";
import { htmlToMarkdown, wrapHtmlPage } from "./html-to-md.js";
import { markdownTable, taskTable, keyValueTable, hours, toLocal, truncate } from "./format.js";

const ok = (text) => ({ content: [{ type: "text", text }] });
const fail = (err) => ({
  isError: true,
  content: [{ type: "text", text: `❌ ${err?.message || String(err)}` }],
});

const STATUS_ENUM = ["all", "wait", "doing", "pause", "done", "closed", "cancel"];

async function currentAccount(override) {
  if (override) return override;
  if (config.account) return config.account;
  const me = await client.whoami();
  return me.account;
}

/**
 * Register every tool on the given McpServer instance.
 * @param {import("@modelcontextprotocol/sdk/server/mcp.js").McpServer} server
 */
export function registerTools(server) {
  // ---------------------------------------------------------------- identity
  server.registerTool(
    "zentao_whoami",
    {
      title: "当前账号与站点",
      description: "查询当前 MCP 绑定的禅道账号、真实姓名、角色、站点地址和服务端版本。",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      try {
        const [me, version] = await Promise.all([client.whoami(), client.getServerVersion()]);
        const text = [
          `**${me.realname || me.account}**（${me.account}）`,
          "",
          keyValueTable([
            ["站点", config.baseUrl],
            ["禅道版本", version || "未知"],
            ["角色", me.role?.name || ""],
            ["部门", Number(me.dept) > 0 ? me.dept : "—"],
            ["邮箱", me.email || ""],
            ["读写模式", config.readOnly ? "只读（写工具未注册）" : "可写"],
          ]),
        ].join("\n");
        return ok(text);
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ------------------------------------------------------------- my tasks
  server.registerTool(
    "zentao_my_tasks",
    {
      title: "指派给我的任务",
      description:
        "汇总当前账号在所有执行下的任务，可按状态/执行/关键字/逾期筛选，默认按截止日升序。" +
        "默认按「指派给」筛选；传 finishedBy=true 改为按「由谁完成」筛选（用于查我完成的任务，" +
        "可叠加 finishedWithinDays 限定最近 N 天内完成，默认按完成日倒序）。" +
        "注意：禅道 21.7.8 没有 my/tasks 接口，本工具会遍历全站执行后本地过滤，首次调用约 3-8 秒，之后走缓存。",
      inputSchema: {
        status: z
          .array(z.enum(STATUS_ENUM))
          .optional()
          .describe("状态筛选；省略=未关闭（wait/doing/pause），finishedBy=true 时省略=不限，传 [\"all\"] 表示不限"),
        account: z.string().optional().describe("账号，默认当前登录账号"),
        executionID: z.number().int().positive().optional().describe("只看某个执行"),
        keyword: z.string().optional().describe("任务名/编号关键字"),
        overdueOnly: z.boolean().optional().describe("只看已过截止日且未结束的任务"),
        finishedBy: z
          .boolean()
          .optional()
          .describe("按完成人筛选（我完成的任务），而非按指派人；任务完成后归属会流转，必须用此参数"),
        finishedWithinDays: z
          .number()
          .int()
          .min(0)
          .max(365)
          .optional()
          .describe("配合 finishedBy：只看最近 N 天内完成的任务"),
        refresh: z.boolean().optional().describe("强制刷新缓存"),
        limit: z.number().int().min(1).max(200).optional().describe("最多返回条数，默认 50"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ status, account, executionID, keyword, overdueOnly, finishedBy, finishedWithinDays, refresh, limit }) => {
      try {
        const me = await currentAccount(account);
        const statuses = status?.length ? status : finishedBy ? ["all"] : ["wait", "doing", "pause"];
        const { tasks, index } = await queryMyTasks({
          account: me,
          statuses,
          executionID,
          keyword,
          overdueOnly,
          finishedBy,
          finishedWithinDays,
          refresh,
        });
        const limitN = limit ?? 50;
        const shown = tasks.slice(0, limitN);

        if (!tasks.length) {
          return ok(
            `没有符合条件的任务（账号 ${me}，扫描 ${index.executions.length} 个执行 / ${index.tasks.length} 个任务）。`,
          );
        }

        const byStatus = tasks.reduce((acc, t) => {
          acc[t.statusLabel] = (acc[t.statusLabel] || 0) + 1;
          return acc;
        }, {});
        const summary = Object.entries(byStatus)
          .map(([k, v]) => `${k} ${v}`)
          .join(" / ");

        const header = [
          `共 **${tasks.length}** 个任务（${summary}），扫描 ${index.executions.length} 个执行 / ${index.tasks.length} 个任务 · 缓存 ${cacheInfo().ageSec ?? 0}s 前`,
          "",
        ].join("\n");

        const table = taskTable(shown, { hintFor: (t) => deadlineHint(t.deadline, t.status) });
        const foot =
          tasks.length > shown.length ? `\n\n> 仅显示前 ${shown.length} 条，可用 limit 参数或叠加筛选条件缩小范围。` : "";

        return ok(`${header}${table}${foot}`);
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ------------------------------------------------------------- task detail
  server.registerTool(
    "zentao_task_get",
    {
      title: "任务详情",
      description:
        "按任务编号查询任务完整信息：状态、指派人、日期、工时、所属项目/执行、任务描述。" +
        "父任务不展示自身字段，直接列出子任务清单（实际任务都在子级）。" +
        "描述默认转成 Markdown（表格保留结构、红/绿字段标 🔴/🟢）；format=html 返回禅道原始 HTML（可保存为 .html 在浏览器中查看，与禅道显示一致）；超长默认截断 12000 字符，full=true 不截断。",
      inputSchema: {
        id: z.number().int().positive().describe("任务编号"),
        full: z
          .boolean()
          .optional()
          .describe("完整返回任务描述（不截断）。默认截断到 12000 字符"),
        format: z
          .enum(["markdown", "html"])
          .optional()
          .describe("描述输出格式：markdown（默认，表格+颜色标记）或 html（禅道原始 HTML）"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ id, full, format }) => {
      try {
        const task = await client.getTask(id);
        const children = Array.isArray(task.children) ? task.children : [];

        // 父任务：直接略过自身字段，任务都在下级
        if (children.length) {
          const stat = children.reduce((acc, c) => {
            const k = statusLabel(c.status);
            acc[k] = (acc[k] || 0) + 1;
            return acc;
          }, {});
          const summary = Object.entries(stat)
            .map(([k, v]) => `${k} ${v}`)
            .join(" / ");
          return ok(
            [
              `### #${task.id} ${task.name}（父任务，实际任务在子级）`,
              "",
              `子任务（${children.length}：${summary}）`,
              "",
              markdownTable(
                ["编号", "子任务", "状态", "指派给", "截止日", "剩余(h)"],
                children.map((c) => [
                  c.id,
                  truncate(c.name, 30),
                  statusLabel(c.status),
                  typeof c.assignedTo === "string"
                    ? c.assignedTo === "closed"
                      ? "—"
                      : c.assignedTo
                    : c.assignedTo?.realname || c.assignedTo?.account || "",
                  (c.deadline || "").slice(0, 10) || "—",
                  hours(c.left),
                ]),
              ),
              "",
              "> 用 zentao_task_get 查子任务编号可看各任务的需求描述。",
            ].join("\n"),
          );
        }

        let exec = null;
        let project = null;
        try {
          exec = await client.getExecution(task.execution);
          project = exec ? { id: exec.project, name: "" } : null;
          if (project?.id) {
            const projects = await client.listProjects();
            project.name = projects.find((p) => String(p.id) === String(project.id))?.name || "";
          }
        } catch {
          /* execution may be invisible to this account */
        }

        // HTML → 文本：表格转 Markdown 表格，红/绿颜色转 🔴/🟢 标记
        const rawDesc = String(task.desc || "");
        const desc = format === "html" ? rawDesc : htmlToMarkdown(rawDesc);

        const localPath = project ? localPathForProject(project) : "";
        const descLimit = 12000;
        const descSection = desc
          ? format === "html"
            ? `\n**任务描述（禅道原始 HTML，可整体保存为 .html 文件后用浏览器打开）**\n\n\`\`\`html\n${desc}\n\`\`\``
            : `\n**任务描述**\n\n${full ? desc : truncate(desc, descLimit)}${!full && desc.length > descLimit ? `\n\n> 描述已截断（完整 ${desc.length} 字符），可用 full=true 读取全文；或 format=html 获取原始 HTML。` : ""}`
          : "";
        const text = [
          `### #${task.id} ${task.name}`,
          "",
          keyValueTable([
            ["状态", statusLabel(task.status)],
            ["优先级", priLabel(task.pri)],
            ["指派给", `${task.assignedTo?.realname || ""}（${task.assignedTo?.account || "未指派"}）`],
            ["由谁创建", `${task.openedBy?.realname || ""}（${task.openedBy?.account || ""}）`],
            ["所属项目", project ? `${project.name}（#${project.id}）` : task.project],
            ["本地代码", localPath || ""],
            ["所属执行", exec ? `${exec.name}（#${exec.id}）` : task.execution],
            ["预计开始", task.estStarted || ""],
            ["实际开始", toLocal(task.realStarted)],
            ["截止日期", task.deadline || ""],
            ["实际完成", toLocal(task.finishedDate)],
            ["最初预计", `${hours(task.estimate)} h`],
            ["总计消耗", `${hours(task.consumed)} h`],
            ["预计剩余", `${hours(task.left)} h`],
            ["创建时间", toLocal(task.openedDate)],
            ["任务类型", task.type || ""],
          ]),
          descSection,
        ]
          .filter(Boolean)
          .join("\n");

        return ok(text);
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ---------------------------------------------------------------- projects
  server.registerTool(
    "zentao_executions",
    {
      title: "项目与执行列表",
      description: "列出我可见的项目、执行（迭代/阶段）及其状态和起止日期，用于定位 executionID / projectID。",
      inputSchema: {
        projectID: z.number().int().positive().optional().describe("只看某个项目下的执行"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ projectID }) => {
      try {
        const [projects, executions] = await Promise.all([
          client.listProjects(),
          projectID ? client.projectExecutions(projectID) : client.listExecutions(),
        ]);
        const projectMap = new Map(projects.map((p) => [String(p.id), p]));

        const projRows = projects.map((p) => [
          p.id,
          p.name,
          p.status,
          localPathForProject(p) || "—",
          `${(p.begin || "").slice(0, 10)} ~ ${(p.end || "").slice(0, 10)}`,
        ]);

        const execRows = executions.map((e) => [
          e.id,
          e.name,
          projectMap.get(String(e.project))?.name || e.project,
          e.status,
          `${(e.begin || "").slice(0, 10)} ~ ${(e.end || "").slice(0, 10)}`,
        ]);

        const text = [
          `**项目**（${projects.length}）`,
          "",
          markdownTable(["ID", "名称", "状态", "本地代码", "周期"], projRows),
          "",
          `**执行**（${executions.length}${projectID ? ` · 项目 #${projectID}` : ""}）`,
          "",
          markdownTable(["ID", "名称", "所属项目", "状态", "周期"], execRows),
        ].join("\n");
        return ok(text);
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ------------------------------------------------------------------- users
  server.registerTool(
    "zentao_project_map",
    {
      title: "项目与本地代码映射",
      description:
        "展示禅道项目 → 本地代码目录的映射关系（来自 project-map.json / ZENTAO_PROJECT_MAP），并核对目录是否存在、哪些禅道项目还没有映射。",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      try {
        const mappings = listMappings();
        const projects = await client.listProjects();
        const matched = new Set();

        const resolveFor = (p) => {
          const hit = mappings.find((m) =>
            m.byID ? String(m.name) === String(p.id) : m.name.toLowerCase().replace(/\s+/g, "") === String(p.name).toLowerCase().replace(/\s+/g, ""),
          );
          return hit || null;
        };

        const rows = projects.map((p) => {
          const hit = resolveFor(p);
          if (hit) matched.add(hit.name);
          return [p.id, p.name, hit ? hit.dir : "未映射", hit ? (hit.exists ? "✅ 存在" : "❌ 不存在") : ""];
        });

        // 映射文件里存在、但站点里已看不到的项目
        const orphan = mappings.filter((m) => !matched.has(m.name));

        const sections = [
          `**禅道项目 → 本地代码**（${projects.length} 个项目）`,
          "",
          markdownTable(["ID", "禅道项目", "本地路径", "目录状态"], rows),
        ];
        if (orphan.length) {
          sections.push(
            "",
            `**未匹配到禅道项目的映射**（${orphan.length}）`,
            "",
            markdownTable(
              ["映射键", "本地路径", "目录状态"],
              orphan.map((m) => [m.name, m.dir, m.exists ? "✅ 存在" : "❌ 不存在"]),
            ),
          );
        }
        sections.push("", "> 配置来源：`project-map.json`（键=项目名或项目 ID）或环境变量 `ZENTAO_PROJECT_MAP`，键匹配忽略大小写与空格。");
        return ok(sections.join("\n"));
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ------------------------------------------------------------------- users
  server.registerTool(
    "zentao_users",
    {
      title: "用户列表",
      description: "查询站点用户账号与姓名，用于把真实姓名转换为 assignedTo 所需的账号。",
      inputSchema: {
        keyword: z.string().optional().describe("按账号或姓名过滤"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ keyword }) => {
      try {
        const users = await client.listUsers();
        const kw = (keyword || "").trim().toLowerCase();
        const hits = kw
          ? users.filter((u) =>
              `${u.account} ${u.realname || ""}`.toLowerCase().includes(kw),
            )
          : users;
        if (!hits.length) return ok(`没有匹配「${keyword}」的用户。`);
        return ok(
          markdownTable(
            ["账号", "姓名"],
            hits.map((u) => [u.account, u.realname || ""]),
          ),
        );
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ------------------------------------------------------------------- todos
  server.registerTool(
    "zentao_todos",
    {
      title: "我的待办",
      description: "查询我的待办事项列表。",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      try {
        const todos = await client.myTodos();
        if (!todos.length) return ok("暂无待办。");
        return ok(
          markdownTable(
            ["ID", "待办", "状态", "日期", "对象"],
            todos.map((t) => [
              t.id,
              truncate(t.name || t.content || "", 40),
              t.status || "",
              (t.date || "").slice(0, 10),
              t.objectType ? `${t.objectType}#${t.objectID}` : "",
            ]),
          ),
        );
      } catch (err) {
        return fail(err);
      }
    },
  );

  // --------------------------------------------------------------- my bugs
  server.registerTool(
    "zentao_my_bugs",
    {
      title: "指派给我的 Bug",
      description:
        "汇总当前账号在所有项目下被指派的 Bug，可按状态/项目/关键字筛选，按优先级排序。" +
        "注意：禅道 21.7.8 没有 my/bugs 接口，且项目 Bug 列表忽略 assignedTo/status 过滤，本工具会分页扫描全部可见项目后本地过滤，首次调用约 3-15 秒，之后走缓存。",
      inputSchema: {
        status: z
          .array(z.enum(["all", "active", "resolved", "closed"]))
          .optional()
          .describe("状态筛选；省略=未关闭（active），传 [\"all\"] 表示不限"),
        account: z.string().optional().describe("账号，默认当前登录账号"),
        projectID: z.number().int().positive().optional().describe("只看某个项目，可大幅加快扫描"),
        keyword: z.string().optional().describe("标题/编号/关键词"),
        refresh: z.boolean().optional().describe("强制刷新缓存"),
        limit: z.number().int().min(1).max(200).optional().describe("最多返回条数，默认 50"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ status, account, projectID, keyword, refresh, limit }) => {
      try {
        const me = await currentAccount(account);
        const statuses = status?.length ? status : ["active"];
        const { bugs, index } = await queryMyBugs({
          account: me,
          statuses,
          projectID,
          keyword,
          refresh,
        });
        if (!bugs.length) {
          return ok(
            `没有符合条件的 Bug（账号 ${me}，扫描 ${index.projects.length} 个项目 / ${index.bugs.length} 个 Bug）。`,
          );
        }

        const limitN = limit ?? 50;
        const shown = bugs.slice(0, limitN);
        const byStatus = bugs.reduce((acc, b) => {
          acc[b.statusLabel] = (acc[b.statusLabel] || 0) + 1;
          return acc;
        }, {});
        const summary = Object.entries(byStatus)
          .map(([k, v]) => `${k} ${v}`)
          .join(" / ");

        const header = [
          `共 **${bugs.length}** 个 Bug（${summary}），扫描 ${index.projects.length} 个项目 / ${index.bugs.length} 个 Bug · 缓存 ${bugCacheInfo().ageSec ?? 0}s 前`,
          "",
        ].join("\n");

        const table = markdownTable(
          ["#", "编号", "标题", "状态", "优先级", "严重程度", "创建日期", "项目"],
          shown.map((b, i) => [
            i + 1,
            b.id,
            truncate(b.title, 34),
            b.statusLabel,
            priLabel(b.pri),
            b.severityLabel,
            b.openedDate,
            b.projectName,
          ]),
        );
        const foot =
          bugs.length > shown.length
            ? `\n\n> 仅显示前 ${shown.length} 条，可用 limit 参数或叠加筛选条件缩小范围。`
            : "";
        return ok(`${header}${table}${foot}`);
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ------------------------------------------------------------- bug detail
  server.registerTool(
    "zentao_bug_get",
    {
      title: "Bug 详情",
      description:
        "按 Bug 编号查询完整信息：标题、状态、严重程度、优先级、复现步骤、所属项目/执行/模块、指派与解决记录。",
      inputSchema: {
        id: z.number().int().positive().describe("Bug 编号"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ id }) => {
      try {
        const bug = await client.getBug(id);
        if (!bug || !bug.id) {
          return ok(`没有找到 Bug #${id}，或当前账号无权查看。`);
        }
        // 复现步骤：表格转 Markdown，颜色转标记
        const steps = htmlToMarkdown(bug.steps);
        let projectName = "";
        try {
          const projects = await client.listProjects();
          projectName = projects.find((p) => String(p.id) === String(bug.project))?.name || "";
        } catch {
          /* project may be invisible to this account */
        }
        const text = [
          `### #${bug.id} ${bug.title}`,
          "",
          keyValueTable([
            ["状态", bugStatusLabel(bug.status)],
            ["优先级", priLabel(bug.pri)],
            ["严重程度", severityLabel(bug.severity)],
            ["类型", bug.type || ""],
            ["指派给", `${bug.assignedTo?.realname || ""}（${bug.assignedTo?.account || "未指派"}）`],
            ["由谁创建", `${bug.openedBy?.realname || ""}（${bug.openedBy?.account || ""}）`],
            ["创建时间", toLocal(bug.openedDate)],
            ["截止日期", bug.deadline || ""],
            ["项目", projectName ? `${projectName}（#${bug.project}）` : bug.project],
            ["本地代码", localPathForProject({ id: bug.project, name: projectName }) || ""],
            ["执行", bug.execution],
            ["产品", bug.product],
            ["模块", bug.module],
            ["关联任务", bug.task && bug.task !== "0" ? bug.task : ""],
            [
              "解决",
              bug.resolution
                ? `${resolutionLabel(bug.resolution)} · ${bug.resolvedBy?.realname || ""} · ${toLocal(bug.resolvedDate)}`
                : "",
            ],
            ["关键词", bug.keywords || ""],
          ]),
          steps ? `\n**复现步骤**\n\n${truncate(steps, 3000)}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        return ok(text);
      } catch (err) {
        return fail(err);
      }
    },
  );

  if (config.readOnly) return;

  // ------------------------------------------------------------ task update
  server.registerTool(
    "zentao_task_update",
    {
      title: "修改任务（写）",
      description:
        "修改任务字段：名称、优先级、截止日、预计/剩余工时、指派人、关键字、描述。只改动传入的字段，返回修改后的任务快照。",
      inputSchema: {
        id: z.number().int().positive().describe("任务编号"),
        name: z.string().min(1).optional().describe("任务名称"),
        pri: z.number().int().min(1).max(4).optional().describe("优先级 1紧急 2高 3中 4低"),
        deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("截止日 YYYY-MM-DD"),
        estimate: z.number().min(0).optional().describe("最初预计工时"),
        left: z.number().min(0).optional().describe("预计剩余工时"),
        assignedTo: z.string().min(1).optional().describe("指派给账号，如 chenzhibin"),
        keywords: z.string().optional(),
        desc: z.string().optional().describe("任务描述（支持 HTML）"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    async ({ id, ...fields }) => {
      try {
        const payload = {};
        for (const [k, v] of Object.entries(fields)) if (v !== undefined) payload[k] = v;
        if (!Object.keys(payload).length) {
          return fail(new Error("没有传入需要修改的字段"));
        }
        await client.updateTask(id, payload);
        const fresh = await client.getTask(id);
        const text = [
          `✅ 已更新任务 #${id}：${Object.keys(payload).join("、")}`,
          "",
          keyValueTable([
            ["名称", fresh.name],
            ["状态", statusLabel(fresh.status)],
            ["优先级", priLabel(fresh.pri)],
            ["指派给", `${fresh.assignedTo?.realname || ""}（${fresh.assignedTo?.account || ""}）`],
            ["截止日期", fresh.deadline || ""],
            ["最初预计", `${hours(fresh.estimate)} h`],
            ["预计剩余", `${hours(fresh.left)} h`],
          ]),
        ].join("\n");
        return ok(text);
      } catch (err) {
        return fail(err);
      }
    },
  );

  // ------------------------------------------------------------ task actions
  server.registerTool(
    "zentao_task_action",
    {
      title: "任务状态流转（写）",
      description:
        "对任务执行开始 / 完成 / 暂停 / 关闭操作。start 需要 consumed 与 left 至少一个大于 0；finish 通常需要 realStarted 与 consumed。",
      inputSchema: {
        id: z.number().int().positive().describe("任务编号"),
        action: z.enum(["start", "finish", "pause", "close"]).describe("要执行的动作"),
        consumed: z.number().min(0).optional().describe("本次消耗工时（start/finish 常用）"),
        left: z.number().min(0).optional().describe("剩余工时（start 必填其一）"),
        realStarted: z.string().optional().describe("实际开始时间 YYYY-MM-DD HH:mm:ss"),
        finishedDate: z.string().optional().describe("实际完成时间 YYYY-MM-DD HH:mm:ss"),
        closedReason: z.enum(["done", "cancel"]).optional().describe("关闭原因，close 用"),
        comment: z.string().optional().describe("备注"),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    async ({ id, action, ...rest }) => {
      try {
        const body = {};
        for (const [k, v] of Object.entries(rest)) if (v !== undefined) body[k] = v;
        await client.taskAction(id, action, body);
        const fresh = await client.getTask(id);
        return ok(
          [
            `✅ 任务 #${fresh.id} ${fresh.name} 已执行 ${action}`,
            "",
            keyValueTable([
              ["当前状态", statusLabel(fresh.status)],
              ["指派给", `${fresh.assignedTo?.realname || ""}（${fresh.assignedTo?.account || ""}）`],
              ["总计消耗", `${hours(fresh.consumed)} h`],
              ["预计剩余", `${hours(fresh.left)} h`],
              ["实际开始", toLocal(fresh.realStarted)],
              ["实际完成", toLocal(fresh.finishedDate)],
            ]),
          ].join("\n"),
        );
      } catch (err) {
        return fail(err);
      }
    },
  );
}

export { getIndex };
