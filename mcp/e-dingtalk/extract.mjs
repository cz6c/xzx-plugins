/**
 * 钉钉文档页面正文提取：把 DOM 转成 AI 易读的 Markdown
 *
 * 目标不是像素级还原，而是语义完整、层级清晰、无工具栏噪声，便于模型直接理解。
 * 多策略回退，适配钉钉文档不同的块编辑器 DOM 结构。
 */

export const LOGIN_PROBE_SCRIPT = `(() => {
  const href = location.href;
  const title = (document.title || '').replace(/[\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u206F\\uFEFF]/g, '').trim();
  const bodyText = (document.body?.innerText || '').trim();
  const loginHint = /扫码登录|账号登录|钉钉扫码|登录后查看|请登录|log in|sign in/i.test(bodyText.slice(0, 1200));
  const loginUrl = /login\\.dingtalk\\.com|oauth2\\/auth|\\/login/i.test(href);
  const selectors = [
    '[data-block-id]', '[data-block-type]', '[data-node-id]',
    '.doc-content', '.document-content', '.editor-content', '#doc-content',
    '.alidocs-doc-content', '.duty-editor', '[contenteditable="true"]',
    'article', 'main'
  ];
  const candidates = selectors.map(sel => {
    const els = Array.from(document.querySelectorAll(sel));
    const longest = els.reduce((a, e) => {
      const n = (e.innerText || '').trim().length;
      return n > a.len ? { len: n, cls: e.className?.toString().slice(0, 80) || '', tag: e.tagName } : a;
    }, { len: 0, cls: '', tag: '' });
    return { selector: sel, count: els.length, ...longest };
  }).filter(c => c.count > 0);
  return {
    href, title,
    bodyLength: bodyText.length,
    bodyStart: bodyText.slice(0, 300),
    loginUrl, loginHint,
    candidates
  };
})()`;

/** 生成在页面内执行的正文抽取脚本 */
export function buildExtractScript() {
  return `(() => {
  const clean = (s) => (s || '').replace(/[\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u206F\\uFEFF]/g, '').replace(/\\u00a0/g, ' ').replace(/[ \\t]+/g, ' ').trim();

  // 1. 选择正文容器：优先钉钉文档正文区，其次块编辑器标记，再其次常见内容容器
  const selectors = [
    'article.body-editor-content',
    '[data-block-id]', '[data-block-type]', '[data-node-id]',
    '.doc-content', '.document-content', '.editor-content', '#doc-content',
    '.alidocs-doc-content', '.duty-editor', '[contenteditable="true"]',
    'article', 'main'
  ];
  let container = null;
  let usedSelector = '';
  let best = 0;
  for (const sel of selectors) {
    for (const el of document.querySelectorAll(sel)) {
      const len = (el.innerText || '').trim().length;
      if (len > best) { best = len; container = el; usedSelector = sel; }
    }
    if (best > 80) break;
  }
  if (!container || best < 20) container = document.body;
  if (!usedSelector) usedSelector = 'body';

  const SKIP = 'script,style,noscript,svg,iframe,button,input,textarea,select,nav,header,footer,[aria-hidden="true"],.toolbar,.menubar,.sidebar,.comment-panel';
  const isBlock = (el) => /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|PRE|BLOCKQUOTE|HR|SECTION|ARTICLE|FIGURE)$/.test(el.tagName);
  const hasBlockChild = (el) => Array.from(el.children).some(c => c.matches(SKIP) === false && isBlock(c));

  const inline = (el) => {
    let html = el.innerHTML || '';
    html = html.replace(/<br\\s*\\/?>/gi, '\\n');
    const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    const root = doc.body.firstElementChild;
    const walk = (node) => {
      if (node.nodeType === 3) return node.nodeValue || '';
      if (node.nodeType !== 1) return '';
      const tag = node.tagName;
      if (tag === 'BR') return '\\n';
      if (tag === 'STRONG' || tag === 'B') return '**' + Array.from(node.childNodes).map(walk).join('') + '**';
      if (tag === 'EM' || tag === 'I') return '*' + Array.from(node.childNodes).map(walk).join('') + '*';
      if (tag === 'CODE') return '\`' + (node.textContent || '') + '\`';
      if (tag === 'A') {
        const t = clean(node.textContent);
        const h = node.getAttribute('href') || '';
        return t ? (h && h !== '#' ? '[' + t + '](' + h + ')' : t) : '';
      }
      if (tag === 'IMG') {
        const alt = clean(node.getAttribute('alt') || '');
        return alt ? '[图片: ' + alt + ']' : '[图片]';
      }
      return Array.from(node.childNodes).map(walk).join('');
    };
    return clean(walk(root)).replace(/\\n{3,}/g, '\\n\\n');
  };

  const tableToMd = (table) => {
    const rows = Array.from(table.querySelectorAll('tr')).map(tr =>
      Array.from(tr.querySelectorAll('th,td')).map(td => clean(td.innerText).replace(/\\|/g, '\\\\|').replace(/\\n/g, ' '))
    ).filter(r => r.length);
    if (!rows.length) return '';
    const width = Math.max(...rows.map(r => r.length));
    const norm = rows.map(r => Array.from({ length: width }, (_, i) => r[i] || ''));
    const head = '| ' + norm[0].join(' | ') + ' |';
    const sep = '| ' + norm[0].map(() => '---').join(' | ') + ' |';
    const body = norm.slice(1).map(r => '| ' + r.join(' | ') + ' |');
    return [head, sep, ...body].join('\\n');
  };

  const listToMd = (list, depth = 0) => {
    const ordered = list.tagName === 'OL';
    const out = [];
    let idx = 0;
    for (const li of list.children) {
      if (li.tagName !== 'LI') continue;
      idx++;
      const pad = '  '.repeat(depth);
      const nested = Array.from(li.children).filter(c => c.tagName === 'UL' || c.tagName === 'OL');
      const clone = li.cloneNode(true);
      nested.forEach(n => n.remove());
      const txt = inline(clone);
      if (txt) out.push(pad + (ordered ? idx + '. ' : '- ') + txt);
      nested.forEach(n => out.push(listToMd(n, depth + 1)));
    }
    return out.join('\\n');
  };

  const parts = [];
  const visit = (node) => {
    if (!node || node.nodeType !== 1) return;
    if (node.matches(SKIP)) return;
    const tag = node.tagName;
    if (tag === 'HR') { parts.push('---'); return; }
    if (tag === 'TABLE') { const t = tableToMd(node); if (t) parts.push(t); return; }
    if (tag === 'UL' || tag === 'OL') { const l = listToMd(node); if (l) parts.push(l); return; }
    if (tag === 'PRE') { const code = clean(node.innerText); if (code) parts.push('\`\`\`\\n' + code + '\\n\`\`\`'); return; }
    if (/^H[1-6]$/.test(tag)) {
      const t = inline(node);
      if (t) parts.push('#'.repeat(Number(tag[1])) + ' ' + t);
      return;
    }
    if (tag === 'BLOCKQUOTE') {
      const t = clean(node.innerText).replace(/\\n+/g, '\\n> ');
      if (t) parts.push('> ' + t);
      return;
    }
    if (tag === 'IMG') {
      const alt = clean(node.getAttribute('alt') || '');
      parts.push(alt ? '[图片: ' + alt + ']' : '[图片]');
      return;
    }
    if (hasBlockChild(node)) {
      for (const c of node.children) visit(c);
      return;
    }
    const t = inline(node);
    if (t) parts.push(t);
  };

  // 若存在 [data-block-id] / [data-block-type] 块序列，按块顺序处理
  const blocks = container.matches('[data-block-id],[data-block-type],[data-node-id]')
    ? [container]
    : Array.from(container.querySelectorAll('[data-block-id],[data-block-type],[data-node-id]'))
        .filter(el => !el.parentElement?.closest('[data-block-id],[data-block-type],[data-node-id]'));

  if (blocks.length >= 2) {
    for (const b of blocks) {
      const tag = b.getAttribute('data-block-type') || '';
      const h = b.querySelector('h1,h2,h3,h4,h5,h6');
      if (h) {
        const t = inline(h);
        if (t) parts.push('#'.repeat(Number(h.tagName[1])) + ' ' + t);
        continue;
      }
      if (tag === 'table' || b.querySelector('table')) { const t = tableToMd(b.querySelector('table') || b); if (t) parts.push(t); continue; }
      if (/list|bullet|ordered/i.test(tag) || b.querySelector('ul,ol')) { const l = b.querySelector('ul,ol'); if (l) { const s = listToMd(l); if (s) parts.push(s); continue; } }
      const t = clean(b.innerText);
      if (t) parts.push(t);
    }
  } else {
    for (const c of container.children) visit(c);
  }

  let markdown = parts.join('\\n\\n')
    .replace(/\\n{3,}/g, '\\n\\n')
    .replace(/[ \\t]+\\n/g, '\\n')
    .trim();

  // 面向 AI 阅读的后处理：合并孤立编号/项目符号与对应内容，清理页面 UI 噪声
  markdown = markdown
    .replace(/[\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u206F\\uFEFF]/g, '')
    .replace(/^(\\d+(?:\\.\\d+)*\\.?)\\n\\n(#{1,6} .+)$/gm, '$1 $2')
    .replace(/^([●•·])\\n\\n(.+)$/gm, '- $2')
    .replace(/\\n{3,}/g, '\\n\\n')
    .trim();
  const headLen = Math.min(markdown.length, 400);
  const head = markdown.slice(0, headLen)
    .replace(/^(?:分享|申请编辑|上次编辑[^\\n]*|\\d+-\\d+ \\d{2}:\\d{2} 创建|[\\u4e00-\\u9fa5]{1,4}编辑|\\d{1,3})$/gm, '')
    .replace(/\\n{3,}/g, '\\n\\n')
    .trimStart();
  markdown = (head + markdown.slice(headLen)).replace(/\\n{3,}/g, '\\n\\n').trim();

  // 兜底：结构化结果过短时退回清洗后的 innerText
  const rawText = clean(container.innerText).replace(/\\n{3,}/g, '\\n\\n');
  if (markdown.length < Math.min(60, rawText.length * 0.5) && rawText.length > markdown.length) {
    markdown = rawText;
  }

  const text = (document.body?.innerText || '').trim();
  const loginRequired = /login\\.dingtalk\\.com|oauth2\\/auth/i.test(location.href)
    || (markdown.length < 30 && /扫码登录|账号登录|钉钉扫码|登录后查看|请登录/i.test(text.slice(0, 1200)));

  return {
    title: clean(document.title || ''),
    href: location.href,
    markdown,
    charCount: markdown.length,
    container: usedSelector,
    blockCount: blocks.length,
    loginRequired
  };
})()`;
}
