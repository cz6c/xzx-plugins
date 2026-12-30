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

/**
 * 页面端运行时：自包含函数，通过 toString() 注入页面，避免模板字符串双重转义。
 * 供长文档逐屏滚动累积脚本使用。
 */
function dingtalkPageRuntime() {
  const ZW = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
  const clean = (s) => (s || '').replace(ZW, '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
  const SKIP = 'script,style,noscript,svg,iframe,button,input,textarea,select,nav,header,footer,[aria-hidden="true"],.toolbar,.menubar,.sidebar,.comment-panel';
  const isBlock = (el) => /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|PRE|BLOCKQUOTE|HR|SECTION|ARTICLE|FIGURE)$/.test(el.tagName);
  const hasBlockChild = (el) => Array.from(el.children).some((c) => !c.matches(SKIP) && isBlock(c));
  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  };

  const inline = (el) => {
    const html = (el.innerHTML || '').replace(/<br\s*\/?>/gi, '\n');
    const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    const root = doc.body.firstElementChild;
    const walk = (node) => {
      if (node.nodeType === 3) return node.nodeValue || '';
      if (node.nodeType !== 1) return '';
      const tag = node.tagName;
      if (tag === 'BR') return '\n';
      if (tag === 'STRONG' || tag === 'B') return '**' + Array.from(node.childNodes).map(walk).join('') + '**';
      if (tag === 'EM' || tag === 'I') return '*' + Array.from(node.childNodes).map(walk).join('') + '*';
      if (tag === 'CODE') return '`' + (node.textContent || '') + '`';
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
    return clean(walk(root)).replace(/\n{3,}/g, '\n\n');
  };

  const tableToMd = (table) => {
    const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th,td')).map((td) => clean(td.innerText).replace(/\|/g, '\\|').replace(/\n/g, ' '))
    ).filter((r) => r.length);
    if (!rows.length) return '';
    const width = Math.max(...rows.map((r) => r.length));
    const norm = rows.map((r) => Array.from({ length: width }, (_, i) => r[i] || ''));
    const head = '| ' + norm[0].join(' | ') + ' |';
    const sep = '| ' + norm[0].map(() => '---').join(' | ') + ' |';
    const body = norm.slice(1).map((r) => '| ' + r.join(' | ') + ' |');
    return [head, sep, ...body].join('\n');
  };

  const listToMd = (list, depth = 0) => {
    const ordered = list.tagName === 'OL';
    const out = [];
    let idx = 0;
    for (const li of list.children) {
      if (li.tagName !== 'LI') continue;
      idx++;
      const pad = '  '.repeat(depth);
      const nested = Array.from(li.children).filter((c) => c.tagName === 'UL' || c.tagName === 'OL');
      const clone = li.cloneNode(true);
      nested.forEach((n) => n.remove());
      const txt = inline(clone);
      if (txt) out.push(pad + (ordered ? idx + '. ' : '- ') + txt);
      nested.forEach((n) => out.push(listToMd(n, depth + 1)));
    }
    return out.join('\n');
  };

  const renderNode = (node) => {
    if (!node || node.nodeType !== 1) return '';
    if (node.matches(SKIP)) return '';
    const tag = node.tagName;
    if (tag === 'HR') return '---';
    if (tag === 'TABLE') return tableToMd(node);
    if (tag === 'UL' || tag === 'OL') return listToMd(node);
    if (tag === 'PRE') { const code = clean(node.innerText); return code ? '```\n' + code + '\n```' : ''; }
    if (/^H[1-6]$/.test(tag)) { const t = inline(node); return t ? '#'.repeat(Number(tag[1])) + ' ' + t : ''; }
    if (tag === 'BLOCKQUOTE') { const t = clean(node.innerText).replace(/\n+/g, '\n> '); return t ? '> ' + t : ''; }
    if (tag === 'IMG') { const alt = clean(node.getAttribute('alt') || ''); return alt ? '[图片: ' + alt + ']' : '[图片]'; }
    if (hasBlockChild(node)) return Array.from(node.children).map(renderNode).filter(Boolean).join('\n\n');
    return inline(node);
  };

  const getContainer = () => {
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
    if (!container || best < 20) { container = document.body; usedSelector = 'body'; }
    return { container, usedSelector };
  };

  const findScroller = (container) => {
    const cands = [];
    for (const el of document.querySelectorAll('*')) {
      const st = getComputedStyle(el);
      if (!/auto|scroll|overlay/.test(st.overflowY)) continue;
      if (el.scrollHeight - el.clientHeight < 60) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 200 || r.height < 200) continue;
      if (container && !el.contains(container) && !container.contains(el)) continue;
      cands.push(el);
    }
    // 优先包含正文容器且 scrollHeight 最小的内层滚动容器
    const inner = cands.filter((el) => container && el.contains(container)).sort((a, b) => a.scrollHeight - b.scrollHeight);
    return inner[0] || cands[0] || document.scrollingElement;
  };

  const parseOrder = (el) => {
    for (const a of ['data-cangjie-key', 'data-node-key', 'data-block-id']) {
      const v = el.getAttribute(a) || '';
      const m = /^(\d+)/.exec(v);
      if (m) return Number(m[1]);
    }
    return null;
  };

  const collectBlocks = (container, skipIds) => {
    // 钉钉 cangjie 虚拟列表以 data-block-uuid / data-cangjie-key 标识块
    const sel = '[data-block-uuid],[data-block-id],[data-block-type],[data-node-id]';
    const all = Array.from(container.querySelectorAll(sel));
    const out = [];
    const seenTable = new Set();
    for (const el of all) {
      const type = el.getAttribute('data-type') || '';
      // 表格单元格归入所在 table 整体转 Markdown，避免拆散表格
      if (type === 'table-cell' || /^(TD|TH)$/.test(el.tagName)) {
        const t = el.closest('table');
        if (t && !seenTable.has(t)) {
          seenTable.add(t);
          const tid = t.getAttribute('data-block-uuid') || '';
          if (tid && skipIds?.has('tbl:' + tid)) continue;
          const md = tableToMd(t);
          if (md) out.push({ el: t, md, id: 'tbl:' + (tid || hash(md)), order: parseOrder(el) });
        }
        continue;
      }
      // 含 table 的外层块由上面的单元格分支统一处理，避免表格重复输出
      if (el.querySelector('table')) continue;
      // 跳过被其他块包含的块，只保留最外层块
      if (el.parentElement?.closest(sel)) continue;
      const id = el.getAttribute('data-block-uuid') || el.getAttribute('data-block-id') || el.getAttribute('data-node-id') || '';
      if (id && skipIds?.has(id)) continue;
      const md = renderNode(el);
      if (!md) continue;
      out.push({ el, md, id, order: parseOrder(el) });
    }
    return out;
  };

  const postProcess = (markdown) => {
    let out = markdown
      .replace(ZW, '')
      .replace(/^(\d+(?:\.\d+)*\.?)\n\n(#{1,6} .+)$/gm, '$1 $2')
      .replace(/^([●•·])\n\n(.+)$/gm, '- $2')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    const headLen = Math.min(out.length, 400);
    const head = out.slice(0, headLen)
      .replace(/^(?:分享|申请编辑|上次编辑[^\n]*|\d+-\d+ \d{2}:\d{2} 创建|[\u4e00-\u9fa5]{1,4}编辑|\d{1,3})$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trimStart();
    out = (head + out.slice(headLen)).replace(/\n{3,}/g, '\n\n').trim();
    // 钉钉多数标题是 paragraph + 编号文本，按编号还原标题层级便于 AI 理解与章节切片
    return out.replace(/^(\d+(?:\.\d+){0,3}\.?)\s+([^\n:：。；;]{2,60})$/gm, (m, num, txt) => {
      const depth = Math.min(6, (num.match(/\./g) || []).length + 2);
      return '#'.repeat(depth) + ' ' + num + ' ' + txt;
    });
  };

  return { clean, hash, getContainer, findScroller, collectBlocks, postProcess };
}

/**
 * 长文档读取脚本：CDP 自动逐屏滚动 + 块级去重累积，解决钉钉虚拟滚动只挂载当前视口的问题。
 * 返回累积后的完整 Markdown、覆盖度、章节目录与完整度标记。
 */
export function buildScrollExtractScript() {
  return `((async () => {
  const rt = (${dingtalkPageRuntime.toString()})();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const { container, usedSelector } = rt.getContainer();
  const scroller = rt.findScroller(container);
  const isWindow = scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body;
  const getTop = () => isWindow ? (window.scrollY || document.documentElement.scrollTop || 0) : scroller.scrollTop;
  const getMax = () => isWindow
    ? Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    : Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const getView = () => isWindow ? window.innerHeight : scroller.clientHeight;
  const getTotal = () => isWindow ? document.documentElement.scrollHeight : scroller.scrollHeight;
  const setTop = (v) => { if (isWindow) window.scrollTo(0, v); else scroller.scrollTop = v; };
  const baseTop = () => isWindow ? 0 : scroller.getBoundingClientRect().top;

  const seen = new Map();
  const seenIds = new Set();
  let seq = 0;
  let steps = 0;
  let stagnant = 0;
  let reachedBottom = false;
  let stableSh = 0;
  let lastSh = 0;
  const maxSteps = 400;
  const stepDelay = 120;

  const capture = () => {
    const items = rt.collectBlocks(container, seenIds);
    const bTop = baseTop();
    const bScroll = getTop();
    let added = 0;
    for (const it of items) {
      const md = (it.md || '').trim();
      if (!md) continue;
      const rect = it.el.getBoundingClientRect();
      const y = Math.round(rect.top - bTop + bScroll);
      const key = it.id ? 'id:' + it.id : 'h:' + rt.hash(md + '|' + Math.round(y / 20));
      if (!seen.has(key)) { seen.set(key, { y, order: it.order, seq: seq++, md }); if (it.id) seenIds.add(it.id); added++; }
    }
    return added;
  };

  capture();
  for (let i = 0; i < maxSteps; i++) {
    const before = getTop();
    const max = getMax();
    if (before >= max - 30) {
      // 到达当前加载底部：等待分页加载下一批，scrollHeight 连续稳定后才算读完
      await sleep(350);
      capture();
      const sh = getTotal();
      if (sh === lastSh) stableSh++; else stableSh = 0;
      lastSh = sh;
      if (stableSh >= 3) { reachedBottom = true; break; }
      continue;
    }
    const step = Math.max(200, Math.floor(getView() * 0.7 * (stagnant >= 4 ? 0.5 : 1)));
    setTop(Math.min(max, before + step));
    steps++;
    await sleep(stepDelay);
    let added = capture();
    if (added === 0) {
      await sleep(500);
      added = capture();
    }
    stagnant = added > 0 ? 0 : stagnant + 1;
    lastSh = getTotal();
    stableSh = 0;
    if (stagnant >= 6 && stagnant % 6 === 0) {
      // 连续无新增时主动贴底，触发分页加载
      setTop(getMax());
      await sleep(700);
      capture();
    }
    if (stagnant >= 30) break;
  }

  const sorted = Array.from(seen.values()).sort((a, b) =>
    ((a.order == null ? 1e9 : a.order) - (b.order == null ? 1e9 : b.order)) || (a.y - b.y) || (a.seq - b.seq)
  );
  let markdown = rt.postProcess(sorted.map((x) => x.md).join('\\n\\n'));
  const rawText = rt.clean(container.innerText).replace(/\\n{3,}/g, '\\n\\n');
  if (markdown.length < Math.min(60, rawText.length * 0.5) && rawText.length > markdown.length) {
    markdown = rt.postProcess(rawText);
  }

  const chapters = markdown.split('\\n').map((l) => l.trim()).filter((l) => /^#{1,6} /.test(l));
  const total = Math.max(1, getTotal());
  const coverage = Math.min(1, (getTop() + getView()) / total);
  const text = (document.body?.innerText || '').trim();
  // 钉钉页面字数统计作为独立完整性校验：滚动覆盖 100% 不等于内容已全部加载
  const statMatch = /字数\\s*\\|\\s*(\\d+)/.exec(text) || /(\\d+)\\s*个字/.exec(text);
  const expectedChars = statMatch ? Number(statMatch[1]) : null;
  const loginRequired = /login\\.dingtalk\\.com|oauth2\\/auth/i.test(location.href)
    || (markdown.length < 30 && /扫码登录|账号登录|钉钉扫码|登录后查看|请登录/i.test(text.slice(0, 1200)));

  return {
    title: rt.clean(document.title || ''),
    href: location.href,
    markdown,
    charCount: markdown.length,
    expectedChars,
    container: usedSelector,
    blockCount: seen.size,
    chapters,
    lastHeading: chapters[chapters.length - 1] || '',
    complete: reachedBottom && stagnant < 30 && (expectedChars == null || markdown.length >= expectedChars * 0.65),
    coverage,
    scrollSteps: steps,
    loginRequired
  };
})())`;
}

/**
 * 关键词定位后的局部读取脚本：以命中位置为中心，上下各取若干屏，逐屏累积块级内容。
 * 避免长文档全篇滚动，只读与任务相关的片段。
 */
export function buildLocalCaptureScript({ hitTop = 0, upScreens = 1, downScreens = 8, stepRatio = 0.6 }) {
  return `((async () => {
  const rt = (${dingtalkPageRuntime.toString()})();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const { container, usedSelector } = rt.getContainer();
  const scroller = rt.findScroller(container);
  const isWindow = scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body;
  const getTop = () => isWindow ? (window.scrollY || document.documentElement.scrollTop || 0) : scroller.scrollTop;
  const getMax = () => isWindow
    ? Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    : Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const getView = () => isWindow ? window.innerHeight : scroller.clientHeight;
  const setTop = (v) => { if (isWindow) window.scrollTo(0, v); else scroller.scrollTop = v; };
  const baseTop = () => isWindow ? 0 : scroller.getBoundingClientRect().top;

  const seen = new Map();
  const seenIds = new Set();
  let seq = 0;
  const capture = () => {
    const items = rt.collectBlocks(container, seenIds);
    const bTop = baseTop();
    const bScroll = getTop();
    let added = 0;
    for (const it of items) {
      const md = (it.md || '').trim();
      if (!md) continue;
      const rect = it.el.getBoundingClientRect();
      const y = Math.round(rect.top - bTop + bScroll);
      const key = it.id ? 'id:' + it.id : 'h:' + rt.hash(md + '|' + Math.round(y / 20));
      if (!seen.has(key)) { seen.set(key, { y, order: it.order, seq: seq++, md }); if (it.id) seenIds.add(it.id); added++; }
    }
    return added;
  };

  const view = getView();
  const step = Math.max(180, Math.floor(view * ${Number(stepRatio) || 0.6}));
  const start = Math.max(0, ${Number(hitTop) || 0} - Math.floor(view * ${Number(upScreens) || 1}));
  const end = Math.min(getMax(), ${Number(hitTop) || 0} + Math.floor(view * ${Number(downScreens) || 8}));
  setTop(start);
  await sleep(300);
  capture();
  for (let t = start + step; t <= end; t += step) {
    setTop(Math.min(getMax(), t));
    await sleep(140);
    capture();
    const sh = getMax();
    if (t >= sh) break;
  }
  // 末段分页加载可能晚到，再补抓一次
  await sleep(350);
  capture();

  const sorted = Array.from(seen.values()).sort((a, b) =>
    ((a.order == null ? 1e9 : a.order) - (b.order == null ? 1e9 : b.order)) || (a.y - b.y) || (a.seq - b.seq)
  );
  const markdown = rt.postProcess(sorted.map((x) => x.md).join('\\n\\n'));
  const chapters = markdown.split('\\n').map((l) => l.trim()).filter((l) => /^#{1,6} /.test(l));
  return {
    title: rt.clean(document.title || ''),
    href: location.href,
    markdown,
    charCount: markdown.length,
    container: usedSelector,
    blockCount: seen.size,
    chapters,
    startTop: Math.round(start),
    endTop: Math.round(getTop()),
    maxTop: Math.round(getMax())
  };
})())`;
}
