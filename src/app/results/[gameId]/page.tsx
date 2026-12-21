'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Check, Copy, Share2, TriangleAlert } from 'lucide-react';
import { api, ApiError, type GameSummary, type LeaderRow } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import {
  Button, Eyebrow, LinkButton, Notice, Panel, Pill, SectionTitle, Skeleton, cx,
} from '@/components/ui';
import { DISCIPLINE_META, type Discipline } from '@/data/questions/types';

/**
 * Final results, and the share card.
 *
 * The card is generated from the run's real rounds — the squares are a direct
 * rendering of each round's actual points, and the total is the server's
 * stored total. There are no sample values anywhere on this page.
 */

/** Points to square. Five bands, coarse enough to stay readable at a glance. */
function square(points: number, answered: boolean): string {
  if (!answered) return '\u2B1B';          // black square: missed
  if (points >= 80) return '\u{1F7EA}';    // purple: exceptional
  if (points >= 60) return '\u{1F535}';    // blue: rare
  if (points >= 40) return '\u{1F7E2}';    // green: uncommon
  return '\u2B1C';                         // white: common, still correct
}

function buildCard(s: GameSummary): string {
  const grid = s.rounds.map((r) => square(r.points, r.answered)).join('');
  const day = s.dayKey ? ` ${s.dayKey}` : '';
  const mode = s.mode === 'daily' ? 'Daily Deep Dive' : s.mode;
  return [
    `QRILLION — ${mode}${day}`,
    grid,
    `TOTAL: ${s.totalScore}/${s.maxScore}`,
    'Knowledge is common. Obscurity is an art.',
  ].join('\n');
}

export default function ResultsPage() {
  const { user, loading } = useRequireUser();
  const router = useRouter();
  const params = useParams<{ gameId: string }>();
  const gameId = params?.gameId ?? '';

  const [summary, setSummary] = React.useState<GameSummary | null>(null);
  const [rank, setRank] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!user || !gameId) return;
    let alive = true;
    (async () => {
      try {
        const s = await api.get<GameSummary>(
          `/api/game/summary?gameId=${encodeURIComponent(gameId)}`,
        );
        if (!alive) return;
        setSummary(s);
        if (s.status !== 'complete') {
          router.replace(`/play/${gameId}`);
          return;
        }
        if (s.mode === 'daily' && s.dayKey) {
          const b = await api.get<{ yourRank: number | null; rows: LeaderRow[] }>(
            `/api/leaderboard?scope=daily&day=${s.dayKey}&limit=1`,
          );
          if (alive) setRank(b.yourRank);
        }
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load these results.');
      }
    })();
    return () => { alive = false; };
  }, [user, gameId, router]);

  const card = summary ? buildCard(summary) : '';

  async function share() {
    if (!card) return;
    // Native share where it exists, clipboard everywhere else. Both are
    // user-initiated; nothing is sent anywhere without this click.
    try {
      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        await (navigator as Navigator & { share: (d: ShareData) => Promise<void> })
          .share({ text: card });
        return;
      }
    } catch {
      // A cancelled share is not an error worth reporting.
      return;
    }
    await copy();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(card);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Could not reach the clipboard. Select the card and copy it manually.');
    }
  }

  if (loading || !user || !summary) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 px-5 py-14">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const answered = summary.rounds.filter((r) => r.answered).length;
  const best = summary.rounds.reduce(
    (acc, r) => (r.points > (acc?.points ?? -1) ? r : acc),
    null as GameSummary['rounds'][number] | null,
  );
  const pct = summary.maxScore > 0
    ? Math.round((summary.totalScore / summary.maxScore) * 100)
    : 0;

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:py-12">
      {error && <div className="mb-6"><Notice>{error}</Notice></div>}

      {/* --------------------------------------------------------- total */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55 }}
      >
        <Panel lit className="relative overflow-hidden px-6 py-8 text-center sm:px-10 sm:py-10">
          <div
            className="pointer-events-none absolute inset-x-0 -top-28 h-56 opacity-50 blur-3xl"
            style={{ background: 'radial-gradient(ellipse at center, rgba(124,92,255,0.45), transparent 70%)' }}
          />
          <div className="relative">
            <Eyebrow>
              {summary.mode === 'daily' ? `Daily Deep Dive · ${summary.dayKey}` : summary.mode}
            </Eyebrow>
            <motion.p
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.15, duration: 0.5 }}
              className="numeral mt-4 text-6xl text-ink sm:text-7xl"
            >
              {summary.totalScore}
            </motion.p>
            <p className="mt-2 text-sm text-ink-3">
              of {summary.maxScore} possible · {pct}%
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <Pill tone="violet">{answered} / {summary.rounds.length} landed</Pill>
              {rank !== null && <Pill tone="cyan">Rank #{rank} today</Pill>}
              {best && best.answered && (
                <Pill>Best round: {best.points}</Pill>
              )}
            </div>
          </div>
        </Panel>
      </motion.div>

      {/* ---------------------------------------------------- share card */}
      <div className="mt-6">
        <Panel className="px-6 py-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Eyebrow>Score card</Eyebrow>
              <p className="mt-1.5 text-xs text-ink-3">
                Built from this run&rsquo;s real rounds. No answers are revealed.
              </p>
            </div>
            <div className="flex gap-2">
              <Button tone="ghost" className="px-4 py-2 text-xs" onClick={() => void copy()}>
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button className="px-4 py-2 text-xs" onClick={() => void share()}>
                <Share2 size={13} /> Share
              </Button>
            </div>
          </div>

          <pre className="mt-5 overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/[0.07] bg-abyss/70 px-5 py-4 font-mono text-[0.78rem] leading-relaxed text-ink-2">
{card}
          </pre>
        </Panel>
      </div>

      {/* ------------------------------------------------------- rounds */}
      <section className="mt-10">
        <SectionTitle eyebrow="Round by round" title="Where your answers landed" />

        <Panel className="divide-y divide-white/[0.06]">
          {summary.rounds.map((r) => {
            const meta = DISCIPLINE_META[r.discipline as Discipline];
            return (
              <div key={r.index} className="px-5 py-4 sm:px-6">
                <div className="flex items-start gap-4">
                  <span className="numeral mt-0.5 w-5 shrink-0 text-xs text-ink-3">
                    {r.index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-mono text-[0.62rem] uppercase tracking-[0.14em]"
                        style={{ color: meta?.accent }}
                      >
                        {meta?.label ?? r.discipline}
                      </span>
                      {r.wasTrap && (
                        <span className="inline-flex items-center gap-1 text-[0.62rem] uppercase tracking-[0.14em] text-warn">
                          <TriangleAlert size={9} /> trap
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[0.88rem] leading-snug text-ink-2">{r.prompt}</p>
                    <p className="mt-2 text-sm">
                      {r.answered ? (
                        <span className="text-ink">
                          {r.canonical ?? r.yourAnswer}
                          {r.rarity !== null && (
                            <span className="numeral ml-2 text-xs text-ink-3">
                              rarity {Math.round(r.rarity)}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-ink-3">
                          {r.yourAnswer?.trim() ? `“${r.yourAnswer}” — not accepted` : 'No answer'}
                        </span>
                      )}
                    </p>
                  </div>
                  <span
                    className={cx(
                      'numeral shrink-0 text-lg',
                      r.answered ? 'text-violet-soft' : 'text-ink-3',
                    )}
                  >
                    {r.points}
                  </span>
                </div>
              </div>
            );
          })}
        </Panel>

        <p className="mt-4 text-xs text-ink-3">
          Scored with engine version{' '}
          <span className="numeral text-ink-2">{summary.scoringVersion}</span>. A
          finished run keeps the score it was given — later submissions by other
          players never change it.
        </p>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <LinkButton href="/dashboard" tone="ghost">Dashboard</LinkButton>
        <LinkButton href="/leaderboard" tone="ghost">Leaderboard</LinkButton>
        <LinkButton href="/play">Play another</LinkButton>
      </div>
    </div>
  );
}
