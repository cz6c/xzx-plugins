# t-zentao-workflow

个人用 Cursor 插件：禅道工作流 Skill（`c-` 前缀）+ 范围约束 Rule + 内置 MCP（密钥随仓同步）。

## 命名约定

本插件新增技能/规则一律 **`c-` 前缀**，便于 `/` 精准引用：

| 调用 | 类型 | 用途 |
| --- | --- | --- |
| `/c-bugfix` | Skill | 禅道 Bug 修复工作流 |
| `/c-task` | Skill | 禅道任务/需求开发工作流 |
| `c-feature-change-scope` | Rule（alwaysApply） | 功能调整范围/对接字段硬约束 |

Skill 默认 `disable-model-invocation: true`，**只有显式 `/` 调用才加载**。

## 包含

| 组件 | 路径 |
| --- | --- |
| Bug 修复 | `skills/c-bugfix/SKILL.md` |
| 任务开发 | `skills/c-task/SKILL.md` |
| 范围约束 | `rules/c-feature-change-scope.mdc` |
| Torna / 操作日志 / 权限 / 禅道 / 慕客 | `mcp/*` + `.env` |

## 安装 / 换机同步

```bash
git clone https://github.com/cz6c/xzx-plugins.git "%USERPROFILE%\.cursor\plugins\local\t-zentao-workflow"
cd "%USERPROFILE%\.cursor\plugins\local\t-zentao-workflow"
npm run setup   # Node >= 20
```

然后 `Developer: Reload Window`。Customize 确认 Skills + Rules + MCP。

勿与全局 `~/.cursor/mcp.json` / 旧 `*.mdc` 工作流规则双开。

## 说明

- MCP 用 `${CURSOR_PLUGIN_ROOT}`；各服务读同目录 `.env`
- `moke-rp` 截图需本机 Chrome / Edge
- **私有仓专用**（含密钥），勿公开发布
