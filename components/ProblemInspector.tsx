'use client';

import { createPortal } from 'react-dom';
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import CaseImage from '@/components/CaseImage';
import type { BeforeNote } from '@/lib/caseStudies';
import { imageMeta } from '@/lib/imageMeta';
import s from './ProblemInspector.module.css';

type Props = { src: string; alt: string; heading: string; kicker: string; notes: BeforeNote[] };

/**
 * A screen from before the work. It sits clean beside the problem copy; clicking it opens a
 * viewer that steps through what's wrong, one spotlighted spot and note at a time.
 */
export default function ProblemInspector(props: Props) {
  const [open, setOpen] = useState(false);
  const n = props.notes.length;
  return (
    <>
      <button
        type="button"
        className={s.trigger}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${props.alt}. Inspect the ${n} problems on this screen`}
      >
        <CaseImage src={props.src} alt="" sizes="(max-width: 880px) 92vw, 520px" />
        <span className={s.chip} aria-hidden="true">
          <span className={s.count}>{n}</span>
          problems on this screen · Inspect
        </span>
      </button>
      {open && <Viewer {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function Viewer({ src, alt, heading, kicker, notes, onClose }: Props & { onClose: () => void }) {
  const [visible, setVisible] = useState(false);
  const [cur, setCur] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const headingId = useId();
  const { w, h } = imageMeta(src);

  // If focus is in the list, it follows the current note, so only one note ever looks selected.
  const go = useCallback((i: number) => {
    const next = (i + notes.length) % notes.length;
    setCur(next);
    if (stepRefs.current.includes(document.activeElement as HTMLButtonElement)) stepRefs.current[next]?.focus();
  }, [notes.length]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    const previouslyFocused = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    stepRefs.current[0]?.focus();
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = '';
      previouslyFocused?.focus?.();
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); go(cur + 1); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); go(cur - 1); return; }
      if (e.key === 'Tab' && dialogRef.current) {
        // Keep focus inside the viewer.
        const items = [...dialogRef.current.querySelectorAll<HTMLElement>('button')];
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cur, go, onClose]);

  const pct = (v: number) => `${v}%`;

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className={`${s.overlay} ${visible ? s.visible : ''}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={s.sheet}>
        <div className={s.stage}>
          <div className={s.figure} style={{ '--ratio': (w / h).toFixed(4) } as CSSProperties}>
            <Image src={src} alt={alt} width={w} height={h} sizes="(max-width: 820px) 100vw, 72vw" />
            {notes.map((note, i) => (
              <span
                key={`hot-${note.title}`}
                aria-hidden="true"
                className={`${s.hot} ${i === cur ? s.on : ''}`}
                style={{ left: pct(note.x), top: pct(note.y), width: pct(note.w), height: pct(note.h) }}
              />
            ))}
            {notes.map((note, i) => (
              // A mouse shortcut to the matching note. Keyboard and screen reader users have the list.
              <span
                key={`pin-${note.title}`}
                aria-hidden="true"
                className={s.pin}
                style={{ left: pct(note.x), top: pct(note.y) }}
                onClick={() => go(i)}
              >
                {i + 1}
              </span>
            ))}
          </div>
        </div>
        <div className={s.side}>
          <p className={s.kicker}>{kicker}</p>
          <h2 id={headingId} className={s.heading}>{heading}</h2>
          <ol className={s.steps}>
            {notes.map((note, i) => (
              <li key={note.title}>
                <button
                  type="button"
                  ref={(el) => { stepRefs.current[i] = el; }}
                  className={`${s.step} ${i === cur ? s.on : ''}`}
                  aria-current={i === cur ? 'step' : undefined}
                  onClick={() => go(i)}
                >
                  <span className={s.num} aria-hidden="true">{i + 1}</span>
                  <span><b>{note.title}</b>{note.body}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className={s.nav}>
            <button type="button" className={s.navBtn} onClick={() => go(cur - 1)}>← Prev</button>
            <button type="button" className={s.navBtn} onClick={() => go(cur + 1)}>Next →</button>
            <span aria-live="polite">{cur + 1} of {notes.length}</span>
          </div>
        </div>
      </div>
      <button type="button" className={s.close} onClick={onClose} aria-label="Close">✕</button>
    </div>,
    document.body,
  );
}
