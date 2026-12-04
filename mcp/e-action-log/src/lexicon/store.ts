import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { config } from "../config.js";
import { requireSystem } from "./systems.js";
import type { LexiconDraft, LexiconEntry, LexiconStoreData } from "./types.js";

const EMPTY_STORE: LexiconStoreData = { version: 1, entries: [] };

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeTitle(value: string): string {
  return value.trim();
}

function sameKey(a: Pick<LexiconEntry, "system" | "pageTitle" | "useTitle">, b: typeof a): boolean {
  return (
    a.system === b.system &&
    a.pageTitle === b.pageTitle &&
    a.useTitle === b.useTitle
  );
}

async function readStore(): Promise<LexiconStoreData> {
  try {
    const raw = await readFile(config.lexiconDataPath, "utf8");
    const parsed = JSON.parse(raw) as LexiconStoreData;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.entries)) {
      throw new Error("词库文件格式无效，期望 { version: 1, entries: [] }");
    }
    return parsed;
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === "ENOENT") {
      return { ...EMPTY_STORE, entries: [] };
    }
    throw error;
  }
}

async function writeStore(data: LexiconStoreData): Promise<void> {
  await mkdir(path.dirname(config.lexiconDataPath), { recursive: true });
  await writeFile(config.lexiconDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function toEntry(draft: LexiconDraft, existing?: LexiconEntry): LexiconEntry {
  const system = requireSystem(draft.system);
  const pageTitle = normalizeTitle(draft.pageTitle);
  const useTitle = normalizeTitle(draft.useTitle);

  if (!pageTitle || !useTitle) {
    throw new Error("pageTitle 与 useTitle 不能为空");
  }

  const timestamp = nowIso();
  return {
    id: existing?.id ?? `lex_${randomUUID()}`,
    system: system.id,
    roleId: system.roleId,
    pageTitle,
    useTitle,
    pageId: draft.pageId,
    remark: draft.remark?.trim() || undefined,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}

export async function listEntries(system?: string): Promise<LexiconEntry[]> {
  const data = await readStore();
  if (!system) {
    return data.entries;
  }
  requireSystem(system);
  return data.entries.filter((item) => item.system === system);
}

export async function searchEntries(keyword: string, system?: string): Promise<LexiconEntry[]> {
  const needle = keyword.trim().toLowerCase();
  if (!needle) {
    throw new Error("keyword 不能为空");
  }

  const entries = await listEntries(system);
  return entries.filter((item) => {
    const haystack = [item.pageTitle, item.useTitle, item.remark ?? "", String(item.pageId ?? "")]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export async function getEntry(id: string): Promise<LexiconEntry> {
  const data = await readStore();
  const entry = data.entries.find((item) => item.id === id);
  if (!entry) {
    throw new Error(`未找到词条 ${id}`);
  }
  return entry;
}

export async function addEntry(draft: LexiconDraft): Promise<LexiconEntry> {
  const data = await readStore();
  const entry = toEntry(draft);
  const duplicated = data.entries.some((item) => sameKey(item, entry));
  if (duplicated) {
    throw new Error(
      `词条已存在：${entry.system} / ${entry.pageTitle} / ${entry.useTitle}`,
    );
  }
  data.entries.push(entry);
  await writeStore(data);
  return entry;
}

export async function updateEntry(id: string, draft: Partial<LexiconDraft>): Promise<LexiconEntry> {
  const data = await readStore();
  const index = data.entries.findIndex((item) => item.id === id);
  if (index < 0) {
    throw new Error(`未找到词条 ${id}`);
  }

  const current = data.entries[index];
  const next = toEntry(
    {
      system: draft.system ?? current.system,
      pageTitle: draft.pageTitle ?? current.pageTitle,
      useTitle: draft.useTitle ?? current.useTitle,
      pageId: draft.pageId ?? current.pageId,
      remark: draft.remark ?? current.remark,
    },
    current,
  );

  const duplicated = data.entries.some((item) => item.id !== id && sameKey(item, next));
  if (duplicated) {
    throw new Error(`词条已存在：${next.system} / ${next.pageTitle} / ${next.useTitle}`);
  }

  data.entries[index] = next;
  await writeStore(data);
  return next;
}

export async function removeEntry(id: string): Promise<LexiconEntry> {
  const data = await readStore();
  const index = data.entries.findIndex((item) => item.id === id);
  if (index < 0) {
    throw new Error(`未找到词条 ${id}`);
  }
  const [removed] = data.entries.splice(index, 1);
  await writeStore(data);
  return removed;
}
