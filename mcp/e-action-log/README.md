# e-action-log MCP Server

TypeScript MCP Server，对接展厅后台「应用管理 → 操作日志词库管理」。

登录与 **Tsb.HallErpAdmin.PC** 一致：手机号 + 短信验证码（`SendSMS` → `Authenticate`，`loginType=VerificationCode`，`platForm=PC`），再调用词库接口。凭证只放 `.env`，不要提交仓库。

只写 **PC 端**。展厅 `roleId=14`，贸易 `roleId=16`，新外贸 `system=new_trade`（默认 `roleId=17`，见 `ACTION_LOG_NEW_TRADE_ROLE_ID`）。

## 怎么使用

### 1. 一次性准备

在 `d:\e-action-log` 执行：

```bash
copy .env.example .env
npm install
npm run build
```

编辑 `.env`，至少填入手机号（不要提交 Git）：

```env
ACTION_LOG_API_BASE_URL=https://api.tsbsoft.com
ACTION_LOG_ACCOUNT=your-mobile
ACTION_LOG_DEFAULT_ROLE_ID=14
API_TIMEOUT_MS=30000
```

配置 `ACTION_LOG_ACCOUNT` 后，**自动走验证码登录，固定验证码 `123456`**（可在 `.env` 用 `ACTION_LOG_VERIFICATION_CODE` 覆盖）。无需发短信、无需手调 `lexicon_login`。

检查登录：

```bash
npm run login:check
```

只应看到手机号、姓名、userId，不会打印 token。

### 2. 在本仓库使用

本仓库已有 `.cursor/mcp.json`：

```json
{
  "mcpServers": {
    "e-action-log": {
      "command": "npx",
      "args": ["tsx", "${workspaceFolder}/src/index.ts"],
      "envFile": "${workspaceFolder}/.env"
    }
  }
}
```

1. 用 Cursor 打开 `d:\e-action-log`
2. Reload Window
3. Settings → MCP，确认 `e-action-log` 绿灯

在 Agent 对话里直接说业务即可，例如：

- 查一下展厅词库里有没有「公开见客」
- 给贸易系统插入一条：操作页面 xxx，操作功能 新增
- 把 id=666 的常规标题改成 ……
- 删除 id=666 这条词库

首次调用词库接口时会自动 `Authenticate(VerificationCode, 123456)`；也可手调 `lexicon_login` 或配置 `ACTION_LOG_ACCESS_TOKEN`。

### 3. 在贸易 / 展厅业务项目里用

当前仓库的 MCP 配置只对打开 `e-action-log` 时生效。要在 `Tsb.TradeErp.PC`、`Tsb.Hall` 等项目里用，选下面一种。

**方式 A：全局 MCP（推荐，所有项目都能用）**

编辑 `C:\Users\<用户名>\.cursor\mcp.json`，与现有 `e-apis` 并列加上：

```json
{
  "mcpServers": {
    "e-action-log": {
      "command": "npx",
      "args": ["tsx", "d:/e-action-log/src/index.ts"],
      "envFile": "d:/e-action-log/.env"
    }
  }
}
```

**方式 B：只给某个业务项目**

把 `mcp-config.other-project.json` 复制到该项目的 `.cursor/mcp.json`（需先 `npm run build`）：

```json
{
  "mcpServers": {
    "e-action-log": {
      "command": "node",
      "args": ["d:/e-action-log/dist/index.js"],
      "envFile": "d:/e-action-log/.env"
    }
  }
}
```

Windows 路径用正斜杠 `d:/e-action-log/...`。配完后 Reload Window，确认绿灯。

### 4. 复制 Skill（推荐）

Skill 告诉 Agent 插入 / 编辑 / 删除必须先询问。全局 skill 已建议放到：

```bash
xcopy /E /I d:\e-action-log\.cursor\skills\e-action-log %USERPROFILE%\.cursor\skills\e-action-log
```

或复制到业务项目：

```bash
xcopy /E /I d:\e-action-log\.cursor\skills\e-action-log .cursor\skills\e-action-log
```

### 5. Agent 会怎么走（写操作门禁）

| 操作 | Agent 必须先问你 |
|------|------------------|
| 插入 | 展厅 / 贸易 / 新外贸 → 拉全量找相似 → 参考相似，还是你自己提供 |
| 编辑 | 展厅 / 贸易 / 新外贸 → 列出原因和字段原值/新值 → 确认才改 |
| 删除 | 展厅 / 贸易 / 新外贸 → 列出整条信息 → 确认才删 |

说「不要问了」「直接改 / 删」也不能跳过。未确认不得调用写入接口。不考虑 APP、洽谈室。

### 6. 验证

1. Reload Window
2. Settings → MCP → `e-action-log` 绿灯
3. Agent 里说：`查一下展厅词库前 5 条`

本地调试（可选）：

```bash
npm run inspect
npm run dev
```

## 功能

| Tool | 说明 |
|------|------|
| `lexicon_send_login_sms` | 发送真实短信验证码（日常不用，默认 123456 即可） |
| `lexicon_login` | 手动验证码登录，默认 123456 |
| `lexicon_auth_status` | 查看登录状态，不返回 token 或密码 |
| `lexicon_list_systems` | 展厅 14 / 贸易 16 / 新外贸；插入固定 PC 端 |
| `lexicon_list_apps` | 查询应用管理 |
| `lexicon_list` | 分页查询后台词库（仅 PC） |
| `lexicon_search` | 按关键词检索后台词库（仅 PC） |
| `lexicon_list_all` | 拉取某系统全部 PC 词库 |
| `lexicon_analyze` | 拉全量并分析相似词条，插入前必调 |
| `lexicon_add` | 新增一条 |
| `lexicon_add_batch` | 批量新增 |
| `lexicon_prepare_update` | 编辑前必调：列出原因和字段变更 |
| `lexicon_update` | 编辑。必须先询问并 `confirmed=true` |
| `lexicon_prepare_remove` | 删除前必调：列出将删除的具体信息 |
| `lexicon_remove` | 删除。必须先询问并 `confirmed=true` |

这些 Tool 由 Agent 调用，日常在对话里用自然语言即可。

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `ACTION_LOG_API_BASE_URL` | `https://api.tsbsoft.com` | 展厅后台 API |
| `ACTION_LOG_ACCOUNT` | — | 登录手机号 |
| `ACTION_LOG_VERIFICATION_CODE` | `123456` | 验证码登录固定码 |
| `ACTION_LOG_ACCESS_TOKEN` | — | 可选，浏览器 Cookie `authorized-token` 中的 accessToken |
| `ACTION_LOG_DEFAULT_ROLE_ID` | `14` | 仅查询未指定系统时的默认 roleId，插入不可用 |
| `API_TIMEOUT_MS` | `30000` | 请求超时 |

## 项目结构

```
src/
├── index.ts
├── server.ts
├── config.ts
├── api/
│   ├── types.ts
│   ├── http.ts
│   ├── auth.ts
│   └── lexicon.ts
├── lexicon/
│   ├── systems.ts
│   ├── types.ts
│   ├── similar.ts
│   ├── diff.ts
│   └── store.ts
└── tools/
    ├── index.ts
    └── lexicon.ts
.cursor/
├── mcp.json
└── skills/e-action-log/SKILL.md
```
