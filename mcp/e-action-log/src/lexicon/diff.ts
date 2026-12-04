import type { LexiconRemoteItem } from "../api/types.js";

export const FIELD_LABELS = {
  pageTitle: "操作页面",
  useTitle: "操作功能",
  routineTitle: "常规标题",
  regexTitle: "正式匹配",
  regexTitle1: "正式匹配1",
  isSplit: "是否逗号分隔",
  isRepeat: "是否重复匹配",
  isMany: "是否多值",
  isKeyWord: "是否关键词搜索",
} as const;

export type DiffField = keyof typeof FIELD_LABELS;

export interface FieldChange {
  field: DiffField;
  label: string;
  from: string | boolean | number | null;
  to: string | boolean | number | null;
}

export interface ProposedLexicon {
  pageTitle?: string;
  useTitle?: string;
  routineTitle?: string;
  regexTitle?: string;
  regexTitle1?: string;
  isSplit?: boolean;
  isRepeat?: boolean;
  isMany?: boolean;
  isKeyWord?: boolean;
}

function display(value: unknown): string | boolean | number | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value === "boolean" || typeof value === "number") {
    return value;
  }
  return String(value);
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(display(left)) === JSON.stringify(display(right));
}

export function diffLexicon(current: LexiconRemoteItem, proposed: ProposedLexicon): {
  changes: FieldChange[];
  why: string;
  next: ProposedLexicon;
} {
  const next: ProposedLexicon = {
    pageTitle: proposed.pageTitle?.trim() ?? current.pageTitle,
    useTitle: proposed.useTitle?.trim() ?? current.useTitle,
    routineTitle: proposed.routineTitle ?? current.routineTitle,
    regexTitle: proposed.regexTitle ?? current.regexTitle,
    regexTitle1: proposed.regexTitle1 ?? current.regexTitle1,
    isSplit: proposed.isSplit ?? current.isSplit,
    isRepeat: proposed.isRepeat ?? current.isRepeat,
    isMany: proposed.isMany ?? current.isMany,
    isKeyWord: proposed.isKeyWord ?? current.isKeyWord,
  };

  const changes: FieldChange[] = [];
  (Object.keys(FIELD_LABELS) as DiffField[]).forEach((field) => {
    const from = current[field];
    const to = next[field];
    if (!same(from, to)) {
      changes.push({
        field,
        label: FIELD_LABELS[field],
        from: display(from),
        to: display(to),
      });
    }
  });

  const why =
    changes.length === 0
      ? "没有字段变化，无需编辑"
      : `需要编辑，因为将修改 ${changes.length} 个字段：${changes.map((item) => item.label).join("、")}`;

  return { changes, why, next };
}
