/** Formatting helpers: keep every human-facing string in one place. */

export function toLocal(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function hours(n) {
  const v = Number(n || 0);
  if (!v) return "0";
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function truncate(text, max = 34) {
  const s = String(text ?? "");
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

function cell(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

/**
 * @param {string[]} headers
 * @param {Array<Array<string|number>>} rows
 */
export function markdownTable(headers, rows) {
  const head = `| ${headers.map(cell).join(" | ")} |`;
  const sep = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map((r) => `| ${r.map(cell).join(" | ")} |`);
  return [head, sep, ...body].join("\n");
}

export function taskTable(tasks, { hintFor, showExecution = true } = {}) {
  const headers = ["#", "编号", "任务", "状态", "截止日", "时间提示", "剩余(h)"];
  if (showExecution) headers.push("执行");
  headers.push("优先级");

  const rows = tasks.map((t, i) => {
    const row = [
      i + 1,
      t.id,
      truncate(t.name, 30),
      t.statusLabel,
      t.deadline || "—",
      hintFor ? hintFor(t) : "",
      hours(t.left),
    ];
    if (showExecution) row.push(t.executionName || "");
    row.push(t.priLabel);
    return row;
  });
  return markdownTable(headers, rows);
}

export function keyValueTable(pairs) {
  return markdownTable(["字段", "值"], pairs.map(([k, v]) => [k, v === undefined || v === null || v === "" ? "—" : v]));
}
