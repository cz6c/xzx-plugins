/** 与 Tsb.HallErpAdmin.PC 应用管理列表「唯一编号」一致 */
export const HALL_APPLICATIONS = [
  { id: "exhibition", name: "展厅系统", code: "Exhibition" },
  { id: "domestic_sale", name: "内销系统", code: "DomesticSale" },
  { id: "export_sales", name: "外贸系统", code: "ExportSales" },
  { id: "new_export_sales", name: "新外贸系统", code: "NewExportSales" },
] as const;

export type HallApplicationId = (typeof HALL_APPLICATIONS)[number]["id"];

/** 与 thAppTypeMenuSet/index.vue tabList.id 一致 */
export const HALL_CLIENT_TYPES = [
  { id: 0, key: "pc", label: "PC端权限" },
  { id: 1, key: "scanner", label: "扫码枪权限" },
  { id: 2, key: "app", label: "APP端权限" },
  { id: 3, key: "meeting_app", label: "洽谈室APP权限" },
] as const;

export type HallClientTypeKey = (typeof HALL_CLIENT_TYPES)[number]["key"];

export function findApplication(id: string) {
  return HALL_APPLICATIONS.find((item) => item.id === id);
}

export function requireApplication(id: string) {
  const app = findApplication(id);
  if (!app) {
    throw new Error(
      `未知应用「${id}」。必须先询问用户，仅支持：exhibition / domestic_sale / export_sales / new_export_sales`,
    );
  }
  return app;
}

export function findClientType(key: string) {
  return HALL_CLIENT_TYPES.find((item) => item.key === key);
}

export function requireClientType(key: string) {
  const client = findClientType(key);
  if (!client) {
    throw new Error(
      `未知端「${key}」。必须先询问用户，仅支持：pc / scanner / app / meeting_app`,
    );
  }
  return client;
}
