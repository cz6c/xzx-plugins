# t-zentao-workflow

个人用 Cursor 插件：禅道工作流 Skill（`c-` 前缀）+ 范围约束 Rule + 内置 MCP（密钥随仓同步）。

## 命名约定

本插件新增技能/规则一律 **`c-` 前缀**，便于 `/` 精准引用：

| 调用 | 类型 | 用途 |
| --- | --- | --- |
| `/c-bugfix` | Skill | 禅道 Bug 修复 |
| `/c-ui` | Skill | UI 静态还原 + 权限/日志落地（选品日志跳过；不查 Torna） |
| `/c-api` | Skill | 接口对接（Torna 对账；权限/日志只检漏） |
| `/c-task` | Skill | 统筹：按序 `/c-ui` → `/c-api` |
| `/c-daily-report` | Skill | 工作日报；周末尾一天顺带周报 |
| `c-change-scope` | Rule（alwaysApply） | 统一范围硬约束（含 UI/对接阶段说明） |

Skill 默认 `disable-model-invocation: true`，**只有显式 `/` 调用才加载**。

## 任务线怎么选

```text
只要页面/交互/mock  →  /c-ui
只要接线/对账/去 mock →  /c-api
零散需求两阶段一起  →  /c-task（内部先 Read c-ui 再 Read c-api）
```

## 包含

| 组件 | 路径 |
| --- | --- |
| Bug 修复 | `skills/c-bugfix/SKILL.md` |
| UI 静态还原 | `skills/c-ui/SKILL.md` |
| 接口对接 | `skills/c-api/SKILL.md` |
| 任务统筹 | `skills/c-task/SKILL.md` |
| 日报/周报 | `skills/c-daily-report/SKILL.md` |
| 范围约束 | `rules/c-change-scope.mdc` |
| MCP | `mcp/*` + `.env` |

## 安装 / 换机同步

```bash
git clone https://github.com/cz6c/xzx-plugins.git "%USERPROFILE%\.cursor\plugins\local\t-zentao-workflow"
cd "%USERPROFILE%\.cursor\plugins\local\t-zentao-workflow"
npm run setup   # Node >= 20
```

然后 `Developer: Reload Window`。Customize 确认 Skills + Rules + MCP。

## 说明

- MCP 用 `${CURSOR_PLUGIN_ROOT}`；各服务读同目录 `.env`
- `moke-rp` 截图需本机 Chrome / Edge
- `e-dingtalk` 零密钥、零依赖（Node >= 22）：首次调用弹出独立 Chrome 窗口扫码登录公司钉钉文档，登录态保存在仓库外 `~/.workbuddy/e-dingtalk-profile`，读取后自动关闭窗口；用于让 AI 读取钉钉文档正文
- **私有仓专用**（含密钥），勿公开发布
