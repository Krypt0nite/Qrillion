'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Check, Clock3, TriangleAlert, X } from 'lucide-react';
import type { RevealPayload } from '@/lib/client';
import { Button, Eyebrow, Panel, Pill, cx } from '@/components/ui';

/**
 * The rarity reveal.
 *
 * Every number on this panel comes from the server's frozen score snapshot
 * for that round. Nothing here is computed in the browser and nothing is a
 * sample value — if a figure is an estimate (because nobody has answered the
 * prompt yet) it says so in words.
 */

function RarityBar({ rarity }: { rarity: number }) {
  // Rarity runs 0 (everyone says this) to 100 (almost nobody does).
  const label =
    rarity >= 85 ? 'Exceptionally rare'
      : rarity >= 70 ? 'Rare'
        : rarity >= 45 ? 'Uncommon'
          : rarity >= 25 ? 'Familiar'
            : 'Very common';

  const tone =
    rarity >= 70 ? 'var(--color-violet)'
      : rarity >= 45 ? 'var(--color-cyan)'
        : 'var(--color-ink-3)';

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <Eyebrow>Rarity</Eyebrow>
        <span className="numeral text-xs" style={{ color: tone }}>{label}</span>
      </div>
      <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(0, Math.min(100, rarity))}%` }}
          transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1], delay: 0.15 }}
          className="h-full rounded-full"
          style={{ background: `linear-gradient(90deg, var(--color-violet-deep), ${tone})` }}
        />
      </div>
      <div className="mt-2 flex justify-between">
        <span className="text-[0.65rem] text-ink-3">common</span>
        <span className="numeral text-[0.65rem] text-ink-2">{Math.round(rarity)} / 100</span>
        <span className="text-[0.65rem] text-ink-3">rare</span>
      </div>
    </div>
  );
}

export default function Reveal({
  reveal, isLast, onNext, busy,
}: {
  reveal: RevealPayload;
  isLast: boolean;
  onNext: () => void;
  busy?: boolean;
}) {
  const missed = !reveal.answered;
  const timeLoss =
    reveal.timeFactor !== null && reveal.timeFactor < 0.999
      ? Math.round((1 - reveal.timeFactor) * 100)
      : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.2, 0.7, 0.2, 1] }}
      className="space-y-4"
    >
      {/* ------------------------------------------------------- verdict */}
      <Panel lit={!missed} className="px-6 py-6 sm:px-8 sm:py-7">
        <div className="flex flex-wrap items-center gap-3">
          {missed ? (
            <Pill tone="bad"><X size={11} /> {reveal.expired ? 'Time expired' : 'No answer'}</Pill>
          ) : (
            <Pill tone="good"><Check size={11} /> Accepted</Pill>
          )}
          {reveal.wasTrap && (
            <Pill tone="warn" title="Correct, but the answer most people give here.">
              <TriangleAlert size={11} /> Textbook trap
            </Pill>
          )}
          {timeLoss > 0 && (
            <Pill tone="warn"><Clock3 size={11} /> −{timeLoss}% for time</Pill>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <Eyebrow>Your answer</Eyebrow>
            <p className="display mt-2 break-words text-2xl text-ink sm:text-3xl">
              {reveal.yourAnswer?.trim() || <span className="text-ink-3">—</span>}
            </p>
            {!missed && reveal.canonical
              && reveal.canonical.toLowerCase() !== (reveal.yourAnswer ?? '').trim().toLowerCase() && (
              <p className="mt-2 text-sm text-ink-3">
                Recorded as <span className="text-ink-2">{reveal.canonical}</span>
              </p>
            )}
          </div>

          <div className="text-right">
            <Eyebrow>Points</Eyebrow>
            <motion.p
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.12, duration: 0.45 }}
              className={cx(
                'numeral mt-1 text-4xl sm:text-5xl',
                missed ? 'text-ink-3' : 'text-violet-soft',
              )}
            >
              {reveal.points}
            </motion.p>
            {reveal.basePoints !== null && reveal.basePoints !== reveal.points && (
              <p className="mt-1 text-xs text-ink-3">
                {reveal.basePoints} before the time taper
              </p>
            )}
          </div>
        </div>
      </Panel>

      {/* ------------------------------------------------------- numbers */}
      {!missed && reveal.rarity !== null && (
        <Panel className="px-6 py-6 sm:px-8">
          <RarityBar rarity={reveal.rarity} />

          {reveal.matchingSharePercent !== null && (
            <p className="mt-5 text-sm leading-relaxed text-ink-2">
              <span className="numeral text-ink">{reveal.matchingSharePercent}%</span>{' '}
              of answers to this prompt are this one.{' '}
              <span className="text-ink-3">
                {reveal.shareIsEstimated
                  ? 'Estimated from published familiarity data — nobody has answered this prompt yet.'
                  : 'Measured from real submissions, smoothed by familiarity data.'}
              </span>
            </p>
          )}
        </Panel>
      )}

      {/* --------------------------------------------------- the science */}
      {reveal.description && (
        <Panel className="px-6 py-6 sm:px-8">
          <div className="flex items-center gap-2">
            <BookOpen size={14} className="text-cyan-soft" />
            <Eyebrow>Why it counts</Eyebrow>
          </div>
          <p className="mt-3 text-[0.92rem] leading-relaxed text-ink-2">
            {reveal.description}
          </p>
          {reveal.sources.length > 0 && (
            <ul className="mt-4 space-y-1.5">
              {reveal.sources.map((s) => (
                <li key={s.url}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-xs text-ink-3 underline decoration-white/15 underline-offset-4 transition-colors hover:text-cyan-soft"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {/* -------------------------------------------------- alternatives */}
      {reveal.alternatives.length > 0 && (
        <Panel className="px-6 py-6 sm:px-8">
          <Eyebrow>{missed ? 'What would have counted' : 'Also valid, and rarer still'}</Eyebrow>
          <ul className="mt-3 flex flex-wrap gap-2">
            {reveal.alternatives.map((a) => (
              <li
                key={a}
                className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-sm text-ink-2"
              >
                {a}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-ink-3">
            A handful of the rarer accepted answers, not the full set — the rest
            stays hidden so the prompt keeps working.
          </p>
        </Panel>
      )}

      <div className="flex justify-end pt-1">
        <Button onClick={onNext} busy={busy} className="px-6 py-3">
          {isLast ? 'See your results' : 'Next round'} <ArrowRight size={15} />
        </Button>
      </div>
    </motion.div>
  );
}
