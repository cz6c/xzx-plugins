import { client as defaultClient, pool } from "./client.js";
import { config } from "./config.js";

/**
 * ZenTao 21.7.8 has no `my/bugs` endpoint, and `/projects/{id}/bugs` ignores
 * `assignedTo` / `status` and caps one page at 20 rows. So "my bugs" is derived:
 * walk every visible project's bug list, keep only the fields we need, filter
 * locally, and cache the result (a full walk costs a few hundred HTTP calls).
 */

const PAGE_SIZE = 20;

let cache = null;
let inflight = null;

const BUG_STATUS_LABEL = {
  active: "激活",
  resolved: "已解决",
  closed: "已关闭",
};

const RESOLUTION_LABEL = {
  fixed: "已修复",
  duplicate: "重复 Bug",
  wontfix: "不予解决",
  postponed: "延期处理",
};

const SEVERITY_LABEL = {
  1: "1-严重",
  2: "2-一般",
  3: "3-轻微",
  4: "4-建议",
};

export const bugStatusLabel = (s) => BUG_STATUS_LABEL[s] || s || "";
export const resolutionLabel = (r) => RESOLUTION_LABEL[r] || r || "";
export const severityLabel = (v) => SEVERITY_LABEL[String(v)] || String(v ?? "");

function personOf(v) {
  if (!v) return { account: "", realname: "" };
  if (typeof v === "string") return { account: v, realname: "" };
  return { account: v.account || "", realname: v.realname || "" };
}

function decorate(bug, project) {
  const assigned = personOf(bug.assignedTo);
  const opened = personOf(bug.openedBy);
  const resolved = personOf(bug.resolvedBy);
  return {
    id: Number(bug.id),
    title: bug.title || "",
    status: bug.status || "",
    statusLabel: bugStatusLabel(bug.status),
    pri: bug.pri,
    severity: bug.severity,
    severityLabel: severityLabel(bug.severity),
    type: bug.type || "",
    assignedTo: assigned.account,
    assignedToName: assigned.realname,
    openedBy: opened.account,
    openedByName: opened.realname,
    openedDate: (bug.openedDate || "").slice(0, 10),
    deadline: (bug.deadline || "").slice(0, 10),
    resolution: bug.resolution || "",
    resolvedBy: resolved.account,
    resolvedDate: (bug.resolvedDate || "").slice(0, 10),
    product: String(bug.product ?? ""),
    module: String(bug.module ?? ""),
    execution: String(bug.execution ?? ""),
    task: String(bug.task ?? ""),
    projectID: Number(project.id),
    projectName: project.name || "",
    keywords: bug.keywords || "",
  };
}

async function buildIndex(clientRef) {
  const client = clientRef || defaultClient;
  const projects = await client.listProjects();
  // 经典版（12.x）没有可用的“我的缺陷”过滤，project-bug 列表也不含全部由我解决的缺陷；
  // 直接走 my-bug-resolvedBy 全量分页，才拿得到完整的“由我解决”清单（如选品站 189 条）。
  if (client.mode === "classic" && typeof client.myResolvedBugs === "function") {
    const res = await client.myResolvedBugs();
    const pmap = new Map(projects.map((p) => [String(p.id), p]));
    const rows = res.bugs.map((b) => decorate(b, pmap.get(String(b.project)) || { id: 0, name: "选品站" }));
    process.stderr.write(`[zentao-mcp] 经典模式 由我解决 bug ${rows.length}/${res.total}\n`);
    return { builtAt: Date.now(), projects, bugs: rows };
  }
  const allowed = config.bugProjectIDs;
  const targets = allowed.length
    ? projects.filter((p) => allowed.includes(String(p.id)))
    : projects;

  const scanned = await pool(targets, 2, async (project) => {
    try {
      const first = await client.projectBugs(project.id, 1, PAGE_SIZE);
      const pages = Math.ceil(first.total / PAGE_SIZE);
      const rest =
        pages > 1
          ? await pool(
              Array.from({ length: pages - 1 }, (_, i) => i + 2),
              config.concurrency,
              (page) => client.projectBugs(project.id, page, PAGE_SIZE),
            )
          : [];
      const rows = [first, ...rest].flatMap((r) => r.bugs || []);
      process.stderr.write(
        `[zentao-mcp] 项目 ${project.id}(${project.name}) 扫描 bug ${rows.length}/${first.total}\n`,
      );
      return rows.map((b) => decorate(b, project));
    } catch (err) {
      process.stderr.write(
        `[zentao-mcp] 拉取项目 ${project.id}(${project.name}) bug 失败：${err.message}\n`,
      );
      return [];
    }
  });

  const byID = new Map();
  for (const bug of scanned.flat()) byID.set(bug.id, bug);
  return {
    builtAt: Date.now(),
    projects: targets,
    bugs: [...byID.values()],
  };
}

export async function getBugIndex({ refresh = false, client } = {}) {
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

export function bugCacheInfo() {
  if (!cache) return { warm: false };
  return {
    warm: true,
    builtAt: new Date(cache.builtAt).toISOString(),
    ageSec: Math.round((Date.now() - cache.builtAt) / 1000),
    bugCount: cache.bugs.length,
  };
}

/**
 * Filter the cached bug index.
 * @param {{account?: string, statuses?: string[], projectID?: number, keyword?: string, refresh?: boolean, client?: object}} opts
 */
export async function queryMyBugs({
  account,
  statuses = [],
  projectID,
  keyword,
  refresh = false,
  client,
} = {}) {
  const index = await getBugIndex({ refresh, client });
  const wanted = new Set(statuses.filter((s) => s && s !== "all"));
  const kw = (keyword || "").trim().toLowerCase();

  const bugs = index.bugs.filter((b) => {
    if (account && b.assignedTo !== account) return false;
    if (wanted.size && !wanted.has(b.status)) return false;
    if (projectID && b.projectID !== Number(projectID)) return false;
    if (kw && !`${b.title} ${b.id} ${b.keywords}`.toLowerCase().includes(kw)) return false;
    return true;
  });

  bugs.sort((a, b) => {
    const pa = Number(a.pri || 9);
    const pb = Number(b.pri || 9);
    if (pa !== pb) return pa - pb;
    return a.id - b.id;
  });

  return { bugs, index };
}
