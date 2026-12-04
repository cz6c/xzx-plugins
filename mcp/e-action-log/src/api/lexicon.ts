import { assertSuccess, postJson } from "./http.js";
import { withAuthRetry } from "./auth.js";
import {
  LEXICON_PAGE_TITLE,
  type LexiconPageData,
  type LexiconRemoteItem,
  type LexiconWritePayload,
} from "./types.js";

export interface ListLexiconInput {
  roleId: number;
  type?: number;
  keyWord?: string;
  skipCount?: number;
  maxResultCount?: number;
}

const allCache = new Map<number, { at: number; totalCount: number; items: LexiconRemoteItem[] }>();
const CACHE_MS = 5 * 60_000;

export function clearLexiconCache(roleId?: number): void {
  if (typeof roleId === "number") {
    allCache.delete(roleId);
    return;
  }
  allCache.clear();
}

export async function listRemoteLexicon(input: ListLexiconInput): Promise<{
  totalCount: number;
  items: LexiconRemoteItem[];
}> {
  return withAuthRetry(async (token) => {
    const result = await postJson<LexiconPageData>(
      "/admin/Application/GetBeHaviorLogRegexPage",
      {
        roleId: input.roleId,
        type: 0,
        keyWord: input.keyWord,
        skipCount: input.skipCount ?? 1,
        maxResultCount: input.maxResultCount ?? 100,
      },
      {
        token,
        pageTitle: input.keyWord ? LEXICON_PAGE_TITLE : undefined,
        useTitle: input.keyWord ? "查询" : undefined,
      },
    );
    const data = assertSuccess(result, "查询词库");
    return {
      totalCount: data?.totalCount ?? 0,
      items: data?.items ?? [],
    };
  });
}

export async function addRemoteLexicon(payload: LexiconWritePayload): Promise<unknown> {
  return withAuthRetry(async (token) => {
    const result = await postJson<unknown>(
      "/admin/Application/AddBeHaviorLogRegex",
      {
        ...payload,
        type: 0,
        isSplit: payload.isSplit ?? false,
        isRepeat: payload.isRepeat ?? false,
        isMany: payload.isMany ?? false,
        isKeyWord: payload.isKeyWord ?? false,
      },
      {
        token,
        pageTitle: LEXICON_PAGE_TITLE,
        useTitle: "新增",
      },
    );
    const data = assertSuccess(result, "新增词库");
    clearLexiconCache(payload.roleId);
    return data;
  });
}

export async function listAllRemoteLexicon(roleId: number): Promise<{
  totalCount: number;
  items: LexiconRemoteItem[];
}> {
  const cached = allCache.get(roleId);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return { totalCount: cached.totalCount, items: cached.items };
  }

  const pageSize = 200;
  const first = await listRemoteLexicon({
    roleId,
    skipCount: 1,
    maxResultCount: pageSize,
  });
  const items = [...first.items];
  const totalCount = first.totalCount;
  const pages = Math.max(1, Math.ceil(totalCount / pageSize));

  for (let page = 2; page <= pages; page += 1) {
    const next = await listRemoteLexicon({
      roleId,
      skipCount: page,
      maxResultCount: pageSize,
    });
    items.push(...next.items);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  const unique = new Map<number, LexiconRemoteItem>();
  for (const item of items) {
    if (typeof item.id === "number") {
      unique.set(item.id, item);
    }
  }
  const merged = unique.size > 0 ? [...unique.values()] : items;
  const snapshot = { at: Date.now(), totalCount, items: merged };
  allCache.set(roleId, snapshot);
  return { totalCount, items: merged };
}

export async function updateRemoteLexicon(payload: LexiconWritePayload & { id: number }): Promise<unknown> {
  return withAuthRetry(async (token) => {
    const result = await postJson<unknown>(
      "/admin/Application/UptBeHaviorLogRegex",
      {
        ...payload,
        type: 0,
        isSplit: payload.isSplit ?? false,
        isRepeat: payload.isRepeat ?? false,
        isMany: payload.isMany ?? false,
        isKeyWord: payload.isKeyWord ?? false,
      },
      {
        token,
        pageTitle: LEXICON_PAGE_TITLE,
        useTitle: "编辑",
      },
    );
    const data = assertSuccess(result, "编辑词库");
    clearLexiconCache(payload.roleId);
    return data;
  });
}

export async function removeRemoteLexicon(id: number): Promise<unknown> {
  return withAuthRetry(async (token) => {
    const result = await postJson<unknown>(
      "/admin/Application/DelBeHaviorLogRegex",
      { id },
      {
        token,
        pageTitle: LEXICON_PAGE_TITLE,
        useTitle: "删除",
      },
    );
    const data = assertSuccess(result, "删除词库");
    clearLexiconCache();
    return data;
  });
}

export async function getRemoteLexiconById(roleId: number, id: number): Promise<LexiconRemoteItem> {
  const all = await listAllRemoteLexicon(roleId);
  const item = all.items.find((entry) => entry.id === id);
  if (!item) {
    throw new Error(`未找到词条 id=${id}（系统 roleId=${roleId}，PC 端）`);
  }
  return item;
}

export async function listAppTypes(keyWord?: string): Promise<unknown> {
  return withAuthRetry(async (token) => {
    const result = await postJson<unknown>(
      "/admin/Application/GetAppTypeList",
      { keyWord },
      {
        token,
        pageTitle: keyWord ? "应用管理" : undefined,
        useTitle: keyWord ? "查询" : undefined,
      },
    );
    return assertSuccess(result, "查询应用");
  });
}
