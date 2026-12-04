/**
 * 端到端冒烟测试：用官方 SDK 客户端以 stdio 方式拉起本服务，真实调用工具并打印结果。
 * 运行：npm run smoke
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extraArgs = process.argv.slice(2);

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(root, "src", "index.js"), ...extraArgs],
  cwd: root,
  stderr: "inherit",
});

const client = new Client({ name: "zentao-mcp-smoke", version: "0.1.0" }, { capabilities: {} });
await client.connect(transport);

const fmt = (res) => (res.content || []).map((c) => c.text || "").join("\n");
const timed = async (label, fn) => {
  const t = Date.now();
  try {
    const out = await fn();
    console.log(`\n──── ${label} （${Date.now() - t}ms）────\n${out}`);
    return out;
  } catch (err) {
    console.log(`\n──── ${label} 失败（${Date.now() - t}ms）────\n${err.message}`);
  }
};

const { tools } = await client.listTools();
console.log("工具清单：", tools.map((t) => t.name).join(", "));

await timed("zentao_whoami", async () => fmt(await client.callTool({ name: "zentao_whoami", arguments: {} })));

await timed("zentao_executions", async () =>
  fmt(await client.callTool({ name: "zentao_executions", arguments: {} })),
);

const myTasks = await timed("zentao_my_tasks (refresh)", async () =>
  fmt(await client.callTool({ name: "zentao_my_tasks", arguments: { refresh: true, limit: 5 } })),
);

// 二次调用走缓存，验证 TTL 生效
await timed("zentao_my_tasks (cached)", async () =>
  fmt(await client.callTool({ name: "zentao_my_tasks", arguments: { limit: 3 } })),
);

const firstID = /#?\|\s*(\d{3,})\s*\|/.exec(myTasks || "")?.[1];
if (firstID) {
  await timed(`zentao_task_get #${firstID}`, async () =>
    fmt(await client.callTool({ name: "zentao_task_get", arguments: { id: Number(firstID) } })),
  );
}

await timed("zentao_project_map", async () =>
  fmt(await client.callTool({ name: "zentao_project_map", arguments: {} })),
);

await timed("zentao_my_bugs (active, limit 3)", async () =>
  fmt(await client.callTool({ name: "zentao_my_bugs", arguments: { limit: 3 } })),
);

await timed("zentao_users (陈)", async () =>
  fmt(await client.callTool({ name: "zentao_users", arguments: { keyword: "陈" } })),
);

await client.close();
console.log("\n冒烟测试结束。");
