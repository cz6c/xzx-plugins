import { client as defaultClient, pool, cleanDate } from "./client.js";
import { config } from "./config.js";

/**
 * ZenTao 21.7.8 has no `my/tasks` endpoint (needs 22.5+), so "my tasks" has to be
 * derived: walk every execution I can see, pull its task list, then filter locally.
 * The result is cached because a full walk costs ~50 HTTP requests.
 */

let cache = null;
let inflight = null;

const STATUS_LABEL = {
  wait: "未开始",
  doing: "进行中",
  done: "已完成",
  pause: "已暂停",
  cancel: "已取消",
  closed: "已关闭",
};

const PRI_LABEL = { 1: "1-紧急", 2: "2-高", 3: "3-中", 4: "4-低" };

export const statusLabel = (s) => STATUS_LABEL[s] || s || "";
export const priLabel = (p) => PRI_LABEL[String(p)] || String(p ?? "");

function decorate(task, exec, projectName) {
  const assignee = task.assignedTo;
  const account = typeof assignee === "string" ? assignee : assignee?.account || "";
  const realname = typeof assignee === "string" ? assignee : assignee?.realname || "";
  return {
    id: Number(task.id),
    name: task.name,
    status: task.status,
    statusLabel: statusLabel(task.status),
    pri: task.pri,
    priLabel: priLabel(task.pri),
    deadline: cleanDate((task.deadline || "").slice(0, 10)),
    estStarted: cleanDate((task.estStarted || "").slice(0, 10)),
    realStarted: cleanDate(task.realStarted || ""),
    estimate: Number(task.estimate || 0),
    consumed: Number(task.consumed || 0),
    left: Number(task.left || 0),
    assignedTo: account,
    assignedToName: realname,
    openedBy: task.openedBy?.account || "",
    openedByName: task.openedBy?.realname || "",
    openedDate: cleanDate((task.openedDate || "").slice(0, 10)),
    finishedDate: cleanDate((task.finishedDate || "").slice(0, 10)),
    executionID: Number(exec.id),
    executionName: exec.name,
    projectID: Number(exec.project || 0),
    projectName: projectName || "",
    type: task.type || "",
    raw: task,
  };
}

/** classic（老版本 12.x）任务字段归一化 */
function decorateClassic(task, projectName) {
  const exec = { id: task.project, name: projectName, project: task.project };
  return decorate(
    {
      ...task,
      assignedTo: typeof task.assignedTo === "string" ? task.assignedTo : task.assignedTo?.account || "",
      openedBy: task.openedBy,
    },
    exec,
    projectName,
  );
}

async function buildIndex(clientRef) {
  const client = clientRef || defaultClient;
  // 先确保登录（login 会探测并确定 client.mode），再按模式分流
  await client.ensureToken();

  // classic（老版本 12.x）：无法遍历执行，直接用「我的任务」+「我完成的」建索引
  if (client.mode === "classic") {
    const [mine, finished, projects] = await Promise.all([
      client.myTasks(),
      client.myFinishedTasks(),
      client.listProjects(),
    ]);
    const projectNames = new Map(projects.map((p) => [String(p.id), p.name]));
    const byID = new Map();
    for (const t of [...mine.tasks, ...finished.tasks]) {
      byID.set(Number(t.id), decorateClassic(t, projectNames.get(String(t.project)) || ""));
    }
    return {
      builtAt: Date.now(),
      projects,
      executions: [],
      tasks: [...byID.values()],
      classic: true,
    };
  }

  const [projects, executions] = await Promise.all([client.listProjects(), client.listExecutions()]);
  const projectNames = new Map(projects.map((p) => [String(p.id), p.name]));

  const perExecution = await pool(executions, 3, async (exec) => {
    try {
      const { tasks } = await client.executionTasks(exec.id);
      return tasks.map((t) =>
        decorate(t, { id: exec.id, name: exec.name, project: exec.project }, projectNames.get(String(exec.project))),
      );
    } catch (err) {
      process.stderr.write(`[zentao-mcp] 拉取执行 ${exec.id}(${exec.name}) 任务失败：${err.message}\n`);
      return [];
    }
  });

  const byID = new Map();
  for (const task of perExecution.flat()) byID.set(task.id, task);

  const data = {
    builtAt: Date.now(),
    projects,
    executions,
    tasks: [...byID.values()],
  };
  return data;
}

export async function getIndex({ refresh = false, client } = {}) {
  const ttl = config.cacheTtlSec * 1000;
  if (!refresh && cache && Date.now() - cache.builtAt < ttl) return cache;
  if (inflight) return inflight;

  inflight = buildIndex(client)
    .then((data) => {
      cache = data;
      return data;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function cacheInfo() {
  if (!cache) return { warm: false };
  return {
    warm: true,
    builtAt: new Date(cache.builtAt).toISOString(),
    ageSec: Math.round((Date.now() - cache.builtAt) / 1000),
    taskCount: cache.tasks.length,
  };
}

/**
 * Filter the cached index down to "my tasks".
 * @param {object} opts
 */
export async function queryMyTasks({
  account,
  statuses = [],
  executionID,
  projectID,
  keyword,
  overdueOnly = false,
  finishedBy = false,
  finishedWithinDays,
  refresh = false,
  client,
}) {
  const index = await getIndex({ refresh, client });
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const wanted = new Set(statuses.filter((s) => s && s !== "all"));
  const kw = (keyword || "").trim().toLowerCase();

  const tasks = index.tasks.filter((t) => {
    if (finishedBy) {
      // 按「由谁完成」筛选：任务完成后归属可能已流转，assignedTo 不再是我，
      // 所以「我完成的任务」必须看 raw.finishedBy 而非 assignedTo。
      const fb = typeof t.raw?.finishedBy === "string" ? t.raw.finishedBy : t.raw?.finishedBy?.account || "";
      if (fb !== account) return false;
      if (finishedWithinDays != null) {
        if (!t.finishedDate) return false;
        const diff = Math.round((today - new Date(`${t.finishedDate}T00:00:00`)) / 86400000);
        if (diff < 0 || diff > finishedWithinDays) return false;
      }
    } else if (account && t.assignedTo !== account) {
      return false;
    }
    if (wanted.size && !wanted.has(t.status)) return false;
    if (executionID && t.executionID !== Number(executionID)) return false;
    if (projectID && t.projectID !== Number(projectID)) return false;
    if (kw && !`${t.name} ${t.id}`.toLowerCase().includes(kw)) return false;
    if (overdueOnly) {
      if (!t.deadline) return false;
      if (["done", "closed", "cancel"].includes(t.status)) return false;
      if (new Date(t.deadline) >= today) return false;
    }
    return true;
  });

  tasks.sort((a, b) => {
    if (finishedBy) {
      // 按完成日倒序，再按编号升序
      const fa = a.finishedDate || "";
      const fb = b.finishedDate || "";
      if (fa !== fb) return fa < fb ? 1 : -1;
      return a.id - b.id;
    }
    const da = a.deadline || "9999-99-99";
    const db = b.deadline || "9999-99-99";
    if (da !== db) return da < db ? -1 : 1;
    return a.id - b.id;
  });

  return { tasks, index };
}

/** Human readable distance from today, Chinese. */
export function deadlineHint(deadline, status) {
  if (!deadline) return "无截止日";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(`${deadline}T00:00:00`);
  const diff = Math.round((target - today) / 86400000);
  const closed = ["done", "closed", "cancel"].includes(status);
  if (diff < 0) return closed ? `已结束（${-diff} 天前）` : `逾期 ${-diff} 天`;
  if (diff === 0) return "今天到期";
  if (diff === 1) return "明天到期";
  return `${diff} 天后`;
}
