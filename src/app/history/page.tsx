'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api, ApiError, type ProfilePayload } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import {
  Empty, LinkButton, Notice, Panel, Pill, SectionTitle, Skeleton, cx,
} from '@/components/ui';

const MODE_LABEL: Record<string, string> = {
  daily: 'Daily Deep Dive',
  discipline: 'Discipline Wars',
  endless: 'Endless Exploration',
  expert: 'Expert Mode',
};

export default function HistoryPage() {
  const { user, loading } = useRequireUser('/history');
  const [data, setData] = React.useState<ProfilePayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      try {
        const p = await api.get<ProfilePayload>('/api/profile');
        if (alive) setData(p);
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load your history.');
      }
    })();
    return () => { alive = false; };
  }, [user]);

  if (loading || !user || !data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-5 py-14">
        <Skeleton className="h-8 w-44" />
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16" />)}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:py-12">
      <SectionTitle
        eyebrow="Your runs"
        title="Game history"
        hint="The thirty most recent completed runs. Open one to see every round and the rarity of each answer."
      />

      {error && <div className="mb-6"><Notice>{error}</Notice></div>}

      {data.history.length === 0 ? (
        <Empty>
          <p className="mb-4">No completed runs yet.</p>
          <LinkButton href="/play">Start one <ArrowRight size={14} /></LinkButton>
        </Empty>
      ) : (
        <Panel className="divide-y divide-white/[0.06]">
          {data.history.map((g) => {
            const pct = data.maxScore > 0 ? g.totalScore / data.maxScore : 0;
            return (
              <Link
                key={g.id}
                href={`/results/${g.id}`}
                className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-ink">
                      {MODE_LABEL[g.mode] ?? g.mode}
                    </span>
                    {g.mode === 'daily' && g.dayKey && (
                      <Pill tone="violet">{g.dayKey}</Pill>
                    )}
                  </div>
                  <p className="eyebrow mt-1.5">
                    {g.finishedAt
                      ? new Date(g.finishedAt).toLocaleString(undefined, {
                        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                      })
                      : 'Unfinished'}
                  </p>
                </div>
                <span
                  className={cx(
                    'numeral shrink-0 text-base',
                    pct >= 0.7 ? 'text-violet-soft' : pct >= 0.4 ? 'text-ink' : 'text-ink-2',
                  )}
                >
                  {g.totalScore}
                  <span className="text-xs text-ink-3"> / {data.maxScore}</span>
                </span>
                <ArrowRight size={14} className="shrink-0 text-ink-3" />
              </Link>
            );
          })}
        </Panel>
      )}
    </div>
  );
}
