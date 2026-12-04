import { type LexiconRemoteItem, type LexiconWritePayload } from "./types.js";
export interface ListLexiconInput {
    roleId: number;
    type?: number;
    keyWord?: string;
    skipCount?: number;
    maxResultCount?: number;
}
export declare function clearLexiconCache(roleId?: number): void;
export declare function listRemoteLexicon(input: ListLexiconInput): Promise<{
    totalCount: number;
    items: LexiconRemoteItem[];
}>;
export declare function addRemoteLexicon(payload: LexiconWritePayload): Promise<unknown>;
export declare function listAllRemoteLexicon(roleId: number): Promise<{
    totalCount: number;
    items: LexiconRemoteItem[];
}>;
export declare function updateRemoteLexicon(payload: LexiconWritePayload & {
    id: number;
}): Promise<unknown>;
export declare function removeRemoteLexicon(id: number): Promise<unknown>;
export declare function getRemoteLexiconById(roleId: number, id: number): Promise<LexiconRemoteItem>;
export declare function listAppTypes(keyWord?: string): Promise<unknown>;
//# sourceMappingURL=lexicon.d.ts.map