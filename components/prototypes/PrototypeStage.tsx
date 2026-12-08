'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import s from './stage.module.css';

export interface StageMode<K extends string> {
  key: K;
  label: string;
  /** A line under the toolbar. Leave it out where the notes already say it. */
  hint?: string;
}

/**
 * A design note pinned to part of the prototype. The prototype marks the element it
 * is about with `data-note={n}`; the stage finds it, pins it, and keeps the pin on it
 * as the layout changes.
 */
export interface StageNote {
  n: number;
  title: string;
  body: ReactNode;
  /** One thing to do in the prototype that shows this note in action. */
  tryIt?: ReactNode;
  /** Set once the visitor has done it. */
  done?: boolean;
}

type Box = { x: number; y: number; w: number; h: number };

function sameBoxes(a: Record<number, Box>, b: Record<number, Box>) {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => {
    const p = a[+k], q = b[+k];
    return q && Math.abs(p.x - q.x) < 0.5 && Math.abs(p.y - q.y) < 0.5 && Math.abs(p.w - q.w) < 0.5 && Math.abs(p.h - q.h) < 0.5;
  });
}

/**
 * The shell every case-study prototype sits in: a version switch (what shipped vs.
 * what came before), a reset, and the product frame with design notes pinned to it.
 * Each note says why a part exists and gives one thing to try, which ticks itself
 * off once the visitor has done it.
 *
 * Notes describe what shipped, so their pins show only on the first mode.
 */
export default function PrototypeStage<K extends string>({
  lead,
  modes,
  mode,
  onMode,
  onReset,
  notes = [],
  children,
}: {
  /** How to start, at the left of the toolbar. */
  lead: ReactNode;
  modes: StageMode<K>[];
  mode: K;
  onMode: (mode: K) => void;
  onReset: () => void;
  notes?: StageNote[];
  children: ReactNode;
}) {
  const current = modes.find((m) => m.key === mode);
  const notesOn = notes.length > 0 && mode === modes[0]?.key;
  const baseId = useId();

  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Record<number, Box>>({});
  const [hot, setHot] = useState<number | null>(null);
  const [pulse, setPulse] = useState(false);

  // Keep each pin on its element as the prototype's layout changes.
  useEffect(() => {
    const wrap = wrapRef.current;
    const frame = frameRef.current;
    if (!wrap || !frame || notes.length === 0) return;

    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const base = wrap.getBoundingClientRect();
        const next: Record<number, Box> = {};
        frame.querySelectorAll<HTMLElement>('[data-note]').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (!r.width && !r.height) return;
          next[Number(el.dataset.note)] = { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
        });
        setBoxes((prev) => (sameBoxes(prev, next) ? prev : next));
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    const mo = new MutationObserver(measure);
    mo.observe(frame, { subtree: true, childList: true, attributes: true, characterData: true });
    frame.addEventListener('animationend', measure, true);
    frame.addEventListener('transitionend', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      frame.removeEventListener('animationend', measure, true);
      frame.removeEventListener('transitionend', measure, true);
    };
  }, [notes.length]);

  // Pin 1 pulses once, the first time the frame is properly in view.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || notes.length === 0) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPulse(true);
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(wrap);
    return () => io.disconnect();
  }, [notes.length]);

  const noteId = (n: number) => `${baseId}-note-${n}`;
  const hotBox = notesOn && hot !== null ? boxes[hot] : undefined;

  return (
    <div className={s.stage}>
      <div className={s.toolbar}>
        <span className={s.lead}>{lead}</span>
        <div className={s.seg} role="group" aria-label="Which version">
          {modes.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={m.key === mode}
              className={`${s.segBtn} ${m.key === mode ? s.segOn : ''}`}
              // Pressing the version already showing would wipe the visitor's progress.
              onClick={() => m.key !== mode && onMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <button type="button" className={s.reset} onClick={onReset}>
          Reset
        </button>
      </div>
      {current?.hint && <p className={s.hint}>{current.hint}</p>}

      <div className={notes.length ? s.body : undefined}>
        <div className={s.frameWrap} ref={wrapRef}>
          <div className={s.frame} ref={frameRef}>{children}</div>

          {notesOn && (
            <div className={s.overlay}>
              {hotBox && (
                <span
                  className={s.outline}
                  style={{ left: hotBox.x - 5, top: hotBox.y - 5, width: hotBox.w + 10, height: hotBox.h + 10 }}
                />
              )}
              {notes.map((note) => {
                const box = boxes[note.n];
                if (!box) return null;
                return (
                  <button
                    key={note.n}
                    type="button"
                    className={`${s.pin} ${hot === note.n ? s.pinHot : ''} ${pulse && note.n === notes[0].n ? s.pulse : ''}`}
                    style={{ left: box.x - 12, top: box.y - 12 }}
                    aria-label={`Note ${note.n}: ${note.title}`}
                    aria-describedby={noteId(note.n)}
                    onMouseEnter={() => setHot(note.n)}
                    onMouseLeave={() => setHot(null)}
                    onFocus={() => setHot(note.n)}
                    onBlur={() => setHot(null)}
                    onClick={() => document.getElementById(noteId(note.n))?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
                  >
                    {note.n}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {notes.length > 0 && (
          <aside className={`${s.notes} ${notesOn ? '' : s.notesOff}`} aria-label="Design notes">
            {!notesOn && <p className={s.notesCaption}>These notes describe what shipped.</p>}
            <ol className={s.noteList}>
              {notes.map((note) => (
                <li
                  key={note.n}
                  id={noteId(note.n)}
                  className={`${s.note} ${notesOn && hot === note.n ? s.noteHot : ''}`}
                  onMouseEnter={() => notesOn && setHot(note.n)}
                  onMouseLeave={() => setHot(null)}
                >
                  <span className={s.num} aria-hidden="true">{note.n}</span>
                  <span>
                    <b className={s.noteTitle}>{note.title}</b>
                    <span className={s.noteBody}>{note.body}</span>
                    {note.tryIt && (
                      <span className={`${s.tryLine} ${note.done ? s.tryDone : ''}`}>
                        <span className={s.tryMark} aria-hidden="true">{note.done ? '✓' : '→'}</span>
                        <span>
                          <b>Try:</b> {note.tryIt}
                          {note.done && <span className={s.srOnly}> (done)</span>}
                        </span>
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </div>
  );
}
