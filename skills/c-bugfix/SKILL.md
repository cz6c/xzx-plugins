---
name: c-bugfix
description: >-
  禅道 Bug 修复工作流：拉激活 Bug → 陈列勾选 → 方案 → 用户确认后改代码。
  全程禁浏览器代查业务系统；接口/日志/权限/禅道/慕客必须走本插件 MCP（e-torna、e-action-log、e-auth、zentao、moke-rp），钉钉需求文档用 e-dingtalk（独立 profile，无需管理员）。
  Use when the user invokes /c-bugfix, or explicitly asks to fix/list 禅道 Bug / 激活 Bug / bugfix workflow.
disable-model-invocation: true
---

# c-bugfix · 禅道 Bug 修复工作流

**命名约定**：本插件技能一律 `c-` 前缀；用 `/c-bugfix` 显式调用。

**范围硬约束**：一律遵守插件 Rule `rules/c-change-scope.mdc`（Bug/任务/优化统一）；本 skill **不重复**范围条文，只规定流程与 MCP。

## 总原则

- **默认只出修复方案**：不改文件、不 git、不回写禅道。
- **代码改动必须由用户显式同意后才动手**。
- **全程禁用浏览器工具**：不用 browser_use、cursor-ide-browser、Playwright；不打开 Torna / 禅道 / admin / 慕客网页；不用对业务页截图验证。只用 Grep / Read / Glob / Edit / Shell 与本插件 MCP。本插件 `e-dingtalk` 读取用户提供的钉钉需求文档属例外（仍禁止用它代查业务系统）。
- **方案只保留「改什么」**：砍掉根因分析、影响范围、回归点。

## 项目归属映射

| 禅道项目 ID / 名 | 本地仓库 | 对外业务口径 |
| --- | --- | --- |
| 25 HALLERP1.0展厅 | E:\TSB\HallErpTenant | 展厅系统 |
| 31 TSBERP1.0 | E:\TSB\TradeErp | 贸易系统 |
| 36 TSBERP2.0 | E:\TSB\NewTradeErpPC | 新贸易系统 |
| 21 Tsb_小竹熊2.0 | E:\TSB\LittleBearPC\tsb | 选品前台 |
| 24 Tsb_小竹熊1.0 | E:\TSB\LittleBearPC\toys-bear-new | 选品后台 |

> **口径与任务归属**：「对外业务口径」仅用于对外交流称呼，不参与下述仓库判定。当前多数选品前 / 后台需求（含近期询盘工具、AI 工具）的禅道任务都建在 `Tsb_小竹熊2.0` 下；任务挂在 2.0 不代表代码一定在 `LittleBearPC\tsb`，仍以任务名称 / 描述与本地仓现状消歧，不确定时先向用户确认。

1. **所属项目优先**：`zentao_bug_get` 项目命中上表 → 对应仓库。
2. **所属产品兜底**：项目空/0/未映射时，按产品名：`TSBERP2.0`/新外贸/新贸易 → `NewTradeErpPC`；`TSBERP1.0`/旧贸易 → `TradeErp`；`HALL`/展厅 → `HallErpTenant`；`小竹熊2.0`/`Tsb_小竹熊2` → `LittleBearPC\tsb`；`小竹熊1.0`/`Tsb_小竹熊1` → `LittleBearPC\toys-bear-new`。
3. 非当前打开仓库时，先告知并用 `move_agent_to_root` 切仓，**禁止跨仓改代码**。

## 工作流步骤

### 1. 拉 Bug 列表

- 有编号 → `zentao_bug_get({ id })`。
- 无编号 → `zentao_my_bugs({ status: ["active"], limit: 30, refresh: true })`。
- 可传 `projectID` 加速。

### 2. 陈列 + 用户勾选（硬性门禁）

**必须等用户答复**才能继续。

```
## 我的激活 Bug（<项目名>）
站点根：<从 MCP stderr 取>
| # | 链接 | 标题 | 严重 | 优先级 |
|---|------|------|------|--------|
| 10267 | [打开]({site}/bug-view-10267.html) | … | 轻微 | 中 |
```

问：**「勾选哪些需要修？可以按编号、按项目、或'全部'。」**

### 3. 读详情 → UI 原型门禁（按需）→ 定位 → 出方案

1. `zentao_bug_get` 取详情（复现空则「待补充」）；提取钉钉文档链接、慕客链接或截图。
   - **读 Bug 描述之后必做前后端规则拆解**（任何需求来源）：按 `rules/c-change-scope.mdc`「前后端规则拆解」判断问题归属——**前端交互层**可修；**后端数据规则**（校验/计算/落库/状态流转）导致的现象不得用前端冗余逻辑掩盖，应记【对接问题】/【范围外】并请后端确认。拿不准对照该 rule「NewTradeErpPC 实测职责模式」判例。
   - **有钉钉文档地址**（用户给出或描述/备注含 `alidocs.dingtalk.com`）→ `dingtalk_doc_read({ url, keywords })` 读正文（从 Bug 描述提取本次相关的简短连续关键词，优先定位读取相关片段，不默认全篇滚动），与 Bug 描述结合理解需求后再拆解。读取失败如实报告并请用户协助，不硬猜。
2. **UI 原型门禁**：仅对齐设计稿 / UI 样式 / 文案对照原型时启用；纯逻辑/接口/权限跳过。
   - 无慕客且无截图 → 停，要求补充，不得硬猜。
   - 有慕客 → **moke-rp**（或等价）：`rp_list_pages` → `rp_get_artboard` + `rp_screenshot` → Read PNG。
   - 仅本地截图 → Read 读图。
3. Grep / Read / Glob 定位；只改本 Bug 范围。

## MCP（强约束 · 不可降级）

禁止浏览器代查；禁止凭记忆硬猜字段/pageId/权限码。namespace 以本插件加载名为准（`e-torna` / `zentao` / `moke-rp` 等，或 `user-*` / `plugin-*` 等价）。

| 场景 | 必用工具 |
| --- | --- |
| 需求文档 | `dingtalk_doc_read`（用户提供钉钉链接时，读描述后执行；禁止代查业务系统） |
| 接口字段 | `torna_search_api` → `torna_get_api_detail` |
| 操作日志 | `lexicon_*` |
| 权限 | `auth_*` / `app_menu_*` / `app_permission_*` / `app_api_code_*` |
| Bug | `zentao_my_bugs` / `zentao_bug_get` |
| 慕客 | `rp_list_pages` / `rp_get_artboard` / `rp_screenshot` |

NewTradeErpPC 查接口 `system=trade_v2`；旧贸易 `trade`；展厅 `exhibition`。

未登录 → 报告 MCP 问题并停止该步，**不得**改走浏览器登录。

## 方案模板

```
## Bug #<编号> <标题>

### 修复方案
- 改动文件：<文件:行>
- 做法：<改什么、怎么改。2-5 行片段即可>
- 是否需要后端配合：<是/否/待查 Torna>

### 备注（可选）
- <需用户补充时一行>
```

## 改代码阶段

- 问：**「是否按方案改代码？可以全部、或指定编号。」** 确认后才 Edit。
- 改 ts*/th* 页：按 t-erp-page / tsb-page 强制顺序读相关 skills 再写。
- 改动区注释：`// Bug #10462: <说明>`（模板/样式同理）。

## 收尾

- 改完按 `rules/c-change-scope.mdc`「验证与问题收敛」跑对应仓只读检查并报告结果。
- 按 `rules/c-change-scope.mdc`「收尾复盘与规则写入」做复盘；未经确认不改规则。

- 提示：是否关 dev server / commit / push / 回写禅道。
- **禁止**自行 commit、push、`zentao_*_update` / `zentao_*_action`，除非用户明确下达。
