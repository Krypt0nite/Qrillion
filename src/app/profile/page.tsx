'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { api, ApiError, type ProfilePayload } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import {
  Eyebrow, Meter, Notice, Panel, Pill, SectionTitle, Skeleton, Stat, cx,
} from '@/components/ui';
import { DISCIPLINE_META, type Discipline } from '@/data/questions/types';

export default function ProfilePage() {
  const { user, loading } = useRequireUser('/profile');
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
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load your profile.');
      }
    })();
    return () => { alive = false; };
  }, [user]);

  if (loading || !user || !data) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-5 py-14">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const prog = data.user.progress;
  const unlocked = data.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
      {error && <div className="mb-6"><Notice>{error}</Notice></div>}

      {/* -------------------------------------------------------- header */}
      <Panel lit className="px-6 py-7 sm:px-8">
        <Eyebrow>Player</Eyebrow>
        <h1 className="display mt-2 text-2xl text-ink sm:text-3xl">{user.displayName}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill tone="violet">Level {user.level}</Pill>
          <Pill>{user.title}</Pill>
          <Pill tone="cyan">{user.xp.toLocaleString()} XP</Pill>
        </div>

        {prog?.next ? (
          <div className="mt-6 max-w-md">
            <div className="mb-2 flex items-baseline justify-between text-xs text-ink-3">
              <span>{prog.into.toLocaleString()} / {prog.span.toLocaleString()} XP</span>
              <span>Next: {prog.next.title}</span>
            </div>
            <Meter value={prog.into} max={prog.span} label="Progress to next level" />
          </div>
        ) : (
          <p className="mt-5 text-sm text-ink-3">
            Singularity. There is no level above this one.
          </p>
        )}
      </Panel>

      {/* --------------------------------------------------------- stats */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Personal best" value={data.personalBest} sub={`of ${data.maxScore}`} />
        <Stat label="Runs completed" value={data.gamesPlayed} />
        <Stat label="Global rank" value={`#${data.globalRank}`} sub="by lifetime XP" />
        <Stat
          label="Streak"
          value={user.streakCurrent}
          sub={`best ${user.streakBest}`}
        />
      </div>

      {/* ------------------------------------------------------- mastery */}
      <section className="mt-12">
        <SectionTitle
          eyebrow="Fields"
          title="Discipline mastery"
          hint="Points earned per field, and the rarest answer you have landed in each."
        />
        {data.mastery.length === 0 ? (
          <Panel className="px-6 py-8 text-center text-sm text-ink-3">
            No field opened yet. One correct answer is all it takes.
          </Panel>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {data.mastery.map((m) => {
              const meta = DISCIPLINE_META[m.discipline as Discipline];
              const top = data.mastery[0]?.xp ?? 1;
              return (
                <Panel
                  key={m.discipline}
                  className="px-5 py-5"
                  style={{ borderLeft: `2px solid ${meta?.accent ?? 'var(--color-rule)'}` }}
                >
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden="true">{meta?.glyph}</span>
                    <h3 className="text-sm text-ink">{meta?.label ?? m.discipline}</h3>
                  </div>
                  <p className="numeral mt-3 text-xl text-ink">{m.xp.toLocaleString()}</p>
                  <p className="mt-1 text-xs text-ink-3">
                    {m.roundsWon} answer{m.roundsWon === 1 ? '' : 's'} landed · rarest{' '}
                    {Math.round(m.bestRarity)}
                  </p>
                  <Meter className="mt-4" value={m.xp} max={top} label={`${meta?.label} mastery`} />
                </Panel>
              );
            })}
          </div>
        )}
      </section>

      {/* -------------------------------------------------- achievements */}
      <section className="mt-12">
        <SectionTitle
          eyebrow={`${unlocked} of ${data.achievements.length} unlocked`}
          title="Achievements"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {data.achievements.map((a, i) => (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ delay: Math.min(i, 10) * 0.03, duration: 0.4 }}
            >
              <Panel
                className={cx(
                  'flex h-full items-start gap-3.5 px-5 py-4',
                  !a.unlocked && 'opacity-55',
                )}
                lit={a.unlocked}
              >
                <span className="mt-0.5 text-lg" aria-hidden="true">
                  {a.unlocked ? a.icon : <Lock size={15} className="text-ink-3" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink">{a.name}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-3">{a.description}</p>
                  {a.unlocked && a.unlockedAt && (
                    <p className="eyebrow mt-2">
                      {new Date(a.unlockedAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <span className="numeral shrink-0 text-xs text-ink-3">
                  +{a.xpReward}
                </span>
              </Panel>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
