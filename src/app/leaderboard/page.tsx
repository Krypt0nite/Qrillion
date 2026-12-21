'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { api, ApiError, type LeaderRow } from '@/lib/client';
import { useSession } from '@/components/Session';
import {
  Empty, Eyebrow, Notice, Panel, SectionTitle, Skeleton, cx,
} from '@/components/ui';

type Scope = 'daily' | 'alltime';

export default function LeaderboardPage() {
  const { user } = useSession();
  const [scope, setScope] = React.useState<Scope>('daily');
  const [page, setPage] = React.useState<{
    scope: Scope; rows: LeaderRow[]; yourRank: number | null; total: number;
  } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await api.get<{
          rows: LeaderRow[]; yourRank: number | null; total: number;
        }>(`/api/leaderboard?scope=${scope}&limit=50`);
        if (alive) setPage({ scope, ...data });
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load the leaderboard.');
      }
    })();
    return () => { alive = false; };
  }, [scope]);

  // A page fetched for the other tab is stale, so it reads as "still loading"
  // rather than briefly showing the wrong board.
  const fresh = page && page.scope === scope ? page : null;
  const rows = fresh?.rows ?? null;
  const yourRank = fresh?.yourRank ?? null;
  const total = fresh?.total ?? 0;

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:py-12">
      <SectionTitle
        eyebrow="Standing"
        title="Leaderboard"
        hint={
          scope === 'daily'
            ? 'Today’s completed Daily Deep Dives, by score. Everyone played the same seven prompts.'
            : 'Lifetime standing, by total XP across every mode.'
        }
      />

      <div className="mb-6 inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
        {(['daily', 'alltime'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setScope(s)}
            aria-pressed={scope === s}
            className={cx(
              'rounded-lg px-4 py-2 text-xs font-medium transition-colors duration-200',
              scope === s ? 'bg-violet/85 text-white' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {s === 'daily' ? 'Today' : 'All time'}
          </button>
        ))}
      </div>

      {error && <div className="mb-6"><Notice>{error}</Notice></div>}

      {user && yourRank !== null && (
        <Panel className="mb-5 flex items-center justify-between px-5 py-4">
          <div>
            <Eyebrow>Your position</Eyebrow>
            <p className="numeral mt-1 text-xl text-violet-soft">#{yourRank}</p>
          </div>
          <p className="text-xs text-ink-3">
            of {total.toLocaleString()} {scope === 'daily' ? 'runs today' : 'players'}
          </p>
        </Panel>
      )}

      {rows === null ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-14" />)}
        </div>
      ) : rows.length === 0 ? (
        <Empty>
          <Trophy size={18} className="mx-auto mb-3 text-ink-3" />
          {scope === 'daily'
            ? 'No completed runs today yet.'
            : 'No players ranked yet.'}
        </Empty>
      ) : (
        <Panel className="divide-y divide-white/[0.06]">
          {rows.map((r, i) => (
            <motion.div
              key={`${r.rank}-${r.displayName}`}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(i, 14) * 0.025, duration: 0.35 }}
              className={cx(
                'flex items-center gap-4 px-5 py-4',
                r.isYou && 'bg-violet/[0.09]',
              )}
            >
              <span
                className={cx(
                  'numeral w-8 shrink-0 text-sm',
                  r.rank === 1 ? 'text-warn'
                    : r.rank <= 3 ? 'text-ink-2'
                      : 'text-ink-3',
                )}
              >
                {r.rank}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">
                  {r.displayName}
                  {r.isYou && <span className="ml-2 text-xs text-violet-soft">you</span>}
                </p>
                <p className="eyebrow leading-tight">Lv {r.level} · {r.title}</p>
              </div>
              <span className="numeral shrink-0 text-base text-ink">
                {r.score.toLocaleString()}
              </span>
            </motion.div>
          ))}
        </Panel>
      )}

      <p className="mt-6 text-xs leading-relaxed text-ink-3">
        Only display names appear here. Email addresses are never exposed by the
        leaderboard, to anyone.
      </p>
    </div>
  );
}
