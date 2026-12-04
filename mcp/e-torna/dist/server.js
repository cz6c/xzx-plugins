import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { config } from "./config.js";
import { registerTornaTools } from "./tools/torna.js";
export function createServer() {
    const server = new McpServer({ name: config.name, version: config.version }, {
        instructions: [
            "TSB Torna API docs (read-only): torna_search_api(system+query[, moduleName, method]) returns candidates; unique hit includes detail, multiple hits MUST be shown to the user as a table (应用模块/业务目录/接口名称/方法/路径/文档ID) for confirmation.",
            "torna_get_api_detail(docId) returns fields exactly as documented; never rename fields by meaning.",
            "Auth: TORNA_TOKEN (X-Token from browser) or TORNA_ACCOUNT/TORNA_PASSWORD via POST /system/login.",
            "Read-only whitelist; debug/mock/edit/delete endpoints are blocked.",
        ].join(" "),
    });
    registerTornaTools(server);
    return server;
}
//# sourceMappingURL=server.js.map