import { z } from "zod";
import { getAuthStatus, login, sendLoginVerificationCode } from "../api/auth.js";
import { config, DEFAULT_VERIFICATION_CODE } from "../config.js";
function toolError(message) {
    return {
        content: [{ type: "text", text: message }],
        isError: true,
    };
}
function toolJson(data, isError = false) {
    return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        isError,
    };
}
export function registerAuthTools(server) {
    server.registerTool("auth_send_login_sms", {
        title: "Send Login SMS",
        description: "向手机号发送真实短信验证码。日常 MCP 自动登录用固定验证码 123456 即可，一般不必调用本工具。",
        inputSchema: {
            mobile: z.string().optional().describe("可选，默认使用 .env 的 AUTH_ACCOUNT（或 ACTION_LOG_ACCOUNT）"),
        },
    }, async ({ mobile }) => {
        try {
            await sendLoginVerificationCode(mobile);
            return toolJson({ sent: true, mobile: mobile ?? config.account });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("auth_login", {
        title: "Login Hall Admin",
        description: "验证码登录展厅后台 PC。未传 verificationCode 时使用默认 123456（与 .env 的 AUTH_VERIFICATION_CODE 一致）。配置账号后，依赖本包的业务 MCP 会自动登录。",
        inputSchema: {
            verificationCode: z
                .string()
                .optional()
                .describe(`验证码，默认 ${DEFAULT_VERIFICATION_CODE}`),
        },
    }, async ({ verificationCode }) => {
        try {
            const state = await login({
                force: true,
                loginType: "VerificationCode",
                verificationCode: verificationCode ?? DEFAULT_VERIFICATION_CODE,
            });
            return toolJson({
                loggedIn: true,
                mobile: state.mobile,
                name: state.name,
                userId: state.userId,
            });
        }
        catch (error) {
            return toolError(error instanceof Error ? error.message : String(error));
        }
    });
    server.registerTool("auth_status", {
        title: "Auth Status",
        description: "查看当前登录状态，不返回 token 或密码",
        inputSchema: {},
    }, async () => toolJson(getAuthStatus()));
}
//# sourceMappingURL=auth.js.map