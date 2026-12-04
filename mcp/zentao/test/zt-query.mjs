import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = "C:/Users/chenzhibin/.cursor/plugins/local/t-zentao-workflow/mcp/zentao";
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(root, "src", "index.js")],
  cwd: root,
  stderr: "inherit",
});
const client = new Client({ name: "zt-query", version: "0.1.0" }, { capabilities: {} });
await client.connect(transport);
const fmt = (res) => (res.content || []).map((c) => c.text || "").join("\n");

const which = process.argv[2] || "whoami";
try {
  if (which === "whoami") console.log(fmt(await client.callTool({ name: "zentao_whoami", arguments: {} })));
  if (which === "all") console.log(fmt(await client.callTool({ name: "zentao_my_tasks", arguments: { status: ["all"], refresh: true, limit: 200 } })));
  if (which === "open") console.log(fmt(await client.callTool({ name: "zentao_my_tasks", arguments: { refresh: true, limit: 200 } })));
  if (which === "exec") console.log(fmt(await client.callTool({ name: "zentao_executions", arguments: {} })));
  if (which === "todos") console.log(fmt(await client.callTool({ name: "zentao_todos", arguments: {} })));
  if (which === "get") console.log(fmt(await client.callTool({ name: "zentao_task_get", arguments: { id: Number(process.argv[3]) } })));
} catch (e) {
  console.log("ERR", e.message);
}
await client.close();
