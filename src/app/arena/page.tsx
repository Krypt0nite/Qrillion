'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Swords, Users, RefreshCw } from 'lucide-react';
import { api, ApiError } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import {
  Button, Empty, Eyebrow, Field, Notice, Panel, Pill, SectionTitle, Skeleton, cx,
} from '@/components/ui';
import { DISCIPLINES, DISCIPLINE_META, type Discipline } from '@/data/questions/types';

interface Lobby {
  code: string;
  topic: string | null;
  players: number;
  maxPlayers: number;
  hostName: string;
  createdAt: string;
}

export default function ArenaPage() {
  const { user, loading } = useRequireUser('/arena');
  const router = useRouter();

  const [lobbies, setLobbies] = React.useState<Lobby[] | null>(null);
  const [code, setCode] = React.useState('');
  const [topic, setTopic] = React.useState<Discipline | 'mixed'>('mixed');
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      try {
        const d = await api.get<{ lobbies: Lobby[] }>('/api/arena/lobbies');
        if (alive) setLobbies(d.lobbies);
      } catch {
        if (alive) setLobbies([]);
      }
    })();
    return () => { alive = false; };
  }, [user, tick]);

  async function create() {
    setBusy('create');
    setError(null);
    try {
      const r = await api.post<{ code: string }>('/api/arena/create',
        topic === 'mixed' ? {} : { topic });
      router.push(`/arena/${r.code}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open a room.');
      setBusy(null);
    }
  }

  async function join(raw: string) {
    const c = raw.trim().toUpperCase();
    if (c.length < 4) return;
    setBusy(`join:${c}`);
    setError(null);
    try {
      const r = await api.post<{ code: string }>('/api/arena/join', { code: c });
      router.push(`/arena/${r.code}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not join that room.');
      setBusy(null);
    }
  }

  if (loading || !user) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-5 py-14">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
      <SectionTitle
        eyebrow="Multiplayer"
        title="Arena"
        hint="Everyone in the room gets the same question and the same sixty seconds. The clock is one row in the database, shared by the whole table, so nobody's connection can lengthen a round."
      />

      {error && <div className="mb-6"><Notice>{error}</Notice></div>}

      <div className="grid gap-4 md:grid-cols-2">
        {/* ----------------------------------------------------- create */}
        <Panel lit className="flex flex-col px-6 py-6">
          <Swords size={19} className="text-violet-soft" />
          <h3 className="display mt-4 text-lg text-ink">Open a room</h3>
          <p className="mt-2 text-[0.85rem] leading-relaxed text-ink-3">
            Seven rounds, up to eight players. You get a code to pass on.
          </p>

          <div className="mt-5">
            <Eyebrow className="mb-2.5">Field</Eyebrow>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={topic === 'mixed'}
                onClick={() => setTopic('mixed')}
                className={cx(
                  'rounded-lg border px-3 py-1.5 text-xs transition-all',
                  topic === 'mixed'
                    ? 'border-violet/70 bg-violet/15 text-ink'
                    : 'border-white/10 text-ink-3 hover:text-ink-2',
                )}
              >
                All six
              </button>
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
                      'rounded-lg border px-3 py-1.5 text-xs transition-all',
                      on ? 'text-ink' : 'border-white/10 text-ink-3 hover:text-ink-2',
                    )}
                    style={on ? { background: `${meta.accent}22`, borderColor: `${meta.accent}88` } : undefined}
                  >
                    <span className="mr-1.5" aria-hidden="true">{meta.glyph}</span>
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto pt-6">
            <Button busy={busy === 'create'} onClick={() => void create()} className="w-full py-3">
              Open the room <ArrowRight size={15} />
            </Button>
          </div>
        </Panel>

        {/* ------------------------------------------------------- join */}
        <Panel className="flex flex-col px-6 py-6">
          <Users size={19} className="text-cyan-soft" />
          <h3 className="display mt-4 text-lg text-ink">Join with a code</h3>
          <p className="mt-2 text-[0.85rem] leading-relaxed text-ink-3">
            Six characters, from whoever opened the room.
          </p>

          <form
            className="mt-5"
            onSubmit={(e) => { e.preventDefault(); void join(code); }}
          >
            <Field
              label="Room code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={12}
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. K7Q2MX"
              className="numeral tracking-[0.3em] uppercase"
            />
            <Button
              type="submit"
              tone="ghost"
              busy={busy?.startsWith('join') ?? false}
              disabled={code.trim().length < 4}
              className="mt-4 w-full py-3"
            >
              Join
            </Button>
          </form>
        </Panel>
      </div>

      {/* --------------------------------------------------- open rooms */}
      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <Eyebrow>Rooms waiting</Eyebrow>
          <button
            onClick={() => { setLobbies(null); setTick((t) => t + 1); }}
            className="flex items-center gap-1.5 text-xs text-ink-3 transition-colors hover:text-ink-2"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>

        {lobbies === null ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
          </div>
        ) : lobbies.length === 0 ? (
          <Empty>No rooms are waiting. Open one and share the code.</Empty>
        ) : (
          <Panel className="divide-y divide-white/[0.06]">
            {lobbies.map((l, i) => {
              const meta = l.topic ? DISCIPLINE_META[l.topic as Discipline] : null;
              return (
                <motion.div
                  key={l.code}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(i, 8) * 0.03, duration: 0.3 }}
                  className="flex items-center gap-4 px-5 py-4"
                >
                  <span className="numeral text-base tracking-[0.25em] text-ink">{l.code}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-ink-3">
                      {l.hostName}&rsquo;s room
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <Pill>{l.players} / {l.maxPlayers}</Pill>
                      {meta && <Pill tone="cyan">{meta.label}</Pill>}
                    </div>
                  </div>
                  <Button
                    tone="ghost"
                    className="px-4 py-2 text-xs"
                    busy={busy === `join:${l.code}`}
                    onClick={() => void join(l.code)}
                  >
                    Join
                  </Button>
                </motion.div>
              );
            })}
          </Panel>
        )}
      </section>

      <p className="mt-8 text-xs leading-relaxed text-ink-3">
        Arena answers count towards the same rarity statistics as every other
        mode. An answer is no rarer for having been given in a room of eight.
      </p>
    </div>
  );
}
