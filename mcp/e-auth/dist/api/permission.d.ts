import { type HallApplicationId, type HallClientTypeKey } from "../applications/systems.js";
export interface AppTypeRow {
    id?: number | string;
    appName?: string;
    code?: string;
    orderSort?: number;
    isDefault?: boolean;
}
export interface PermissionRow {
    id: string | number;
    name: string;
    code: string;
    isEnabled?: boolean | string;
    moduleId?: string | number;
}
export interface MenuModuleRow {
    id: string | number;
    parentId?: number;
    menu?: string;
    name?: string;
    icon?: string;
    component?: string;
    isDisplayDataScope?: boolean;
    orderSort?: number;
    isCache?: boolean;
    isIcon?: boolean;
    iconName?: string;
    isEnabled?: boolean | string;
    /** 应用权限列：逗号分隔的 8 位权限码 */
    apiCodeJoins?: string;
    pList?: PermissionRow[];
    children?: MenuModuleRow[];
}
export declare function listApplicationTypes(): Promise<AppTypeRow[]>;
export declare function resolveApplicationRoleId(application: HallApplicationId): Promise<number>;
export declare function flattenMenuModules(rows: MenuModuleRow[]): MenuModuleRow[];
export declare function listMenuModules(input: {
    application: HallApplicationId;
    clientType: HallClientTypeKey;
    keyWord?: string;
    isEnabled?: string | boolean;
}): Promise<MenuModuleRow[]>;
export declare function findMenuModule(tree: MenuModuleRow[], moduleId: string | number): MenuModuleRow | undefined;
export declare function prepareAddPermission(input: {
    application: HallApplicationId;
    clientType: HallClientTypeKey;
    moduleId: string | number;
    name: string;
    code: string;
}): Promise<{
    application: {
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
    clientType: {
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
    menu: {
        id: string | number;
        menu: string | undefined;
        parentId: number | undefined;
    };
    proposed: {
        name: string;
        code: string;
        isEnabled: boolean;
    };
    existingPermissions: {
        id: string | number;
        name: string;
        code: string;
    }[];
    warnings: (string | null)[];
    uiPath: string;
    api: {
        path: string;
        fields: {
            roleId: string;
            type: 0 | 1 | 2 | 3;
            moduleId: string | number;
            name: string;
            code: string;
            isEnabled: boolean;
        };
    };
}>;
export declare function addAppPermission(input: {
    application: HallApplicationId;
    clientType: HallClientTypeKey;
    moduleId: string | number;
    name: string;
    code: string;
    isEnabled?: boolean;
    confirmed: boolean;
}): Promise<{
    added: boolean;
    application: {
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
    clientType: {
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
    menu: {
        id: string | number;
        menu: string | undefined;
        parentId: number | undefined;
    };
    permission: {
        name: string;
        code: string;
        isEnabled: boolean;
    };
}>;
/** 组装 UptAppMenu 载荷：整行回显 + apiCodeJoins（与后台编辑菜单弹窗提交体一致） */
export declare function buildMenuPayload(menu: MenuModuleRow, input: {
    roleId: number;
    type: number;
    apiCodeJoins: string;
}): {
    id: string | number;
    parentId: number;
    menu: string | undefined;
    name: string | undefined;
    orderSort: number;
    isCache: boolean;
    isIcon: boolean;
    iconName: string;
    isEnabled: boolean;
    roleId: number;
    type: number;
    apiCodeJoins: string;
};
export interface PrepareAddMenuInput {
    application: HallApplicationId;
    clientType: HallClientTypeKey;
    /** 0 = 顶级菜单；否则为父级菜单 id */
    parentId: number | string;
    /** 菜单名，后台表单字段 menu，侧栏标题 */
    menu: string;
    /** 组件名，后台表单字段 name，对应前端 defineOptions.name */
    name: string;
    /** 组件路径，后台表单字段 component */
    component?: string;
    orderSort?: number;
    isCache?: boolean;
    isIcon?: boolean;
    iconName?: string;
    isEnabled?: boolean;
}
/** 新建菜单预览（对齐后台 AddCom → AddAppModule） */
export declare function prepareAddMenu(input: PrepareAddMenuInput): Promise<{
    application: {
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
    clientType: {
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
    parent: {
        id: string | number;
        name: string | undefined;
        menu: string | undefined;
        parentId: number | undefined;
    };
    proposed: {
        parentId: number;
        menu: string;
        name: string;
        component: string;
        orderSort: number;
        isCache: boolean;
        isIcon: boolean;
        iconName: string;
        isEnabled: boolean;
    };
    siblingCount: number;
    warnings: string[];
    uiPath: string;
    api: {
        path: string;
        fields: {
            parentId: number;
            menu: string;
            name: string;
            component: string;
            orderSort: number;
            isCache: boolean;
            isIcon: boolean;
            iconName: string;
            isEnabled: boolean;
            roleId: string;
            type: 0 | 1 | 2 | 3;
        };
    };
}>;
/** 新建应用菜单（须 confirmed=true） */
export declare function addAppMenu(input: PrepareAddMenuInput & {
    confirmed: boolean;
}): Promise<{
    added: boolean;
    application: {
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
    clientType: {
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
    parent: {
        id: string | number;
        name: string | undefined;
        menu: string | undefined;
        parentId: number | undefined;
    };
    menu: {
        parentId: number;
        menu: string;
        name: string;
        component: string;
        orderSort: number;
        isCache: boolean;
        isIcon: boolean;
        iconName: string;
        isEnabled: boolean;
    } | {
        id: string | number;
        parentId: number | undefined;
        name: string | undefined;
        menu: string | undefined;
        component: string;
        orderSort: number | undefined;
        isEnabled: string | boolean | undefined;
    };
    apiData: {} | null;
}>;
/** 修改应用菜单（含 apiCodeJoins 应用权限码列） */
export declare function updateAppMenu(payload: Record<string, unknown>): Promise<boolean>;
export declare function listApplicationCatalog(): {
    applications: readonly [{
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
    clientTypes: readonly [{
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
    source: string;
};
export interface PrepareUpdateMenuInput {
    application: HallApplicationId;
    clientType: HallClientTypeKey;
    moduleId: string | number;
    /** 菜单名，后台表单字段 menu，侧栏标题 */
    menu?: string;
    /** 组件名，后台表单字段 name，对应前端 defineOptions.name */
    name?: string;
    /** 组件路径 */
    component?: string;
    parentId?: number | string;
    orderSort?: number;
    isCache?: boolean;
    isIcon?: boolean;
    icon?: string;
    iconName?: string;
    isEnabled?: boolean;
    isDisplayDataScope?: boolean;
}
/** 修改菜单预览：只覆盖传入字段，其余按当前行回显。字段含义与后台编辑菜单弹窗一致。 */
export declare function prepareUpdateMenu(input: PrepareUpdateMenuInput): Promise<{
    application: {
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
    clientType: {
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
    before: {
        id: string | number;
        parentId: number;
        menu: string;
        name: string;
        component: string;
        orderSort: number;
        isEnabled: boolean;
        isCache: boolean;
        pList: {
            id: string | number;
            name: string;
            code: string;
        }[];
    };
    proposed: {
        id: string | number;
        parentId: number;
        menu: string;
        name: string;
        component: string;
        orderSort: number;
        isEnabled: boolean;
        isCache: boolean;
    };
    changes: {
        field: string;
        label: string;
        from: unknown;
        to: unknown;
    }[];
    payload: {
        id: string | number;
        parentId: number;
        menu: string;
        name: string;
        icon: string;
        component: string;
        orderSort: number;
        apiCodeJoins: string;
        isCache: boolean;
        isIcon: boolean;
        iconName: string;
        isEnabled: boolean;
        isDisplayDataScope: boolean;
        roleId: number;
        type: 0 | 1 | 2 | 3;
    };
    uiPath: string;
    api: {
        path: string;
        fields: {
            id: string | number;
            parentId: number;
            menu: string;
            name: string;
            icon: string;
            component: string;
            orderSort: number;
            apiCodeJoins: string;
            isCache: boolean;
            isIcon: boolean;
            iconName: string;
            isEnabled: boolean;
            isDisplayDataScope: boolean;
            roleId: number;
            type: 0 | 1 | 2 | 3;
        };
    };
}>;
/** 修改应用菜单（须 confirmed=true），写入后回读校验。 */
export declare function updateAppMenuFields(input: PrepareUpdateMenuInput & {
    confirmed: boolean;
}): Promise<{
    updated: boolean;
    application: {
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
    clientType: {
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
    changes: {
        field: string;
        label: string;
        from: unknown;
        to: unknown;
    }[];
    after: {
        id: string | number;
        parentId: number;
        menu: string;
        name: string;
        component: string;
        orderSort: number;
        isEnabled: boolean;
        isCache: boolean;
        pList: {
            id: string | number;
            name: string;
            code: string;
        }[];
    };
    verification: {
        match: boolean;
        mismatches: {
            field: string;
            expected: unknown;
            actual: string | number | boolean | {
                id: string | number;
                name: string;
                code: string;
            }[];
        }[];
        permissionsPreserved: boolean;
    };
}>;
//# sourceMappingURL=permission.d.ts.map