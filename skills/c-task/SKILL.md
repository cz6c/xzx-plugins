---
name: c-task
description: >-
  禅道任务/需求开发工作流：拉待办任务 → 陈列勾选 → UI 原型门禁 → 开发方案 → 用户确认后改代码。
  全程禁浏览器；接口/日志/权限/禅道/慕客必须走本插件 MCP（e-torna、e-action-log、e-auth、zentao、moke-rp）。
  Use when the user invokes /c-task, or explicitly asks to develop 禅道任务 / 我的待办 / 需求开发 workflow.
disable-model-invocation: true
---

# c-task · 禅道任务开发工作流

**命名约定**：本插件技能一律 `c-` 前缀；用 `/c-task` 显式调用。Bug 修复走 `/c-bugfix`。

**配套 Rule**：范围边界、对接字段、UI 事实源全部遵守插件 `rules/c-feature-change-scope.mdc`；本 skill 只规定流程与 MCP。

## 总原则

- **默认只出开发方案**：不改文件、不 git、不回写禅道。
- **代码改动必须由用户显式同意后才动手**。
- **全程禁用浏览器工具**：不用 browser_use、cursor-ide-browser、Playwright；不打开 Torna / 禅道 / admin / 慕客网页；不用对业务页截图验证。只用 Grep / Read / Glob / Edit / Shell 与本插件 MCP。
- **方案只保留「改什么」**。

## 项目归属映射

| 禅道项目 | 本地仓库 |
| --- | --- |
| 25 HALLERP1.0展厅 | E:\TSB\HallErpTenant |
| 31 TSBERP1.0 | E:\TSB\TradeErp |
| 36 TSBERP2.0 | E:\TSB\NewTradeErpPC |
| 21 Tsb_小竹熊2.0 | E:\TSB\LittleBearPC\tsb |
| 24 Tsb_小竹熊1.0 | E:\TSB\LittleBearPC\toys-bear-new |

对应仓库不是当前打开项目时，先告知并切仓，**绝不跨仓库定位**。

## 工作流步骤

### 1. 拉任务列表

- 有编号 → `zentao_task_get({ id })`。
- 无编号 → `zentao_my_tasks({ refresh: true })`。
- 可传 `projectID`；无列表工具时退而 `zentao_executions` 或让用户给编号。

### 2. 陈列 + 用户勾选（硬性门禁）

**必须等用户答复**才能继续。

```
## 我的任务（<项目名> · 迭代名）
站点根：<从 MCP stderr 取>
| # | 链接 | 标题 | 类型 | 状态 |
|---|------|------|------|------|
| 3012 | [打开]({site}/task-view-3012.html) | … | 任务 | 待办 |
```

问：**「勾选哪些需要开发？可以按编号、按类型、或'全部'。」**

### 3. 读详情 → UI 原型门禁 → 定位 → 出方案

1. `zentao_task_get` 读描述、验收标准、备注（空则「待补充」）；提取慕客 RP 链接或截图。
2. **UI 原型门禁（硬性）**：新建页/弹窗/抽屉/列/交互等 UI 任务启用；纯接口对接可跳过。
   - 无慕客且无截图 → 停，要求补充，不得硬猜布局。
   - 有慕客 → **moke-rp**：`rp_list_pages` → 定位 page → `rp_get_artboard` + `rp_screenshot` → Read PNG。
   - 仅本地截图 → Read 读图。
3. Grep / Glob 定位模块，Read 现有代码。
4. 接口对接 → e-torna；UI → 对照慕客画板/截图与同模块结构。
5. **对接强制对账**：UI 可编字段 vs Torna 入参；**UI 有、接口无** →【对接问题】并告知（见 `c-feature-change-scope` 对接字段第 5 条）。
6. 出方案；只改本任务范围。
7. 对接字段以 Torna 为准；UI 布局/文案/列以慕客或用户截图为准。

## MCP（强约束 · 不可降级）

禁止浏览器代查；禁止凭记忆硬猜。namespace 以本插件加载名为准。

| 场景 | 必用工具 |
| --- | --- |
| 接口字段 | `torna_search_api` → `torna_get_api_detail` |
| 操作日志 | `lexicon_*` |
| 权限 | `auth_*` / `app_permission_*` / `app_api_code_*` |
| 任务 | `zentao_task_get` / `zentao_my_tasks` / `zentao_executions` |
| 慕客 | `rp_list_pages` / `rp_get_artboard` / `rp_screenshot` |

NewTradeErpPC：`system=trade_v2`；旧贸易 `trade`；展厅 `exhibition`。

未登录 → 报告 MCP 问题并停止，**不得**改走浏览器登录。

## 方案模板

```
## 任务 #<编号> <标题>

### 开发方案
- 改动文件：<文件:行>
- 做法：<改什么、怎么改。2-5 行片段即可>
- 类型：<UI / 接口对接 / 二者兼有>
- 是否需要后端配合：<是/否/待查 Torna>

### 对接问题（接口对接必填；无则写「无」）

| 页面 | 相关接口 | 缺的入参 | 缺的回参 |
| --- | --- | --- | --- |
| <页面名> | <路径；无则「没有导出接口」> | <缺的入参或 —> | <缺的回参或 —> |

### 范围外（可选）
- <一行，不改代码>

### 备注（可选）
- <需用户补充时一行>
```

## 改代码阶段

- 问：**「是否按方案改代码？可以全部、或指定编号。」** 确认后才 Edit。
- 改 ts*/th* 页：按 t-erp-page / tsb-page 强制顺序读相关 skills 再写。
- 改动区注释：`// Task #3012: <说明>`（模板/样式同理）。
- 改完 typecheck / lint，报告文件与净 diff。

## 收尾

- 提示：是否关 dev server / commit / push / 回写禅道。
- **禁止**自行 commit、push、`zentao_*_update` / `zentao_*_action`，除非用户明确下达。
