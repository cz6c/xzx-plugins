/** 与 Tsb.HallErpAdmin.PC SendSMS 一致：source=2 表示 PC */
export declare const HALL_SMS_SOURCE_PC = 2;
/** messageType=0 表示登录验证码 */
export declare const HALL_SMS_MESSAGE_TYPE_LOGIN = 0;
/**
 * 对齐展厅后台 http 拦截器对 /admin/Auth/Authenticate 追加的客户端信息
 * （见 Tsb.HallErpAdmin.PC/src/utils/http/index.ts + browerInfo.js）
 */
export declare function getHallAuthenticateClientInfo(): {
    screenModel: string;
    browserVersion: string;
    system: string;
    systemVersion: string;
};
//# sourceMappingURL=hallLoginContext.d.ts.map