'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Flame, Trophy, Target, Gauge } from 'lucide-react';
import { api, ApiError, type LeaderRow, type ProfilePayload } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import { GuestBanner } from '@/components/GuestBanner';
import {
  Button, Eyebrow, Empty, LinkButton, Meter, Notice, Panel, Pill, Skeleton, Stat, cx,
} from '@/components/ui';
import { DISCIPLINE_META, type Discipline } from '@/data/questions/types';

/** UTC day key, matching the server's definition exactly. */
function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function Dashboard() {
  const { user, loading } = useRequireUser('/dashboard');
  const router = useRouter();

  const [profile, setProfile] = React.useState<ProfilePayload | null>(null);
  const [board, setBoard] = React.useState<LeaderRow[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [starting, setStarting] = React.useState(false);

  React.useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      try {
        const [p, b] = await Promise.all([
          api.get<ProfilePayload>('/api/profile'),
          api.get<{ rows: LeaderRow[] }>('/api/leaderboard?scope=daily&limit=5'),
        ]);
        if (!alive) return;
        setProfile(p);
        setBoard(b.rows);
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : 'Could not load your dashboard.');
      }
    })();
    return () => { alive = false; };
  }, [user]);

  const today = todayKey();
  const todaysGame = profile?.history.find((g) => g.mode === 'daily' && g.dayKey === today);
  const done = Boolean(todaysGame);

  async function startDaily() {
    setStarting(true);
    setError(null);
    try {
      const r = await api.post<{ gameId: string }>('/api/game/start', { mode: 'daily' });
      router.push(`/play/${r.gameId}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start the run.');
      setStarting(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-5 py-12">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <div className="grid gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
      </div>
    );
  }

  const prog = user.progress;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
      {error && <div className="mb-6"><Notice>{error}</Notice></div>}

      <GuestBanner className="mb-6" />

      {/* ------------------------------------------------------- greeting */}
      <div className="mb-8">
        <Eyebrow>{new Date().toLocaleDateString(undefined, {
          weekday: 'long', month: 'long', day: 'numeric',
        })}</Eyebrow>
        <h1 className="display mt-2 text-3xl text-ink sm:text-[2.1rem]">
          {user.displayName}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Pill tone="violet">Level {user.level}</Pill>
          <Pill>{user.title}</Pill>
          {user.streakCurrent > 0 && (
            <Pill tone="warn"><Flame size={11} /> {user.streakCurrent} day streak</Pill>
          )}
        </div>
        {prog?.next && (
          <div className="mt-5 max-w-sm">
            <div className="mb-2 flex items-baseline justify-between text-xs">
              <span className="text-ink-3">
                {prog.into.toLocaleString()} / {prog.span.toLocaleString()} XP
              </span>
              <span className="text-ink-3">
                Next: {prog.next.title} · Lv {prog.next.level}
              </span>
            </div>
            <Meter value={prog.into} max={prog.span} label="Progress to next level" />
          </div>
        )}
      </div>

      {/* ----------------------------------------------------- daily card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <Panel lit className="relative overflow-hidden px-6 py-7 sm:px-8 sm:py-9">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-40 blur-3xl"
            style={{ background: 'radial-gradient(circle, rgba(124,92,255,0.5), transparent 70%)' }}
          />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Eyebrow>Daily Deep Dive · {today}</Eyebrow>
              <h2 className="display mt-3 text-2xl text-ink sm:text-3xl">
                {done ? 'Today\u2019s descent is complete' : 'Seven rounds. One descent.'}
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-2">
                {done
                  ? 'Everyone plays the same seven prompts today. Compare where your answers landed.'
                  : 'One question per depth tier, each deeper than the last. Sixty seconds a round, forty of them free of any deduction.'}
              </p>
            </div>
            <div className="shrink-0">
              {done && todaysGame ? (
                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <p className="numeral text-3xl text-violet-soft">
                    {todaysGame.totalScore}
                    <span className="text-base text-ink-3"> / {profile?.maxScore ?? 700}</span>
                  </p>
                  <LinkButton href={`/results/${todaysGame.id}`} tone="ghost">
                    See the breakdown <ArrowRight size={15} />
                  </LinkButton>
                </div>
              ) : (
                <Button onClick={() => void startDaily()} busy={starting} className="px-7 py-3.5">
                  Descend <ArrowRight size={16} />
                </Button>
              )}
            </div>
          </div>
        </Panel>
      </motion.div>

      {/* ----------------------------------------------------------- stats */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {profile ? (
          <>
            <Stat
              label="Personal best"
              value={`${profile.personalBest}`}
              sub={`out of ${profile.maxScore}`}
            />
            <Stat label="Runs completed" value={profile.gamesPlayed} />
            <Stat
              label="Global rank"
              value={`#${profile.globalRank}`}
              sub="by lifetime XP"
            />
            <Stat
              label="Best streak"
              value={user.streakBest}
              sub={user.streakBest === 1 ? 'day' : 'days'}
            />
          </>
        ) : (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[6.5rem]" />)
        )}
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        {/* ------------------------------------------------------ mastery */}
        <section>
          <Eyebrow className="mb-4">Discipline mastery</Eyebrow>
          {profile ? (
            profile.mastery.length === 0 ? (
              <Empty>Nothing yet. Your first correct answer opens a field.</Empty>
            ) : (
              <Panel className="divide-y divide-white/[0.06]">
                {profile.mastery.map((m) => {
                  const meta = DISCIPLINE_META[m.discipline as Discipline];
                  const top = profile.mastery[0]?.xp ?? 1;
                  return (
                    <div key={m.discipline} className="px-5 py-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                          <span aria-hidden="true">{meta?.glyph ?? '•'}</span>
                          <span className="text-sm text-ink">{meta?.label ?? m.discipline}</span>
                        </div>
                        <span className="numeral text-xs text-ink-3">
                          {m.roundsWon} solved · {m.xp} pts
                        </span>
                      </div>
                      <Meter
                        className="mt-3"
                        value={m.xp}
                        max={top}
                        label={`${meta?.label ?? m.discipline} mastery`}
                      />
                    </div>
                  );
                })}
              </Panel>
            )
          ) : (
            <Skeleton className="h-56" />
          )}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link href="/play" className="group">
              <Panel className="flex h-full items-center gap-3 px-5 py-4 transition-colors group-hover:border-white/20">
                <Target size={17} className="text-cyan-soft" />
                <div>
                  <p className="text-sm text-ink">Other modes</p>
                  <p className="text-xs text-ink-3">Discipline Wars, Endless, Expert</p>
                </div>
              </Panel>
            </Link>
            <Link href="/profile" className="group">
              <Panel className="flex h-full items-center gap-3 px-5 py-4 transition-colors group-hover:border-white/20">
                <Gauge size={17} className="text-violet-soft" />
                <div>
                  <p className="text-sm text-ink">Achievements</p>
                  <p className="text-xs text-ink-3">Track what you have unlocked</p>
                </div>
              </Panel>
            </Link>
          </div>
        </section>

        {/* -------------------------------------------------- leaderboard */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <Eyebrow>Today&rsquo;s leaders</Eyebrow>
            <Link href="/leaderboard" className="text-xs text-ink-3 transition-colors hover:text-ink-2">
              Full board
            </Link>
          </div>
          {board.length === 0 ? (
            <Empty>
              <Trophy size={18} className="mx-auto mb-3 text-ink-3" />
              Nobody has finished today&rsquo;s run yet. Be first.
            </Empty>
          ) : (
            <Panel className="divide-y divide-white/[0.06]">
              {board.map((r) => (
                <div
                  key={`${r.rank}-${r.displayName}`}
                  className={cx(
                    'flex items-center gap-4 px-5 py-3.5',
                    r.isYou && 'bg-violet/[0.08]',
                  )}
                >
                  <span className="numeral w-6 text-xs text-ink-3">{r.rank}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-ink">
                      {r.displayName}
                      {r.isYou && <span className="ml-2 text-xs text-violet-soft">you</span>}
                    </p>
                    <p className="eyebrow leading-tight">Lv {r.level} · {r.title}</p>
                  </div>
                  <span className="numeral text-sm text-ink">{r.score}</span>
                </div>
              ))}
            </Panel>
          )}
        </section>
      </div>
    </div>
  );
}
