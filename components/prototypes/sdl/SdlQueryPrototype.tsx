'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import PrototypeStage, { type StageMode, type StageNote } from '../PrototypeStage';
import { DAILY_QUOTA_TB, DEFAULT_SQL, RANGES, TABLES, USED_AT_START_TB, type RangeKey } from './data';
import {
  estimateTb,
  formatSize,
  parse,
  rangeDays,
  rowsFound,
  runSeconds,
  sampleRows,
  toggleColumn,
  tokenize,
  type ParsedQuery,
} from './query';
import p from '../product.module.css';
import s from './sdl.module.css';

type Mode = 'shipped' | 'before';
type Level = 'ok' | 'heavy' | 'over' | 'exhausted';

type Run =
  | { status: 'idle' }
  | { status: 'running'; scanned: number; target: number; startUsed: number }
  | { status: 'done'; tb: number; seconds: number; found: number; query: ParsedQuery }
  | { status: 'stopped'; tb: number }
  | { status: 'error'; message: string }
  | { status: 'blocked' };

const MODES: StageMode<Mode>[] = [
  { key: 'shipped', label: 'What shipped' },
  { key: 'before', label: 'Without the estimate', hint: 'The same tool with no estimate: you find out what a search cost after it has spent it.' },
];

const NOTES: StageNote[] = [
  {
    n: 1,
    title: 'Cost before you run it',
    body: 'Shown before the search runs, where the old screen reported cost after it was spent.',
    tryIt: 'set the range to Last 7 days.',
  },
  {
    n: 2,
    title: 'No modal to click through',
    body: 'Execute stays off until the search fits, so nobody burns the team’s quota by accident.',
    tryIt: 'keep 7 days and pick two columns in zscaler_web.',
  },
  {
    n: 3,
    title: 'The quota is always in view',
    body: 'Every estimate is measured against it, so the number is never a surprise.',
    tryIt: 'switch to Without the estimate and run a 7-day search.',
  },
];

const RUN_MS = 1400;
const EMPTY = 0.0005;

function levelFor(est: number, remaining: number): Level {
  if (remaining <= EMPTY) return 'exhausted';
  if (est > remaining) return 'over';
  return est / remaining > 0.25 ? 'heavy' : 'ok';
}

function pct(part: number, whole: number) {
  const share = (part / whole) * 100;
  return share < 1 ? '<1%' : `${Math.round(share)}%`;
}

export default function SdlQueryPrototype() {
  const [mode, setMode] = useState<Mode>('shipped');
  const [sql, setSql] = useState(DEFAULT_SQL);
  const [range, setRange] = useState<RangeKey>('24h');
  const [used, setUsed] = useState(USED_AT_START_TB);
  const [run, setRun] = useState<Run>({ status: 'idle' });
  const [openTable, setOpenTable] = useState<string | null>(null);
  const [steps, setSteps] = useState({ warned: false, narrowed: false, stopped: false });

  const frame = useRef<number | null>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current);
  }, []);

  const preview = mode === 'shipped';
  const running = run.status === 'running';
  const parsed = useMemo(() => parse(sql), [sql]);
  const tokens = useMemo(() => tokenize(sql), [sql]);
  const lineCount = sql.split('\n').length;

  // While a search runs the quota drains; the estimate stays measured against the start.
  const remaining = Math.max(0, DAILY_QUOTA_TB - (running ? run.startUsed : used));
  const liveRemaining = Math.max(0, DAILY_QUOTA_TB - used);
  const est = parsed.ok ? estimateTb(parsed.query, range) : null;
  const level = est === null ? null : levelFor(est, remaining);

  function track(nextSql: string, nextRange: RangeKey, nextMode: Mode = mode) {
    if (nextMode !== 'shipped') return;
    const next = parse(nextSql);
    if (!next.ok) return;
    const l = levelFor(estimateTb(next.query, nextRange), liveRemaining);
    setSteps((st) => ({
      ...st,
      warned: st.warned || (l === 'over' && rangeDays(nextRange) >= 7),
      narrowed: st.narrowed || (next.query.select.length >= 2 && rangeDays(nextRange) >= 7 && (l === 'ok' || l === 'heavy')),
    }));
  }

  function changeSql(next: string) {
    setSql(next);
    track(next, range);
  }

  function changeRange(next: RangeKey) {
    setRange(next);
    track(sql, next);
  }

  function changeMode(next: Mode) {
    setMode(next);
    track(sql, range, next);
  }

  function reset() {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = null;
    setMode('shipped');
    setSql(DEFAULT_SQL);
    setRange('24h');
    setUsed(USED_AT_START_TB);
    setRun({ status: 'idle' });
    setOpenTable(null);
    setSteps({ warned: false, narrowed: false, stopped: false });
  }

  function execute() {
    if (running) return;
    if (!parsed.ok) {
      setRun({ status: 'error', message: parsed.message });
      return;
    }
    if (liveRemaining <= EMPTY) {
      setRun({ status: 'blocked' });
      return;
    }
    const query = parsed.query;
    const target = estimateTb(query, range);
    if (preview && target > liveRemaining) return;

    const startUsed = used;
    const cap = liveRemaining;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / RUN_MS);
      const scanned = target * progress;
      if (scanned >= cap) {
        frame.current = null;
        setUsed(DAILY_QUOTA_TB);
        setRun({ status: 'stopped', tb: cap });
        setSteps((st) => ({ ...st, stopped: true }));
        return;
      }
      setUsed(startUsed + scanned);
      if (progress >= 1) {
        frame.current = null;
        setRun({ status: 'done', tb: target, seconds: runSeconds(target), found: rowsFound(query, target), query });
        return;
      }
      setRun({ status: 'running', scanned, target, startUsed });
      frame.current = requestAnimationFrame(tick);
    };

    setRun({ status: 'running', scanned: 0, target, startUsed });
    frame.current = requestAnimationFrame(tick);
  }

  function onEditorKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      execute();
    }
  }

  function syncScroll(el: HTMLTextAreaElement) {
    if (preRef.current) {
      preRef.current.scrollTop = el.scrollTop;
      preRef.current.scrollLeft = el.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
  }

  // The widest time range that still fits what is left today.
  const fittingRange =
    parsed.ok && level === 'over'
      ? [...RANGES].reverse().find((r) => estimateTb(parsed.query, r.key) <= remaining)
      : undefined;

  const blockedByEstimate = preview && (level === 'over' || level === 'exhausted');
  const panelTable = TABLES.find((t) => t.name === openTable) ?? null;
  const selectedHere =
    parsed.ok && panelTable && parsed.query.table.name === panelTable.name ? parsed.query.select : [];
  const showPending = preview && !running && est !== null && (level === 'ok' || level === 'heavy');

  return (
    <PrototypeStage
      lead={<><b>About a minute.</b> Start with note 1.</>}
      modes={MODES}
      mode={mode}
      onMode={changeMode}
      onReset={reset}
      notes={NOTES.map((note, i) => ({ ...note, done: [steps.warned, steps.narrowed, steps.stopped][i] }))}
    >
      <div className={p.app}>
        <header className={s.head}>
          <div>
            <h3 className={s.title}>Security Data Lake</h3>
            <p className={s.desc}>Long-term storage for your security logs. Query it with standard SQL.</p>
          </div>
          <QuotaRing remaining={liveRemaining} pending={showPending ? est! : 0} level={level} />
        </header>

        <div className={`${s.card} ${openTable ? s.withPanel : ''}`}>
          <nav className={s.schema} aria-label="Tables">
            <div className={s.schemaHead}>Tables</div>
            {TABLES.map((t) => (
              <button
                key={t.name}
                type="button"
                className={`${s.tableBtn} ${openTable === t.name ? s.tableOn : ''}`}
                aria-pressed={openTable === t.name}
                onClick={() => setOpenTable(openTable === t.name ? null : t.name)}
              >
                <TableIcon />
                <span className={s.tableText}>
                  <span className={s.tableName}>{t.name}</span>
                  <span className={s.tableSize}>{formatSize(t.tbPerDay)} a day</span>
                </span>
              </button>
            ))}
          </nav>

          <div className={s.main}>
            <div className={s.controls}>
              <label className={s.rangeLabel}>
                <span className={p.srOnly}>Time range</span>
                <select
                  className={s.select}
                  value={range}
                  onChange={(e) => changeRange(e.target.value as RangeKey)}
                >
                  {RANGES.map((r) => (
                    <option key={r.key} value={r.key}>{r.label}</option>
                  ))}
                </select>
              </label>
              <span className={s.caption}>Activity at (UTC) · filters on rc_ingested_at</span>
            </div>

            <div className={s.editor}>
              <div className={s.gutter} ref={gutterRef} aria-hidden="true">
                {Array.from({ length: lineCount }, (_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <div className={s.code}>
                <pre ref={preRef} className={s.highlight} aria-hidden="true">
                  {tokens.map((t, i) => (
                    <span key={i} className={s[`tk_${t.kind}`]}>{t.text}</span>
                  ))}
                  {'\n'}
                </pre>
                <textarea
                  className={s.textarea}
                  value={sql}
                  onChange={(e) => changeSql(e.target.value)}
                  onScroll={(e) => syncScroll(e.currentTarget)}
                  onKeyDown={onEditorKey}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  wrap="off"
                  aria-label="SQL query. Press Control or Command plus Enter to run."
                />
              </div>
            </div>

            <div className={s.footer}>
              <div className={s.actions}>
                <button
                  type="button"
                  className={s.exec}
                  data-note="2"
                  onClick={execute}
                  disabled={running || blockedByEstimate}
                >
                  {running ? 'Running…' : 'Execute'}
                </button>
                <button type="button" className={s.save} disabled>Save</button>
              </div>

              <div className={s.estimateWrap} aria-live="polite">
                {preview ? (
                  <Estimate
                    parsedMessage={parsed.ok ? null : parsed.message}
                    est={est}
                    level={level}
                    remaining={remaining}
                    breakdown={parsed.ok ? `${parsed.query.table.name}: ${formatSize(parsed.query.table.tbPerDay)}/day × ${RANGES.find((r) => r.key === range)!.label.replace('Last ', '').replace(/^hour$/, '1 hour')} × ${parsed.query.readColumns} of ${parsed.query.table.totalColumns} columns` : null}
                    fix={fittingRange ? { label: `Use ${fittingRange.label.toLowerCase()}`, onClick: () => changeRange(fittingRange.key) } : null}
                  />
                ) : run.status === 'done' ? (
                  <span className={s.afterFact}>
                    Found {run.found.toLocaleString('en-US')} rows ({formatSize(run.tb)}) over {run.seconds} seconds.
                  </span>
                ) : null}
              </div>
            </div>

            <Results run={run} preview={preview} />
          </div>

          {panelTable && (
            <aside className={s.panel} aria-label={`${panelTable.name} details`}>
              <div className={s.panelHead}>
                <TableIcon />
                <span className={s.panelTitle}>{panelTable.name}</span>
                <button type="button" className={s.close} aria-label="Close table details" onClick={() => setOpenTable(null)}>
                  ×
                </button>
              </div>
              <button
                type="button"
                className={s.queryBtn}
                onClick={() => changeSql(`SELECT *\nFROM ${panelTable.name}\nLIMIT 100`)}
              >
                ▸ Query this table
              </button>
              <dl className={s.about}>
                <dt>Integration</dt>
                <dd>{panelTable.integration}</dd>
                <dt>Ingest</dt>
                <dd>{formatSize(panelTable.tbPerDay)} a day</dd>
                <dt>Columns</dt>
                <dd>{panelTable.totalColumns}</dd>
              </dl>
              <div className={s.colHead}>Columns <span>click to add to SELECT</span></div>
              <div className={s.cols}>
                {panelTable.columns.map((c) => {
                  const on = selectedHere.includes(c.name);
                  return (
                    <button
                      key={c.name}
                      type="button"
                      className={`${s.col} ${on ? s.colOn : ''}`}
                      aria-pressed={on}
                      onClick={() => changeSql(toggleColumn(sql, panelTable.name, c.name))}
                    >
                      <span className={s.colType} aria-hidden="true">{c.type === 'time' ? '◷' : c.type === 'number' ? '#' : 'T'}</span>
                      {c.name}
                    </button>
                  );
                })}
              </div>
              <p className={s.colNote}>
                {panelTable.columns.length} of {panelTable.totalColumns} columns shown in this sample.
              </p>
            </aside>
          )}
        </div>
      </div>
    </PrototypeStage>
  );
}

function Estimate({
  parsedMessage,
  est,
  level,
  remaining,
  breakdown,
  fix,
}: {
  parsedMessage: string | null;
  est: number | null;
  level: Level | null;
  remaining: number;
  breakdown: string | null;
  fix: { label: string; onClick: () => void } | null;
}) {
  if (parsedMessage) return <span className={s.estMuted} data-note="1">{parsedMessage}</span>;
  if (est === null || level === null) return null;

  if (level === 'exhausted') {
    return <span className={`${s.est} ${s.estOver}`} data-note="1">Today’s quota is used up. Searches resume at 00:00 UTC.</span>;
  }

  return (
    <div className={s.estBlock}>
      {level === 'over' ? (
        <span className={`${s.est} ${s.estOver}`} data-note="1">
          <b>Needs ~{formatSize(est)}.</b> Only {formatSize(remaining)} left today.
          {fix ? (
            <button type="button" className={s.fix} onClick={fix.onClick}>{fix.label}</button>
          ) : (
            <span> Select fewer columns.</span>
          )}
        </span>
      ) : (
        <span className={`${s.est} ${level === 'heavy' ? s.estHeavy : ''}`} data-note="1">
          Will scan <b>~{formatSize(est)}</b> · {pct(est, remaining)} of what’s left today
        </span>
      )}
      {breakdown && <span className={s.breakdown}>{breakdown}</span>}
    </div>
  );
}

function Results({ run, preview }: { run: Run; preview: boolean }) {
  if (run.status === 'idle') {
    return <div className={s.empty}>Results show up here. Press Execute or ⌘/Ctrl + Enter.</div>;
  }

  if (run.status === 'running') {
    return (
      <div className={s.progress}>
        <div className={s.bar}>
          <div className={s.barFill} style={{ width: `${(run.scanned / run.target) * 100}%` }} />
        </div>
        <span>
          {preview
            ? `Scanning ${formatSize(run.scanned)} of ${formatSize(run.target)}…`
            : `Scanning… ${formatSize(run.scanned)} so far`}
        </span>
      </div>
    );
  }

  if (run.status === 'stopped') {
    return (
      <div className={s.alert} role="alert">
        <b>Search stopped.</b> Today’s search quota ran out after {formatSize(run.tb)}, before any results came back.
        Every search is now blocked until 00:00 UTC, including the ones the rest of your team needed.
      </div>
    );
  }

  if (run.status === 'blocked') {
    return (
      <div className={s.alert} role="alert">
        <b>Today’s search quota is used up.</b> Searches resume at 00:00 UTC. (Reset above starts the day over.)
      </div>
    );
  }

  if (run.status === 'error') {
    return <div className={s.error} role="alert">{run.message}</div>;
  }

  const q = run.query;
  if (q.isCount) {
    return (
      <div className={s.results}>
        <table className={s.table}>
          <thead><tr><th>#</th><th>count</th></tr></thead>
          <tbody><tr><td>1</td><td>{run.found.toLocaleString('en-US')}</td></tr></tbody>
        </table>
      </div>
    );
  }

  const shown = Math.min(8, q.limit ?? 8);
  const { columns, rows } = sampleRows(q, shown);
  const returned = q.limit !== null ? Math.min(q.limit, run.found) : run.found;
  const hidden = q.select.length ? 0 : q.table.totalColumns - columns.length;

  return (
    <div className={s.results}>
      <div className={s.resMeta}>
        {returned.toLocaleString('en-US')} rows{q.limit !== null && returned < run.found ? ` (LIMIT ${q.limit})` : ''} · showing {rows.length}
        {hidden > 0 && ` · ${hidden} more columns not shown`}
      </div>
      <div className={s.tableScroll}>
        <table className={s.table}>
          <thead>
            <tr>
              <th>#</th>
              {columns.map((c) => <th key={c}>{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                {r.map((cell, j) => <td key={j}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QuotaRing({ remaining, pending, level }: { remaining: number; pending: number; level: Level | null }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const left = (Math.max(0, remaining) / DAILY_QUOTA_TB) * c;
  const pend = (Math.min(pending, remaining) / DAILY_QUOTA_TB) * c;
  const empty = remaining <= EMPTY;

  return (
    <div className={s.quota}>
      <svg width="64" height="64" viewBox="0 0 64 64" className={s.ring} aria-hidden="true" data-note="3">
        <circle cx="32" cy="32" r={r} className={s.ringTrack} />
        <circle
          cx="32"
          cy="32"
          r={r}
          className={s.ringLeft}
          strokeDasharray={`${left} ${c}`}
        />
        {pend > 0 && (
          <circle
            cx="32"
            cy="32"
            r={r}
            className={`${s.ringPending} ${level === 'heavy' ? s.ringHeavy : ''}`}
            strokeDasharray={`${pend} ${c}`}
            strokeDashoffset={-(left - pend)}
          />
        )}
        <text x="32" y="36" textAnchor="middle" className={`${s.ringText} ${empty ? s.ringEmpty : ''}`}>
          {empty ? '0 TB' : `${remaining.toFixed(1)} TB`}
        </text>
      </svg>
      <div>
        <div className={s.quotaTitle}>Daily search quota</div>
        <div className={s.quotaSub}>
          {formatSize(remaining)} of {DAILY_QUOTA_TB} TB left · resets 00:00 UTC
        </div>
      </div>
    </div>
  );
}

function TableIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className={s.tableIcon}>
      <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" fill="none" stroke="currentColor" />
      <path d="M1.5 6h13M6 6v7.5" stroke="currentColor" />
    </svg>
  );
}
