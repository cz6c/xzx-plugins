# zentao-mcp

面向 **禅道 21.7.8** 的 MCP（Model Context Protocol）服务，stdio 传输，任务视角。让 Claude / WorkBuddy / Cursor 这类客户端直接查询和流转你名下的禅道任务。

## 为什么需要单独写一个

禅道站点是 **21.7.8**，而官方 `zentao-cli`（含它自带的 MCP 服务）所有业务动作的最低版本要求是 **22.0 / 22.5**。实测在其 MCP 服务里调用 `zentao_my`（指派给我的任务）会直接返回：

```
E2010: 操作 my/tasks 不支持当前禅道版本 21.7.8，最低版本要求：22.5 ...
```

服务端 REST API v1（`/zentao/api.php/v1/`）在 21.7.8 上是可用的，但没有 `my/tasks` 这类聚合接口——只有 `GET /executions/{id}/tasks` 这种"按执行"的列表。

所以本项目的核心不是包一层 HTTP，而是**补上 21.7.8 缺失的那层聚合**：遍历你可见的所有执行 → 分页并发拉取任务 → 本地按指派人/状态/截止日过滤排序 → 缓存。全站约 5600 个任务，冷启动约 3–8 秒，之后命中缓存仅几毫秒。

## 工具清单

| 工具 | 类型 | 说明 |
| --- | --- | --- |
| `zentao_whoami` | 读 | 当前账号、角色、站点版本、读写模式 |
| `zentao_my_tasks` | 读 | **核心**：指派给我的任务，按状态/执行/关键字/逾期筛选，截止日升序 |
| `zentao_task_get` | 读 | 任务详情（含项目、执行、工时、描述、**本地代码路径**） |
| `zentao_executions` | 读 | 项目与执行列表（项目行带**本地代码路径**），用于拿 `executionID` / `projectID` |
| `zentao_project_map` | 读 | 禅道项目 → 本地代码目录映射总览，并核对目录存在性 |
| `zentao_my_bugs` | 读 | 指派给我的 Bug，按状态/项目/关键字筛选（分页扫描全部项目后本地过滤） |
| `zentao_bug_get` | 读 | Bug 详情（含复现步骤、解决记录、**本地代码路径**） |
| `zentao_users` | 读 | 用户账号 ↔ 姓名，指派前先查账号 |
| `zentao_todos` | 读 | 我的待办 |
| `zentao_task_update` | 写 | 改名称/优先级/截止日/预计工时/剩余工时/指派人/描述 |
| `zentao_task_action` | 写 | 开始 / 完成 / 暂停 / 关闭 |

以 `--read-only` 启动或设置 `ZENTAO_READ_ONLY=true` 时，**两个写工具不会被注册**，客户端看不到它们。

## 安装

```bash
cd mcp/zentao
npm install
```

Node ≥ 20。

## 配置

复制 `.env.example` 为 `.env` 并填写（`.env` 已在 `.gitignore` 里）：

```ini
ZENTAO_URL=http://hallzd.internal.tsb.com/zentao
ZENTAO_ACCOUNT=chenzhibin
ZENTAO_PASSWORD=你的密码
```

也可以跳过账号密码，直接给 `ZENTAO_TOKEN`（从 `POST /api.php/v1/tokens` 拿到的 token），此时不会再去换 token。

其余可调项：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `ZENTAO_READ_ONLY` | `false` | 只读模式 |
| `ZENTAO_CACHE_TTL_SEC` | `120` | 任务索引缓存时长 |
| `ZENTAO_CONCURRENCY` | `6` | 建索引时的并发请求数 |
| `ZENTAO_PAGE_SIZE` | `100` | 分页大小，禅道服务端硬上限 100 |
| `ZENTAO_TIMEOUT_MS` | `30000` | 单请求超时 |
| `ZENTAO_BUG_PROJECT_IDS` | 空 | 只扫描这些项目 ID 的 Bug，逗号分隔；空=全部可见项目 |
| `ZENTAO_PROJECT_MAP` | 空 | 项目映射的 JSON 补充，如 `{"TSBERP1.0":"E:/TSB/TradeErp"}` |

## 项目 ↔ 本地代码映射

任务详情、项目列表、Bug 详情都会带上对应的本地代码目录，方便直接定位要改的仓库。映射来自项目根目录的 `project-map.json`（键=项目名或项目 ID，匹配忽略大小写与空格），可用环境变量 `ZENTAO_PROJECT_MAP` 追加覆盖：

```json
{
  "HALLERP1.0展厅": "E:\\TSB\\HallErpTenant",
  "TSBERP1.0": "E:\\TSB\\TradeErp",
  "TSBERP2.0": "E:\\TSB\\NewTradeErpPC"
}
```

用 `zentao_project_map` 工具可以随时核对映射是否齐、目录是否存在、哪些禅道项目还没配映射。

## 运行

```bash
npm start          # 读写模式，stdio
npm run readonly   # 只读模式
npm run smoke      # 端到端冒烟测试：拉起服务并真实调用各工具
```

服务本身不打印到 stdout（stdout 被 JSON-RPC 占用），日志走 stderr。

## 接入 MCP 客户端

```json
{
  "mcpServers": {
    "zentao": {
      "command": "node",
      "args": ["C:/Users/chenzhibin/.cursor/plugins/local/t-zentao-workflow/mcp/zentao/src/index.js"]
    }
  }
}
```

凭证由服务自己从项目根目录的 `.env` 读取，所以客户端配置里不用写账号密码。

## 已在 21.7.8 验证过的接口

| 接口 | 结果 |
| --- | --- |
| `POST /tokens` | ✅ 账号密码换 token |
| `GET /user` | ✅ |
| `GET /projects`、`GET /executions`、`GET /projects/{id}/executions` | ✅ |
| `GET /executions/{id}/tasks` | ✅ 分页，`recPerPage` 上限 100 |
| `GET /tasks/{id}` | ✅ |
| `GET /users` | ✅ 23 个用户 |
| `GET /todos` | ✅ |
| `GET /bugs`、`GET /bugs/{id}` | ✅ Bug 列表忽略 `assignedTo` 过滤，本地过滤解决；Bug 归属查 `project` 字段 |
| `PUT /tasks/{id}` | ✅ |
| `POST /tasks/{id}/start`、`/finish`、`/pause`、`/close` | ✅ 有服务端校验（如 start 要求消耗与剩余不同时为 0） |
| `POST /tasks/{id}/activate`、`/assign` | ❌ 路由不存在，改用 `PUT` 改指派 |
| `GET /products/{id}`、`GET /stories/{id}` | ❌ 403，当前角色无权限 |

## 已知限制

- **任务与 Bug 均无服务端过滤**：`GET /executions/{id}/tasks` 与 `GET /bugs` 都会忽略 `assignedTo` 等参数，只能全量拉取后本地过滤，结果反映的是缓存建立时刻的状态，改完数据用 `refresh: true` 或等 TTL 过期。Bug 全站扫描首次约 10 秒（当前约 9400 条）。
- **覆盖任务与 Bug 域**：产品、需求的接口在当前账号下多为 403，未纳入。
- **写操作会直接落库**：`zentao_task_action` 的 close 在服务端校验较少，客户端侧请自行确认任务号再调用。
