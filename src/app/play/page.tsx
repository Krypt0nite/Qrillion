'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Infinity as InfinityIcon, Swords, Telescope, CalendarDays } from 'lucide-react';
import { api, ApiError } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import { Button, Eyebrow, Notice, Panel, Pill, SectionTitle, Skeleton, cx } from '@/components/ui';
import { DISCIPLINES, DISCIPLINE_META, type Discipline } from '@/data/questions/types';

/**
 * Mode and field selection.
 *
 * Daily is deliberately first and visually heaviest: it is the mode the
 * leaderboard and the streak are built on. The others exist for practice and
 * do not feed the daily board.
 */

type Mode = 'daily' | 'discipline' | 'endless' | 'expert';

const MODES: Array<{
  mode: Mode;
  title: string;
  body: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  needsTopic?: boolean;
  tone: 'violet' | 'cyan' | 'warn' | 'neutral';
  note: string;
}> = [
  {
    mode: 'daily',
    title: 'Daily Deep Dive',
    body: 'Seven rounds, one per depth tier. The same seven prompts for every player today. Counts towards your streak and the daily board.',
    icon: CalendarDays,
    tone: 'violet',
    note: 'Ranked',
  },
  {
    mode: 'discipline',
    title: 'Discipline Wars',
    body: 'Seven rounds drawn from a single field. The fastest way to push one mastery bar.',
    icon: Swords,
    needsTopic: true,
    tone: 'cyan',
    note: 'Choose a field',
  },
  {
    mode: 'endless',
    title: 'Endless Exploration',
    body: 'A fresh seven-round descent across all six fields, as often as you like. Practice, unranked.',
    icon: InfinityIcon,
    tone: 'neutral',
    note: 'Unranked',
  },
  {
    mode: 'expert',
    title: 'Expert Mode',
    body: 'Tiers four and above only. Shallow questions are removed entirely — every round is already deep.',
    icon: Telescope,
    tone: 'warn',
    note: 'Hard',
  },
];

export default function PlayPage() {
  const { user, loading } = useRequireUser('/play');
  const router = useRouter();

  const [topic, setTopic] = React.useState<Discipline>('chemistry');
  const [busy, setBusy] = React.useState<Mode | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function start(mode: Mode, needsTopic?: boolean) {
    setBusy(mode);
    setError(null);
    try {
      const r = await api.post<{ gameId: string }>('/api/game/start', {
        mode,
        ...(needsTopic ? { topic } : {}),
      });
      router.push(`/play/${r.gameId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start the run.');
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-5 py-12">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:py-12">
      <SectionTitle
        eyebrow="Choose a descent"
        title="How deep are you going?"
        hint="Difficulty is how hard the question is. Rarity is how unusual your answer is. Only the second one earns points."
      />

      {error && <div className="mb-6"><Notice>{error}</Notice></div>}

      <div className="grid gap-4 md:grid-cols-2">
        {MODES.map((m, i) => (
          <motion.div
            key={m.mode}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.45 }}
            className={m.mode === 'daily' ? 'md:col-span-2' : undefined}
          >
            <Panel
              lit={m.mode === 'daily'}
              className="flex h-full flex-col px-6 py-6"
            >
              <div className="flex items-start justify-between gap-4">
                <m.icon size={19} className="mt-0.5 text-violet-soft" />
                <Pill tone={m.tone}>{m.note}</Pill>
              </div>

              <h3 className="display mt-4 text-lg text-ink">{m.title}</h3>
              <p className="mt-2 flex-1 text-[0.85rem] leading-relaxed text-ink-3">{m.body}</p>

              {m.needsTopic && (
                <div className="mt-5">
                  <Eyebrow className="mb-2.5">Field</Eyebrow>
                  <div className="flex flex-wrap gap-2">
                    {DISCIPLINES.map((d) => {
                      const meta = DISCIPLINE_META[d];
                      const on = topic === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setTopic(d)}
                          className={cx(
                            'rounded-lg border px-3 py-1.5 text-xs transition-all duration-200',
                            on
                              ? 'border-transparent text-ink'
                              : 'border-white/10 text-ink-3 hover:border-white/20 hover:text-ink-2',
                          )}
                          style={on ? {
                            background: `${meta.accent}22`,
                            borderColor: `${meta.accent}88`,
                          } : undefined}
                        >
                          <span className="mr-1.5" aria-hidden="true">{meta.glyph}</span>
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-6">
                <Button
                  tone={m.mode === 'daily' ? 'primary' : 'ghost'}
                  busy={busy === m.mode}
                  disabled={busy !== null && busy !== m.mode}
                  onClick={() => void start(m.mode, m.needsTopic)}
                  className="w-full py-3 sm:w-auto"
                >
                  {m.mode === 'daily' ? 'Start today\u2019s run' : 'Start'}
                  <ArrowRight size={15} />
                </Button>
              </div>
            </Panel>
          </motion.div>
        ))}
      </div>

      <p className="mt-8 text-xs leading-relaxed text-ink-3">
        Only one Daily Deep Dive exists per player per day. Starting it again
        returns to the run already in progress rather than handing out a second
        attempt at the same leaderboard.
      </p>
    </div>
  );
}
