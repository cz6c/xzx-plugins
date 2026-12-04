/**
 * 前端 API 权限码扫描（纯文件系统解析，无网络请求）。
 *
 * 背景：NewTradeErpPC 各 API 文件（src/api/*.ts）的 JSDoc 以「权限 02101403」标注
 * 接口约定的 8 位权限码，并以「Torna xxxxxxxx」标注 Torna 文档号。
 * 本模块按后台菜单组件名（menu.name = 视图 defineOptions.name）定位页面目录，
 * 扫描页面及其引用的共享业务组件（src/components/Ts*）里用到的 API 函数，
 * 汇总权限码，供合并进后台菜单的 apiCodeJoins（应用管理-应用权限 的 app权限列）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** 默认前端仓库根目录（贸易系统 V2.0 PC） */
export const DEFAULT_FRONTEND_ROOT = "E:/TSB/NewTradeErpPC";

const SCAN_EXTS = [".vue", ".ts", ".tsx"];
const CODE_RE = /权限\s*[:：]?\s*(\d{8})/;
const TORNA_RE = /\bTorna\s+([A-Za-z0-9]{8})\b/;
const HTTP_CALL_RE =
  /http\.request[\s\S]*?\(\s*["'](get|post|put|delete|patch)["']\s*,\s*(`[^`]*`|["'][^"']+["'])/;
const EXPORT_RE = /export\s+(?:async\s+)?(?:const|function)\s+(\w+)/g;
/** 命名导入，含多行；group: 1=type-only 标记 2=名称列表 3=来源路径 */
const NAMED_IMPORT_RE =
  /import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;

export interface ApiFnInfo {
  fn: string;
  /** 相对 frontendRoot 的 api 文件路径 */
  apiFile: string;
  method: string | null;
  /** 解析后的出网路径（如 /tbs/pc/arearegion/tree） */
  url: string | null;
  code: string | null;
  tornaId: string | null;
}

export interface ScanItem extends ApiFnInfo {
  /** page=页面目录内引用；shared=共享业务组件内引用 */
  source: "page" | "shared";
  refFiles: string[];
}

export interface MissingCodeItem {
  fn: string;
  apiFile: string;
  method: string | null;
  url: string | null;
  source: "page" | "shared";
  refFiles: string[];
}

export interface ApiCodeScanResult {
  frontendRoot: string;
  viewFile: string;
  viewCandidates: string[];
  pageDir: string;
  sharedDirs: string[];
  items: ScanItem[];
  /** 页面自身引用的 API 权限码（去重排序） */
  pageCodes: string[];
  /** 共享组件引用的 API 权限码（去重排序；合并时默认不自动加入） */
  sharedCodes: string[];
  /** 有出网调用但 JSDoc 未标权限码的函数 */
  missingCode: MissingCodeItem[];
  warnings: string[];
}

// ---------- fs ----------

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) {
    return out;
  }
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      walkFiles(full, out);
    } else if (SCAN_EXTS.includes(path.extname(full).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function toRel(frontendRoot: string, file: string): string {
  return path.relative(frontendRoot, file).replace(/\\/g, "/");
}

function countOccurrences(text: string, needle: string): number {
  let count = 0;
  let index = text.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = text.indexOf(needle, index + needle.length);
  }
  return count;
}

// ---------- 视图定位 ----------

/** 在 src/views 下按 defineOptions.name 找组件所在文件（index.vue 优先、路径浅优先） */
export function findViewFiles(
  frontendRoot: string,
  componentName: string,
): string[] {
  const viewsDir = path.join(frontendRoot, "src", "views");
  const files = walkFiles(viewsDir).filter((f) =>
    f.toLowerCase().endsWith(".vue"),
  );
  const matched: string[] = [];
  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const m = text.match(
      /defineOptions\(\s*\{[\s\S]{0,200}?name:\s*["']([^"']+)["']/,
    );
    if (m && m[1] === componentName) {
      matched.push(file);
    }
  }
  return matched.sort((a, b) => {
    const aIndex = path.basename(a).toLowerCase() === "index.vue" ? 0 : 1;
    const bIndex = path.basename(b).toLowerCase() === "index.vue" ? 0 : 1;
    if (aIndex !== bIndex) return aIndex - bIndex;
    return a.split(path.sep).length - b.split(path.sep).length;
  });
}

// ---------- api 模块解析 ----------

interface ApiModuleParse {
  gateway: string;
  fns: Map<string, ApiFnInfo & { aliasTarget?: string }>;
  error?: string;
}

/** 解析 api 文件里 `const baseURL = ...` 的网关前缀（如 /tbs） */
function parseGateway(source: string): string {
  const m = source.match(/const\s+baseURL\s*=\s*`([^`]*)`/);
  if (m) {
    const inner = m[1].replace(/\$\{[^}]*VITE_APP_BASE_API[^}]*\}/, "");
    const tail = inner.replace(/\/+$/, "");
    return tail;
  }
  return "";
}

function resolveUrl(raw: string, gateway: string): string {
  let url = raw.replace(/^`|`$/g, "").replace(/^["']|["']$/g, "");
  url = url.replace(/\$\{[^}]*baseURL[^}]*\}/g, gateway);
  url = url.replace(/\$\{[^}]*\}/g, "*");
  if (!url.startsWith("/")) {
    url = `/${url}`;
  }
  return url;
}

function parseCommentBlock(source: string, exportIndex: number): string {
  const before = source.slice(0, exportIndex).trimEnd();
  if (!before.endsWith("*/")) {
    return "";
  }
  const start = before.lastIndexOf("/**");
  if (start === -1) {
    return "";
  }
  return before.slice(start);
}

/** 解析单个 api 模块文件的导出函数（方法/URL/权限码/Torna 文档号） */
export function parseApiModule(apiFile: string): ApiModuleParse {
  if (!existsSync(apiFile)) {
    return { gateway: "", fns: new Map(), error: `文件不存在：${apiFile}` };
  }
  const source = readFileSync(apiFile, "utf8");
  const gateway = parseGateway(source);
  const relFile = apiFile.replace(/\\/g, "/");
  const fns = new Map<string, ApiFnInfo & { aliasTarget?: string }>();

  const matches = [...source.matchAll(EXPORT_RE)];
  matches.forEach((match, i) => {
    const name = match[1];
    const start = match.index ?? 0;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? source.length) : source.length;
    const chunk = source.slice(start, end);
    const comment = parseCommentBlock(source, start);
    const code = comment.match(CODE_RE)?.[1] ?? null;
    const tornaId = comment.match(TORNA_RE)?.[1] ?? null;
    const httpMatch = chunk.match(HTTP_CALL_RE);
    if (httpMatch) {
      fns.set(name, {
        fn: name,
        apiFile: relFile,
        method: httpMatch[1].toLowerCase(),
        url: resolveUrl(httpMatch[2], gateway),
        code,
        tornaId,
      });
      return;
    }
    // 别名导出：export const Alias = Target;
    const aliasMatch = chunk.match(
      new RegExp(`export\\s+const\\s+${name}\\s*=\\s*(\\w+)\\s*;`),
    );
    if (aliasMatch) {
      fns.set(name, {
        fn: name,
        apiFile: relFile,
        method: null,
        url: null,
        code,
        tornaId,
        aliasTarget: aliasMatch[1],
      });
    }
    // 既非 http 调用也非别名的辅助函数：若注释带权限码仍记录（url 为空）
    else if (code) {
      fns.set(name, {
        fn: name,
        apiFile: relFile,
        method: null,
        url: null,
        code,
        tornaId,
      });
    }
  });

  // 别名二次解析：继承目标函数的 method/url/code
  for (const item of fns.values()) {
    if (item.aliasTarget) {
      const target = fns.get(item.aliasTarget);
      if (target) {
        item.method ??= target.method;
        item.url ??= target.url;
        item.code ??= target.code;
        item.tornaId ??= target.tornaId;
      }
    }
  }
  return { gateway, fns };
}

function resolveApiModuleFile(frontendRoot: string, importPath: string): string | null {
  const base = importPath.startsWith("@/")
    ? path.join(frontendRoot, "src", importPath.slice(2))
    : null;
  if (!base) {
    return null;
  }
  const candidates = [
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];
  return candidates.find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
}

/** 解析共享组件路径（@/components/TsXxx[/...]）到实际目录或文件 */
function resolveComponentPath(frontendRoot: string, importPath: string): string | null {
  const m = importPath.match(/^@\/(components\/Ts[\w-]+)/);
  if (!m) {
    return null;
  }
  const base = path.join(frontendRoot, "src", m[1].replace(/\//g, path.sep));
  if (existsSync(base) && statSync(base).isDirectory()) {
    return base;
  }
  for (const ext of [".vue", ".ts", ".tsx"]) {
    if (existsSync(base + ext)) {
      return base + ext;
    }
  }
  return base; // 不存在也返回，供警告提示
}

// ---------- 文件引用扫描 ----------

interface FileRef {
  /** "@/api/tsl" → api 文件绝对路径 */
  apiModules: Map<string, Set<string>>;
  /** 共享组件目录/文件 */
  sharedPaths: Set<string>;
}

function parseFileImports(file: string, frontendRoot: string): FileRef {
  const result: FileRef = { apiModules: new Map(), sharedPaths: new Set() };
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return result;
  }
  for (const m of text.matchAll(NAMED_IMPORT_RE)) {
    if (m[1]) {
      continue; // import type 纯类型导入，跳过
    }
    const importPath = m[3];
    const names = m[2]
      .split(",")
      .map((s) => s.trim().replace(/^type\s+/, ""))
      .filter((s) => /^[\w$]+$/.test(s));
    if (!names.length) {
      continue;
    }
    if (importPath.startsWith("@/api/")) {
      const apiFile = resolveApiModuleFile(frontendRoot, importPath);
      if (apiFile) {
        const bucket = result.apiModules.get(apiFile) ?? new Set<string>();
        names.forEach((n) => bucket.add(n));
        result.apiModules.set(apiFile, bucket);
      }
    } else if (importPath.startsWith("@/components/")) {
      const compPath = resolveComponentPath(frontendRoot, importPath);
      if (compPath) {
        result.sharedPaths.add(compPath);
      }
    }
  }
  return result;
}

/** 收集目录/文件内对 api 函数的实际引用（出现≥2 次=导入+使用） */
function collectUsages(
  target: string,
  frontendRoot: string,
  source: "page" | "shared",
  itemsByName: Map<string, ScanItem>,
  warnings: string[],
): void {
  const files = statSync(target).isDirectory() ? walkFiles(target) : [target];
  const apiParseCache = new Map<string, ApiModuleParse>();
  for (const file of files) {
    const refs = parseFileImports(file, frontendRoot);
    let text: string | null = null;
    for (const [apiFile, names] of refs.apiModules) {
      let parsed = apiParseCache.get(apiFile);
      if (!parsed) {
        parsed = parseApiModule(apiFile);
        apiParseCache.set(apiFile, parsed);
        if (parsed.error) {
          warnings.push(parsed.error);
        }
      }
      if (!text) {
        try {
          text = readFileSync(file, "utf8");
        } catch {
          text = "";
        }
      }
      for (const name of names) {
        const info = parsed.fns.get(name);
        if (!info) {
          continue;
        }
        if (countOccurrences(text, name) < 2) {
          continue; // 仅导入未使用
        }
        const key = `${info.apiFile}#${name}`;
        const existing = itemsByName.get(key);
        if (existing) {
          if (!existing.refFiles.includes(toRel(frontendRoot, file))) {
            existing.refFiles.push(toRel(frontendRoot, file));
          }
          continue;
        }
        itemsByName.set(key, {
          fn: info.fn,
          apiFile: info.apiFile,
          method: info.method,
          url: info.url,
          code: info.code,
          tornaId: info.tornaId,
          source,
          refFiles: [toRel(frontendRoot, file)],
        });
      }
    }
  }
}

// ---------- 主扫描 ----------

export interface ApiCodeScanInput {
  frontendRoot?: string;
  componentName: string;
  includeSharedComponents?: boolean;
}

export function scanApiCodes(input: ApiCodeScanInput): ApiCodeScanResult {
  const frontendRoot = path.resolve(
    input.frontendRoot?.trim() || DEFAULT_FRONTEND_ROOT,
  );
  const warnings: string[] = [];
  if (!existsSync(frontendRoot)) {
    throw new Error(`前端仓库不存在：${frontendRoot}`);
  }

  const candidates = findViewFiles(frontendRoot, input.componentName);
  let viewFile = "";
  let pageDir: string;
  if (candidates.length) {
    viewFile = candidates[0];
    pageDir = path.dirname(viewFile);
    if (candidates.length > 1) {
      warnings.push(
        `组件名「${input.componentName}」命中多个视图文件，已选用第一个：${candidates
          .map((f) => toRel(frontendRoot, f))
          .join("、")}`,
      );
    }
  } else {
    // 分组型菜单（无同名视图）：回退按 views 下同名目录整体扫描（TsXxx → tsXxx）
    const lcFirst =
      input.componentName.charAt(0).toLowerCase() + input.componentName.slice(1);
    const dirGuess = path.join(frontendRoot, "src", "views", lcFirst);
    if (existsSync(dirGuess) && statSync(dirGuess).isDirectory()) {
      pageDir = dirGuess;
      warnings.push(
        `未找到 defineOptions name「${input.componentName}」的视图，已按目录整体扫描：src/views/${lcFirst}（分组菜单通常聚合整个模块的页面，权限码可能偏多，请人工核对）。`,
      );
    } else {
      throw new Error(
        `在 ${frontendRoot}/src/views 下既未找到 defineOptions name 为「${input.componentName}」的视图，也无同名目录（src/views/${lcFirst}）。请确认后台菜单「组件名」与前端视图一致。`,
      );
    }
  }
  const itemsByName = new Map<string, ScanItem>();

  // 1. 页面目录
  collectUsages(pageDir, frontendRoot, "page", itemsByName, warnings);

  // 2. 共享业务组件（页面文件直接引用的 src/components/Ts*，1 层）
  const sharedDirs: string[] = [];
  if (input.includeSharedComponents !== false) {
    const pageFiles = walkFiles(pageDir);
    const sharedPaths = new Set<string>();
    for (const file of pageFiles) {
      const refs = parseFileImports(file, frontendRoot);
      refs.sharedPaths.forEach((p) => sharedPaths.add(p));
    }
    for (const target of sharedPaths) {
      if (!existsSync(target)) {
        warnings.push(`共享组件路径不存在：${toRel(frontendRoot, target)}`);
        continue;
      }
      sharedDirs.push(toRel(frontendRoot, target));
      collectUsages(target, frontendRoot, "shared", itemsByName, warnings);
    }
  }

  const items = [...itemsByName.values()].sort((a, b) => {
    if (a.source !== b.source) return a.source === "page" ? -1 : 1;
    if (a.code !== b.code) return (a.code ?? "").localeCompare(b.code ?? "");
    return a.fn.localeCompare(b.fn);
  });
  const dedupeSort = (codes: string[]) => [...new Set(codes)].sort();
  const pageCodes = dedupeSort(
    items.filter((i) => i.source === "page" && i.code).map((i) => i.code!),
  );
  const sharedCodes = dedupeSort(
    items.filter((i) => i.source === "shared" && i.code).map((i) => i.code!),
  );
  const missingCode: MissingCodeItem[] = items
    .filter((i) => !i.code && i.url)
    .map(({ fn, apiFile, method, url, source, refFiles }) => ({
      fn,
      apiFile,
      method,
      url,
      source,
      refFiles,
    }));

  return {
    frontendRoot,
    viewFile: viewFile ? toRel(frontendRoot, viewFile) : "",
    viewCandidates: candidates.map((f) => toRel(frontendRoot, f)),
    pageDir: toRel(frontendRoot, pageDir),
    sharedDirs,
    items,
    pageCodes,
    sharedCodes,
    missingCode,
    warnings,
  };
}

// ---------- 合并 ----------

export interface MergeResult {
  existingCodes: string[];
  pageCodes: string[];
  sharedCodes: string[];
  extraCodes: string[];
  ignoreCodes: string[];
  added: string[];
  removed: string[];
  merged: string[];
  mergedApiCodeJoins: string;
}

export function isValidCode(code: string): boolean {
  return /^\d{8}$/.test(code.trim());
}

export function mergeApiCodes(input: {
  existingApiCodeJoins?: string | null;
  pageCodes: string[];
  sharedCodes: string[];
  includeSharedCodes?: boolean;
  extraCodes?: string[];
  ignoreCodes?: string[];
}): MergeResult {
  const parse = (raw?: string | null) =>
    (raw ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const invalid = [
    ...(input.extraCodes ?? []),
    ...(input.ignoreCodes ?? []),
  ].filter((c) => !isValidCode(c));
  if (invalid.length) {
    throw new Error(`权限码必须是 8 位数字：${invalid.join("、")}`);
  }
  const existingCodes = parse(input.existingApiCodeJoins);
  const includeShared = input.includeSharedCodes ?? false;
  const set = new Set<string>([
    ...existingCodes,
    ...input.pageCodes,
    ...(includeShared ? input.sharedCodes : []),
    ...(input.extraCodes ?? []),
  ]);
  for (const code of input.ignoreCodes ?? []) {
    set.delete(code.trim());
  }
  const merged = [...set].sort();
  const mergedSet = new Set(merged);
  const existingSet = new Set(existingCodes);
  return {
    existingCodes,
    pageCodes: [...new Set(input.pageCodes)].sort(),
    sharedCodes: [...new Set(input.sharedCodes)].sort(),
    extraCodes: [...new Set(input.extraCodes ?? [])].sort(),
    ignoreCodes: [...new Set(input.ignoreCodes ?? [])].sort(),
    added: merged.filter((c) => !existingSet.has(c)),
    removed: existingCodes.filter((c) => !mergedSet.has(c)),
    merged,
    mergedApiCodeJoins: merged.join(","),
  };
}
