---
name: c-ui
description: >-
  UI 静态还原：按慕客/截图做页面与交互、本地 mock；并在本阶段处理菜单/按钮权限与操作日志（选品日志跳过）。
  不查 Torna、不对接真接口。Use when /c-ui, or UI 静态还原 / 先做 UI.
disable-model-invocation: true
---

# c-ui · UI 静态还原

**命名约定**：`c-` 前缀；`/c-ui` 显式调用。对接走 `/c-api`；统筹走 `/c-task`。

**范围硬约束**：遵守 `rules/c-change-scope.mdc`（本阶段按「UI 阶段」条款）。

## 本阶段边界（硬）

- **做**：布局/控件/列/文案/交互占位、本地 mock、UI 暂名字段；**菜单/按钮权限登记**；**操作日志**（选品跳过，见下）。
- **不做 / 禁止**：
  - 查 Torna / 验证「接口是否存在」
  - 接真实业务 API、去 mock、字段对账表
  - 因「以后可能有接口」扩范围外控件
  - **把需求中的后端数据规则写进前端**（业务校验/计算/落库/状态流转等，见 `rules/c-change-scope.mdc` 实测模式判例）
  - **未向用户出示明细并获确认前**，调用任何权限/词库写接口（铁律，见下）

## 总原则

- 默认只出方案；改代码与后台写入均须用户显式同意。
- 禁浏览器代查/代建菜单；慕客走 moke-rp；禅道走 zentao；权限走 e-auth；日志走 e-action-log（选品除外）。
- 方案只保留「改什么」。

## 项目归属映射

| 禅道项目 | 本地仓库 | 对外业务口径 |
| --- | --- | --- |
| 25 HALLERP1.0展厅 | E:\TSB\HallErpTenant | 展厅系统 |
| 31 TSBERP1.0 | E:\TSB\TradeErp | 贸易系统 |
| 36 TSBERP2.0 | E:\TSB\NewTradeErpPC | 新贸易系统 |
| 21 Tsb_小竹熊2.0 | E:\TSB\LittleBearPC\tsb | 选品前台 |
| 24 Tsb_小竹熊1.0 | E:\TSB\LittleBearPC\toys-bear-new | 选品后台 |

> **口径与任务归属**：「对外业务口径」仅用于对外交流称呼，不参与仓库判定。当前多数选品前 / 后台需求（含近期询盘工具、AI 工具）的禅道任务都建在 `Tsb_小竹熊2.0` 下；任务挂在 2.0 不代表代码一定在 `LittleBearPC\tsb`，仍以任务名称 / 描述与本地仓现状消歧，不确定时先向用户确认。

非当前仓 → 告知并 `move_agent_to_root`，禁止跨仓改。

## 工作流

### 1. 拉任务（若用户未指定编号/上下文未带任务）

- 有编号 → `zentao_task_get({ id })`。
- 无编号 → `zentao_my_tasks({ refresh: true })` → 陈列勾选（等用户答复）。

### 2. 读任务描述 / 需求 → 前后端拆解 → UI 原型门禁（硬性）

1. 读任务描述/备注；提取**钉钉文档链接**与慕客 RP 或截图。
2. **前后端规则拆解（必做，任何需求来源）**：读完任务描述/用户指令后，按 `rules/c-change-scope.mdc`「前后端规则拆解」逐条归属——**前端交互层**（本阶段可实现）与**后端数据规则**（禁止写进前端）；拿不准对照该 rule「NewTradeErpPC 实测职责模式」判例。
3. **有钉钉文档链接**（用户给出或任务描述/备注含 `alidocs.dingtalk.com`）→ 立即 `dingtalk_doc_read({ url, keywords })` 读正文（读任务描述之后执行；从任务描述提取本次相关的简短连续关键词，走页面查找定位只读相关片段，不默认全篇滚动），与任务描述结合深入理解需求后再拆解。读取失败如实报告并请用户协助，不硬猜。
4. **无慕客且无截图** → 停，要求补充，不得硬猜布局。
5. **有慕客** → moke-rp：`rp_list_pages` → 定位 page → `rp_get_artboard` + `rp_screenshot` → Read PNG。
6. **仅截图** → Read 读图。

### 3. 定位 → 出方案 →（确认后）改代码

- Grep / Glob / Read 同模块已有页；对照慕客，不对照 Torna。
- 允许 UI 暂名 + mock。
- 问是否按方案改代码；确认后 Edit。
- 改 ts*/th*：按 t-erp-page / tsb-page 相关 skills（含前端 `AUTH_CODES`/`hasAuth`、`OP_HEADERS` 接线形态，跟兄弟页）。
- 注释：`// Task #3012: UI 静态还原 …`

### 4. 菜单 / 按钮权限（UI 阶段主责）

改完页面结构后、收尾前执行。先按仓分流。

#### 铁律（任何流程 · 展厅/旧贸易/新贸易）

1. **先**整理明细表发给用户确认。  
2. **仅当用户明确确认**后，才允许调 e-auth **写**工具。  
3. 用户说「不要问了」「直接加」也**不能**跳过明细确认与 `confirmed=true`。  
4. **禁止**浏览器打开 admin 代建菜单/权限。  
5. 权限码 / 菜单关键字段禁止 AI 臆造；须用户确认或与同模块既有证据一致。

#### 明细表（确认前必须给出）

**新菜单（若有）**

| 应用 | 端 | 父级菜单 | 菜单名 | 组件名 | 路由/path | 排序 | 是否激活 | 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

**按钮/功能点（若有）**

| 应用 | 端 | 目标菜单 | 权限名称 name | 调用参数 code | 说明 |
| --- | --- | --- | --- | --- | --- |

无则写「无新菜单」「无按钮权限」。

#### 按仓执行

| 仓 | 应用 application | 做法 |
| --- | --- | --- |
| `HallErpTenant` | `exhibition` | 见下「e-auth 写入」 |
| `TradeErp` | `export_sales` | 同上 |
| `NewTradeErpPC` | `new_export_sales` | 同上 |
| `toys-bear-new`（选品后台） | — | **不调 e-auth**；明细给人手工加（字段：父级、菜单名、组件名与 `dynamicRouting.js` 一致、路由、国际化、排序、是否激活；按钮名称+调用参数；无按钮写「无」） |
| `LittleBearPC\tsb`（选品前台） | — | 不套选品后台手填表；有鉴权跟该仓现状，方案注明 |

默认端：`clientType=pc`，除非用户指定其它端。

#### e-auth 写入（展厅 / 旧贸易 / 新贸易）

用户确认明细后：

1. **按钮/功能点**（已有菜单上加 pList）  
   - AskQuestion：应用、端、目标菜单（`app_permission_list_menus` → moduleId）  
   - `app_permission_prepare_add` → 展示预览  
   - 用户再确认 → `app_permission_add` 且 **`confirmed=true`**

2. **新菜单**（AddAppModule）  
   - AskQuestion：应用、端、父级（`parentId`，0=顶级）、菜单名 `menu`、组件名 `name`（对应 `defineOptions.name`）、组件路径 `component`  
   - `app_menu_prepare_add` → 展示预览（父级、拟提交字段、同级冲突）  
   - 用户再确认 → `app_menu_add` 且 **`confirmed=true`**  
   - 默认：`isEnabled=false`、`isCache=true`、`isIcon=false`、`orderSort=0`（与后台新建一致）；用户另有要求再改  
   - 菜单已存在、只需补按钮 → 走上一节即可。  
   - **禁止**浏览器/手调接口绕过。

3. **菜单「应用权限」列 8 位码**（对接前可先占位；有前端 JSDoc 码时）  
   - 同样：先展示 `app_api_code_prepare_sync` diff → 确认 → `app_api_code_sync(confirmed=true)`。  
   - 无码/未对接完可不做，留给 `/c-api` 检漏。

前端：`AUTH_CODES` / `hasAuth` / `v-auth` 跟同模块；贸易必走页内 `auth.ts`；展厅跟兄弟页。

### 5. 操作日志（UI 阶段主责 · 选品跳过）

| 仓 | 是否做 | roleId / 登记 |
| --- | --- | --- |
| `toys-bear-new` / 选品相关 | **跳过**（不做词库、不检也不写） | — |
| `HallErpTenant` | 做 | 展厅 / 14；`operationLog.ts` |
| `TradeErp` | 做 | 外贸 / 16；`operationLog.ts` |
| `NewTradeErpPC` | 做 | 新外贸 / 17；`opHeaders.ts` |

流程（非选品）：

1. 列出本次真实写操作 / 有关键字查询（不虚构 CRUD）。  
2. 方案给出日志明细（操作页面、操作功能、拟 pageTitle/useTitle）→ **用户确认**。  
3. `lexicon_analyze`（或 search）找相似 → 用户选参考相似或自填。  
4. 确认后 `lexicon_add*`；改删必须 prepare + `confirmed=true`。  
5. 前端按同模块接 `OP_HEADERS` / `resolveOpHeaders`，`pageId` 与词库一致。

## MCP（本阶段）

| 场景 | 必用/可用 | 禁止 |
| --- | --- | --- |
| 任务 | `zentao_*` | — |
| 需求文档 | `dingtalk_doc_read`（用户提供钉钉链接时，读任务描述后执行） | 用它代查禅道/Torna/慕客/admin；读不到硬猜内容 |
| 慕客 | `rp_*` | 浏览器打开慕客 |
| 权限 | e-auth：`app_menu_*` / `app_permission_*`（及确认后的 `app_api_code_*`） | 未确认就写；浏览器代建 |
| 操作日志 | e-action-log：`lexicon_*`（**选品不用**） | 选品仓调用词库 |
| 接口 | — | **禁止** `torna_*` |

## 方案模板

```
## 任务 #<编号> <标题>（UI 静态还原）

### 需求理解（必填）
- 任务描述（+ 文档，如有）：<结合后对本次范围的补充>
- 前端交互层：<本阶段实现>
- 后端数据规则：<不写进前端；接口未提供记【对接问题】/【范围外】>

### 开发方案
- 改动文件：<文件:行>
- 做法：<改什么；含 mock/暂名说明>
- 类型：UI
- 下一阶段：/c-api（对接 Torna；权限/日志本阶段已处理，对接只检漏）

### 菜单/按钮权限
- 明细表：（见上；待用户确认后再写）
- 写入结果：未确认 / 已确认并写入（菜单/按钮分别注明）

### 操作日志
- 选品：跳过
- 其它：明细 + 词库/OP_HEADERS 结果；无写操作写「无」

### 范围外（可选）
- <一行>

### 备注（可选）
- <一行>
```

## 收尾

- 改代码后按 `rules/c-change-scope.mdc`「验证与问题收敛」跑对应仓只读检查并报告结果。
- 按 `rules/c-change-scope.mdc`「收尾复盘与规则写入」做复盘；未经确认不改规则。

- 提示：是否继续 `/c-api` 对接（对接阶段只检权限/日志遗漏，不默认新开登记）。
- 禁止自行 commit / push / 回写禅道，除非用户明确下达。
