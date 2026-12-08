'use client';

import { useState } from 'react';
import PrototypeStage, { type StageNote } from '../PrototypeStage';
import p from '../product.module.css';
import s from './identity.module.css';

type Facet = 'geo' | 'vpn' | 'browser' | 'ip';

// One note, one action: open an anomaly and see the logins behind it.
const NOTE: StageNote = {
  n: 1,
  title: 'Consistent vs. anomalous',
  body: 'A three-sentence AI summary, then what this identity always does next to what broke pattern. Each anomaly opens its evidence.',
  tryIt: 'click “Way more failed logins than usual.”',
};

type Row = { label: string; ok: number; failed: number; flag?: boolean };

interface Snapshot {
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

// The Dec 3 attack: the same 212 failed logins, seen from each facet.
const ATTACK = 212;

// Sample data: an invented identity, invented places and counts. Every facet splits
// the same logins, so each one adds up to the same totals.
const TODAY: Snapshot = {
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
};

const FACETS: { key: Facet; label: string }[] = [
  { key: 'geo', label: 'Geolocation' },
  { key: 'vpn', label: 'VPN' },
  { key: 'browser', label: 'Browser' },
  { key: 'ip', label: 'IP address' },
];

export default function IdentityPrototype() {
  const [tab, setTab] = useState<'logon' | 'metadata'>('metadata');
  const [facet, setFacet] = useState<Facet>('geo');
  const [hilite, setHilite] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const data = TODAY;

  function reset() {
    setTab('metadata');
    setFacet('geo');
    setHilite(null);
    setDone(false);
  }

  function openEvidence(a: Snapshot['anomalies'][number]) {
    setTab('logon');
    setFacet(a.facet);
    setHilite(a.row);
    setDone(true);
    document.getElementById('idp-evidence')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  const rows = data.facets[facet];
  const max = Math.max(...rows.map((r) => r.ok), 1);
  // A floor, so a handful of failures never fills the bar.
  const maxFail = Math.max(...rows.map((r) => r.failed), 50);

  return (
    <PrototypeStage
      lead={<><b>About 15 seconds.</b> Follow the pin.</>}
      onReset={reset}
      notes={[{ ...NOTE, done }]}
    >
      <div className={p.app}>
        <div className={`${p.card} ${s.head}`}>
          <div>
            <h3 className={s.who}>j.ramirez@acme.com</h3>
            <span className={p.sub}>Microsoft Entra ID identity</span>
          </div>
        </div>

        <blockquote className={s.summary}>
          {data.summary.map((line) => <p key={line}>{line}</p>)}
          <span className={s.aiMark}>AI summary</span>
        </blockquote>

        <div className={`${p.card} ${s.insights}`}>
          <h4>Behavioral insights</h4>
          <div className={s.cols}>
            <ul>
              {CONSISTENT.map((c) => (
                <li key={c}><span className={s.ok} aria-hidden="true">✓</span>{c}</li>
              ))}
            </ul>
            <ul>
              {data.anomalies.map((a, i) => (
                <li key={a.text} className={p.pinHost}>
                  {/* The pin sits just left of the first anomaly: it's the one thing to click. */}
                  {i === 0 && <span className={p.pinLeft} data-note="1" aria-hidden="true" />}
                  <button type="button" className={s.anomaly} onClick={() => openEvidence(a)}>
                    <span className={s.warn} aria-hidden="true">!</span>{a.text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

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
