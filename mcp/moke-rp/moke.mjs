#!/usr/bin/env node
/**
 * moke 通用命令行包装：自动准备 Cookie，再转发参数给官方 CLI。
 * 用法示例：
 *   node moke.mjs tool get_metadata "<设计稿URL>"
 *   node moke.mjs tool get_design_context "<设计稿URL>" --format json -o out.json
 *   node moke.mjs tool get_screenshot "<设计稿URL>" -o shot.png
 */
import { resolveCookie, loadEnv } from "./login.mjs";

for (const [k, v] of Object.entries(loadEnv())) {
  if (process.env[k] === undefined) process.env[k] = v;
}

try {
  process.env.MOKE_COOKIE = await resolveCookie({ verbose: false });
} catch (err) {
  process.stderr.write(`[moke] Cookie 获取失败：${err.message}\n`);
}

process.argv = [process.argv[0], "moke-mcp", ...process.argv.slice(2)];
await import("./node_modules/@moke-mcp/cli/dist/index.js");
