import { client } from './src/client.js';
import { htmlToMarkdown } from './src/html-to-md.js';
import fs from 'node:fs';

const t = await client.getTask(12354);
const projects = await client.listProjects();
const project = projects.find(p => String(p.id) === String(t.project));
const parent = t.parent ? await client.getTask(Number(t.parent)).catch(e => ({ error: String(e.message||e) })) : null;

const actions = Array.isArray(t.actions) ? t.actions.map(a => ({
  id: a.id,
  actor: a.actor,
  date: a.date,
  action: a.action,
  comment: a.comment ? htmlToMarkdown(String(a.comment)) : '',
  commentRaw: a.comment,
  history: a.history,
})) : t.actions;

const files = t.files;

const out = {
  id: t.id,
  name: t.name,
  status: t.status,
  projectId: t.project,
  projectName: project?.name || '',
  parentId: t.parent,
  parentName: parent && parent.name,
  assignedTo: t.assignedTo,
  openedBy: t.openedBy,
  deadline: t.deadline,
  descMd: htmlToMarkdown(String(t.desc||'')),
  actions,
  files,
};
fs.writeFileSync('C:/Users/chenzhibin/agent-tools/zentao-12354-full.json', JSON.stringify(out, null, 2), 'utf8');
console.log(JSON.stringify({
  id: out.id,
  name: out.name,
  projectId: out.projectId,
  projectName: out.projectName,
  parentId: out.parentId,
  parentName: out.parentName,
  actionsCount: Array.isArray(actions) ? actions.length : 0,
  filesCount: Array.isArray(files) ? files.length : (files ? Object.keys(files).length : 0),
}, null, 2));
console.log('---ACTIONS---');
for (const a of (Array.isArray(actions) ? actions : [])) {
  console.log('#'+a.id, a.date, a.actor, a.action);
  if (a.comment) console.log(a.comment.slice(0, 2000));
}
console.log('---FILES---');
console.log(JSON.stringify(files, null, 2)?.slice(0, 3000));
