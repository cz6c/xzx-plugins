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
};
function display(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    if (typeof value === "boolean" || typeof value === "number") {
        return value;
    }
    return String(value);
}
function same(left, right) {
    return JSON.stringify(display(left)) === JSON.stringify(display(right));
}
export function diffLexicon(current, proposed) {
    const next = {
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
    const changes = [];
    Object.keys(FIELD_LABELS).forEach((field) => {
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
    const why = changes.length === 0
        ? "没有字段变化，无需编辑"
        : `需要编辑，因为将修改 ${changes.length} 个字段：${changes.map((item) => item.label).join("、")}`;
    return { changes, why, next };
}
//# sourceMappingURL=diff.js.map