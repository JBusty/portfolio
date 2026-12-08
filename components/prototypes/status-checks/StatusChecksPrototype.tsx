'use client';

import { useEffect, useRef, useState } from 'react';
import PrototypeStage, { type StageNote } from '../PrototypeStage';
import p from '../product.module.css';
import s from './status.module.css';

// One note, one action: the pin sits on what to click next and moves with the visitor.
const NOTE: StageNote = {
  n: 1,
  title: 'Active, but failing',
  body: 'An integration that’s on but not working gets its own badge. Open it and it says what failed and what to do.',
  tryIt: 'Click Fortinet FortiGate, then Check again.',
};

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
    ],
  },
  { id: 'xh', name: 'ExtraHop Reveal 360', delivery: 'Email', volume: '65 MB' },
  { id: 'md', name: 'Microsoft Defender for Identity', delivery: 'API', volume: '12 MB' },
  { id: 'sw', name: 'SonicWall Capture Client', delivery: 'Syslog', volume: '310 MB' },
];

export default function StatusChecksPrototype() {
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<'changelog' | 'checks'>('changelog');
  const [fixed, setFixed] = useState<string[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  const failing = (i: Integration) => (i.failing ?? []).filter((c) => !fixed.includes(c.id));
  const current = INTEGRATIONS.find((i) => i.id === open) ?? null;

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  function later(fn: () => void, ms: number) {
    timers.current.push(window.setTimeout(fn, ms));
  }

  function reset() {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
    setOpen(null);
    setTab('changelog');
    setFixed([]);
    setRunning(null);
    setExpanded(null);
  }

  // A failing integration opens straight onto its failing check:
  // no tab to find, no row to expand.
  function openIntegration(id: string) {
    const target = INTEGRATIONS.find((i) => i.id === id);
    const first = target && failing(target)[0];
    setOpen(id);
    setTab(first ? 'checks' : 'changelog');
    setExpanded(first ? first.id : null);
  }

  function showChecks() {
    setTab('checks');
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

  return (
    <PrototypeStage
      onReset={reset}
      notes={[{ ...NOTE, done: fixed.length > 0 }]}
    >
      <div className={p.app}>
        {current ? (
          <Detail
            integration={current}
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
          <List failing={failing} onOpen={openIntegration} />
        )}
      </div>
    </PrototypeStage>
  );
}

function List({
  failing,
  onOpen,
}: {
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
              <th className={s.wideOnly}>Delivery</th>
              <th className={s.wideOnly}>Data (1 wk)</th>
              <th className={s.right}>Status</th>
            </tr>
          </thead>
          <tbody>
            {INTEGRATIONS.map((i) => {
              const issues = failing(i).length;
              return (
                // The whole row opens the integration, so clicking the issue badge works too.
                // The name stays a real button for keyboard and screen reader users.
                <tr key={i.id} className={s.row} onClick={() => onOpen(i.id)}>
                  <td className={s.nameCell}>
                    {/* The pin sits centred on this row, right beside the name: the pin is where visitors act. */}
                    {issues > 0 && <span className={s.pinAnchor} data-note="1" aria-hidden="true" />}
                    <button type="button" className={p.link} onClick={(e) => { e.stopPropagation(); onOpen(i.id); }}>
                      {i.name}
                    </button>
                  </td>
                  <td className={s.wideOnly}>{i.delivery}</td>
                  <td className={s.wideOnly}>{i.volume}</td>
                  <td className={s.right}>
                    <span className={s.statusCell}>
                      {issues > 0 && (
                        <span className={s.issueWrap}>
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

      {failing.length > 0 && (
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
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'checks'}
          className={`${s.tab} ${tab === 'checks' ? s.tabOn : ''}`}
          onClick={() => onTab('checks')}
        >
          Status Checks
          {failing.length > 0 && <span className={`${p.badge} ${p.badgeRed}`}>{failing.length} failed</span>}
        </button>
      </div>

      <div className={`${p.card} ${s.panel}`}>
        {tab === 'changelog' ? (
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
                        <div className={s.help}>
                          <p>{c.help}</p>
                          <span className={s.recheck}>
                            <button type="button" className={p.btnPrimary} disabled={running === c.id} onClick={() => onRecheck(c.id)}>
                              {running === c.id ? 'Checking…' : 'Check again'}
                            </button>
                            {/* Then the pin moves here, just past the button: it's what the visitor presses next. */}
                            <span className={s.sidePinAnchor} data-note="1" aria-hidden="true" />
                          </span>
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
