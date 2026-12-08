'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import PrototypeStage, { type StageMode, type StageNote } from '../PrototypeStage';
import p from '../product.module.css';
import s from './onboarding.module.css';

type Mode = 'shipped' | 'oneoff';
type SourceKey = 'syslog' | 'email' | 'api';
type Step = 1 | 2 | 3;

const MODES: StageMode<Mode>[] = [
  { key: 'shipped', label: 'What shipped' },
  { key: 'oneoff', label: 'One-off flows', hint: 'Every vendor had its own form, and Save always said yes. Try saving without filling anything in.' },
];

const NOTES: StageNote[] = [
  {
    n: 1,
    title: 'One numbered spine',
    body: 'Every integration goes through the same three stages, with one open at a time.',
    tryIt: 'pick two different sources in step 1. The stages stay put.',
  },
  {
    n: 2,
    title: 'Vendor detail, contained',
    body: 'What’s specific to a vendor lives in a labelled sub-step. Provisioning got its own button and says when it worked.',
    tryIt: 'provision or connect in step 2.',
  },
  {
    n: 3,
    title: 'Nothing saves half-broken',
    body: 'Save checks every stage first, instead of leaving an integration that looks active and does nothing.',
    tryIt: 'press Save before finishing step 2.',
  },
];

interface Source {
  key: SourceKey;
  name: string;
  via: string;
  verb: string;
  subtitle: string;
}

// Sample sources: the three ways data arrives, not specific vendors' real settings.
const SOURCES: Source[] = [
  { key: 'syslog', name: 'Firewall logs', via: 'Syslog', verb: 'Provision a collector', subtitle: 'A collector receives the logs your firewall forwards. It takes under a minute.' },
  { key: 'email', name: 'Phishing alerts', via: 'Email', verb: 'Provision an email address', subtitle: 'Alerts are forwarded to an address only this integration uses.' },
  { key: 'api', name: 'Identity provider', via: 'API', verb: 'Connect with an API key', subtitle: 'Red Canary pulls events with a read-only key you create in the vendor’s console.' },
];

const STEP_TITLES: Record<Step, string> = {
  1: 'Choose where this data comes from',
  2: 'Configure the source to send data',
  3: 'Customize how the data is handled',
};

export default function OnboardingPrototype() {
  const [mode, setMode] = useState<Mode>('shipped');
  const [name, setName] = useState('');
  const [source, setSource] = useState<SourceKey | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [ready, setReady] = useState(false);
  const [working, setWorking] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [errors, setErrors] = useState<{ name?: string; step?: Step; message?: string }>({});
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState<SourceKey[]>([]);
  const [blocked, setBlocked] = useState(false);
  const [provisioned, setProvisioned] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const shipped = mode === 'shipped';
  const src = SOURCES.find((x) => x.key === source) ?? null;

  function clearForm() {
    if (timer.current) clearTimeout(timer.current);
    setName('');
    setSource(null);
    setStep(1);
    setReady(false);
    setWorking(false);
    setApiKey('');
    setErrors({});
    setSaved(false);
  }

  function reset() {
    clearForm();
    setMode('shipped');
    setTried([]);
    setBlocked(false);
    setProvisioned(false);
  }

  function changeMode(next: Mode) {
    clearForm();
    setMode(next);
  }

  function choose(key: SourceKey) {
    // The same source again keeps what was provisioned for it.
    if (key === source) {
      if (shipped) setStep(2);
      return;
    }
    // A provision still running belongs to the old source.
    if (timer.current) clearTimeout(timer.current);
    setWorking(false);
    setSource(key);
    setReady(false);
    setApiKey('');
    setErrors((e) => ({ name: e.name }));
    if (shipped) {
      setStep(2);
      setTried((t) => (t.includes(key) ? t : [...t, key]));
    }
  }

  function provision() {
    setWorking(true);
    timer.current = window.setTimeout(() => {
      setWorking(false);
      setReady(true);
      if (mode === 'shipped') setProvisioned(true);
      setErrors((e) => (e.step === 2 ? {} : e));
    }, 900);
  }

  function save() {
    if (!shipped) {
      setSaved(true);
      return;
    }
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Give the integration a name.';
    if (!source) next.step = 1;
    else if (!ready) next.step = 2;
    if (next.step) {
      next.message = next.step === 1 ? 'Choose a source first.' : `${src!.verb.replace(/^\w/, (c) => c.toUpperCase())} before saving.`;
      setStep(next.step);
    }
    setErrors(next);
    if (next.name || next.step) {
      setBlocked(true);
      return;
    }
    setSaved(true);
  }

  if (saved) {
    return (
      <Stage mode={mode} onMode={changeMode} onReset={reset} done={[tried.length >= 2, provisioned, blocked]}>
        <div className={p.app}>
          {shipped ? (
            <div className={`${p.card} ${s.result}`}>
              <span className={s.big} aria-hidden="true">✓</span>
              <h3 className={p.title}>{name || 'Integration'} is active</h3>
              <p className={p.sub}>{src?.via} is set up and Red Canary received its first data a moment ago.</p>
              <button type="button" className={p.btn} onClick={clearForm}>Set up another</button>
            </div>
          ) : (
            <div className={`${p.card} ${s.result}`}>
              <span className={s.big} aria-hidden="true">✓</span>
              <h3 className={p.title}>Saved</h3>
              <p className={p.sub}>The integration list now shows:</p>
              <div className={s.row}>
                <b>{name || 'Untitled integration'}</b>
                <span className={`${p.badge} ${p.badgeGreen}`}>Active</span>
                <span className={s.never}>Last data received: never</span>
              </div>
              <p className={s.caption}>It says Active. Nothing is arriving.</p>
              <button type="button" className={p.btn} onClick={clearForm}>Start over</button>
            </div>
          )}
        </div>
      </Stage>
    );
  }

  return (
    <Stage mode={mode} onMode={changeMode} onReset={reset} done={[tried.length >= 2, provisioned, blocked]}>
      <div className={p.app}>
        <div className={s.nameRow}>
          <label htmlFor="ob-name" className={s.nameLabel}>Add integration:</label>
          <input
            id="ob-name"
            className={`${s.name} ${errors.name ? s.invalid : ''}`}
            placeholder="My integration name"
            value={name}
            onChange={(e) => { setName(e.target.value); setErrors((er) => ({ ...er, name: undefined })); }}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'ob-name-err' : undefined}
          />
        </div>
        {errors.name && <p className={s.err} id="ob-name-err">{errors.name}</p>}

        {shipped ? (
          <div className={`${p.card} ${s.spine}`} data-note="1">
            {([1, 2, 3] as Step[]).map((n) => {
              const isOpen = step === n;
              const hasErr = errors.step === n;
              return (
                <section key={n} className={`${s.stage} ${isOpen ? s.stageOpen : ''} ${hasErr ? s.stageErr : ''}`}>
                  <button type="button" className={s.stageHead} aria-expanded={isOpen} onClick={() => setStep(n)}>
                    <span>{n}. {STEP_TITLES[n]}</span>
                    <span className={s.stageMeta}>
                      {n === 1 && src && !isOpen && <span>{src.name} · {src.via}</span>}
                      {n === 2 && ready && !isOpen && <span className={s.okText}>✓ Ready</span>}
                      <span aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                    </span>
                  </button>
                  {isOpen && (
                    <div className={s.stageBody}>
                      {hasErr && <p className={s.err} role="alert">{errors.message}</p>}
                      {n === 1 && (
                        <div className={s.sources} role="radiogroup" aria-label="Data source">
                          {SOURCES.map((x) => (
                            <button key={x.key} type="button" role="radio" aria-checked={source === x.key} className={`${s.source} ${source === x.key ? s.sourceOn : ''}`} onClick={() => choose(x.key)}>
                              <b>{x.name}</b>
                              <span>Arrives by {x.via}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {n === 2 && !src && <p className={p.sub}>Choose a source in step 1 first.</p>}
                      {n === 2 && src && (
                        <div className={s.sub} data-note="2">
                          <h5>2a. {src.verb}</h5>
                          <p>{src.subtitle}</p>
                          {src.key === 'api' && !ready && (
                            <label className={s.field}>
                              <span>API key</span>
                              <input value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste a read-only key" className={p.mono} />
                            </label>
                          )}
                          {ready ? (
                            <div className={s.success} role="status">✓ {src.key === 'api' ? 'Connected. Test event received.' : src.key === 'email' ? 'Address provisioned.' : 'Collector provisioned.'}</div>
                          ) : (
                            <button type="button" className={p.btnPrimary} onClick={provision} disabled={working || (src.key === 'api' && apiKey.trim().length < 4)}>
                              {working ? 'Working…' : src.key === 'api' ? 'Test connection' : 'Provision'}
                            </button>
                          )}
                          {ready && (
                            <>
                              <h5>2b. {src.key === 'syslog' ? 'Forward logs here' : src.key === 'email' ? 'Forward alerts here' : 'Choose what to pull'}</h5>
                              {src.key === 'syslog' && (
                                <dl className={s.copy}>
                                  <dt>URL</dt><dd className={p.mono}>col-use2-5027.collectors.example.io</dd>
                                  <dt>Port</dt><dd className={p.mono}>50004</dd>
                                </dl>
                              )}
                              {src.key === 'email' && <dl className={s.copy}><dt>Address</dt><dd className={p.mono}>alerts-7f3k@ingest.example.io</dd></dl>}
                              {src.key === 'api' && <p>Sign-in events and admin changes, every 5 minutes.</p>}
                              <button type="button" className={p.btn} onClick={() => setStep(3)}>Next</button>
                            </>
                          )}
                        </div>
                      )}
                      {n === 3 && (
                        <div className={s.checks}>
                          <label><input type="checkbox" defaultChecked /> Store in the Security Data Lake</label>
                          <label><input type="checkbox" defaultChecked /> Investigate alerts from this source</label>
                          <label><input type="checkbox" /> Map vendor severity to Red Canary severity</label>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <OneOff source={source} onSource={choose} />
        )}

        <div className={s.footer}>
          <button type="button" className={p.btn} onClick={clearForm}>Cancel</button>
          <button type="button" className={p.btnPrimary} onClick={save} data-note="3">Save</button>
        </div>
      </div>
    </Stage>
  );
}

function Stage({ mode, onMode, onReset, done, children }: { mode: Mode; onMode: (m: Mode) => void; onReset: () => void; done: boolean[]; children: ReactNode }) {
  return (
    <PrototypeStage
      lead={<><b>About a minute.</b> Start with note 1.</>}
      modes={MODES}
      mode={mode}
      onMode={onMode}
      onReset={onReset}
      notes={NOTES.map((note, i) => ({ ...note, done: done[i] }))}
    >
      {children}
    </PrototypeStage>
  );
}

/** The comparison: each source had its own form, in its own order, with no provisioning step. */
function OneOff({ source, onSource }: { source: SourceKey | null; onSource: (k: SourceKey) => void }) {
  return (
    <div className={`${p.card} ${s.oneoff}`}>
      <label className={s.field}>
        <span>Source</span>
        <select value={source ?? ''} onChange={(e) => onSource(e.target.value as SourceKey)}>
          <option value="" disabled>Choose a source</option>
          {SOURCES.map((x) => <option key={x.key} value={x.key}>{x.name} ({x.via})</option>)}
        </select>
      </label>
      {source === 'syslog' && (
        <div className={s.flat}>
          <label className={s.field}><span>Hostname</span><input /></label>
          <label className={s.field}><span>Protocol</span><select defaultValue="udp"><option value="udp">UDP</option><option value="tcp">TCP</option></select></label>
          <label className={s.field}><span>Port</span><input /></label>
          <details><summary>Advanced settings</summary><label className={s.field}><span>TLS certificate</span><input type="file" /></label></details>
        </div>
      )}
      {source === 'email' && (
        <div className={s.flat}>
          <label className={s.field}><span>Severity mapping</span><select defaultValue="a"><option value="a">Default</option></select></label>
          <label className={s.field}><span>Notes</span><textarea rows={2} /></label>
        </div>
      )}
      {source === 'api' && (
        <div className={s.flat}>
          <label className={s.field}><span>Region</span><select defaultValue="us"><option value="us">US</option><option value="eu">EU</option></select></label>
          <label className={s.field}><span>Domain</span><input /></label>
          <label className={s.field}><span>API key</span><input /></label>
        </div>
      )}
    </div>
  );
}
