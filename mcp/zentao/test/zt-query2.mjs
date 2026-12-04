import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = "C:/Users/chenzhibin/WorkBuddy/2026-10-20-12-01-33/zentao-mcp";
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(root, "src", "index.js")],
  cwd: root,
  stderr: "inherit",
});
const client = new Client({ name: "zt-query2", version: "0.1.0" }, { capabilities: {} });
await client.connect(transport);
const fmt = (res) => (res.content || []).map((c) => c.text || "").join("\n");

const ids = process.argv.slice(2).map(Number);
for (const id of ids) {
  console.log("\n########## " + id + " ##########");
  console.log(fmt(await client.callTool({ name: "zentao_task_get", arguments: { id } })));
}
await client.close();
