import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";

const NODE = "C:/Users/chenzhibin/.workbuddy/binaries/node/versions/22.23.4-6/node.exe";
const SERVER = "C:/Users/chenzhibin/.cursor/plugins/local/t-zentao-workflow/mcp/e-torna/dist/index.js";
const CWD = "C:/Users/chenzhibin/.cursor/plugins/local/t-zentao-workflow/mcp/e-torna";
const jobPath = process.argv[2];
const job = JSON.parse(fs.readFileSync(jobPath, "utf8"));
const outPath = job.out || "C:/Users/chenzhibin/agent-tools/ai-open-torna-out.json";

const stderrChunks = [];
const transport = new StdioClientTransport({
  command: NODE,
  args: [SERVER],
  cwd: CWD,
  stderr: "pipe",
});
const client = new Client({ name: "grok-bot-torna-client", version: "1.0.0" });

function dump(payload) {
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");
}

try {
  await client.connect(transport);
  if (transport.stderr) {
    transport.stderr.on("data", (buf) => stderrChunks.push(Buffer.from(buf)));
  }
  const listed = job.listTools ? await client.listTools() : null;
  const results = [];
  for (const step of job.steps || []) {
    const result = await client.callTool({ name: step.name, arguments: step.arguments || {} });
    results.push({ name: step.name, arguments: step.arguments || {}, result });
  }
  dump({
    ok: true,
    stderr: Buffer.concat(stderrChunks).toString("utf8"),
    toolNames: listed ? (listed.tools || []).map((t) => t.name) : undefined,
    results,
  });
  process.stdout.write("ok\n");
} catch (err) {
  dump({
    ok: false,
    stderr: Buffer.concat(stderrChunks).toString("utf8"),
    error: String(err?.stack || err),
  });
  process.stderr.write(String(err?.stack || err) + "\n");
  process.exitCode = 1;
} finally {
  try { await client.close(); } catch {}
}
