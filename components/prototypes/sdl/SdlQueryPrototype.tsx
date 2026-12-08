'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import PrototypeStage, { type StageNote } from '../PrototypeStage';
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

type Level = 'ok' | 'heavy' | 'over' | 'exhausted';

type Run =
  | { status: 'idle' }
  | { status: 'running'; scanned: number; target: number; startUsed: number }
  | { status: 'done'; tb: number; seconds: number; found: number; query: ParsedQuery }
  | { status: 'error'; message: string }
  | { status: 'blocked' };

// One note, one action: widen the range and watch the estimate stop the search before it spends anything.
const NOTE: StageNote = {
  n: 1,
  title: 'Cost before you run it',
  body: 'The estimate updates as you edit, and Execute stays off until the search fits today’s quota. The old screen told you the cost after it was spent.',
  tryIt: 'change the range to Last 7 days.',
};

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
  const [sql, setSql] = useState(DEFAULT_SQL);
  const [range, setRange] = useState<RangeKey>('24h');
  const [used, setUsed] = useState(USED_AT_START_TB);
  const [run, setRun] = useState<Run>({ status: 'idle' });
  const [openTable, setOpenTable] = useState<string | null>(null);
  const [warned, setWarned] = useState(false);

  const frame = useRef<number | null>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current);
  }, []);

  const running = run.status === 'running';
  const parsed = useMemo(() => parse(sql), [sql]);
  const tokens = useMemo(() => tokenize(sql), [sql]);
  const lineCount = sql.split('\n').length;

  // While a search runs the quota drains; the estimate stays measured against the start.
  const remaining = Math.max(0, DAILY_QUOTA_TB - (running ? run.startUsed : used));
  const liveRemaining = Math.max(0, DAILY_QUOTA_TB - used);
  const est = parsed.ok ? estimateTb(parsed.query, range) : null;
  const level = est === null ? null : levelFor(est, remaining);

  // Done once the visitor has seen the estimate stop a too-big search.
  function track(nextSql: string, nextRange: RangeKey) {
    const next = parse(nextSql);
    if (!next.ok) return;
    if (levelFor(estimateTb(next.query, nextRange), liveRemaining) === 'over' && rangeDays(nextRange) >= 7) setWarned(true);
  }

  function changeSql(next: string) {
    setSql(next);
    track(next, range);
  }

  function changeRange(next: RangeKey) {
    setRange(next);
    track(sql, next);
  }

  function reset() {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = null;
    setSql(DEFAULT_SQL);
    setRange('24h');
    setUsed(USED_AT_START_TB);
    setRun({ status: 'idle' });
    setOpenTable(null);
    setWarned(false);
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
    // Execute is off when the search won't fit; this guards the keyboard shortcut too.
    if (target > liveRemaining) return;

    const startUsed = used;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / RUN_MS);
      const scanned = target * progress;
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

  const blockedByEstimate = (level === 'over' || level === 'exhausted');
  const panelTable = TABLES.find((t) => t.name === openTable) ?? null;
  const selectedHere =
    parsed.ok && panelTable && parsed.query.table.name === panelTable.name ? parsed.query.select : [];
  const showPending = !running && est !== null && (level === 'ok' || level === 'heavy');

  return (
    <PrototypeStage
      lead={<><b>About 15 seconds.</b> Follow the pin.</>}
      onReset={reset}
      notes={[{ ...NOTE, done: warned }]}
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
              <label className={p.pinHost}>
                {/* The pin sits just left of the range: it's the one thing to change. */}
                <span className={p.pinLeft} data-note="1" aria-hidden="true" />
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
                  onClick={execute}
                  disabled={running || blockedByEstimate}
                >
                  {running ? 'Running…' : 'Execute'}
                </button>
                <button type="button" className={s.save} disabled>Save</button>
              </div>

              <div className={s.estimateWrap} aria-live="polite">
                <Estimate
                    parsedMessage={parsed.ok ? null : parsed.message}
                    est={est}
                    level={level}
                    remaining={remaining}
                    breakdown={parsed.ok ? `${parsed.query.table.name}: ${formatSize(parsed.query.table.tbPerDay)}/day × ${RANGES.find((r) => r.key === range)!.label.replace('Last ', '').replace(/^hour$/, '1 hour')} × ${parsed.query.readColumns} of ${parsed.query.table.totalColumns} columns` : null}
                    fix={fittingRange ? { label: `Use ${fittingRange.label.toLowerCase()}`, onClick: () => changeRange(fittingRange.key) } : null}
                  />
              </div>
            </div>

            <Results run={run} />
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
  if (parsedMessage) return <span className={s.estMuted}>{parsedMessage}</span>;
  if (est === null || level === null) return null;

  if (level === 'exhausted') {
    return <span className={`${s.est} ${s.estOver}`}>Today’s quota is used up. Searches resume at 00:00 UTC.</span>;
  }

  return (
    <div className={s.estBlock}>
      {level === 'over' ? (
        <span className={`${s.est} ${s.estOver}`}>
          <b>Needs ~{formatSize(est)}.</b> Only {formatSize(remaining)} left today.
          {fix ? (
            <button type="button" className={s.fix} onClick={fix.onClick}>{fix.label}</button>
          ) : (
            <span> Select fewer columns.</span>
          )}
        </span>
      ) : (
        <span className={`${s.est} ${level === 'heavy' ? s.estHeavy : ''}`}>
          Will scan <b>~{formatSize(est)}</b> · {pct(est, remaining)} of what’s left today
        </span>
      )}
      {breakdown && <span className={s.breakdown}>{breakdown}</span>}
    </div>
  );
}

function Results({ run }: { run: Run }) {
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
          Scanning {formatSize(run.scanned)} of {formatSize(run.target)}…
        </span>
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
      <svg width="64" height="64" viewBox="0 0 64 64" className={s.ring} aria-hidden="true">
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
