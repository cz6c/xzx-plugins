import { config } from "./config.js";

export class ZentaoError extends Error {
  constructor(message, { status = 0, path = "", body = null } = {}) {
    super(message);
    this.name = "ZentaoError";
    this.status = status;
    this.path = path;
    this.body = body;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 从可能带杂散文本（调试输出/PHP notice）的响应中提取第一个完整 JSON 对象。
 * 老版本禅道（12.x）的经典 JSON 接口偶尔会在响应前后混入其它输出。
 */
export function extractJson(text) {
  const start = text.indexOf("{");
  if (start < 0) throw new ZentaoError(`响应中无 JSON：${text.slice(0, 120)}`, { body: text.slice(0, 200) });
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch (err) {
          throw new ZentaoError(`响应 JSON 解析失败：${err.message}`, { body: text.slice(start, Math.min(start + 200, i + 1)) });
        }
      }
    }
  }
  throw new ZentaoError("响应 JSON 不完整", { body: text.slice(start, start + 200) });
}

const ZERO_DATE = "0000-00-00";
export const cleanDate = (s) => (!s || String(s).startsWith(ZERO_DATE) ? "" : String(s));

/** Run `fn` over `items` with at most `limit` concurrent calls, preserving order. */
export async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const size = Math.max(1, Math.min(limit, items.length));
  const workers = Array.from({ length: size }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (typeof payload === "string") return payload;
  if (typeof payload.error === "string") return payload.error;
  if (payload.error && typeof payload.error === "object") {
    return payload.error.message || JSON.stringify(payload.error);
  }
  if (typeof payload.message === "string") return payload.message;
  return fallback;
}

export class ZentaoClient {
  constructor(cfg = config) {
    this.cfg = cfg;
    this.token = cfg.token || "";
    this.tokenFromPassword = Boolean(cfg.token);
    this.serverVersion = "";
    /** 'v1'（REST API，ZenTao 15+）或 'classic'（session JSON API，老版本 12.x 等） */
    this.mode = cfg.mode || "";
    /** classic 模式的会话 ID（zentaosid）与登录用户信息 */
    this.sessionID = "";
    this.user = null;
    /** classic 模式下从响应里顺带收集的 {account: realname} 映射 */
    this.usersCache = new Map();
    /** classic 模式：每个项目的缺陷总数缓存（分页路径需要 recTotal 段） */
    this.bugTotals = new Map();
  }

  /** 经典模式的公共 GET：跟踪 set-cookie 里的 zentaosid，健壮解析 JSON */
  async #classicGet(path) {
    const headers = { Accept: "application/json" };
    if (this.sessionID) headers.Cookie = `zentaosid=${this.sessionID}`;
    const res = await fetch(new URL(this.cfg.baseUrl + path), {
      headers,
      signal: AbortSignal.timeout(this.cfg.timeoutMs),
    });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get("set-cookie")].filter(Boolean);
    for (const c of sc) {
      const m = c.match(/zentaosid=([^;]+)/);
      if (m && m[1] && m[1] !== this.sessionID) this.sessionID = m[1];
    }
    return extractJson(await res.text());
  }

  /** 经典响应的 data 字段：可能是 JSON 字符串，也可能是对象 */
  #classicData(obj) {
    let d = obj.data;
    if (typeof d === "string") {
      try {
        d = JSON.parse(d);
      } catch {
        d = extractJson(d);
      }
    }
    // 顺带收集 users 映射（my-*/project 系列响应常带 users/teamMembers）
    if (d && typeof d === "object") {
      const u = d.users || d.memberPairs || d.teamMembers;
      if (u && typeof u === "object") {
        for (const [k, v] of Object.entries(u)) {
          if (k && v && typeof v === "string") this.usersCache.set(k, v);
          else if (k && v && typeof v === "object" && v.realname) this.usersCache.set(k, v.realname);
        }
      }
    }
    return d;
  }

  async #classicLogin() {
    const o1 = this.#classicData(await this.#classicGet("/api-getsessionid.json"));
    this.sessionID = o1.sessionID || "";
    if (!this.sessionID) throw new ZentaoError("经典登录失败：未获取到 sessionID");
    const o2 = await this.#classicGet(
      `/user-login.json?account=${encodeURIComponent(this.cfg.account)}&password=${encodeURIComponent(this.cfg.password)}`,
    );
    if (o2.status !== "success" || !o2.user) {
      throw new ZentaoError(`经典登录失败：${o2.error || o2.message || JSON.stringify(o2).slice(0, 120)}`, { body: o2 });
    }
    this.user = o2.user;
    return `classic:${this.sessionID}`;
  }

  async login() {
    const { cfg } = this;
    if (!cfg.apiRoot) throw new ZentaoError("未配置 ZENTAO_URL");
    if (this.mode === "classic") return this.#classicLogin();
    try {
      const res = await this.#fetchRaw("POST", "/tokens", {
        body: { account: cfg.account, password: cfg.password },
        skipAuth: true,
      });
      if (!res.token) throw new ZentaoError("登录失败：/tokens 未返回 token", { body: res });
      this.token = res.token;
      this.tokenFromPassword = true;
      this.mode = "v1";
      return this.token;
    } catch (err) {
      // 老版本禅道（如 12.x）没有 v1 REST API，自动降级到经典 session API
      this.mode = "classic";
      process.stderr.write(`[zentao-mcp] v1 REST API 不可用（${err.message.slice(0, 80)}），切换到经典 session API\n`);
      return this.#classicLogin();
    }
  }

  async ensureToken() {
    if (!this.token) {
      if (!this.cfg.account || !this.cfg.password) {
        throw new ZentaoError("缺少凭证：请配置 ZENTAO_TOKEN，或 ZENTAO_ACCOUNT + ZENTAO_PASSWORD");
      }
      await this.login();
    }
    return this.token;
  }

  async request(method, path, { query, body, authRetry = true } = {}) {
    // 先确保登录（login 会探测并确定 this.mode），再按模式分发
    await this.ensureToken();
    if (this.mode === "classic") return this.#classicRequest(method, path, { query, body });
    try {
      return await this.#fetchRaw(method, path, { query, body });
    } catch (err) {
      const expired = err instanceof ZentaoError && (err.status === 401 || err.status === 403) && authRetry;
      const canRelogin = expired && this.cfg.account && this.cfg.password;
      if (!canRelogin) throw err;
      this.token = "";
      await this.login();
      if (this.mode === "classic") return this.#classicRequest(method, path, { query, body });
      return this.#fetchRaw(method, path, { query, body });
    }
  }

  /** classic 请求，会话失效时自动重登一次 */
  async #classicRequest(method, path, { query } = {}, retried = false) {
    if (!this.user) {
      if (!this.cfg.account || !this.cfg.password) {
        throw new ZentaoError("缺少凭证：请配置 ZENTAO_ACCOUNT + ZENTAO_PASSWORD");
      }
      await this.#classicLogin();
    }
    try {
      return await this.#classicDispatch(method, path, { query });
    } catch (err) {
      if (retried) throw err;
      // 会话过期等场景：重置会话重登后再试一次
      this.user = null;
      this.sessionID = "";
      this.token = "";
      await this.login();
      return this.#classicRequest(method, path, { query }, true);
    }
  }

  /** classic 模式：把 v1 风格的请求路径映射到 {module}-{method}.json 接口 */
  async #classicDispatch(method, path, { query } = {}) {
    const seg = path.split("?")[0];
    const id = (s) => String(s).replace(/^\/+|\/+$/g, "");

    // 写操作：经典 API 是表单提交语义，暂不支持
    if (method !== "GET") {
      throw new ZentaoError(
        "该禅道服务器为老版本（经典 session API），暂不支持写操作（更新任务/流转状态）",
        { status: 0, path },
      );
    }

    // GET /user → whoami
    if (seg === "/user") return { profile: this.user };
    // GET /projects → 项目列表（{id: name} 字典）
    if (seg === "/projects") {
      const d = this.#classicData(await this.#classicGet("/project-all.json"));
      const dict = d.projects || {};
      return { projects: Object.entries(dict).map(([pid, name]) => ({ id: pid, name })) };
    }
    // GET /executions → 我参与的项目（12.x 无执行概念，用项目顶替）
    if (seg === "/executions") {
      const d = this.#classicData(await this.#classicGet("/my-project.json"));
      const mine = d.projects || d.projectsWithProducts || {};
      const arr = Object.values(mine).filter((p) => p && p.id);
      return { executions: arr.map((p) => ({ id: p.id, name: p.name || "", project: p.id })) };
    }
    // GET /executions/{id}/tasks → 项目任务（默认首页 100 条）
    if (/^\/executions\/[^/]+\/tasks$/.test(seg)) {
      const pid = id(seg.split("/")[2]);
      const d = this.#classicData(await this.#classicGet(`/project-task-${pid}.json`));
      const dict = d.tasks || {};
      const tasks = Object.values(dict);
      const total = Number(d.pager?.recTotal ?? tasks.length);
      return { tasks, total };
    }
    // GET /tasks/{id} → 任务详情
    if (/^\/tasks\/[^/]+$/.test(seg)) {
      const tid = id(seg.split("/")[2]);
      const d = this.#classicData(await this.#classicGet(`/task-view-${tid}.json`));
      return { ...d.task, actions: d.actions || d.history || [] };
    }
    // GET /projects/{id}/bugs → 项目 bug 列表
    // 经典（12.x）列表默认每页 20 条且不认 ?pageID=，真实分页靠路径段：
    //   /project-bug-{pid}-{orderBy}-{browseType}-{param}-{?}-{recTotal}-{recPerPage}-{page}.json
    if (/^\/projects\/[^/]+\/bugs$/.test(seg)) {
      const pid = id(seg.split("/")[2]);
      const page = Math.max(1, Number(query?.page) || 1);
      const size = Math.min(100, Math.max(1, Number(query?.recPerPage) || 20));
      let total = this.bugTotals.get(pid);
      if (!total) {
        const first = this.#classicData(await this.#classicGet(`/project-bug-${pid}.json`));
        total = Number(first.pager?.recTotal ?? first.recTotal ?? 0) || Object.keys(first.bugs || {}).length;
        if (total) this.bugTotals.set(pid, total);
      }
      const d = this.#classicData(
        await this.#classicGet(`/project-bug-${pid}-id_asc-0-0-0-${total}-${size}-${page}.json`),
      );
      const bugs = Object.values(d.bugs || {});
      return { bugs, total: Number(d.pager?.recTotal ?? d.recTotal ?? total) || total };
    }
    // GET /bugs/{id} → bug 详情
    if (/^\/bugs\/[^/]+$/.test(seg)) {
      const bid = id(seg.split("/")[2]);
      const d = this.#classicData(await this.#classicGet(`/bug-view-${bid}.json`));
      return d.bug || d;
    }
    // GET /users → 用户列表（老版本可能无权限，回退到缓存映射）
    if (seg === "/users") {
      try {
        const d = this.#classicData(await this.#classicGet("/user-all.json"));
        const dict = d.users || {};
        if (dict && typeof dict === "object" && !Array.isArray(dict)) {
          const users = Object.entries(dict)
            .filter(([k, v]) => k && v && typeof v === "object")
            .map(([k, v]) => ({ account: v.account || k, realname: v.realname || "" }));
          if (users.length) return { users };
        }
      } catch {
        /* 无权限时走缓存 */
      }
      return { users: [...this.usersCache.entries()].map(([account, realname]) => ({ account, realname })) };
    }
    // GET /todos → 我的待办
    if (seg === "/todos") {
      const d = this.#classicData(await this.#classicGet("/my-todo.json"));
      const dict = d.todos || {};
      return { todos: Object.values(dict) };
    }
    throw new ZentaoError(`经典模式暂不支持该接口：${method} ${seg}`, { path });
  }

  /** classic 模式专用：我的任务（指派给我） */
  async myTasks() {
    const d = this.#classicData(await this.#classicGet("/my-task.json"));
    return { tasks: Object.values(d.tasks || {}), total: Number(d.recTotal ?? 0) };
  }

  /** classic 模式专用：我完成的任务（全部分页；分页靠路径段 recTotal/size/page） */
  async myFinishedTasks() {
    const size = 100;
    const first = this.#classicData(await this.#classicGet("/my-task-finishedBy.json"));
    const total = Number(first.pager?.recTotal ?? first.recTotal ?? 0);
    const byID = new Map();
    for (const t of Object.values(first.tasks || {})) byID.set(String(t.id), t);
    if (total > Object.keys(first.tasks || {}).length) {
      const pages = Math.ceil(total / size);
      const rest = await pool(Array.from({ length: pages }, (_, i) => i + 1), 3, async (page) => {
        const d = this.#classicData(
          await this.#classicGet(`/my-task-finishedBy-id_desc-${total}-${size}-${page}.json`),
        );
        return Object.values(d.tasks || {});
      });
      for (const chunk of rest) for (const t of chunk) byID.set(String(t.id), t);
    }
    return { tasks: [...byID.values()], total: total || byID.size };
  }

  /** classic 模式专用：由我解决的缺陷（全部分页；分页靠路径段 recTotal/size/page） */
  async myResolvedBugs() {
    const size = 100;
    const first = this.#classicData(await this.#classicGet("/my-bug-resolvedBy.json"));
    const total = Number(first.pager?.recTotal ?? first.recTotal ?? 0);
    const byID = new Map();
    for (const b of Object.values(first.bugs || {})) byID.set(String(b.id), b);
    const pages = Math.ceil(total / size);
    if (pages > 1 || total > Object.keys(first.bugs || {}).length) {
      const rest = await pool(Array.from({ length: pages }, (_, i) => i + 1), 3, async (page) => {
        const d = this.#classicData(
          await this.#classicGet(`/my-bug-resolvedBy-id_desc-${total}-${size}-${page}.json`),
        );
        return Object.values(d.bugs || {});
      });
      for (const chunk of rest) for (const b of chunk) byID.set(String(b.id), b);
    }
    return { bugs: [...byID.values()], total: total || byID.size };
  }

  async #fetchRaw(method, path, { query, body, skipAuth = false } = {}) {
    const url = new URL(this.cfg.apiRoot + path);
    for (const [k, v] of Object.entries(query || {})) {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (!skipAuth) headers.Token = await this.ensureToken();
    else if (this.token) headers.Token = this.token;

    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
      try {
        const res = await fetch(url, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
        });
        const text = await res.text();
        let payload = null;
        if (text) {
          try {
            payload = JSON.parse(text);
          } catch {
            payload = text;
          }
        }
        if (!res.ok) {
          const message = extractErrorMessage(payload, `HTTP ${res.status} ${res.statusText}`);
          throw new ZentaoError(`${method} ${path} 失败（${res.status}）：${message}`, {
            status: res.status,
            path,
            body: payload,
          });
        }
        return payload ?? {};
      } catch (err) {
        lastError = err;
        const isNetwork = !(err instanceof ZentaoError);
        if (err instanceof ZentaoError && err.status < 500) throw err;
        if (!isNetwork && err.status < 500) throw err;
        if (attempt === 2) break;
        await sleep(400 * (attempt + 1));
      } finally {
        clearTimeout(timer);
      }
    }
    throw new ZentaoError(
      `${method} ${path} 网络请求失败：${lastError?.message || "未知错误"}`,
      { path },
    );
  }

  // ---- read helpers -------------------------------------------------------

  async getServerVersion() {
    if (this.serverVersion) return this.serverVersion;
    try {
      const res = await fetch(`${this.cfg.baseUrl}/?mode=getconfig`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
      const data = await res.json();
      this.serverVersion = data?.version || "";
    } catch {
      this.serverVersion = "";
    }
    return this.serverVersion;
  }

  async whoami() {
    const res = await this.request("GET", "/user");
    return res.profile || res;
  }

  async listProjects() {
    const res = await this.request("GET", "/projects", { query: { recPerPage: 100 } });
    return res.projects || [];
  }

  async listExecutions() {
    const res = await this.request("GET", "/executions", { query: { recPerPage: 200 } });
    return res.executions || [];
  }

  async getExecution(id) {
    return this.request("GET", `/executions/${id}`);
  }

  async projectExecutions(projectID) {
    const res = await this.request("GET", `/projects/${projectID}/executions`, {
      query: { recPerPage: 100 },
    });
    return res.executions || [];
  }

  /** Fetch every page of tasks for one execution (server caps page size at 100). */
  async executionTasks(executionID, { onPage } = {}) {
    const size = Math.min(this.cfg.pageSize, 100);
    const first = await this.request("GET", `/executions/${executionID}/tasks`, {
      query: { page: 1, recPerPage: size },
    });
    const total = Number(first.total || 0);
    const tasks = [...(first.tasks || [])];
    const pages = Math.ceil(total / size);
    if (pages > 1) {
      const rest = await pool(
        Array.from({ length: pages - 1 }, (_, i) => i + 2),
        Math.max(2, Math.floor(this.cfg.concurrency / 2)),
        async (page) => {
          const res = await this.request("GET", `/executions/${executionID}/tasks`, {
            query: { page, recPerPage: size },
          });
          return res.tasks || [];
        },
      );
      for (const chunk of rest) tasks.push(...chunk);
    }
    if (onPage) onPage(tasks.length, total);
    return { tasks, total };
  }

  async getTask(id) {
    return this.request("GET", `/tasks/${id}`);
  }

  /**
   * One page of a project's bugs. ZenTao 21.7.8 caps `recPerPage` at 20 here and
   * ignores `status` / `assignedTo` filters, so callers must page and filter locally.
   */
  async projectBugs(projectID, page = 1, size = 20) {
    const res = await this.request("GET", `/projects/${projectID}/bugs`, {
      query: { page, recPerPage: size },
    });
    return { bugs: res.bugs || [], total: Number(res.total || 0) };
  }

  async getBug(id) {
    return this.request("GET", `/bugs/${id}`);
  }

  async listUsers() {
    const res = await this.request("GET", "/users", { query: { recPerPage: 200 } });
    return res.users || [];
  }

  async myTodos() {
    const res = await this.request("GET", "/todos", { query: { recPerPage: 100 } });
    return res.todos || [];
  }

  // ---- write helpers ------------------------------------------------------

  async updateTask(id, fields) {
    return this.request("PUT", `/tasks/${id}`, { body: fields });
  }

  async taskAction(id, action, body = {}) {
    return this.request("POST", `/tasks/${id}/${action}`, { body });
  }
}

export const client = new ZentaoClient();
