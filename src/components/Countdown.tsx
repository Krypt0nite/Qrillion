'use client';

import * as React from 'react';
import { cx } from '@/components/ui';

/**
 * The round clock.
 *
 * Driven from the server's `remainingMs` measured against a local monotonic
 * delta, never from the client's wall clock against the server's deadline —
 * that difference matters, because a player whose machine is ten minutes
 * fast should still get a full round.
 *
 * This component is cosmetic. It calls `onExpire` so the page can ask the
 * server to close the round, but the server decides whether time is actually
 * up; if the two disagree, the server wins.
 */

export interface CountdownProps {
  /** Milliseconds left, as the server reported them. */
  remainingMs: number;
  /** Full round length, for the ring geometry. */
  roundMs: number;
  /** Milliseconds of the round that carry no deduction at all. */
  fullCreditMs: number;
  /** Fires once, when the local clock believes the round has ended. */
  onExpire: () => void;
  /** Stops the clock without firing `onExpire` — used once a round resolves. */
  frozen?: boolean;
}

export default function Countdown({
  remainingMs, roundMs, fullCreditMs, onExpire, frozen,
}: CountdownProps) {
  const [left, setLeft] = React.useState(remainingMs);
  const fired = React.useRef(false);

  // The latest callback, without making it a dependency of the interval: the
  // clock must not restart every time the parent re-renders.
  const expire = React.useRef(onExpire);
  React.useEffect(() => {
    expire.current = onExpire;
  }, [onExpire]);

  // No effect resets `left` when `remainingMs` changes. The parent mounts a
  // fresh Countdown per round (keyed on the round index), so the initial
  // state is always the right one and there is nothing to synchronise.

  React.useEffect(() => {
    if (frozen) return;
    const startedAt = Date.now();
    const base = remainingMs;

    const id = window.setInterval(() => {
      const next = Math.max(0, base - (Date.now() - startedAt));
      setLeft(next);
      if (next <= 0 && !fired.current) {
        fired.current = true;
        expire.current();
      }
    }, 100);

    return () => window.clearInterval(id);
  }, [remainingMs, frozen]);

  const seconds = Math.ceil(left / 1000);
  // `remainingMs` covers reading time plus the round, so the ring's own total
  // is whatever the server handed us at the start of this round.
  const total = Math.max(roundMs, remainingMs);
  const fraction = total <= 0 ? 0 : Math.max(0, Math.min(1, left / total));

  // Deduction begins once fewer than (roundMs - fullCreditMs) milliseconds
  // remain. With the shipped 60s/40s configuration that is the last 20s.
  const taperMs = Math.max(0, roundMs - fullCreditMs);
  const tapering = left <= taperMs;
  const critical = left <= 8_000;

  const R = 30;
  const C = 2 * Math.PI * R;

  const tone = critical ? 'var(--color-bad)' : tapering ? 'var(--color-warn)' : 'var(--color-cyan)';

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative h-[68px] w-[68px] shrink-0">
        <svg viewBox="0 0 68 68" className="h-full w-full -rotate-90">
          <circle
            cx="34" cy="34" r={R}
            fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3"
          />
          <circle
            cx="34" cy="34" r={R}
            fill="none"
            stroke={tone}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fraction)}
            style={{ transition: 'stroke-dashoffset 120ms linear, stroke 400ms ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className={cx(
              'numeral text-[1.3rem] tabular-nums transition-colors duration-300',
              critical ? 'text-bad' : tapering ? 'text-warn' : 'text-ink',
            )}
            aria-hidden="true"
          >
            {seconds}
          </span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="eyebrow">{tapering ? 'Scoring taper' : 'Full credit'}</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-3">
          {tapering
            ? 'Points now decline towards the floor.'
            : `No deduction for the first ${Math.round(fullCreditMs / 1000)} seconds.`}
        </p>
        {/* The live region announces coarsely so a screen reader is not read
            a new number ten times a second. */}
        <span className="sr-only" role="timer" aria-live="off">
          {seconds} seconds remaining
        </span>
      </div>
    </div>
  );
}
