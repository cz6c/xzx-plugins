#!/usr/bin/env node
/**
 * moke-mcp 启动器：
 * 1) 加载项目根目录 .env
 * 2) 取得 Cookie（环境变量 > 本地缓存 > 用账号密码自动登录）
 * 3) 启动官方 MCP Server
 * 好处：只需在 .env 配一次账号密码，Cookie 由本脚本自动获取、自动续期。
 */
import { resolveCookie, loadEnv } from "./login.mjs";

const log = (m) => process.stderr.write(`[moke-mcp] ${m}\n`);

// 把 .env 注入 process.env（真实环境变量优先）
for (const [k, v] of Object.entries(loadEnv())) {
  if (process.env[k] === undefined) process.env[k] = v;
}

try {
  const cookie = await resolveCookie({ verbose: true });
  process.env.MOKE_COOKIE = cookie;
} catch (err) {
  log(`⚠️ 自动登录未成功：${err.message}`);
  log("   官方 CLI 将以无 Cookie 状态启动，工具调用会报鉴权错误。");
}

// 让官方 CLI 以 serve 模式启动
process.argv = [process.argv[0], "moke-mcp", "serve"];
await import("./node_modules/@moke-mcp/cli/dist/index.js");
