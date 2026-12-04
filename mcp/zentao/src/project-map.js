import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";

/**
 * 禅道项目 → 本地代码目录 的映射。
 * 数据源（后者覆盖前者）：
 *   1. 环境变量 ZENTAO_PROJECT_MAP（JSON 对象字符串，如 {"TSBERP1.0":"E:/TSB/TradeErp"}）
 *   2. 项目根目录的 project-map.json
 * 匹配时忽略大小写和空白；键可以是项目名，也可以是项目 ID（如 "31"）。
 */

let cache = null;

function normalizeKey(key) {
  return String(key ?? "").trim().toLowerCase().replace(/\s+/g, "");
}

function collectEntries() {
  const entries = [];
  const fromEnv = config.projectMap;
  if (fromEnv && typeof fromEnv === "object") {
    for (const [k, v] of Object.entries(fromEnv)) {
      if (typeof v === "string" && v.trim()) entries.push({ key: k, dir: v.trim(), source: "env" });
    }
  }
  const file = path.join(config.projectRoot, "project-map.json");
  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" && v.trim()) {
          if (!entries.some((e) => normalizeKey(e.key) === normalizeKey(k))) {
            entries.push({ key: k, dir: v.trim(), source: "file" });
          }
        }
      }
    } catch (err) {
      process.stderr.write(`[zentao-mcp] project-map.json 解析失败：${err.message}\n`);
    }
  }
  return entries;
}

function load() {
  if (cache) return cache;
  const entries = collectEntries().map((e) => ({
    key: e.key,
    keyNorm: normalizeKey(e.key),
    dir: e.dir,
    source: e.source,
    byID: /^\d+$/.test(normalizeKey(e.key)),
  }));
  cache = { entries, byKey: new Map(entries.map((e) => [e.keyNorm, e])) };
  return cache;
}

/** 返回所有映射及目录存在性。 */
export function listMappings() {
  const { entries } = load();
  return entries.map((e) => ({
    name: e.key,
    dir: e.dir,
    byID: e.byID,
    source: e.source,
    exists: fs.existsSync(e.dir),
  }));
}

/**
 * 按项目 ID 或名称查本地路径。
 * @param {string|number} idOrName 项目 ID（如 31）或项目名（如 "TSBERP1.0"）
 * @returns {string} 命中则返回本地目录绝对路径，否则空字符串
 */
export function localPathFor(idOrName) {
  const { byKey } = load();
  if (idOrName === undefined || idOrName === null || idOrName === "") return "";
  const hit =
    byKey.get(normalizeKey(idOrName)) ||
    // 数字形式与字符串 ID 互配：task.project 可能是 "31"，映射键可能是 31
    byKey.get(normalizeKey(String(idOrName)));
  return hit ? hit.dir : "";
}

/** 同时尝试 ID 与名称，任一命中即返回。 */
export function localPathForProject(project) {
  if (!project) return "";
  if (typeof project === "string" || typeof project === "number") return localPathFor(project);
  return localPathFor(project.id) || localPathFor(project.name);
}
