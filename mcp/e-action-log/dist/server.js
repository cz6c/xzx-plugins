import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { config } from "./config.js";
import { registerTools } from "./tools/index.js";
export function createServer() {
    const server = new McpServer({ name: config.name, version: config.version }, {
        instructions: [
            "This server manages TSB ERP operation-log lexicon via Hall admin APIs.",
            "Insert: ask 展厅 or 贸易 → lexicon_analyze → ask 参考相似 or 自行提供 → then add.",
            "Update: ask 展厅 or 贸易 → lexicon_prepare_update → show why and field-by-field changes → ask confirm → lexicon_update with confirmed=true and reason.",
            "Delete: ask 展厅 or 贸易 → lexicon_prepare_remove → show the full record → ask confirm → lexicon_remove with confirmed=true and reason.",
            "Never update or delete without listing the specific info and getting user confirmation.",
            "Insert only PC (type=0). showroom=14, trade=16, new_trade=新外贸 (roleId from env, default 17).",
            "Login: VerificationCode with default 123456 when ACTION_LOG_ACCOUNT is set; optional ACTION_LOG_ACCESS_TOKEN.",
            "Never print verification codes or full accessToken.",
        ].join(" "),
    });
    registerTools(server);
    return server;
}
//# sourceMappingURL=server.js.map