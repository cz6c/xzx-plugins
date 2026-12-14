---
name: c-task
description: >-
  禅道任务统筹：拉待办 → 勾选 → 按序执行 /c-ui（静态还原）再 /c-api（接口对接）；适合零散需求一次做完两阶段。
  单阶段请直接用 /c-ui 或 /c-api。Bug 修复用 /c-bugfix。
  Use when the user invokes /c-task, or asks to 完整做任务 / 先 UI 再对接 / 统筹开发.
disable-model-invocation: true
---

# c-task · 任务统筹（UI → API）

**命名约定**：`c-` 前缀；`/c-task` 显式调用。

**定位**：编排器，**不重复**写 UI/对接细则。细则以插件内 skill 为准：

1. 先 **Read** 并严格执行 `skills/c-ui/SKILL.md`
2. 再 **Read** 并严格执行 `skills/c-api/SKILL.md`

**范围硬约束**：`rules/c-change-scope.mdc`。

## 何时用哪个

| 场景 | 调用 |
| --- | --- |
| 只要静态还原 | `/c-ui` |
| 只要对接（UI 已有） | `/c-api` |
| 零散需求，两阶段一起做 | `/c-task`（本 skill） |
| Bug | `/c-bugfix` |

## 总原则

- 默认每阶段先出方案；**每阶段改代码都须用户显式同意**（UI 确认过 ≠ API 已授权）。
- 禁浏览器代查；只用 Grep / Read / Glob / Edit / Shell + 本插件 MCP。
- 方案只保留「改什么」。

## 项目归属映射

| 禅道项目 | 本地仓库 |
| --- | --- |
| 25 HALLERP1.0展厅 | E:\TSB\HallErpTenant |
| 31 TSBERP1.0 | E:\TSB\TradeErp |
| 36 TSBERP2.0 | E:\TSB\NewTradeErpPC |
| 21 Tsb_小竹熊2.0 | E:\TSB\LittleBearPC\tsb |
| 24 Tsb_小竹熊1.0 | E:\TSB\LittleBearPC\toys-bear-new |

非当前仓 → 告知并切仓。

## 统筹步骤

### 1. 拉任务 + 勾选（硬性门禁）

- 有编号 → `zentao_task_get({ id })`。
- 无编号 → `zentao_my_tasks({ refresh: true })`。

```
## 我的任务（<项目名> · 迭代名）
站点根：<从 MCP stderr 取>
| # | 链接 | 标题 | 类型 | 状态 |
|---|------|------|------|------|
| 3012 | [打开]({site}/task-view-3012.html) | … | 任务 | 待办 |
```

问：**「勾选哪些需要开发？可以按编号、按类型、或'全部'。」** 未答复不得继续。

### 2. 阶段裁剪（可问一句）

对已勾选任务，默认 **UI → API** 全跑。若用户声明「只要 UI」或「只要对接」→ 只跑对应阶段，并说明跳过原因。

纯对接且页面已存在：可跳过 `/c-ui`，直接按 `/c-api`。  
纯 UI / 无对接点：跑完 `/c-ui` 后停，提示无需 `/c-api`。

### 3. 按序执行（每个任务）

对每个勾选任务：

1. **阶段 A · UI**  
   - Read `skills/c-ui/SKILL.md`，按该文件执行（慕客门禁、UI 改代码、**菜单/按钮权限、操作日志**）。  
   - **禁止**本阶段查 Torna。  
   - 权限/词库写入前必须先给用户明细并获确认（铁律）。选品跳过操作日志。  
   - 本阶段完成（或用户确认跳过）后再进入 B。

2. **阶段 B · API**  
   - Read `skills/c-api/SKILL.md`，按该文件执行（Torna 对账、对接问题表、确认后改代码、**权限/日志仅检漏**）。  
   - **禁止**因接口多字段加 UI；**默认不**在本阶段新开权限/词库登记。

同一任务两阶段的方案可分开发、分次确认；不要合成一份「又 UI 又对接」导致阶段边界模糊。

### 4. 收尾

- 汇总：各任务完成了 UI / API / 跳过项与【对接问题】。
- 禁止自行 commit / push / 回写禅道，除非用户明确下达。
