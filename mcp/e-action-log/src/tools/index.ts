import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerLexiconTools } from "./lexicon.js";

export function registerTools(server: McpServer): void {
  registerLexiconTools(server);
}
