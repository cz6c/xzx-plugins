import { searchApis, mapDetail } from './dist/api/torna.js';
import fs from 'node:fs';

const queries = [
  { q: 'GetTokenPage', moduleName: 'Tsb.AI.API' },
  { q: 'GetTokenPage', moduleName: undefined },
  { q: 'GetSumToken', moduleName: 'Tsb.AI.API' },
  { q: 'GetPeriodDatas', moduleName: undefined },
  { q: 'TaskFlow', moduleName: undefined },
  { q: 'Agent', moduleName: 'Tsb.AI.API' },
  { q: '供应商', moduleName: undefined },
  { q: '统计', moduleName: undefined },
  { q: 'tokenChannel', moduleName: undefined },
  { q: '消耗', moduleName: 'Tsb.AI.API' },
];

const searchLog = [];
const collected = new Map();
for (const { q, moduleName } of queries) {
  const args = { system: 'xzbear_mall', query: q, limit: 100 };
  if (moduleName) args.moduleName = moduleName;
  const r = await searchApis(args);
  searchLog.push({ q, moduleName: moduleName || null, matched: r.matched, count: (r.items||[]).length, sample: (r.items||[]).slice(0,5).map(i=>({name:i.name,url:i.url||i.path,docId:i.docId,module:i.moduleName})) });
  for (const i of (r.items || [])) {
    collected.set(i.docId, { docId:i.docId, name:i.name, url:i.url, path:i.path, method:i.method, moduleName:i.moduleName, folder:i.folder });
  }
}

const items = [...collected.values()];
const want = items.filter(i => /统计|Supplier|Channel|Sum|消耗|Stat|汇总|供应商/i.test((i.name||'')+(i.url||'')+(i.path||'')+JSON.stringify(i.folder||'')));

// Also dump ALL TaskFlow-looking APIs
const taskFlowish = items.filter(i => /TaskFlow|Agent\/Get|Organization/i.test((i.name||'')+(i.url||'')+(i.path||'')));

const details = {};
for (const i of want.slice(0, 30)) {
  try { details[i.docId] = await mapDetail(String(i.docId)); }
  catch(e) { details[i.docId] = { error: String(e.message||e) }; }
}

const out = { searchLog, allCount: items.length, all: items, want, taskFlowish, details };
fs.writeFileSync('C:/Users/chenzhibin/agent-tools/torna-supplier-stat-12354.json', JSON.stringify(out, null, 2), 'utf8');
console.log(JSON.stringify({
  searchLog,
  allCount: items.length,
  want: want.map(i => i.docId+' | '+i.name+' | '+(i.url||i.path||'')),
  taskFlowish: taskFlowish.map(i => i.docId+' | '+i.name+' | '+(i.url||i.path||'')),
}, null, 2));
