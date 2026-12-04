import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAuthTools } from "./auth.js";
import { registerPermissionTools } from "./permission.js";

export function registerTools(server: McpServer): void {
  registerAuthTools(server);
  registerPermissionTools(server);
}
