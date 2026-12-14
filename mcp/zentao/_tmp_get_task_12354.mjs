import { client } from './src/client.js';
import { htmlToMarkdown } from './src/html-to-md.js';
import fs from 'node:fs';

const t = await client.getTask(12354);
let exec = null;
let projectName = '';
try {
  exec = await client.getExecution(t.execution);
  if (exec?.project) {
    const projects = await client.listProjects();
    projectName = projects.find((p) => String(p.id) === String(exec.project))?.name || '';
  }
} catch (e) {
  exec = { error: String(e && e.message ? e.message : e) };
}

// try common history/comment methods
let history = null;
for (const m of ['getTaskHistory', 'getHistories', 'listActions', 'getActions', 'getTaskActions']) {
  if (typeof client[m] === 'function') {
    try { history = { method: m, data: await client[m](12354) }; break; } catch (e) { history = { method: m, error: String(e.message||e) }; }
  }
}

const out = {
  id: t.id,
  name: t.name,
  status: t.status,
  type: t.type,
  pri: t.pri,
  project: t.project,
  projectName,
  execution: t.execution,
  executionName: exec && exec.name,
  assignedTo: t.assignedTo,
  openedBy: t.openedBy,
  deadline: t.deadline,
  estimate: t.estimate,
  consumed: t.consumed,
  left: t.left,
  module: t.module,
  story: t.story,
  parent: t.parent,
  children: Array.isArray(t.children) ? t.children.map(c => ({id:c.id,name:c.name,status:c.status})) : t.children,
  descMd: htmlToMarkdown(String(t.desc || '')),
  descRawLen: String(t.desc || '').length,
  history,
  keys: Object.keys(t),
};
fs.writeFileSync('C:/Users/chenzhibin/agent-tools/zentao-12354-out.json', JSON.stringify(out, null, 2), 'utf8');
console.log('saved', out.id, out.name, 'project', out.projectName || out.project, 'exec', out.executionName || out.execution, 'descLen', out.descRawLen);
console.log('---DESC---');
console.log(out.descMd.slice(0, 8000));
