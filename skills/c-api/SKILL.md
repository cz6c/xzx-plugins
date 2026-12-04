---
name: c-api
description: >-
  接口对接：以 Torna 为字段事实源，对齐 UI 暂名、接线、去 mock、UI↔接口对账；禁止因接口多字段加 UI。
  Use when the user invokes /c-api, or explicitly asks for 接口对接 / 对齐 Torna / 去 mock / 字段对账.
disable-model-invocation: true
---

# c-api · 接口对接

**命名约定**：`c-` 前缀；`/c-api` 显式调用。UI 静态还原走 `/c-ui`；统筹走 `/c-task`。

**范围硬约束**：遵守 `rules/c-change-scope.mdc`（本阶段按其中「对接阶段」条款）。

## 本阶段边界（硬）

- **做**：e-torna 查字段；UI 暂名 → 接口字段名；接线/取数；去 mock；UI 可编字段 ↔ 入参对账；按需权限码/操作日志。
- **不做 / 禁止**：
  - 因接口多字段、旧系统有字段而**新增**控件/筛选项（记【对接问题】/【范围外】）
  - 无 UI 可编字段时硬猜布局（应先 `/c-ui` 或用户确认「仅对接已有页」）

## 总原则

- 默认只出方案；改代码须用户显式同意。
- 禁浏览器代查；接口只认 e-torna MCP 回执。
- 方案只保留「改什么」。

## 项目归属映射

| 禅道项目 | 本地仓库 |
| --- | --- |
| 25 HALLERP1.0展厅 | E:\TSB\HallErpTenant |
| 31 TSBERP1.0 | E:\TSB\TradeErp |
| 36 TSBERP2.0 | E:\TSB\NewTradeErpPC |
| 21 Tsb_小竹熊2.0 | E:\TSB\LittleBearPC\tsb |
| 24 Tsb_小竹熊1.0 | E:\TSB\LittleBearPC\toys-bear-new |

非当前仓 → 告知并切仓。NewTradeErpPC 查接口 `system=trade_v2`；旧贸易 `trade`；展厅 `exhibition`。

## 工作流

### 1. 拉任务 / 确认范围

- 有编号 → `zentao_task_get`；无则列表勾选。
- 写清本次对接边界（1～3 条）；列出目标页已有可编字段。

### 2. Torna 对账（强制）

1. `torna_search_api` → 唯一命中取详情 / 多命中先给候选表让用户确认 → `torna_get_api_detail`。
2. **UI 有、接口无** →【对接问题】四列表并告知；禁止静默漏传。
3. **接口有、UI 无** → 不扩 UI。
4. UI 暂名必须改为接口字段名。

### 3. 出方案 →（确认后）改代码

- 问是否按方案改代码；确认后 Edit。
- 改 ts*/th*：按 t-erp-page / tsb-page 相关 skills（api/type/列字段名对齐）。
- 注释：`// Task #3012: 接口对接 …`
- 按需：`lexicon_*`、权限 MCP。

## MCP（本阶段）

| 场景 | 必用 |
| --- | --- |
| 任务 | `zentao_*` |
| 接口 | `torna_search_api` → `torna_get_api_detail` |
| 日志/权限 | 按需 `lexicon_*` / `auth_*` / `app_*` |
| 慕客 | 一般不需要；仅核对文案且无本地图时可用 |

未登录 → 报告 MCP 问题并停止，不得改走浏览器登录。

## 方案模板

```
## 任务 #<编号> <标题>（接口对接）

### 开发方案
- 改动文件：<文件:行>
- 做法：<改什么；含暂名→接口字段、去 mock>
- 类型：接口对接
- 是否需要后端配合：<是/否/待查 Torna>

### 对接问题（必填；无则写「无」）

| 页面 | 相关接口 | 缺的入参 | 缺的回参 |
| --- | --- | --- | --- |
| <页面名> | <路径；无则「没有导出接口」> | <或缺 —> | <或缺 —> |

### 范围外（可选）
- <一行>

### 备注（可选）
- <一行>
```

## 收尾

- 禁止自行 commit / push / 回写禅道，除非用户明确下达。
