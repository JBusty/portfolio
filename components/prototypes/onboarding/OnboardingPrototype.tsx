'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import PrototypeStage, { type StageNote } from '../PrototypeStage';
import p from '../product.module.css';
import s from './onboarding.module.css';

type SourceKey = 'syslog' | 'email' | 'api';
type Step = 1 | 2 | 3;

// One note, one action: Save on a half-finished integration, and it refuses.
const NOTE: StageNote = {
  n: 1,
  title: 'Nothing saves half-broken',
  body: 'Every integration goes through the same three steps, and Save checks them first. The old forms saved anything and called it Active.',
  tryIt: 'press Save. The collector isn’t set up yet.',
};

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
  { key: 'api', name: 'Identity provider', via: 'API', verb: 'Connect to the API', subtitle: 'Red Canary pulls sign-in events from the vendor with read-only access.' },
];

// The visitor starts halfway through: named, source chosen, nothing provisioned yet.
const START = { name: 'Perimeter firewall', source: 'syslog' as SourceKey, step: 2 as Step };

const STEP_TITLES: Record<Step, string> = {
  1: 'Choose where this data comes from',
  2: 'Configure the source to send data',
  3: 'Customize how the data is handled',
};

export default function OnboardingPrototype() {
  const [name, setName] = useState(START.name);
  const [source, setSource] = useState<SourceKey | null>(START.source);
  const [step, setStep] = useState<Step>(START.step);
  const [ready, setReady] = useState(false);
  const [working, setWorking] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; step?: Step; message?: string }>({});
  const [saved, setSaved] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const src = SOURCES.find((x) => x.key === source) ?? null;

  function clearForm() {
    if (timer.current) clearTimeout(timer.current);
    setName(START.name);
    setSource(START.source);
    setStep(START.step);
    setReady(false);
    setWorking(false);
    setErrors({});
    setSaved(false);
  }

  function reset() {
    clearForm();
    setBlocked(false);
  }

  function choose(key: SourceKey) {
    // The same source again keeps what was provisioned for it.
    if (key === source) {
      setStep(2);
      return;
    }
    // A provision still running belongs to the old source.
    if (timer.current) clearTimeout(timer.current);
    setWorking(false);
    setSource(key);
    setReady(false);
    setErrors((e) => ({ name: e.name }));
    setStep(2);
  }

  function provision() {
    setWorking(true);
    timer.current = window.setTimeout(() => {
      setWorking(false);
      setReady(true);
      setErrors((e) => (e.step === 2 ? {} : e));
    }, 900);
  }

  function save() {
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
      <Stage onReset={reset} done={blocked}>
        <div className={p.app}>
          <div className={`${p.card} ${s.result}`}>
            <span className={s.big} aria-hidden="true">✓</span>
            <h3 className={p.title}>{name || 'Integration'} is active</h3>
            <p className={p.sub}>{src?.via} is set up and Red Canary received its first data a moment ago.</p>
            <button type="button" className={p.btn} onClick={clearForm}>Set up another</button>
          </div>
        </div>
      </Stage>
    );
  }

  return (
    <Stage onReset={reset} done={blocked}>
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

        <div className={`${p.card} ${s.spine}`}>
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
                      <div className={s.sub}>
                        <h5>2a. {src.verb}</h5>
                        <p>{src.subtitle}</p>
                        {ready ? (
                          <div className={s.success} role="status">✓ {src.key === 'api' ? 'Connected. Test event received.' : src.key === 'email' ? 'Address provisioned.' : 'Collector provisioned.'}</div>
                        ) : (
                          <button type="button" className={p.btnPrimary} onClick={provision} disabled={working}>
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

        <div className={s.footer}>
          <button type="button" className={p.btn} onClick={clearForm}>Cancel</button>
          <span className={p.pinHost}>
            <button type="button" className={p.btnPrimary} onClick={save}>Save</button>
            {/* The pin sits just above Save: it's the one thing to press. */}
            <span className={p.pinAbove} data-note="1" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Stage>
  );
}

function Stage({ onReset, done, children }: { onReset: () => void; done: boolean; children: ReactNode }) {
  return (
    <PrototypeStage
      lead={<><b>About 15 seconds.</b> Follow the pin.</>}
      onReset={onReset}
      notes={[{ ...NOTE, done }]}
    >
      {children}
    </PrototypeStage>
  );
}
