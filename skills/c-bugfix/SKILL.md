---
name: c-bugfix
description: >-
  禅道 Bug 修复工作流：拉激活 Bug → 陈列勾选 → 方案 → 用户确认后改代码。
  全程禁浏览器；接口/日志/权限/禅道/慕客必须走本插件 MCP（e-torna、e-action-log、e-auth、zentao、moke-rp）。
  Use when the user invokes /c-bugfix, or explicitly asks to fix/list 禅道 Bug / 激活 Bug / bugfix workflow.
disable-model-invocation: true
---

# c-bugfix · 禅道 Bug 修复工作流

**命名约定**：本插件技能一律 `c-` 前缀；用 `/c-bugfix` 显式调用。

**配套 Rule**：范围/对接字段硬约束见插件 `rules/c-feature-change-scope.mdc`（任务类变更）；本 skill 内另有 Bug 专用范围约束。

## 范围约束（最高优先级，先锁边界再动手）

1. **只改当前 Bug 对应功能**；非本 Bug 功能：**不对接、不修改、不顺手重构、不「顺带改字段名」**。
2. **公共组件可以改**（如 `TsListView` / `TsToolbar` / `TsColumn` 及 `src/components/Ts*`），以完成当前 Bug 所需为限，不做无关重构。
3. **禁止跨界**：同一页面目录下，其他 Bug/功能的弹窗/抽屉/子功能也不能改。
4. 接口对接、字段对齐、文案、权限、埋点等，先确认归属；越界项只记入【对接问题】，不改代码。
5. **对接禁止加 UI**：对接只接线/对齐已有字段与交互；禁止因接口多字段往已定 UI 新增控件。缺项记【对接问题】。
6. **UI 已有字段 ↔ 接口对账**：修「编辑/批量编辑没传参」类 Bug 时，必须用 e-torna 核对；**UI 有、接口无** → 方案写明并告知用户。细则同 `c-feature-change-scope` / `/c-task`。
7. 当前 Bug 内的依赖可改；其它 `views/ts*` / `views/th*` 默认不动。
8. 写【对接问题】时把「非本 Bug / 未改」标清楚。

## 总原则

- **默认只出修复方案**：不改文件、不 git、不回写禅道。
- **代码改动必须由用户显式同意后才动手**。
- **全程禁用浏览器工具**：不用 browser_use、cursor-ide-browser、Playwright；不打开 Torna / 禅道 / admin / 慕客网页；不用对业务页截图验证。只用 Grep / Read / Glob / Edit / Shell 与本插件 MCP。
- **方案只保留「改什么」**：砍掉根因分析、影响范围、回归点。

## 项目归属映射

| 禅道项目 ID / 名 | 本地仓库 |
| --- | --- |
| 25 HALLERP1.0展厅 | E:\TSB\HallErpTenant |
| 31 TSBERP1.0 | E:\TSB\TradeErp |
| 36 TSBERP2.0 | E:\TSB\NewTradeErpPC |
| 21 Tsb_小竹熊2.0 | E:\TSB\LittleBearPC\tsb |
| 24 Tsb_小竹熊1.0 | E:\TSB\LittleBearPC\toys-bear-new |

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

1. `zentao_bug_get` 取详情（复现空则「待补充」）；提取慕客链接或截图。
2. **UI 原型门禁**：仅对齐设计稿 / UI 样式 / 文案对照原型时启用；纯逻辑/接口/权限跳过。
   - 无慕客且无截图 → 停，要求补充，不得硬猜。
   - 有慕客 → **moke-rp**（或等价）：`rp_list_pages` → `rp_get_artboard` + `rp_screenshot` → Read PNG。
   - 仅本地截图 → Read 读图。
3. Grep / Read / Glob 定位；只改本 Bug 范围。

## MCP（强约束 · 不可降级）

禁止浏览器代查；禁止凭记忆硬猜字段/pageId/权限码。namespace 以本插件加载名为准（`e-torna` / `zentao` / `moke-rp` 等，或 `user-*` / `plugin-*` 等价）。

| 场景 | 必用工具 |
| --- | --- |
| 接口字段 | `torna_search_api` → `torna_get_api_detail` |
| 操作日志 | `lexicon_*` |
| 权限 | `auth_*` / `app_permission_*` / `app_api_code_*` |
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
- 改完 typecheck / lint，报告文件与净 diff。

## 收尾

- 提示：是否关 dev server / commit / push / 回写禅道。
- **禁止**自行 commit、push、`zentao_*_update` / `zentao_*_action`，除非用户明确下达。
