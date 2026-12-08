'use client';

import { useEffect, useRef, useState } from 'react';
import PrototypeStage, { type StageMode, type StageNote } from '../PrototypeStage';
import s from './rtr.module.css';

type Mode = 'shipped' | 'auto';
type Level = 'mid' | 'senior' | 'lead' | 'staff';
type Reason = 'kind' | 'seniority' | 'pay' | 'old' | 'location' | 'company';

const MODES: StageMode<Mode>[] = [
  { key: 'shipped', label: 'What shipped' },
  { key: 'auto', label: 'Auto-apply', hint: 'Here the tool tunes itself from your answers. Dismiss three Lead roles as Wrong seniority and watch what else disappears.' },
];

const NOTES: StageNote[] = [
  {
    n: 1,
    title: 'Gone first, asked second',
    body: 'The posting leaves the list the moment you press it. The reason comes after, and Skip is always there.',
    tryIt: 'dismiss a Lead role as Wrong seniority.',
  },
  {
    n: 2,
    title: 'Quiet until three agree',
    body: 'Only when three answers agree does it suggest a change, naming the exact setting and the postings behind it.',
    tryIt: 'dismiss two more Lead roles the same way.',
  },
  {
    n: 3,
    title: 'Propose it. Never apply it.',
    body: 'The change waits for you to press it, because a wrong filter hides roles you never find out about.',
    tryIt: 'switch to Auto-apply and do the same.',
  },
];

interface Posting {
  id: string;
  ats: string;
  company: string;
  title: string;
  level: Level;
  pay?: string;
  age: string;
}

// Sample postings: invented companies and roles.
const POSTINGS: Posting[] = [
  { id: 'a', ats: 'GH', company: 'Northwind', title: 'Senior Product Designer', level: 'senior', pay: '$180K – $215K', age: '3h' },
  { id: 'b', ats: 'GH', company: 'Lumen Bank', title: 'Lead Product Designer, Payments', level: 'lead', age: '4h' },
  { id: 'c', ats: 'LV', company: 'Fathom', title: 'Staff Product Designer', level: 'staff', pay: '$220K – $260K', age: '5h' },
  { id: 'd', ats: 'GH', company: 'Step', title: 'Lead Visual Designer, Brand', level: 'lead', age: '6h' },
  { id: 'e', ats: 'LV', company: 'Avalere', title: 'Senior UX Designer', level: 'senior', pay: '$100K – $130K', age: '9h' },
  { id: 'f', ats: 'AB', company: 'Copperline', title: 'Lead Designer, Design Systems', level: 'lead', age: '11h' },
  { id: 'g', ats: 'LV', company: 'Vector', title: 'Lead Product Designer, AI Platform', level: 'lead', pay: '$190K – $230K', age: '14h' },
  { id: 'h', ats: 'AB', company: 'OneApp', title: 'Product Designer', level: 'mid', pay: '$130K – $170K', age: '17h' },
  { id: 'i', ats: 'GH', company: 'Tandem', title: 'Senior Product Designer, Growth', level: 'senior', age: '1d' },
];

const REASONS: { key: Reason; label: string; hint: string }[] = [
  { key: 'kind', label: 'Not the kind of work', hint: 'The title is design, but not this discipline' },
  { key: 'seniority', label: 'Wrong seniority', hint: 'Too junior or too senior for what I want' },
  { key: 'pay', label: 'Pay is wrong', hint: 'Too low, or no band published' },
  { key: 'old', label: 'Old or already closed', hint: 'The req is gone, or long past worth applying to' },
  { key: 'location', label: 'Location or hours', hint: 'Not workable from where I am' },
  { key: 'company', label: 'Not this company', hint: 'Nothing to do with the role itself' },
];

const LEVELS: Level[] = ['mid', 'senior', 'lead', 'staff'];
const AGREE = 3;

export default function RtrPrototype() {
  const [mode, setMode] = useState<Mode>('shipped');
  const [dismissed, setDismissed] = useState<{ id: string; reason?: Reason }[]>([]);
  const [asking, setAsking] = useState<Posting | null>(null);
  const [hidden, setHidden] = useState<Level[]>([]);
  const [declined, setDeclined] = useState(false);
  const [panel, setPanel] = useState(false);
  const [autoNote, setAutoNote] = useState<string | null>(null);
  const [done, setDone] = useState({ first: false, proposal: false, auto: false });
  const askRef = useRef<HTMLDivElement>(null);

  const shipped = mode === 'shipped';
  const gone = new Set(dismissed.map((d) => d.id));
  const visible = POSTINGS.filter((x) => !gone.has(x.id) && !hidden.includes(x.level));

  // Three "wrong seniority" answers on the same level make a proposal.
  const evidence = (level: Level) =>
    dismissed.filter((d) => d.reason === 'seniority' && POSTINGS.find((x) => x.id === d.id)!.level === level);
  const proposalLevel = LEVELS.find((l) => !hidden.includes(l) && evidence(l).length >= AGREE) ?? null;
  const proposal = shipped && !declined ? proposalLevel : null;

  // The dialog takes focus when it opens, which also scrolls it into view.
  useEffect(() => {
    if (asking) askRef.current?.querySelector('button')?.focus();
  }, [asking]);

  // Escape is Skip.
  useEffect(() => {
    if (!asking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') answer();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  function reset() {
    setMode('shipped');
    setDismissed([]);
    setAsking(null);
    setHidden([]);
    setDeclined(false);
    setPanel(false);
    setAutoNote(null);
    setDone({ first: false, proposal: false, auto: false });
  }

  function changeMode(next: Mode) {
    setMode(next);
    setDismissed([]);
    setAsking(null);
    setHidden([]);
    setDeclined(false);
    setPanel(false);
    setAutoNote(null);
  }

  function dismiss(x: Posting) {
    setDismissed((d) => [...d, { id: x.id }]);
    setAsking(x);
  }

  function answer(reason?: Reason) {
    if (!asking) return;
    const next = dismissed.map((d) => (d.id === asking.id ? { ...d, reason } : d));
    setDismissed(next);
    setAsking(null);
    if (!reason) return;

    const agreeing = next.filter((d) => d.reason === 'seniority' && POSTINGS.find((x) => x.id === d.id)!.level === asking.level);
    if (shipped) {
      setDone((st) => ({
        ...st,
        first: st.first || (reason === 'seniority' && asking.level === 'lead'),
        proposal: st.proposal || agreeing.length >= AGREE,
      }));
    } else if (reason === 'seniority' && agreeing.length >= AGREE && !hidden.includes(asking.level)) {
      // Auto-apply: the filter changes itself, and takes postings nobody dismissed with it.
      const taken = POSTINGS.filter((x) => x.level === asking.level && !next.some((d) => d.id === x.id));
      setHidden((h) => [...h, asking.level]);
      setAutoNote(
        taken.length
          ? `Filters updated. ${taken.map((t) => `${t.title} at ${t.company}`).join(' and ')} ${taken.length === 1 ? 'is' : 'are'} gone too.`
          : 'Filters updated.',
      );
      setDone((st) => ({ ...st, auto: true }));
    }
  }

  function apply(level: Level) {
    setHidden((h) => [...h, level]);
    setPanel(false);
  }

  return (
    <PrototypeStage
      lead={<><b>About a minute.</b> Start with note 1.</>}
      modes={MODES}
      mode={mode}
      onMode={changeMode}
      onReset={reset}
      notes={NOTES.map((note, i) => ({ ...note, done: [done.first, done.proposal, done.auto][i] }))}
    >
      <div className={s.app}>
        <div className={s.top}>
          <span className={s.logo}>RTR<i>.</i></span>
        </div>
        <div className={s.bar}>
          <span className={s.open}>OPEN <b>{visible.length}</b></span>
          <span className={s.count}>{dismissed.length} dismissed</span>
          <button type="button" className={`${s.pill} ${panel ? s.pillOn : ''}`} aria-expanded={panel} onClick={() => setPanel((o) => !o)} data-note="2">
            ⚙ Filters
            {proposal && <span className={s.dot}>1 suggestion</span>}
          </button>
        </div>

        <div className={`${s.body} ${panel ? s.withPanel : ''}`}>
          <div>
            {autoNote && <p className={s.autoNote} role="status">{autoNote}</p>}
            <ul className={s.list}>
              {visible.map((x, i) => (
                <li key={x.id} className={s.row}>
                  <div className={s.rowMain}>
                    <div className={s.meta}>
                      <span className={s.ats}>{x.ats}</span>
                      <span className={s.company}>{x.company}</span>
                      <span className={s.age}>{x.age}</span>
                    </div>
                    <div className={s.title}>{x.title}</div>
                    <div className={s.chips}>
                      <span className={s.new}>NEW</span>
                      <span className={s.chip}>{x.level.toUpperCase()}</span>
                      <span className={`${s.chip} ${s.remote}`}>REMOTE</span>
                      {x.pay && <span className={s.chip}>{x.pay}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={s.dismiss}
                    onClick={() => dismiss(x)}
                    aria-label={`Not relevant: ${x.title} at ${x.company}`}
                    data-note={i === 0 ? '1' : undefined}
                  >
                    ⊘ Not relevant
                  </button>
                </li>
              ))}
              {visible.length === 0 && <li className={s.empty}>Nothing left. Reset to start over.</li>}
            </ul>
          </div>

          {panel && (
            <aside className={s.panel} aria-label="Filters">
              <h4>Seniority</h4>
              <div className={s.levels}>
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={!hidden.includes(l)}
                    className={`${s.level} ${hidden.includes(l) ? s.levelOff : ''}`}
                    onClick={() => setHidden((h) => (h.includes(l) ? h.filter((x) => x !== l) : [...h, l]))}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {proposal ? (
                <div className={s.proposal} data-note="3">
                  <b>Hide {proposal} roles?</b>
                  <p>{evidence(proposal).length} postings you dismissed said “Wrong seniority”:</p>
                  <ul>
                    {evidence(proposal).map((d) => {
                      const x = POSTINGS.find((y) => y.id === d.id)!;
                      return <li key={d.id}>{x.title} · {x.company}</li>;
                    })}
                  </ul>
                  <div className={s.proposalActions}>
                    <button type="button" className={s.apply} onClick={() => apply(proposal)}>Hide {proposal} roles</button>
                    <button type="button" className={s.later} onClick={() => setDeclined(true)}>Not now</button>
                  </div>
                </div>
              ) : (
                <p className={s.quiet}>
                  {shipped ? 'No suggestions. They appear after three dismissals agree.' : 'Filters change on their own here.'}
                </p>
              )}
            </aside>
          )}
        </div>

        {asking && (
          <div className={s.scrim}>
            <div className={s.ask} role="dialog" aria-modal="true" aria-labelledby="rtr-ask" ref={askRef}>
              <h4 id="rtr-ask">Why isn’t this one right?</h4>
              <p>{asking.title} at {asking.company} is off the list either way. This only tunes what turns up next.</p>
              <div className={s.reasons}>
                {REASONS.map((r) => (
                  <button key={r.key} type="button" className={s.reason} onClick={() => answer(r.key)}>
                    <b>{r.label}</b>
                    <span>{r.hint}</span>
                  </button>
                ))}
              </div>
              <button type="button" className={s.skip} onClick={() => answer()}>Skip</button>
            </div>
          </div>
        )}
      </div>
    </PrototypeStage>
  );
}
