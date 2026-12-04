import { type ActionLogLoginType } from "../config.js";
interface AuthState {
    token: string;
    mobile?: string;
    name?: string;
    userId?: number;
}
export interface LoginOptions {
    loginType?: ActionLogLoginType;
    verificationCode?: string;
    force?: boolean;
}
/** Tsb.HallErpAdmin.PC/src/api/user.ts SendSMS + login/index.vue getCode */
export declare function sendLoginVerificationCode(mobile?: string): Promise<void>;
/** Tsb.HallErpAdmin.PC/src/api/user.ts getLogin → /admin/Auth/Authenticate */
export declare function login(options?: LoginOptions): Promise<AuthState>;
export declare function clearAuth(): void;
export declare function getAuthStatus(): {
    loggedIn: boolean;
    mobile: string | undefined;
    name: string | undefined;
    userId: number | undefined;
    apiBaseUrl: string;
    loginType: ActionLogLoginType;
    accountConfigured: boolean;
    hasAccessTokenEnv: boolean;
};
export declare function ensureToken(): Promise<string>;
export declare function withAuthRetry<T>(fn: (token: string) => Promise<T>): Promise<T>;
export {};
//# sourceMappingURL=auth.d.ts.map