import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { config } from "./config.js";
import { registerTools } from "./tools/index.js";
export function createServer() {
    const server = new McpServer({ name: config.name, version: config.version }, {
        instructions: [
            "TSB Hall admin PC login: mobile + SMS verification code (SendSMS → Authenticate, loginType=VerificationCode, platForm=PC).",
            "When AUTH_ACCOUNT or ACTION_LOG_ACCOUNT is set, default verification code is 123456 unless AUTH_VERIFICATION_CODE overrides.",
            "Optional AUTH_ACCESS_TOKEN / ACTION_LOG_ACCESS_TOKEN skips Authenticate.",
            "Never print verification codes or full accessToken.",
            "App permissions (Tsb.HallErpAdmin.PC): before app_permission_add, Agent MUST AskQuestion for application (exhibition/domestic_sale/export_sales/new_export_sales), clientType (pc/scanner/app/meeting_app), target menu moduleId, then name+code, then confirm.",
            "Use app_permission_prepare_add then app_permission_add with confirmed=true only after user confirms.",
            "New menus: before app_menu_add, AskQuestion for application/clientType/parentId(0=top)/menu(菜单名)/name(组件名)/component(组件路径), then app_menu_prepare_add, show payload, then app_menu_add with confirmed=true.",
            "Menu apiCodeJoins (app权限列, 8-digit codes): app_api_code_scan reads codes from frontend JSDoc; app_api_code_prepare_sync previews the merged UptAppMenu payload; app_api_code_sync writes only with confirmed=true after user reviews the diff. Shared-component codes (source=shared) are NOT auto-merged unless includeSharedCodes=true.",
        ].join(" "),
    });
    registerTools(server);
    return server;
}
//# sourceMappingURL=server.js.map