# e-auth MCP Server

TypeScript MCP Server，对接 **Tsb.HallErpAdmin.PC** 同款登录：手机号 + 短信验证码（`SendSMS` → `Authenticate`，`loginType=VerificationCode`，`platForm=PC`）。

凭证只放 `.env`，不要提交仓库。本包可被 `e-action-log` 等业务 MCP 以 npm 依赖方式复用登录逻辑。

## 怎么使用

### 1. 一次性准备

在 `d:\e-auth` 执行：

```bash
copy .env.example .env
npm install
npm run build
```

编辑 `.env`，至少填入手机号：

```env
AUTH_API_BASE_URL=https://api.tsbsoft.com
AUTH_ACCOUNT=your-mobile
API_TIMEOUT_MS=30000
```

配置 `AUTH_ACCOUNT` 后，**自动走验证码登录，固定验证码 `123456`**（可在 `.env` 用 `AUTH_VERIFICATION_CODE` 覆盖）。无需发短信、无需手调 `auth_login`。

与 `e-action-log` 共用 `.env` 时，也可只配 `ACTION_LOG_ACCOUNT` / `ACTION_LOG_API_BASE_URL` 等变量（本包会读取同名 fallback）。

检查登录：

```bash
npm run login:check
```

只应看到手机号、姓名、userId，不会打印 token。

### 2. 在本仓库使用

`.cursor/mcp.json` 已配置 `e-auth`。Reload Window 后在 Settings → MCP 确认绿灯。

### 3. 全局 MCP（所有项目）

编辑 `C:\Users\<用户名>\.cursor\mcp.json`：

```json
{
  "mcpServers": {
    "e-auth": {
      "command": "npx",
      "args": ["tsx", "d:/e-auth/src/index.ts"],
      "envFile": "d:/e-auth/.env"
    }
  }
}
```

### 4. 复制 Skill

```bash
xcopy /E /I d:\e-auth\.cursor\skills\e-auth %USERPROFILE%\.cursor\skills\e-auth
```

## MCP Tools

### 登录

| Tool | 说明 |
|------|------|
| `auth_send_login_sms` | 发送真实短信验证码（日常不用，默认 123456 即可） |
| `auth_login` | 手动验证码登录，默认 123456 |
| `auth_status` | 查看登录状态，不返回 token 或密码 |

### 应用权限（Tsb.HallErpAdmin.PC 应用管理 → 菜单管理）

| Tool | 说明 |
|------|------|
| `app_permission_catalog` | 四应用 + 四端枚举 |
| `app_permission_list_applications` | GetAppTypeList |
| `app_permission_list_menus` | 指定应用/端的菜单与已有 pList |
| `app_permission_prepare_add` | 新增功能点前预览与冲突检查 |
| `app_permission_add` | AddAppPermission（须 `confirmed=true`） |
| `app_menu_prepare_add` | 新建菜单前预览。`menu`=菜单名，`name`=组件名，`component`=组件路径 |
| `app_menu_add` | AddAppModule（须 `confirmed=true`）。`menu`=菜单名，`name`=组件名，`component`=组件路径 |
| `app_menu_prepare_update` | 修改菜单前预览（UptAppMenu）。`menu`=菜单名，`name`=组件名，`component`=组件路径 |
| `app_menu_update` | 修改菜单并回读校验（须 `confirmed=true`） |

Skill 分步 AskQuestion 见 `.cursor/skills/e-auth/hall-app-permission.md`。

## 环境变量

| 变量 | Fallback | 说明 |
|------|----------|------|
| `AUTH_API_BASE_URL` | `ACTION_LOG_API_BASE_URL` | 展厅后台 API |
| `AUTH_ACCOUNT` | `ACTION_LOG_ACCOUNT` | 登录手机号 |
| `AUTH_VERIFICATION_CODE` | `ACTION_LOG_VERIFICATION_CODE` | 默认 `123456` |
| `AUTH_ACCESS_TOKEN` | `ACTION_LOG_ACCESS_TOKEN` | 可选，跳过 Authenticate |
| `API_TIMEOUT_MS` | — | 请求超时 |

## 作为库被其它 MCP 引用

```json
{
  "dependencies": {
    "e-auth-mcp-server": "file:../e-auth"
  }
}
```

```ts
import { ensureToken, withAuthRetry } from "e-auth-mcp-server/auth";
```
