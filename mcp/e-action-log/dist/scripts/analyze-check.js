import { listAllRemoteLexicon } from "../api/lexicon.js";
import { analyzeSimilar } from "../lexicon/similar.js";
const all = await listAllRemoteLexicon(14);
const result = analyzeSimilar({ pageTitle: "公开见客详情-见客洽谈", useTitle: "删除" }, all.items, 5);
console.log(JSON.stringify({
    totalCount: all.totalCount,
    fetched: all.items.length,
    exactDuplicates: result.exactDuplicates.length,
    similar: result.similar.map((item) => ({
        score: item.score,
        reasons: item.reasons,
        id: item.item.id,
        pageTitle: item.item.pageTitle,
        useTitle: item.item.useTitle,
        routineTitle: item.suggestedDraft.routineTitle,
    })),
}, null, 2));
//# sourceMappingURL=analyze-check.js.map