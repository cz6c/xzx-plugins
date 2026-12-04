import { config } from "../config.js";

export const LEXICON_SYSTEMS = [
  { id: "showroom", name: "展厅系统", roleId: 14, code: "Exhibition" },
  { id: "trade", name: "贸易系统", roleId: 16, code: "ExportSales" },
  { id: "new_trade", name: "新外贸系统", roleId: config.newTradeRoleId, code: "NewExportSales" },
] as const;

export type LexiconSystemId = (typeof LEXICON_SYSTEMS)[number]["id"];

export const PC_TYPE = 0;

export function findSystem(id: string) {
  return LEXICON_SYSTEMS.find((item) => item.id === id);
}

export function requireSystem(id: string) {
  const system = findSystem(id);
  if (!system) {
    throw new Error(`未知系统「${id}」，仅支持 showroom / trade / new_trade`);
  }
  return system;
}

export function requireInsertSystem(system?: string) {
  if (!system) {
    throw new Error(
      "插入前必须先询问并确认系统：展厅(showroom)、贸易(trade) 或 新外贸(new_trade)。未确认不得插入。",
    );
  }
  return requireSystem(system);
}
