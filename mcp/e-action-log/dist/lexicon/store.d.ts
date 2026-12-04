import type { LexiconDraft, LexiconEntry } from "./types.js";
export declare function listEntries(system?: string): Promise<LexiconEntry[]>;
export declare function searchEntries(keyword: string, system?: string): Promise<LexiconEntry[]>;
export declare function getEntry(id: string): Promise<LexiconEntry>;
export declare function addEntry(draft: LexiconDraft): Promise<LexiconEntry>;
export declare function updateEntry(id: string, draft: Partial<LexiconDraft>): Promise<LexiconEntry>;
export declare function removeEntry(id: string): Promise<LexiconEntry>;
//# sourceMappingURL=store.d.ts.map