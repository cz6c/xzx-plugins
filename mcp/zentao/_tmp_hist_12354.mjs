import { client } from './src/client.js';
import fs from 'node:fs';

// Inspect client methods
const proto = Object.getOwnPropertyNames(Object.getPrototypeOf(client));
const own = Object.keys(client);
console.log('methods', [...new Set([...proto, ...own])].filter(k => typeof client[k] === 'function').sort().join(','));

const t = await client.getTask(12354);
// try request raw history endpoints
const tries = [];
for (const path of [
  '/tasks/12354/actions',
  '/actions?objectType=task&objectID=12354',
  '/taskactions?taskID=12354',
]) {
  try {
    const data = await client.request('GET', path);
    tries.push({ path, ok: true, data });
  } catch (e) {
    tries.push({ path, ok: false, error: String(e.message || e) });
  }
}
fs.writeFileSync('C:/Users/chenzhibin/agent-tools/zentao-12354-history.json', JSON.stringify({ taskKeys: Object.keys(t), tries }, null, 2), 'utf8');
console.log(JSON.stringify(tries.map(x => ({ path: x.path, ok: x.ok, err: x.error, preview: x.ok ? JSON.stringify(x.data).slice(0,500) : null })), null, 2));
