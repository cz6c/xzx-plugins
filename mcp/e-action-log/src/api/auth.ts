import { DEFAULT_VERIFICATION_CODE, refreshEnv, type ActionLogLoginType } from "../config.js";
import {
  getHallAuthenticateClientInfo,
  HALL_SMS_MESSAGE_TYPE_LOGIN,
  HALL_SMS_SOURCE_PC,
} from "./hallLoginContext.js";
import { ApiError, assertSuccess, postJson } from "./http.js";
import type { AuthenticateData } from "./types.js";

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

let authState: AuthState | null = null;
let loginTask: Promise<AuthState> | null = null;

function formatLoginError(error: unknown, loginType: ActionLogLoginType): Error {
  if (!(error instanceof Error)) {
    return new Error(String(error));
  }
  if (/验证码失效/.test(error.message)) {
    return new Error(
      `${error.message}。请先调用 lexicon_send_login_sms 重新获取验证码，再在 lexicon_login 传入 verificationCode。`,
    );
  }
  if (loginType === "VerificationCode" && /用户名或密码错误/.test(error.message)) {
    return new Error(
      `${error.message}。请确认验证码是否正确且未过期；流程与展厅后台 PC 登录一致：SendSMS → Authenticate(VerificationCode)。`,
    );
  }
  if (loginType === "Password" && /用户名或密码错误/.test(error.message)) {
    return new Error(
      `${error.message}。展厅后台 PC 已改为验证码登录，请去掉 ACTION_LOG_LOGIN_TYPE=Password，改用 lexicon_send_login_sms + verificationCode。`,
    );
  }
  return error;
}

function requireCredentials(loginType: ActionLogLoginType, verificationCode?: string): void {
  const cfg = refreshEnv();
  if (cfg.accessToken.trim()) {
    return;
  }
  if (!cfg.account) {
    throw new Error("未配置登录手机号，请在 .env 设置 ACTION_LOG_ACCOUNT");
  }
  if (loginType === "VerificationCode") {
    const code = verificationCode?.trim() || cfg.verificationCode.trim();
    if (!code) {
      throw new Error(
        `未配置验证码。默认应使用 ${DEFAULT_VERIFICATION_CODE}，或在 .env 设置 ACTION_LOG_VERIFICATION_CODE。`,
      );
    }
    return;
  }
  if (!cfg.password) {
    throw new Error("密码登录需在 .env 设置 ACTION_LOG_PASSWORD，并设置 ACTION_LOG_LOGIN_TYPE=Password");
  }
}

/** 与 login/index.vue → loginByUsername 入参一致，并附带 http 拦截器中的浏览器信息 */
function buildHallAuthenticateBody(
  cfg: ReturnType<typeof refreshEnv>,
  loginType: ActionLogLoginType,
  verificationCode?: string,
): Record<string, string> {
  const client = getHallAuthenticateClientInfo();
  const body: Record<string, string> = {
    mobile: cfg.account,
    platForm: "PC",
    loginType,
    ...client,
  };
  if (loginType === "VerificationCode") {
    body.verificationCode = verificationCode?.trim() || cfg.verificationCode.trim();
  } else {
    body.password = cfg.password;
  }
  return body;
}

function applyAuthState(data: AuthenticateData, cfg: ReturnType<typeof refreshEnv>): AuthState {
  const token = data?.accessToken;
  if (!token) {
    throw new Error("登录成功但未返回 accessToken");
  }
  return {
    token,
    mobile: data.userInfo?.mobile ?? cfg.account,
    name: data.userInfo?.name ?? data.userInfo?.nickName,
    userId: data.userInfo?.id,
  };
}

/** Tsb.HallErpAdmin.PC/src/api/user.ts SendSMS + login/index.vue getCode */
export async function sendLoginVerificationCode(mobile?: string): Promise<void> {
  const cfg = refreshEnv();
  const targetMobile = mobile?.trim() || cfg.account;
  if (!targetMobile) {
    throw new Error("未配置 ACTION_LOG_ACCOUNT，无法发送验证码");
  }
  const result = await postJson<boolean>("/admin/SMS/SendSMS", {
    mobile: targetMobile,
    source: HALL_SMS_SOURCE_PC,
    messageType: HALL_SMS_MESSAGE_TYPE_LOGIN,
  });
  assertSuccess(result, "发送登录验证码");
}

/** Tsb.HallErpAdmin.PC/src/api/user.ts getLogin → /admin/Auth/Authenticate */
export async function login(options: LoginOptions = {}): Promise<AuthState> {
  const force = options.force ?? false;
  if (authState && !force) {
    return authState;
  }
  if (loginTask && !force) {
    return loginTask;
  }

  const cfg = refreshEnv();
  const loginType = options.loginType ?? cfg.loginType;
  requireCredentials(loginType, options.verificationCode);

  const envToken = cfg.accessToken.trim();
  if (envToken && !force) {
    authState = {
      token: envToken,
      mobile: cfg.account,
    };
    return authState;
  }

  loginTask = (async () => {
    try {
      const result = await postJson<AuthenticateData>(
        "/admin/Auth/Authenticate",
        buildHallAuthenticateBody(cfg, loginType, options.verificationCode),
      );
      const data = assertSuccess(result, "登录");
      authState = applyAuthState(data, cfg);
      return authState;
    } catch (error) {
      throw formatLoginError(error, loginType);
    }
  })();

  try {
    return await loginTask;
  } finally {
    loginTask = null;
  }
}

export function clearAuth(): void {
  authState = null;
}

export function getAuthStatus() {
  const cfg = refreshEnv();
  return {
    loggedIn: Boolean(authState?.token),
    mobile: authState?.mobile,
    name: authState?.name,
    userId: authState?.userId,
    apiBaseUrl: cfg.actionLogApiBaseUrl,
    loginType: cfg.loginType,
    accountConfigured: Boolean(
      cfg.accessToken.trim() ||
        (cfg.account &&
          (cfg.verificationCode.trim() ||
            cfg.loginType === "VerificationCode" ||
            (cfg.loginType === "Password" && cfg.password))),
    ),
    hasAccessTokenEnv: Boolean(cfg.accessToken.trim()),
  };
}

export async function ensureToken(): Promise<string> {
  const state = await login();
  return state.token;
}

export async function withAuthRetry<T>(fn: (token: string) => Promise<T>): Promise<T> {
  const token = await ensureToken();
  try {
    return await fn(token);
  } catch (error) {
    const unauthorized =
      (error instanceof ApiError && (error.status === 401 || error.status === 403)) ||
      (error instanceof Error && /401|403|未登录|登录失效|token/i.test(error.message));
    if (!unauthorized) {
      throw error;
    }
    clearAuth();
    const nextToken = (await login({ force: true })).token;
    return fn(nextToken);
  }
}
