/** MCP 启动时 cwd 可能不是仓库根目录，固定以本包根目录为准 */
export declare const projectRoot: string;
export declare function loadDotEnv(): void;
export type AuthLoginType = "Password" | "VerificationCode";
/** 未配置验证码环境变量时用于登录的默认值 */
export declare const DEFAULT_VERIFICATION_CODE = "123456";
export interface ServerConfig {
    name: string;
    version: string;
    timeoutMs: number;
    apiBaseUrl: string;
    account: string;
    password: string;
    accessToken: string;
    loginType: AuthLoginType;
    verificationCode: string;
}
/** 登录前重新读 .env，避免 MCP 工作目录变化导致读不到账号 */
export declare function refreshEnv(): ServerConfig;
export declare const config: ServerConfig;
//# sourceMappingURL=config.d.ts.map