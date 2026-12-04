import os from "node:os";
/** 与 Tsb.HallErpAdmin.PC SendSMS 一致：source=2 表示 PC */
export const HALL_SMS_SOURCE_PC = 2;
/** messageType=0 表示登录验证码 */
export const HALL_SMS_MESSAGE_TYPE_LOGIN = 0;
/**
 * 对齐展厅后台 http 拦截器对 /admin/Auth/Authenticate 追加的客户端信息
 * （见 Tsb.HallErpAdmin.PC/src/utils/http/index.ts + browerInfo.js）
 */
export function getHallAuthenticateClientInfo() {
    const platform = os.platform();
    if (platform === "win32") {
        return {
            screenModel: "1920x1080",
            browserVersion: "浏览器版本 = e-action-log-mcp",
            system: "windows",
            systemVersion: "Windows NT 10.0",
        };
    }
    if (platform === "darwin") {
        return {
            screenModel: "1920x1080",
            browserVersion: "浏览器版本 = e-action-log-mcp",
            system: "mac",
            systemVersion: "Mac OS X",
        };
    }
    return {
        screenModel: "1920x1080",
        browserVersion: "浏览器版本 = e-action-log-mcp",
        system: "linux",
        systemVersion: "Linux",
    };
}
//# sourceMappingURL=hallLoginContext.js.map