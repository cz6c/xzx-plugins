export declare const LEXICON_SYSTEMS: readonly [{
    readonly id: "showroom";
    readonly name: "展厅系统";
    readonly roleId: 14;
    readonly code: "Exhibition";
}, {
    readonly id: "trade";
    readonly name: "贸易系统";
    readonly roleId: 16;
    readonly code: "ExportSales";
}, {
    readonly id: "new_trade";
    readonly name: "新外贸系统";
    readonly roleId: number;
    readonly code: "NewExportSales";
}];
export type LexiconSystemId = (typeof LEXICON_SYSTEMS)[number]["id"];
export declare const PC_TYPE = 0;
export declare function findSystem(id: string): {
    readonly id: "showroom";
    readonly name: "展厅系统";
    readonly roleId: 14;
    readonly code: "Exhibition";
} | {
    readonly id: "trade";
    readonly name: "贸易系统";
    readonly roleId: 16;
    readonly code: "ExportSales";
} | {
    readonly id: "new_trade";
    readonly name: "新外贸系统";
    readonly roleId: number;
    readonly code: "NewExportSales";
} | undefined;
export declare function requireSystem(id: string): {
    readonly id: "showroom";
    readonly name: "展厅系统";
    readonly roleId: 14;
    readonly code: "Exhibition";
} | {
    readonly id: "trade";
    readonly name: "贸易系统";
    readonly roleId: 16;
    readonly code: "ExportSales";
} | {
    readonly id: "new_trade";
    readonly name: "新外贸系统";
    readonly roleId: number;
    readonly code: "NewExportSales";
};
export declare function requireInsertSystem(system?: string): {
    readonly id: "showroom";
    readonly name: "展厅系统";
    readonly roleId: 14;
    readonly code: "Exhibition";
} | {
    readonly id: "trade";
    readonly name: "贸易系统";
    readonly roleId: 16;
    readonly code: "ExportSales";
} | {
    readonly id: "new_trade";
    readonly name: "新外贸系统";
    readonly roleId: number;
    readonly code: "NewExportSales";
};
//# sourceMappingURL=systems.d.ts.map