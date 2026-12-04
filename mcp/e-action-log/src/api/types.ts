export interface ApiResult<T = unknown> {
  success?: boolean;
  code?: number;
  message?: string | Record<string, unknown>;
  data?: T;
  extras?: unknown;
  timestamp?: number;
}

export interface AuthenticateData {
  accessToken?: string;
  userInfo?: {
    id?: number;
    name?: string;
    nickName?: string;
    mobile?: string;
    roleId?: string | number;
  };
  isLogin?: boolean;
}

export interface LexiconRemoteItem {
  id?: number;
  pageTitle?: string;
  useTitle?: string;
  routineTitle?: string;
  regexTitle?: string;
  regexTitle1?: string;
  isSplit?: boolean;
  isRepeat?: boolean;
  isMany?: boolean;
  isKeyWord?: boolean;
  roleId?: number;
  type?: number;
}

export interface LexiconPageData {
  totalCount?: number;
  items?: LexiconRemoteItem[];
}

export interface LexiconWritePayload {
  id?: number;
  pageTitle: string;
  useTitle: string;
  routineTitle?: string;
  regexTitle?: string;
  regexTitle1?: string;
  isSplit?: boolean;
  isRepeat?: boolean;
  isMany?: boolean;
  isKeyWord?: boolean;
  roleId: number;
  type?: number;
}

export const LEXICON_PAGE_TITLE = "应用管理-操作日志词库管理";

export const LEXICON_TYPES = [{ id: 0, name: "PC端" }] as const;
