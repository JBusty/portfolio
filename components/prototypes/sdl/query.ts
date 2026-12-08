import { RANGES, TABLES, type RangeKey, type SdlTable } from './data';

export interface ParsedQuery {
  table: SdlTable;
  /** Column names in SELECT; empty means SELECT *. */
  select: string[];
  isCount: boolean;
  /** Columns the engine has to read: SELECT plus anything named in WHERE. */
  readColumns: number;
  /** col = 'value' pairs from WHERE, so the sample rows honour them. */
  equals: Record<string, string>;
  limit: number | null;
}

export type ParseResult = { ok: true; query: ParsedQuery } | { ok: false; message: string; empty?: boolean };

const stripComments = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--.*$/gm, ' ');

export function parse(sql: string): ParseResult {
  const s = stripComments(sql).trim();
  if (!s) return { ok: false, empty: true, message: 'Write a query to see what it will cost.' };

  const m = /^select\s+([\s\S]+?)\s+from\s+([a-z_][\w]*)([\s\S]*)$/i.exec(s);
  if (!m) return { ok: false, empty: true, message: 'Name a table with SELECT … FROM … to see an estimate.' };

  const table = TABLES.find((t) => t.name === m[2].toLowerCase());
  if (!table) return { ok: false, message: `Table "${m[2]}" doesn't exist in this data lake.` };

  const known = new Set(table.columns.map((c) => c.name));
  const rawSelect = m[1].trim();
  let select: string[] = [];
  let isCount = false;

  if (rawSelect !== '*') {
    for (const item of rawSelect.split(',').map((x) => x.trim()).filter(Boolean)) {
      if (/^count\s*\(/i.test(item)) { isCount = true; continue; }
      const name = item.replace(/\s+as\s+\w+$/i, '').trim().toLowerCase();
      if (!known.has(name)) {
        return { ok: false, message: `Column "${name}" isn't in ${table.name}. Open the table on the left to see its columns.` };
      }
      if (!select.includes(name)) select.push(name);
    }
  }

  const rest = m[3];
  const where = /\bwhere\b([\s\S]*?)(?:\border\s+by\b|\bgroup\s+by\b|\blimit\b|$)/i.exec(rest)?.[1] ?? '';
  const equals: Record<string, string> = {};
  for (const eq of where.matchAll(/\b([a-z_]\w*)\s*=\s*'([^']*)'/gi)) {
    if (known.has(eq[1].toLowerCase())) equals[eq[1].toLowerCase()] = eq[2];
  }
  const whereCols = [...known].filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(where));

  const read = rawSelect === '*' ? table.totalColumns : new Set([...select, ...whereCols]).size || 1;
  const limitMatch = /\blimit\s+(\d+)/i.exec(rest);

  return {
    ok: true,
    query: {
      table,
      select,
      isCount,
      readColumns: Math.min(read, table.totalColumns),
      equals,
      limit: limitMatch ? Number(limitMatch[1]) : null,
    },
  };
}

export const rangeDays = (key: RangeKey) => RANGES.find((r) => r.key === key)!.days;

/** Terabytes the query will scan. Columnar storage: cost follows time range and columns read. */
export function estimateTb(q: ParsedQuery, range: RangeKey) {
  return q.table.tbPerDay * rangeDays(range) * (q.readColumns / q.table.totalColumns);
}

export function formatSize(tb: number) {
  if (tb <= 0) return '0 TB';
  if (tb >= 1) return `${tb >= 10 ? Math.round(tb) : tb.toFixed(1)} TB`;
  const gb = tb * 1000;
  if (gb >= 1) return `${gb >= 100 ? Math.round(gb) : gb.toFixed(gb >= 10 ? 0 : 1)} GB`;
  return `${Math.max(1, Math.round(gb * 1000))} MB`;
}

export const runSeconds = (tb: number) => Math.max(2, Math.round(tb * 28 + 3));

export function rowsFound(q: ParsedQuery, tb: number) {
  const selectivity = Object.keys(q.equals).length ? 0.06 : 1;
  return Math.max(1, Math.round(tb * (q.table.totalColumns / q.readColumns) * q.table.rowsPerTb * selectivity / 1000));
}

function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const END = Date.UTC(2026, 11, 5, 18, 15, 0);

export function sampleRows(q: ParsedQuery, count: number) {
  const cols = q.select.length ? q.table.columns.filter((c) => q.select.includes(c.name)) : q.table.columns;
  const rand = seeded(q.table.name.length * 7919 + Object.keys(q.equals).length);
  const rows: { cols: string[]; cells: string[] }[] = [];
  let t = END;
  for (let i = 0; i < count; i++) {
    t -= Math.round(rand() * 40_000);
    rows.push({
      cols: cols.map((c) => c.name),
      cells: cols.map((c) => {
        if (q.equals[c.name] !== undefined) return q.equals[c.name];
        if (c.type === 'time') return new Date(t).toISOString().replace('T', ' ').replace('Z', '');
        const v = c.values[Math.floor(rand() * c.values.length)];
        return typeof v === 'number' ? v.toLocaleString('en-US') : v;
      }),
    });
  }
  return { columns: cols.map((c) => c.name), rows: rows.map((r) => r.cells) };
}

/** Toggle a column in the SELECT list; falls back to a fresh query on that table. */
export function toggleColumn(sql: string, table: string, col: string) {
  const m = /select\s+([\s\S]+?)\s+from\s+([a-z_]\w*)/i.exec(sql);
  if (!m || m[2].toLowerCase() !== table) return `SELECT ${col}\nFROM ${table}\nLIMIT 100`;
  const current = m[1].trim() === '*' ? [] : m[1].split(',').map((x) => x.trim()).filter(Boolean);
  const next = current.some((c) => c.toLowerCase() === col)
    ? current.filter((c) => c.toLowerCase() !== col)
    : [...current, col];
  return sql.replace(m[1], next.length ? next.join(', ') : '*');
}

const KEYWORDS = /^(select|from|where|and|or|not|limit|order|by|group|as|desc|asc|count|in|like|is|null)$/i;
const TABLE_NAMES = new Set(TABLES.map((t) => t.name));

export type Token = { text: string; kind: 'kw' | 'str' | 'num' | 'table' | 'comment' | 'plain' };

export function tokenize(sql: string): Token[] {
  const out: Token[] = [];
  const re = /(\/\*[\s\S]*?(?:\*\/|$)|--[^\n]*)|('(?:[^']|'')*'?)|(\d+(?:\.\d+)?)|([a-z_]\w*)|(\s+|[^\sa-z_\d'/-]+|[/-])/gi;
  for (const m of sql.matchAll(re)) {
    const [text, comment, str, num, word] = m;
    if (comment) out.push({ text, kind: 'comment' });
    else if (str) out.push({ text, kind: 'str' });
    else if (num) out.push({ text, kind: 'num' });
    else if (word && KEYWORDS.test(word)) out.push({ text, kind: 'kw' });
    else if (word && TABLE_NAMES.has(word.toLowerCase())) out.push({ text, kind: 'table' });
    else out.push({ text, kind: 'plain' });
  }
  return out;
}
