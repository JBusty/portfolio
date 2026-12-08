'use client';

import { useEffect, useRef, useState } from 'react';
import PrototypeStage, { type StageMode, type StageNote } from '../PrototypeStage';
import p from '../product.module.css';
import s from './identity.module.css';

type Mode = 'shipped' | 'wall';
type Facet = 'geo' | 'vpn' | 'browser' | 'ip';
type SnapKey = 'dec5' | 'nov28' | 'nov21';

const MODES: StageMode<Mode>[] = [
  { key: 'shipped', label: 'What shipped' },
  { key: 'wall', label: 'All the AI', hint: 'The same model with no limit on what it writes, at the top of the page. Try to find the failed logins.' },
];

const NOTES: StageNote[] = [
  {
    n: 1,
    title: 'Three sentences, not a report',
    body: 'The AI says what’s normal and what changed, short enough to read in the middle of an investigation.',
    tryIt: 'switch to All the AI and find the failed logins.',
  },
  {
    n: 2,
    title: 'Consistent vs. anomalous',
    body: 'What this identity always does on the left, what broke pattern on the right. Each anomaly opens its evidence.',
    tryIt: 'click “Way more failed logins than usual.”',
  },
  {
    n: 3,
    title: 'Rewind the identity',
    body: 'Dated snapshots show the account before the thing you’re investigating happened.',
    tryIt: 'step back to Nov 21.',
  },
];

type Row = { label: string; ok: number; failed: number; flag?: boolean };

interface Snapshot {
  label: string;
  summary: string[];
  anomalies: { text: string; facet: Facet; row: string }[];
  facets: Record<Facet, Row[]>;
}

const CONSISTENT = ['Signs in from the same two cities', 'Consistently uses MFA', 'Active 2pm to midnight UTC on weekdays'];

const BASE: Record<Facet, Row[]> = {
  geo: [
    { label: 'Muskegon, MI', ok: 1190, failed: 3 },
    { label: 'Denver, CO', ok: 640, failed: 5 },
  ],
  vpn: [
    { label: 'Comcast Business VPN', ok: 1690, failed: 4 },
    { label: 'No VPN', ok: 140, failed: 4 },
  ],
  browser: [
    { label: 'Chrome (macOS)', ok: 1602, failed: 6 },
    { label: 'Edge (Windows)', ok: 228, failed: 2 },
  ],
  ip: [
    { label: 'Residential (low fraud risk)', ok: 1428, failed: 6 },
    { label: 'Corporate', ok: 402, failed: 2 },
  ],
};

// The usual laptop, so a burst from it lands in the first row of every facet.
const bump = (rows: Row[], failed: number, flag?: boolean): Row[] => [
  { ...rows[0], failed: rows[0].failed + failed, flag },
  ...rows.slice(1),
];

// The Dec 3 attack: the same 212 failed logins, seen from each facet.
const ATTACK = 212;

// Sample data: an invented identity, invented places and counts. Every facet splits
// the same logins, so each one adds up to the same totals.
const SNAPSHOTS: Record<SnapKey, Snapshot> = {
  dec5: {
    label: 'Dec 5, 2026 (Today)',
    summary: [
      'Mostly signs in from Muskegon, Michigan and Denver, Colorado over Comcast Business VPN, using Chrome on a Mac.',
      'Since Dec 3, over 200 failed sign-ins came from a hosting provider in Frankfurt, through NordVPN and a scripted client. That has not happened before.',
    ],
    anomalies: [
      { text: 'Way more failed logins than usual', facet: 'ip', row: 'Hosting provider (high fraud risk)' },
      { text: 'Signing in through a VPN it has never used', facet: 'vpn', row: 'NordVPN' },
      { text: 'Logins from a scripted client, not a browser', facet: 'browser', row: 'python-requests' },
    ],
    facets: {
      geo: [...BASE.geo, { label: 'Frankfurt, DE', ok: 0, failed: ATTACK, flag: true }],
      vpn: [...BASE.vpn, { label: 'NordVPN', ok: 0, failed: ATTACK, flag: true }],
      browser: [...BASE.browser, { label: 'python-requests', ok: 0, failed: ATTACK, flag: true }],
      ip: [...BASE.ip, { label: 'Hosting provider (high fraud risk)', ok: 0, failed: ATTACK, flag: true }],
    },
  },
  nov28: {
    label: 'Nov 28, 2026',
    summary: [
      'Mostly signs in from Muskegon, Michigan and Denver, Colorado over Comcast Business VPN, using Chrome on a Mac.',
      'A short burst of failed sign-ins on Nov 27 came from the usual laptop after a password change.',
    ],
    anomalies: [{ text: 'A few more failed logins than usual', facet: 'ip', row: 'Residential (low fraud risk)' }],
    facets: { geo: bump(BASE.geo, 25), vpn: bump(BASE.vpn, 25), browser: bump(BASE.browser, 25), ip: bump(BASE.ip, 25, true) },
  },
  nov21: {
    label: 'Nov 21, 2026',
    summary: [
      'Mostly signs in from Muskegon, Michigan and Denver, Colorado over Comcast Business VPN, using Chrome on a Mac.',
      'Activity peaks between 2pm and midnight UTC. Nothing unusual in this snapshot.',
    ],
    anomalies: [],
    facets: BASE,
  },
};

const FACETS: { key: Facet; label: string }[] = [
  { key: 'geo', label: 'Geolocation' },
  { key: 'vpn', label: 'VPN' },
  { key: 'browser', label: 'Browser' },
  { key: 'ip', label: 'IP address' },
];

const WALL = [
  'Identity overview. j.ramirez@acme.com is a Microsoft Entra ID identity first discovered on July 30, 2017 through the Office 365 integration. The identity is associated with one endpoint username, two personal email addresses, and several platform-specific identifiers. Over the last 30 days it recorded 1,830 successful authentications across 4 applications, most frequently Okta, followed by Azure AD and Google Workspace, with occasional access to Salesforce.',
  'Geographic patterns. The majority of sign-ins originate in the United States, specifically Muskegon, Michigan (65%) and Denver, Colorado (35%). This distribution has been stable for the past six months, with small variations around holidays. The user typically works from residential IP space with a low fraud score, with roughly a fifth of activity originating on corporate networks.',
  'Network and device usage. The identity predominantly uses Comcast Business VPN. Most sessions use Chrome on macOS, with a smaller share on Edge for Windows, suggesting a secondary device. MFA is used consistently, with push approvals accounting for 97% of challenges. Session lengths average 4.2 hours.',
  'Temporal patterns. Activity peaks between 2pm and midnight UTC on weekdays, consistent with a US Eastern working day. Weekend activity is minimal. There is a recurring Monday morning spike associated with calendar and file-sync applications.',
  'Recent observations. Beginning December 3, the identity recorded 212 failed authentication attempts from IP space attributed to a hosting provider with a high fraud score, geolocated to Frankfurt, Germany, routed through NordVPN, using the python-requests library rather than a browser. No successful sessions resulted from this activity. This pattern has not been observed previously for this identity.',
  'Additional context. The identity’s group memberships include Finance-ReadOnly and All-Staff. No privileged role assignments were found. Password was last changed on November 26. Reporting tags: local_account true, domain_account false, system_account false. No user-defined tags are applied.',
];

export default function IdentityPrototype() {
  const [mode, setMode] = useState<Mode>('shipped');
  const [snap, setSnap] = useState<SnapKey>('dec5');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tab, setTab] = useState<'logon' | 'metadata'>('metadata');
  const [facet, setFacet] = useState<Facet>('geo');
  const [hilite, setHilite] = useState<string | null>(null);
  const [done, setDone] = useState({ wall: false, anomaly: false, rewind: false });

  const pickerRef = useRef<HTMLDivElement>(null);
  const shipped = mode === 'shipped';
  const data = SNAPSHOTS[snap];

  // The date menu closes on a click anywhere else, or on Escape.
  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setPickerOpen(false);
      pickerRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

  function changeMode(next: Mode) {
    setMode(next);
    setSnap('dec5');
    setPickerOpen(false);
    if (next === 'wall') setDone((d) => ({ ...d, wall: true }));
  }

  function reset() {
    setMode('shipped');
    setSnap('dec5');
    setPickerOpen(false);
    setTab('metadata');
    setFacet('geo');
    setHilite(null);
    setDone({ wall: false, anomaly: false, rewind: false });
  }

  function pick(key: SnapKey) {
    setSnap(key);
    setPickerOpen(false);
    setHilite(null);
    if (key !== 'dec5') setDone((d) => ({ ...d, rewind: true }));
  }

  function openEvidence(a: Snapshot['anomalies'][number]) {
    setTab('logon');
    setFacet(a.facet);
    setHilite(a.row);
    if (shipped) setDone((d) => ({ ...d, anomaly: true }));
    document.getElementById('idp-evidence')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  const rows = data.facets[facet];
  const max = Math.max(...rows.map((r) => r.ok), 1);
  // A floor, so a handful of failures never fills the bar.
  const maxFail = Math.max(...rows.map((r) => r.failed), 50);

  return (
    <PrototypeStage
      lead={<><b>About a minute.</b> Start with note 1.</>}
      modes={MODES}
      mode={mode}
      onMode={changeMode}
      onReset={reset}
      notes={NOTES.map((note, i) => ({ ...note, done: [done.wall, done.anomaly, done.rewind][i] }))}
    >
      <div className={p.app}>
        {snap !== 'dec5' && (
          <div className={s.past} role="status">
            You’re viewing insights captured on {data.label}. They were accurate on that date.
            <button type="button" className={p.link} onClick={() => pick('dec5')}>View the latest</button>
          </div>
        )}

        <div className={`${p.card} ${s.head}`}>
          <div>
            <h3 className={s.who}>j.ramirez@acme.com</h3>
            <span className={p.sub}>Microsoft Entra ID identity</span>
          </div>
          {/* Snapshots are part of what shipped; the essay below doesn't change with them. */}
          {shipped && (
            <div className={s.pickerWrap} ref={pickerRef}>
              <button
                type="button"
                className={s.picker}
                aria-expanded={pickerOpen}
                aria-label={`Snapshot: ${data.label}`}
                onClick={() => setPickerOpen((o) => !o)}
                data-note="3"
              >
                <span aria-hidden="true">◷</span> {data.label} <span aria-hidden="true">▾</span>
              </button>
              {pickerOpen && (
                <ul className={s.menu} aria-label="Snapshot dates">
                  {(Object.keys(SNAPSHOTS) as SnapKey[]).map((k) => (
                    <li key={k}>
                      <button type="button" aria-current={k === snap ? 'true' : undefined} className={k === snap ? s.menuOn : ''} onClick={() => pick(k)}>
                        {SNAPSHOTS[k].label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {shipped ? (
          <>
            <blockquote className={s.summary} data-note="1">
              {data.summary.map((line) => <p key={line}>{line}</p>)}
              <span className={s.aiMark}>AI summary</span>
            </blockquote>

            <div className={`${p.card} ${s.insights}`} data-note="2">
              <h4>Behavioral insights</h4>
              <div className={s.cols}>
                <ul>
                  {CONSISTENT.map((c) => (
                    <li key={c}><span className={s.ok} aria-hidden="true">✓</span>{c}</li>
                  ))}
                </ul>
                <ul>
                  {data.anomalies.length === 0 && <li className={s.none}>No anomalies in this snapshot</li>}
                  {data.anomalies.map((a) => (
                    <li key={a.text}>
                      <button type="button" className={s.anomaly} onClick={() => openEvidence(a)}>
                        <span className={s.warn} aria-hidden="true">!</span>{a.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        ) : (
          <div className={`${p.card} ${s.wall}`}>
            <h4>AI identity analysis</h4>
            {WALL.map((para) => <p key={para.slice(0, 20)}>{para}</p>)}
          </div>
        )}

        <div className={s.tabs} role="tablist" id="idp-evidence">
          <button type="button" role="tab" aria-selected={tab === 'metadata'} className={`${s.tab} ${tab === 'metadata' ? s.tabOn : ''}`} onClick={() => setTab('metadata')}>Metadata</button>
          <button type="button" role="tab" aria-selected={tab === 'logon'} className={`${s.tab} ${tab === 'logon' ? s.tabOn : ''}`} onClick={() => setTab('logon')}>Logon insights</button>
        </div>
        <div className={`${p.card} ${s.panel}`}>
          {tab === 'metadata' ? (
            <dl className={s.meta}>
              <dt>Discovered by</dt><dd>Office 365 integration</dd>
              <dt>Discovered at</dt><dd>2017-07-30 21:13 UTC</dd>
              <dt>Endpoint username</dt><dd className={p.mono}>jramirez</dd>
              <dt>Groups</dt><dd>Finance-ReadOnly, All-Staff</dd>
            </dl>
          ) : (
            <>
              <div className={s.facets} role="group" aria-label="Group logins by">
                {FACETS.map((f) => (
                  <button key={f.key} type="button" aria-pressed={facet === f.key} className={`${s.facet} ${facet === f.key ? s.facetOn : ''}`} onClick={() => { setFacet(f.key); setHilite(null); }}>
                    {f.label}
                  </button>
                ))}
              </div>
              <table className={`${p.table} ${s.bars}`}>
                <thead>
                  <tr><th>{FACETS.find((f) => f.key === facet)!.label}</th><th>Successful logins</th><th>Failed logins</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label} className={hilite === r.label ? s.hot : ''}>
                      <td>{r.label}{r.flag && <span className={`${p.badge} ${p.badgeAmber} ${s.flag}`}>Unusual</span>}</td>
                      <td><Bar value={r.ok} max={max} tone="ok" /></td>
                      <td><Bar value={r.failed} max={maxFail} tone="fail" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </PrototypeStage>
  );
}

function Bar({ value, max, tone }: { value: number; max: number; tone: 'ok' | 'fail' }) {
  return (
    <span className={s.bar}>
      <span className={`${s.fill} ${tone === 'fail' ? s.fillFail : ''}`} style={{ width: `${(value / max) * 100}%` }} />
      <span className={s.num}>{value.toLocaleString('en-US')}</span>
    </span>
  );
}
