'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import s from './stage.module.css';

/**
 * A design note pinned to part of the prototype. The prototype marks the element it
 * is about with `data-note={n}`; the stage finds it, pins a numbered dot on it, and
 * shows the note as a tooltip from that dot.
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

const TIP_W = 280;
const GAP = 16;

function sameBoxes(a: Record<number, Box>, b: Record<number, Box>) {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => {
    const p = a[+k], q = b[+k];
    return q && Math.abs(p.x - q.x) < 0.5 && Math.abs(p.y - q.y) < 0.5 && Math.abs(p.w - q.w) < 0.5 && Math.abs(p.h - q.h) < 0.5;
  });
}

/**
 * The shell every case-study prototype sits in: an optional framing line, the one
 * thing to try, a reset, and the product frame with numbered pins on it. Each pin
 * opens its note as a tooltip: hover or focus to peek, click to keep it open (which
 * is also how touch screens get it). The "before" lives in the Problem section above,
 * so there is no version switch here.
 */
export default function PrototypeStage({
  onReset,
  notes = [],
  intro,
  children,
}: {
  onReset: () => void;
  notes?: StageNote[];
  /** Optional framing above the prototype, e.g. what in the frame is new. */
  intro?: { title: string; body?: ReactNode };
  children: ReactNode;
}) {
  const task = notes.find((n) => n.tryIt);
  const baseId = useId();

  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Record<number, Box>>({});
  const [wrapW, setWrapW] = useState(0);
  const [hot, setHot] = useState<number | null>(null);    // hovered or focused
  const [open, setOpen] = useState<number | null>(null);  // clicked open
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
        setWrapW(base.width);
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

  // The task's pin pulses once, the first time the frame is properly in view.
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

  // A clicked-open note closes on Escape or a click anywhere else.
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(`[data-stage-pin="${baseId}"]`)) setOpen(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, baseId]);

  const tipId = (n: number) => `${baseId}-tip-${n}`;
  const shown = hot ?? open;
  const shownBox = shown !== null ? boxes[shown] : undefined;
  const shownNote = notes.find((n) => n.n === shown);

  // Tooltip to the right of its pin, flipped left when it would run off the frame.
  let tipLeft = 0;
  if (shownBox) {
    const right = shownBox.x + GAP;
    tipLeft = right + TIP_W <= wrapW ? right : Math.max(0, shownBox.x - GAP - TIP_W);
  }

  return (
    <div className={s.stage}>
      <div className={intro || task?.tryIt ? `${s.toolbar} ${s.callout}` : s.toolbar}>
        {(intro || task?.tryIt) && (
          <div className={s.calloutText}>
            {intro && (
              <p className={s.intro}>
                <b>{intro.title}.</b> {intro.body}
              </p>
            )}
            {task?.tryIt && (
              <p className={s.lead}>
                <span className={s.leadPin} aria-hidden="true">{task.done ? '✓' : task.n}</span>
                <span>
                  <b>Try it:</b> {task.tryIt}
                  {task.done && <span className={s.srOnly}> (done)</span>}
                </span>
              </p>
            )}
          </div>
        )}
        <button type="button" className={s.reset} onClick={onReset}>
          Reset
        </button>
      </div>

      <div className={s.frameWrap} ref={wrapRef}>
        <div className={s.frame} ref={frameRef}>{children}</div>

        {notes.length > 0 && (
          <div className={s.overlay}>
            {shownBox && (
              <span
                className={s.outline}
                style={{ left: shownBox.x - 5, top: shownBox.y - 5, width: shownBox.w + 10, height: shownBox.h + 10 }}
              />
            )}
            {notes.map((note) => {
              const box = boxes[note.n];
              if (!box) return null;
              return (
                <button
                  key={note.n}
                  type="button"
                  data-stage-pin={baseId}
                  className={`${s.pin} ${shown === note.n ? s.pinHot : ''} ${pulse && note.n === (task ?? notes[0]).n ? s.pulse : ''}`}
                  style={{ left: box.x - 12, top: box.y - 12 }}
                  aria-label={`Note ${note.n}: ${note.title}`}
                  aria-describedby={tipId(note.n)}
                  aria-expanded={open === note.n}
                  onMouseEnter={() => setHot(note.n)}
                  onMouseLeave={() => setHot(null)}
                  onFocus={() => setHot(note.n)}
                  onBlur={() => setHot(null)}
                  onClick={() => setOpen((o) => (o === note.n ? null : note.n))}
                >
                  {note.n}
                </button>
              );
            })}
            {/* Every note stays in the DOM so the pins' aria-describedby always resolves. */}
            {notes.map((note) => (
              <span key={note.n} id={tipId(note.n)} role="tooltip" className={s.srOnly}>
                {note.title}. {note.body}
              </span>
            ))}
            {shownBox && shownNote && (
              <div className={s.tip} style={{ left: tipLeft, top: shownBox.y - 14, width: TIP_W }} aria-hidden="true">
                <b className={s.tipTitle}>{shownNote.title}</b>
                <span className={s.tipBody}>{shownNote.body}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
