'use client';

import * as React from 'react';
import Link from 'next/link';

/**
 * The shared vocabulary every screen is built from.
 *
 * Deliberately small: one button with three weights, one panel, one field,
 * one meter. A component that exists once is a component that cannot drift.
 */

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// ------------------------------------------------------------------ brand

export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  // A nucleus with a single inclined orbit: the rarest electron is the one
  // furthest out. Drawn rather than imported so it scales without a file.
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <ellipse
        cx="16" cy="16" rx="14.5" ry="6"
        transform="rotate(-28 16 16)"
        stroke="url(#qr-orbit)" strokeWidth="1.2"
      />
      <ellipse
        cx="16" cy="16" rx="14.5" ry="6"
        transform="rotate(42 16 16)"
        stroke="url(#qr-orbit)" strokeWidth="1.2" opacity="0.5"
      />
      <circle cx="16" cy="16" r="3.4" fill="url(#qr-core)" />
      <circle cx="28.2" cy="9.4" r="1.9" fill="#38bdf8" />
      <defs>
        <linearGradient id="qr-orbit" x1="1" y1="4" x2="31" y2="28">
          <stop stopColor="#7c5cff" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
        <radialGradient id="qr-core">
          <stop stopColor="#dcd4ff" />
          <stop offset="1" stopColor="#7c5cff" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'display text-[1.05rem] tracking-[0.34em] text-ink uppercase',
        className,
      )}
    >
      Qrillion
    </span>
  );
}

// ----------------------------------------------------------------- button

type ButtonTone = 'primary' | 'ghost' | 'quiet' | 'danger';

const TONES: Record<ButtonTone, string> = {
  primary:
    'text-white bg-violet/90 hover:bg-violet border-violet/60 ' +
    'shadow-[0_14px_40px_-18px_rgba(124,92,255,0.9)] hover:shadow-[0_18px_48px_-16px_rgba(124,92,255,1)]',
  ghost:
    'text-ink bg-white/[0.04] hover:bg-white/[0.08] border-white/12',
  quiet:
    'text-ink-2 hover:text-ink bg-transparent hover:bg-white/[0.05] border-transparent',
  danger:
    'text-bad bg-bad/10 hover:bg-bad/16 border-bad/30',
};

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-xl border px-5 py-2.5 ' +
  'text-sm font-medium transition-all duration-200 ' +
  'disabled:opacity-45 disabled:pointer-events-none select-none';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: ButtonTone;
  busy?: boolean;
}

export function Button({ tone = 'primary', busy, className, children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={cx(BASE, TONES[tone], className)}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function LinkButton({
  href, tone = 'primary', className, children,
}: {
  href: string; tone?: ButtonTone; className?: string; children: React.ReactNode;
}) {
  return (
    <Link href={href} className={cx(BASE, TONES[tone], className)}>
      {children}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cx('animate-spin', className)}
      width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path
        d="M14.5 8A6.5 6.5 0 0 0 8 1.5"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      />
    </svg>
  );
}

// ------------------------------------------------------------------ panel

export function Panel({
  lit, className, children, ...rest
}: React.HTMLAttributes<HTMLDivElement> & { lit?: boolean }) {
  return (
    <div {...rest} className={cx('panel', lit && 'panel-lit', className)}>
      {children}
    </div>
  );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cx('eyebrow', className)}>{children}</p>;
}

export function SectionTitle({
  eyebrow, title, hint,
}: {
  eyebrow?: string; title: React.ReactNode; hint?: React.ReactNode;
}) {
  return (
    <header className="mb-5">
      {eyebrow && <Eyebrow className="mb-2">{eyebrow}</Eyebrow>}
      <h2 className="display text-2xl text-ink sm:text-[1.75rem]">{title}</h2>
      {hint && <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-2">{hint}</p>}
    </header>
  );
}

// ------------------------------------------------------------------ field

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string | null;
}

export const Field = React.forwardRef<HTMLInputElement, FieldProps>(
  function Field({ label, hint, error, className, id, ...rest }, ref) {
    const auto = React.useId();
    const inputId = id ?? auto;
    const describedBy = error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined;

    return (
      <div className="w-full">
        <label htmlFor={inputId} className="eyebrow mb-2 block">
          {label}
        </label>
        <input
          {...rest}
          id={inputId}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cx(
            'w-full rounded-xl border bg-abyss/70 px-4 py-3 text-[0.95rem] text-ink',
            'placeholder:text-ink-3 transition-colors duration-200',
            'focus:border-violet/70 focus:bg-abyss',
            error ? 'border-bad/60' : 'border-rule hover:border-rule/80',
            className,
          )}
        />
        {error ? (
          <p id={`${inputId}-err`} className="mt-2 text-xs text-bad">{error}</p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="mt-2 text-xs text-ink-3">{hint}</p>
        ) : null}
      </div>
    );
  },
);

// ------------------------------------------------------------------ meter

export function Meter({
  value, max = 100, tone = 'violet', className, label,
}: {
  value: number; max?: number; tone?: 'violet' | 'cyan' | 'good' | 'warn';
  className?: string; label?: string;
}) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const fill: Record<string, string> = {
    violet: 'from-violet-deep to-violet-soft',
    cyan: 'from-cyan/60 to-cyan-soft',
    good: 'from-good/50 to-good',
    warn: 'from-warn/50 to-warn',
  };
  return (
    <div
      className={cx('h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]', className)}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={cx('h-full rounded-full bg-gradient-to-r transition-[width] duration-700', fill[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

// ------------------------------------------------------------------ stats

export function Stat({
  label, value, sub, accent,
}: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: string;
}) {
  return (
    <div className="panel px-5 py-4">
      <p className="eyebrow">{label}</p>
      <p
        className="numeral mt-2 text-2xl text-ink"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

export function Pill({
  children, tone = 'neutral', title,
}: {
  children: React.ReactNode; tone?: 'neutral' | 'violet' | 'cyan' | 'warn' | 'good' | 'bad';
  title?: string;
}) {
  const tones: Record<string, string> = {
    neutral: 'border-white/12 text-ink-2',
    violet: 'border-violet/40 text-violet-soft',
    cyan: 'border-cyan/40 text-cyan-soft',
    warn: 'border-warn/40 text-warn',
    good: 'border-good/40 text-good',
    bad: 'border-bad/40 text-bad',
  };
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1',
        'font-mono text-[0.65rem] uppercase tracking-[0.14em]',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

// ------------------------------------------------------------------ notes

export function Notice({
  tone = 'bad', children,
}: {
  tone?: 'bad' | 'warn' | 'good' | 'info'; children: React.ReactNode;
}) {
  const tones: Record<string, string> = {
    bad: 'border-bad/30 bg-bad/[0.07] text-bad',
    warn: 'border-warn/30 bg-warn/[0.07] text-warn',
    good: 'border-good/30 bg-good/[0.07] text-good',
    info: 'border-cyan/25 bg-cyan/[0.06] text-cyan-soft',
  };
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={cx('rounded-xl border px-4 py-3 text-sm leading-relaxed', tones[tone])}
    >
      {children}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="panel px-6 py-10 text-center text-sm text-ink-3">
      {children}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cx(
        'relative overflow-hidden rounded-xl bg-white/[0.045]',
        className,
      )}
    >
      <div
        className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/[0.07] to-transparent"
        style={{ animation: 'qr-sweep 1.6s ease-in-out infinite' }}
      />
    </div>
  );
}
