'use client';

import { useEffect, useRef, useState } from 'react';
import PrototypeStage, { type StageMode, type StageNote } from '../PrototypeStage';
import p from '../product.module.css';
import s from './status.module.css';

type Mode = 'shipped' | 'toast';

const MODES: StageMode<Mode>[] = [
  { key: 'shipped', label: 'What shipped' },
  { key: 'toast', label: 'Just a toast', hint: 'A toast says something is wrong, then it’s gone after five seconds. Try to find which integration it meant.' },
];

const NOTES: StageNote[] = [
  {
    n: 1,
    title: 'Active, but failing',
    body: 'A sub-status for integrations that are on but not working, with a tooltip that says what it means for ingest.',
    tryIt: 'open the integration with 2 issues.',
  },
  {
    n: 2,
    title: 'The actual failing checks',
    body: 'Failures sort to the top with how long they’ve been failing, and a banner points here.',
    tryIt: 'open the Status Checks tab.',
  },
  {
    n: 3,
    title: 'Always a next step',
    body: 'Each failure says what to do in plain language, then lets you check it again.',
    tryIt: 'fix both failed checks.',
  },
];

interface Check {
  id: string;
  name: string;
  since: string;
  help?: string;
}

interface Integration {
  id: string;
  name: string;
  delivery: string;
  volume: string;
  failing?: Check[];
}

const PASSING: Check[] = [{ id: 'ingest', name: 'Red Canary is ingesting alerts', since: '2 days' }];

// Sample data. Vendor names are the kind of thing customers connect, not a real account.
const INTEGRATIONS: Integration[] = [
  { id: 'tm', name: 'Trend Micro Vision One', delivery: 'API', volume: '1.2 GB' },
  { id: 'cb', name: 'VMware Carbon Black EDR', delivery: 'Syslog', volume: '840 MB' },
  {
    id: 'fg',
    name: 'Fortinet FortiGate (NGFW)',
    delivery: 'Syslog',
    volume: '0 MB',
    failing: [
      {
        id: 'telemetry',
        name: 'Endpoint telemetry has been recently collected',
        since: '2 days',
        help: 'Nothing has arrived for 2 days, which usually means the log forwarder stopped. Restart forwarding on your FortiAnalyzer, then check again.',
      },
      {
        id: 'cert',
        name: 'Collector certificate is valid',
        since: '2 days',
        help: 'The collector’s TLS certificate expired on Dec 5. Upload the renewed certificate in step 2 of the integration settings, then check again.',
      },
    ],
  },
  { id: 'xh', name: 'ExtraHop Reveal 360', delivery: 'Email', volume: '65 MB' },
  { id: 'md', name: 'Microsoft Defender for Identity', delivery: 'API', volume: '12 MB' },
  { id: 'sw', name: 'SonicWall Capture Client', delivery: 'Syslog', volume: '310 MB' },
];

const TOAST_MS = 5000;

export default function StatusChecksPrototype() {
  const [mode, setMode] = useState<Mode>('shipped');
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<'changelog' | 'checks'>('changelog');
  const [fixed, setFixed] = useState<string[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [toast, setToast] = useState(false);
  const [done, setDone] = useState({ opened: false, tab: false });
  const timers = useRef<number[]>([]);

  const shipped = mode === 'shipped';
  const failing = (i: Integration) => (i.failing ?? []).filter((c) => !fixed.includes(c.id));
  const current = INTEGRATIONS.find((i) => i.id === open) ?? null;

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  function later(fn: () => void, ms: number) {
    timers.current.push(window.setTimeout(fn, ms));
  }

  function changeMode(next: Mode) {
    setMode(next);
    setOpen(null);
    setTab('changelog');
    if (next === 'toast') {
      setToast(true);
      later(() => setToast(false), TOAST_MS);
    } else {
      setToast(false);
    }
  }

  function reset() {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
    setMode('shipped');
    setOpen(null);
    setTab('changelog');
    setFixed([]);
    setRunning(null);
    setExpanded(null);
    setToast(false);
    setDone({ opened: false, tab: false });
  }

  function openIntegration(id: string) {
    setOpen(id);
    setTab('changelog');
    setExpanded(null);
    if (shipped && id === 'fg') setDone((d) => ({ ...d, opened: true }));
  }

  function showChecks() {
    setTab('checks');
    if (shipped && open === 'fg') setDone((d) => ({ ...d, tab: true }));
    const first = current && failing(current)[0];
    if (first) setExpanded(first.id);
  }

  function recheck(id: string) {
    setRunning(id);
    later(() => {
      setRunning(null);
      setFixed((f) => (f.includes(id) ? f : [...f, id]));
      setExpanded((e) => (e === id ? null : e));
    }, 900);
  }

  const allFixed = fixed.length === 2;

  return (
    <PrototypeStage
      lead={<><b>About a minute.</b> Start with note 1.</>}
      modes={MODES}
      mode={mode}
      onMode={changeMode}
      onReset={reset}
      notes={NOTES.map((note, i) => ({ ...note, done: [done.opened, done.tab, allFixed][i] }))}
    >
      <div className={p.app}>
        {current ? (
          <Detail
            integration={current}
            shipped={shipped}
            failing={failing(current)}
            tab={tab}
            onTab={(t) => (t === 'checks' ? showChecks() : setTab(t))}
            onBack={() => setOpen(null)}
            expanded={expanded}
            onExpand={(id) => setExpanded(expanded === id ? null : id)}
            running={running}
            onRecheck={recheck}
          />
        ) : (
          <List shipped={shipped} failing={failing} onOpen={openIntegration} />
        )}

        {toast && (
          <div className={s.toast} role="status">
            <span className={s.toastIcon} aria-hidden="true">⚠</span>
            <span>An integration has failing status checks.</span>
            <span className={s.toastTimer} style={{ animationDuration: `${TOAST_MS}ms` }} />
          </div>
        )}
      </div>
    </PrototypeStage>
  );
}

function List({
  shipped,
  failing,
  onOpen,
}: {
  shipped: boolean;
  failing: (i: Integration) => Check[];
  onOpen: (id: string) => void;
}) {
  return (
    <>
      <h3 className={p.title}>Integrations</h3>
      <p className={p.sub}>Everything sending data to Red Canary.</p>
      <div className={`${p.card} ${s.listCard}`}>
        <table className={p.table}>
          <thead>
            <tr>
              <th>Display name</th>
              <th>Delivery</th>
              <th>Data (1 wk)</th>
              <th className={s.right}>Status</th>
            </tr>
          </thead>
          <tbody>
            {INTEGRATIONS.map((i) => {
              const issues = failing(i).length;
              return (
                <tr key={i.id}>
                  <td>
                    <button type="button" className={p.link} onClick={() => onOpen(i.id)}>
                      {i.name}
                    </button>
                  </td>
                  <td>{i.delivery}</td>
                  <td>{i.volume}</td>
                  <td className={s.right}>
                    <span className={s.statusCell}>
                      {shipped && issues > 0 && (
                        <span className={s.issueWrap} data-note="1">
                          <span className={`${p.badge} ${p.badgeAmber}`} tabIndex={0} aria-describedby={`tip-${i.id}`}>
                            ⚠ {issues} {issues === 1 ? 'issue' : 'issues'}
                          </span>
                          <span className={s.tip} id={`tip-${i.id}`} role="tooltip">
                            This integration has failing status checks, which may stop Red Canary from ingesting its data.
                          </span>
                        </span>
                      )}
                      <span className={`${p.badge} ${p.badgeGreen}`}>Active</span>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Detail({
  integration,
  shipped,
  failing,
  tab,
  onTab,
  onBack,
  expanded,
  onExpand,
  running,
  onRecheck,
}: {
  integration: Integration;
  shipped: boolean;
  failing: Check[];
  tab: 'changelog' | 'checks';
  onTab: (t: 'changelog' | 'checks') => void;
  onBack: () => void;
  expanded: string | null;
  onExpand: (id: string) => void;
  running: string | null;
  onRecheck: (id: string) => void;
}) {
  const passed = [
    ...(integration.failing ?? []).filter((c) => !failing.includes(c)).map((c) => ({ ...c, since: 'just now' })),
    ...PASSING,
  ];

  return (
    <>
      <button type="button" className={`${p.link} ${s.back}`} onClick={onBack}>← Integrations</button>

      {shipped && failing.length > 0 && (
        <div className={s.banner} role="alert">
          <span><span aria-hidden="true">⚠</span> This integration has failing status checks.</span>
          <button type="button" className={s.bannerLink} onClick={() => onTab('checks')}>See what’s failing</button>
        </div>
      )}

      <h3 className={p.title}>{integration.name}</h3>
      <div className={`${p.card} ${s.summary}`}>
        <div><span>Delivery</span>{integration.delivery}</div>
        <div><span>Collector</span><span className={p.mono}>col-use2-5027</span></div>
        <div><span>Added</span>Mar 3, 2024</div>
        <div><span>Status</span><span className={`${p.badge} ${p.badgeGreen}`}>Active</span></div>
      </div>

      <div className={s.tabs} role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'changelog'} className={`${s.tab} ${tab === 'changelog' ? s.tabOn : ''}`} onClick={() => onTab('changelog')}>
          Changelog
        </button>
        {shipped && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'checks'}
            className={`${s.tab} ${tab === 'checks' ? s.tabOn : ''}`}
            onClick={() => onTab('checks')}
            data-note="2"
          >
            Status Checks
            {failing.length > 0 && <span className={`${p.badge} ${p.badgeRed}`}>{failing.length} failed</span>}
          </button>
        )}
      </div>

      <div className={`${p.card} ${s.panel}`}>
        {tab === 'changelog' || !shipped ? (
          <ul className={s.changelog}>
            <li><b>Dec 2</b> Forwarding host updated by a.chen</li>
            <li><b>Nov 18</b> Alert severity mapping changed</li>
            <li><b>Mar 3</b> Integration created</li>
          </ul>
        ) : (
          <>
            {failing.length === 0 && <p className={s.allGood}>✓ All checks are passing.</p>}
            <table className={`${p.table} ${s.checks}`}>
              <thead>
                <tr><th>Check</th><th className={s.right}>Status</th></tr>
              </thead>
              <tbody>
                {failing.map((c) => (
                  <tr key={c.id} className={s.failRow}>
                    <td>
                      <button type="button" className={p.link} aria-expanded={expanded === c.id} onClick={() => onExpand(c.id)}>
                        {c.name}
                      </button>
                      {expanded === c.id && (
                        <div className={s.help} data-note="3">
                          <p>{c.help}</p>
                          <button type="button" className={p.btnPrimary} disabled={running === c.id} onClick={() => onRecheck(c.id)}>
                            {running === c.id ? 'Checking…' : 'Check again'}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className={s.right}>
                      <span className={`${p.badge} ${p.badgeRed}`}>Failed</span>
                      <div className={s.since}>{c.since}</div>
                    </td>
                  </tr>
                ))}
                {passed.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td className={s.right}>
                      <span className={`${p.badge} ${p.badgeGreen}`}>Passed</span>
                      <div className={s.since}>{c.since}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </>
  );
}
