#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config } from "./config.js";
import { registerTools } from "./tools.js";

const log = (...args) => process.stderr.write(`[zentao-mcp] ${args.join(" ")}\n`);

async function main() {
  if (!config.baseUrl) {
    log("缺少 ZENTAO_URL，服务会在调用工具时报错。请在项目根目录的 .env 中配置。");
  }

  const server = new McpServer(
    { name: config.serverName, version: config.serverVersion },
    { capabilities: { tools: {} } },
  );

  registerTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  log(
    `已启动 · 站点 ${config.baseUrl || "(未配置)"} · 账号 ${config.account || "(未配置)"} · ` +
      `${config.readOnly ? "只读模式" : "读写模式"} · 缓存 ${config.cacheTtlSec}s`,
  );

  const shutdown = async () => {
    try {
      await server.close();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  log("启动失败：", err?.stack || err?.message || String(err));
  process.exit(1);
});
