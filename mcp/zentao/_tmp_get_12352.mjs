import { client } from './src/client.js';
import { htmlToMarkdown } from './src/html-to-md.js';
import fs from 'node:fs';

const ids = [12352, 12351];
const out = [];
for (const id of ids) {
  try {
    const t = await client.getTask(id);
    out.push({
      id: t.id,
      name: t.name,
      status: t.status,
      type: t.type,
      project: t.project,
      execution: t.execution,
      assignedTo: t.assignedTo,
      openedBy: t.openedBy,
      parent: t.parent,
      descMd: htmlToMarkdown(String(t.desc || '')),
      descRaw: String(t.desc || '').slice(0, 4000),
    });
  } catch (e) {
    out.push({ id, error: String(e && e.message ? e.message : e) });
  }
}
fs.writeFileSync('C:/Users/chenzhibin/agent-tools/zentao-12352-12351.json', JSON.stringify(out, null, 2), 'utf8');
console.log(JSON.stringify(out, null, 2));
