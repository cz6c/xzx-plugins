/**
 * HTML → Markdown，尽量保留禅道描述的原有显示形式：
 * - <table> 转成真正的 Markdown 表格（首行作表头）
 * - 单元格/文字里的红绿颜色（禅道常用 rgb(254,3,0) / rgb(0,177,77)）转成 🔴/🟢 前缀标记
 * - 标题、列表、段落转换行结构
 */

const RED_RE = /rgb\(\s*(?:2[0-5]\d|1[89]\d)\s*,\s*(?:[0-9]|[1-9]\d|1[0-2]\d)\s*,\s*(?:[0-9]|[1-9]\d|1[0-2]\d)\s*\)|red/i;
const GREEN_RE = /rgb\(\s*(?:[0-9]|[1-9]\d|1[0-4]\d)\s*,\s*(?:1[5-9]\d|2[0-5]\d)\s*,\s*(?:[0-9]|[1-9]\d|1[0-4]\d)\s*\)|green/i;

function decodeEntities(s) {
  return String(s || "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function collapse(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

/** 把一段含内联标签的 HTML 压成纯文本，并带上颜色标记。 */
function inlineText(html) {
  let s = String(html || "");
  let color = "";
  if (RED_RE.test(s)) color = "🔴 ";
  else if (GREEN_RE.test(s)) color = "🟢 ";
  // <img> 保留链接
  s = s
    .replace(/<img[^>]*src=["']([^"']+)["'][^>]*>/gi, " [图片:$1] ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(h[1-6]|p|div|li|tr|blockquote)>/gi, " ")
    .replace(/<[^>]+>/g, "");
  return color + collapse(decodeEntities(s));
}

/** 解析一个 <table>…</table> 片段为 Markdown 表格。 */
function tableToMarkdown(tableHtml) {
  const rows = [];
  const trRe = /<tr[\s\S]*?<\/tr>/gi;
  for (const tr of tableHtml.match(trRe) || []) {
    const cells = [];
    const cellRe = /<t([dh])[\s\S]*?<\/t\1>/gi;
    for (const cell of tr.match(cellRe) || []) {
      const inner = cell.replace(/^<t[dh][^>]*>/i, "").replace(/<\/t[dh]>$/i, "");
      const text = inlineText(inner).replace(/\|/g, "\\|");
      cells.push(text || " ");
    }
    if (cells.length) rows.push(cells);
  }
  if (!rows.length) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r) => {
    while (r.length < width) r.push(" ");
    return r;
  };
  const [head, ...body] = rows.map(pad);
  const lines = [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...body.map((r) => `| ${r.join(" | ")} |`),
  ];
  return lines.join("\n");
}

/** 主入口：HTML → Markdown。 */
export function htmlToMarkdown(html) {
  let s = String(html || "");
  if (!s.trim()) return "";

  // 1. 抽出所有表格，换成占位符
  const tables = [];
  s = s.replace(/<table[\s\S]*?<\/table>/gi, (m) => {
    tables.push(tableToMarkdown(m));
    return `\n\n@@MDTABLE_${tables.length - 1}@@\n\n`;
  });

  // 2. 其余内容转文本
  s = s
    .replace(/<img[^>]*src=["']([^"']+)["'][^>]*>/gi, "\n[图片:$1]\n")
    .replace(/<h([1-6])[^>]*>/gi, "\n\n#### ")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|tr|blockquote|ul|ol)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  s = decodeEntities(s)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // 3. 表格放回原位
  s = s.replace(/@@MDTABLE_(\d+)@@/g, (_, i) => tables[Number(i)] || "");
  return s.trim();
}

/** 原始 HTML 包装成可直接在浏览器打开的完整页面。 */
export function wrapHtmlPage(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  body { font: 14px/1.7 "Microsoft YaHei", "PingFang SC", sans-serif; color: #222; max-width: 1100px; margin: 24px auto; padding: 0 16px; }
  table { border-collapse: collapse; margin: 8px 0; }
  td, th { border: 1px solid #000; padding: 5px 8px; vertical-align: top; }
  h1 { font-size: 18px; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
