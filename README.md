# t-zentao-workflow

个人用 Cursor 插件：禅道 Bug/任务工作流规则 + 内置 MCP（密钥随仓同步，方便多设备）。

## 包含

| 组件 | 路径 |
| --- | --- |
| Bug 修复工作流 | `rules/bugfix-workflow.mdc` |
| 功能调整范围约束 | `rules/feature-change-scope.mdc` |
| 任务开发工作流 | `rules/zentao-task-workflow.mdc` |
| Torna | `mcp/e-torna` + `.env` |
| 操作日志词库 | `mcp/e-action-log` + `.env` |
| 权限后台 | `mcp/e-auth` + `.env` |
| 禅道 | `mcp/zentao` + `.env` |
| 慕客 RP | `mcp/moke-rp` + `.env` |

## 安装 / 换机同步

1. Clone 到本机：

```bash
git clone <你的仓库> "%USERPROFILE%\.cursor\plugins\local\t-zentao-workflow"
```

2. 装依赖（换机必做；本仓已带 `dist/` 与 `.env`，Node **>=20**）：

```bash
cd "%USERPROFILE%\.cursor\plugins\local\t-zentao-workflow"
npm run setup
```

3. Cursor：`Developer: Reload Window`
4. Customize 确认 Rules + MCP（`e-torna` / `e-action-log` / `e-auth` / `zentao` / `moke-rp`）已加载
5. **关掉** 全局 `~/.cursor/mcp.json` 里同名 5 个服务，避免双开
6. **关掉或删除** `~/.cursor/rules/` 里同名 3 条规则，避免双份

## 说明

- MCP 启动路径用 `${CURSOR_PLUGIN_ROOT}`，各服务自行读同目录 `.env`（密钥已入仓，方便私有仓同步）
- `moke-rp` 截图依赖本机 Chrome / Edge；可选同步 `.cookie-cache.json`
- **私有仓专用**，勿公开发布到公开 Marketplace
