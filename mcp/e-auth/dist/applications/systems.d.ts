/** 与 Tsb.HallErpAdmin.PC 应用管理列表「唯一编号」一致 */
export declare const HALL_APPLICATIONS: readonly [{
    readonly id: "exhibition";
    readonly name: "展厅系统";
    readonly code: "Exhibition";
}, {
    readonly id: "domestic_sale";
    readonly name: "内销系统";
    readonly code: "DomesticSale";
}, {
    readonly id: "export_sales";
    readonly name: "外贸系统";
    readonly code: "ExportSales";
}, {
    readonly id: "new_export_sales";
    readonly name: "新外贸系统";
    readonly code: "NewExportSales";
}];
export type HallApplicationId = (typeof HALL_APPLICATIONS)[number]["id"];
/** 与 thAppTypeMenuSet/index.vue tabList.id 一致 */
export declare const HALL_CLIENT_TYPES: readonly [{
    readonly id: 0;
    readonly key: "pc";
    readonly label: "PC端权限";
}, {
    readonly id: 1;
    readonly key: "scanner";
    readonly label: "扫码枪权限";
}, {
    readonly id: 2;
    readonly key: "app";
    readonly label: "APP端权限";
}, {
    readonly id: 3;
    readonly key: "meeting_app";
    readonly label: "洽谈室APP权限";
}];
export type HallClientTypeKey = (typeof HALL_CLIENT_TYPES)[number]["key"];
export declare function findApplication(id: string): {
    readonly id: "exhibition";
    readonly name: "展厅系统";
    readonly code: "Exhibition";
} | {
    readonly id: "domestic_sale";
    readonly name: "内销系统";
    readonly code: "DomesticSale";
} | {
    readonly id: "export_sales";
    readonly name: "外贸系统";
    readonly code: "ExportSales";
} | {
    readonly id: "new_export_sales";
    readonly name: "新外贸系统";
    readonly code: "NewExportSales";
} | undefined;
export declare function requireApplication(id: string): {
    readonly id: "exhibition";
    readonly name: "展厅系统";
    readonly code: "Exhibition";
} | {
    readonly id: "domestic_sale";
    readonly name: "内销系统";
    readonly code: "DomesticSale";
} | {
    readonly id: "export_sales";
    readonly name: "外贸系统";
    readonly code: "ExportSales";
} | {
    readonly id: "new_export_sales";
    readonly name: "新外贸系统";
    readonly code: "NewExportSales";
};
export declare function findClientType(key: string): {
    readonly id: 0;
    readonly key: "pc";
    readonly label: "PC端权限";
} | {
    readonly id: 1;
    readonly key: "scanner";
    readonly label: "扫码枪权限";
} | {
    readonly id: 2;
    readonly key: "app";
    readonly label: "APP端权限";
} | {
    readonly id: 3;
    readonly key: "meeting_app";
    readonly label: "洽谈室APP权限";
} | undefined;
export declare function requireClientType(key: string): {
    readonly id: 0;
    readonly key: "pc";
    readonly label: "PC端权限";
} | {
    readonly id: 1;
    readonly key: "scanner";
    readonly label: "扫码枪权限";
} | {
    readonly id: 2;
    readonly key: "app";
    readonly label: "APP端权限";
} | {
    readonly id: 3;
    readonly key: "meeting_app";
    readonly label: "洽谈室APP权限";
};
//# sourceMappingURL=systems.d.ts.map