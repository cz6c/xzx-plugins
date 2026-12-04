import type { LexiconRemoteItem } from "../api/types.js";
export declare const FIELD_LABELS: {
    readonly pageTitle: "操作页面";
    readonly useTitle: "操作功能";
    readonly routineTitle: "常规标题";
    readonly regexTitle: "正式匹配";
    readonly regexTitle1: "正式匹配1";
    readonly isSplit: "是否逗号分隔";
    readonly isRepeat: "是否重复匹配";
    readonly isMany: "是否多值";
    readonly isKeyWord: "是否关键词搜索";
};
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
export declare function diffLexicon(current: LexiconRemoteItem, proposed: ProposedLexicon): {
    changes: FieldChange[];
    why: string;
    next: ProposedLexicon;
};
//# sourceMappingURL=diff.d.ts.map