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
export declare function analyzeSimilar(draft: {
    pageTitle: string;
    useTitle: string;
}, items: LexiconRemoteItem[], limit?: number): {
    exactDuplicates: LexiconRemoteItem[];
    similar: SimilarHit[];
};
//# sourceMappingURL=similar.d.ts.map