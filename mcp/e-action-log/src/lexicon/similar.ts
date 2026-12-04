import type { LexiconRemoteItem } from "../api/types.js";

export interface SimilarHit {
  score: number;
  reasons: string[];
  item: LexiconRemoteItem;
  suggestedDraft: {
    pageTitle: string;
    useTitle: string;
    routineTitle?: string;
    regexTitle?: string;
    regexTitle1?: string;
    isSplit?: boolean;
    isRepeat?: boolean;
    isMany?: boolean;
    isKeyWord?: boolean;
  };
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function tokens(value: string): string[] {
  return value
    .split(/[-_/|，,、\s]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2);
}

function overlapScore(left: string, right: string): number {
  const a = tokens(left);
  const b = tokens(right);
  if (a.length === 0 || b.length === 0) {
    return 0;
  }
  const setB = new Set(b);
  const hit = a.filter((item) => setB.has(item)).length;
  return hit / Math.max(a.length, b.length);
}

function scoreItem(
  draft: { pageTitle: string; useTitle: string },
  item: LexiconRemoteItem,
): { score: number; reasons: string[] } | null {
  const pageTitle = item.pageTitle ?? "";
  const useTitle = item.useTitle ?? "";
  const draftPage = normalize(draft.pageTitle);
  const draftUse = normalize(draft.useTitle);
  const itemPage = normalize(pageTitle);
  const itemUse = normalize(useTitle);

  if (!itemPage && !itemUse) {
    return null;
  }

  let score = 0;
  const reasons: string[] = [];

  if (draftPage && itemPage === draftPage && draftUse && itemUse === draftUse) {
    return { score: 100, reasons: ["pageTitle 与 useTitle 完全相同，可能已存在"] };
  }
  if (draftPage && itemPage === draftPage) {
    score += 70;
    reasons.push("同一操作页面");
  }
  if (draftUse && itemUse === draftUse) {
    score += 50;
    reasons.push("同一操作功能，可参考常规标题/正式匹配");
  }
  if (draftPage && itemPage && (itemPage.includes(draftPage) || draftPage.includes(itemPage))) {
    if (itemPage !== draftPage) {
      score += 25;
      reasons.push("操作页面名称互相包含");
    }
  }
  if (draftUse && itemUse && (itemUse.includes(draftUse) || draftUse.includes(itemUse))) {
    if (itemUse !== draftUse) {
      score += 15;
      reasons.push("操作功能名称互相包含");
    }
  }

  const pageOverlap = overlapScore(draft.pageTitle, pageTitle);
  if (pageOverlap >= 0.5 && itemPage !== draftPage) {
    score += Math.round(pageOverlap * 20);
    reasons.push("操作页面分词相近");
  }

  if (score < 40 || reasons.length === 0) {
    return null;
  }
  return { score: Math.min(score, 99), reasons };
}

export function analyzeSimilar(
  draft: { pageTitle: string; useTitle: string },
  items: LexiconRemoteItem[],
  limit = 8,
): { exactDuplicates: LexiconRemoteItem[]; similar: SimilarHit[] } {
  const pageTitle = draft.pageTitle.trim();
  const useTitle = draft.useTitle.trim();
  const exactDuplicates = items.filter(
    (item) =>
      normalize(item.pageTitle ?? "") === normalize(pageTitle) &&
      normalize(item.useTitle ?? "") === normalize(useTitle),
  );

  const similar: SimilarHit[] = [];
  for (const item of items) {
    const ranked = scoreItem({ pageTitle, useTitle }, item);
    if (!ranked) {
      continue;
    }
    similar.push({
      score: ranked.score,
      reasons: ranked.reasons,
      item,
      suggestedDraft: {
        pageTitle,
        useTitle,
        routineTitle: item.routineTitle || undefined,
        regexTitle: item.regexTitle || undefined,
        regexTitle1: item.regexTitle1 || undefined,
        isSplit: item.isSplit,
        isRepeat: item.isRepeat,
        isMany: item.isMany,
        isKeyWord: item.isKeyWord,
      },
    });
  }
  similar.sort((a, b) => b.score - a.score);
  const top = similar.slice(0, limit);

  return { exactDuplicates, similar: top };
}
