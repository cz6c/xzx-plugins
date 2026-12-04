import type { LexiconSystemId } from "./systems.js";
export interface LexiconEntry {
    id: string;
    system: LexiconSystemId;
    roleId: number;
    pageTitle: string;
    useTitle: string;
    pageId?: number;
    remark?: string;
    createdAt: string;
    updatedAt: string;
}
export interface LexiconStoreData {
    version: 1;
    entries: LexiconEntry[];
}
export interface LexiconDraft {
    system: LexiconSystemId;
    pageTitle: string;
    useTitle: string;
    pageId?: number;
    remark?: string;
}
//# sourceMappingURL=types.d.ts.map