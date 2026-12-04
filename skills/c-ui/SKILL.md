---
name: c-ui
description: >-
  UI 静态还原：按慕客/截图做页面、弹窗、抽屉、列、交互与本地 mock；不查 Torna、不对接真接口。
  Use when the user invokes /c-ui, or explicitly asks for UI 静态还原 / 按设计稿做页面 / 先做 UI 不做对接.
disable-model-invocation: true
---

# c-ui · UI 静态还原

**命名约定**：`c-` 前缀；`/c-ui` 显式调用。对接走 `/c-api`；统筹（先 UI 后对接）走 `/c-task`。

**范围硬约束**：遵守 `rules/c-change-scope.mdc`（本阶段按其中「UI 阶段」条款）。

## 本阶段边界（硬）

- **做**：布局/控件/列/文案/交互占位、本地 mock、UI 暂名字段、按钮占位（可不接真权限码）。
- **不做 / 禁止**：
  - 查 Torna / 验证「接口是否存在」
  - 接真实 API、去 mock、字段对账表
  - 因「以后可能有接口」扩范围外控件

## 总原则

- 默认只出方案；改代码须用户显式同意。
- 禁浏览器代查；慕客走 moke-rp；禅道走 zentao MCP。
- 方案只保留「改什么」。

## 项目归属映射

| 禅道项目 | 本地仓库 |
| --- | --- |
| 25 HALLERP1.0展厅 | E:\TSB\HallErpTenant |
| 31 TSBERP1.0 | E:\TSB\TradeErp |
| 36 TSBERP2.0 | E:\TSB\NewTradeErpPC |
| 21 Tsb_小竹熊2.0 | E:\TSB\LittleBearPC\tsb |
| 24 Tsb_小竹熊1.0 | E:\TSB\LittleBearPC\toys-bear-new |

非当前仓 → 告知并 `move_agent_to_root`，禁止跨仓改。

## 工作流

### 1. 拉任务（若用户未指定编号/上下文未带任务）

- 有编号 → `zentao_task_get({ id })`。
- 无编号 → `zentao_my_tasks({ refresh: true })` → 陈列勾选（等用户答复）。

### 2. UI 原型门禁（硬性）

1. 读任务描述/备注；提取慕客 RP 或截图。
2. **无慕客且无截图** → 停，要求补充，不得硬猜布局。
3. **有慕客** → moke-rp：`rp_list_pages` → 定位 page → `rp_get_artboard` + `rp_screenshot` → Read PNG。
4. **仅截图** → Read 读图。

### 3. 定位 → 出方案 →（确认后）改代码

- Grep / Glob / Read 同模块已有页；对照慕客，不对照 Torna。
- 允许 UI 暂名 + mock。
- 问是否按方案改代码；确认后 Edit。
- 改 ts*/th*：按 t-erp-page / tsb-page 相关 skills。
- 注释：`// Task #3012: UI 静态还原 …`

## MCP（本阶段）

| 场景 | 必用 | 禁止 |
| --- | --- | --- |
| 任务 | `zentao_task_get` / `zentao_my_tasks` | — |
| 慕客 | `rp_*` | 浏览器打开慕客 |
| 接口 | — | **禁止** `torna_*` |

## 方案模板

```
## 任务 #<编号> <标题>（UI 静态还原）

### 开发方案
- 改动文件：<文件:行>
- 做法：<改什么；含 mock/暂名说明>
- 类型：UI
- 下一阶段：/c-api（对接时再对齐 Torna 字段）

### 范围外（可选）
- <一行>

### 备注（可选）
- <一行>
```

## 收尾

- 提示：是否继续 `/c-api` 对接。
- 禁止自行 commit / push / 回写禅道，除非用户明确下达。
