'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, CornerDownLeft, Crown, DoorOpen, Trophy } from 'lucide-react';
import { api, ApiError } from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import Countdown from '@/components/Countdown';
import {
  Button, Empty, Eyebrow, LinkButton, Notice, Panel, Pill, Skeleton, cx,
} from '@/components/ui';
import { DISCIPLINE_META, type Discipline } from '@/data/questions/types';

/**
 * A room.
 *
 * The client polls `/api/arena/state` and renders whatever it is told. It
 * does not decide when a round ends, does not advance the match, and never
 * sees another player's answer while that round is still live.
 */

interface ArenaPlayer {
  userId: string;
  displayName: string;
  level: number;
  score: number;
  ready: boolean;
  isYou: boolean;
  isHost: boolean;
  answeredThisRound: boolean;
  lastRound: { points: number; rarity: number; canonical: string | null } | null;
}

interface ArenaState {
  matchId: string;
  code: string;
  status: string;
  topic: string | null;
  roundCount: number;
  currentRound: number;
  isHost: boolean;
  canStart: boolean;
  players: ArenaPlayer[];
  question: {
    id: string; prompt: string; discipline: string; difficulty: number;
    inclusion: string; exclusion: string;
  } | null;
  remainingMs: number;
  roundMs: number;
  fullCreditMs: number;
  yourResult: { points: number; rarity: number; canonical: string | null } | null;
  scoringVersion: string;
}

const POLL_MS = 1_500;

export default function RoomPage() {
  const { user, loading } = useRequireUser();
  const router = useRouter();
  const params = useParams<{ code: string }>();
  const code = (params?.code ?? '').toUpperCase();

  const [matchId, setMatchId] = React.useState<string | null>(null);
  const [state, setState] = React.useState<ArenaState | null>(null);
  const [fatal, setFatal] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);

  const [answer, setAnswer] = React.useState('');
  const [suggestion, setSuggestion] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const roundSeen = React.useRef(-2);

  // -- resolve the code once ---------------------------------------------
  React.useEffect(() => {
    if (!user || !code) return;
    let alive = true;
    (async () => {
      try {
        const r = await api.post<{ matchId: string }>('/api/arena/join', { code });
        if (alive) setMatchId(r.matchId);
      } catch (e) {
        if (alive) setFatal(e instanceof ApiError ? e.message : 'Could not open that room.');
      }
    })();
    return () => { alive = false; };
  }, [user, code]);

  // -- poll ---------------------------------------------------------------
  React.useEffect(() => {
    if (!matchId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;

    const pump = async () => {
      try {
        const s = await api.get<ArenaState>(
          `/api/arena/state?matchId=${encodeURIComponent(matchId)}`,
        );
        if (!alive) return;
        setState(s);
        if (s.status === 'complete') return; // stop polling a finished match
      } catch (e) {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 409) {
          setFatal(e.message);
          return;
        }
        // A transient failure is not worth a banner: the next poll will fix it.
      }
      if (alive) timer = setTimeout(() => { void pump(); }, POLL_MS);
    };

    void pump();
    return () => { alive = false; clearTimeout(timer); };
  }, [matchId]);

  // Clear the input when the room moves to a new question.
  const currentRound = state?.currentRound ?? -2;
  React.useEffect(() => {
    if (currentRound === roundSeen.current) return;
    roundSeen.current = currentRound;
    setAnswer('');
    setSuggestion(null);
    setNote(null);
    if (currentRound >= 0) window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [currentRound]);

  // -- actions ------------------------------------------------------------
  async function send(text: string, confirmed?: string) {
    if (!matchId || busy || !state) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await api.post<{
        accepted: boolean; suggestion?: string; locked?: boolean;
        points?: number; stale?: boolean;
      }>('/api/arena/submit', {
        matchId,
        answer: trimmed,
        round: state.currentRound,
        ...(confirmed ? { confirmedSuggestion: confirmed } : {}),
      });
      if (r.suggestion) { setSuggestion(r.suggestion); return; }
      setSuggestion(null);
      if (r.stale) {
        setNote('That round closed before your answer arrived.');
        setAnswer('');
      } else if (!r.accepted) {
        setNote(`\u201C${trimmed}\u201D is not an accepted answer here.`);
        setAnswer('');
        inputRef.current?.focus();
      }
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : 'Could not submit that answer.');
    } finally {
      setBusy(false);
    }
  }

  async function act(path: string, payload: Record<string, unknown>) {
    if (!matchId) return;
    setNote(null);
    try {
      await api.post(path, { matchId, ...payload });
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : 'That did not work.');
    }
  }

  async function leave() {
    if (matchId) await api.post('/api/arena/leave', { matchId }).catch(() => {});
    router.push('/arena');
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setNote('Could not reach the clipboard.');
    }
  }

  // -- render -------------------------------------------------------------
  if (fatal) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <Notice>{fatal}</Notice>
        <div className="mt-5">
          <LinkButton href="/arena" tone="ghost">Back to the Arena</LinkButton>
        </div>
      </div>
    );
  }

  if (loading || !user || !state) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-5 py-14">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const me = state.players.find((p) => p.isYou);
  const ranked = [...state.players].sort((a, b) => b.score - a.score);
  const meta = state.question
    ? DISCIPLINE_META[state.question.discipline as Discipline]
    : null;

  return (
    <div className="mx-auto max-w-3xl px-5 pb-20 pt-8 sm:pt-10">
      {/* ---------------------------------------------------------- head */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Eyebrow>Room</Eyebrow>
          <button
            onClick={() => void copyCode()}
            className="numeral flex items-center gap-2 rounded-lg border border-white/12 px-3 py-1.5 text-sm tracking-[0.3em] text-ink transition-colors hover:border-white/25"
            aria-label="Copy the room code"
          >
            {code}
            {copied ? <Check size={12} className="text-good" /> : <Copy size={12} className="text-ink-3" />}
          </button>
        </div>
        <button
          onClick={() => void leave()}
          className="flex items-center gap-1.5 text-xs text-ink-3 transition-colors hover:text-ink-2"
        >
          <DoorOpen size={13} /> Leave
        </button>
      </div>

      {note && <div className="mb-5"><Notice tone="warn">{note}</Notice></div>}

      {/* --------------------------------------------------------- lobby */}
      {state.status === 'lobby' && (
        <>
          <Panel lit className="px-6 py-7">
            <h1 className="display text-2xl text-ink">Waiting for players</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              {state.players.length} of 8 in the room. Everyone marks themselves
              ready, then the host starts it. All seven rounds run on one shared
              clock.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                tone={me?.ready ? 'ghost' : 'primary'}
                onClick={() => void act('/api/arena/ready', { ready: !me?.ready })}
              >
                {me?.ready ? 'Not ready' : 'I am ready'}
              </Button>
              {state.isHost && (
                <Button
                  disabled={!state.canStart}
                  onClick={() => void act('/api/arena/start', {})}
                >
                  Start the match
                </Button>
              )}
            </div>

            {state.isHost && !state.canStart && (
              <p className="mt-4 text-xs text-ink-3">
                {state.players.length < 2
                  ? 'A match needs at least two players.'
                  : 'Waiting for everybody to be ready.'}
              </p>
            )}
          </Panel>

          <div className="mt-5">
            <Eyebrow className="mb-3">In the room</Eyebrow>
            <Panel className="divide-y divide-white/[0.06]">
              {state.players.map((p) => (
                <div key={p.userId} className="flex items-center gap-3 px-5 py-3.5">
                  <span
                    className={cx(
                      'h-2 w-2 shrink-0 rounded-full',
                      p.ready ? 'bg-good' : 'bg-white/20',
                    )}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {p.displayName}
                    {p.isYou && <span className="ml-2 text-xs text-violet-soft">you</span>}
                  </span>
                  {p.isHost && <Crown size={13} className="shrink-0 text-warn" />}
                  <span className="eyebrow shrink-0">Lv {p.level}</span>
                </div>
              ))}
            </Panel>
          </div>
        </>
      )}

      {/* -------------------------------------------------------- running */}
      {state.status === 'running' && state.question && (
        <>
          <div className="mb-6 flex items-center gap-3">
            <div className="flex flex-1 items-center gap-1.5" aria-hidden="true">
              {Array.from({ length: state.roundCount }, (_, i) => (
                <span
                  key={i}
                  className={cx(
                    'h-[3px] flex-1 rounded-full transition-colors duration-500',
                    i < state.currentRound ? 'bg-violet/70'
                      : i === state.currentRound ? 'bg-violet' : 'bg-white/10',
                  )}
                />
              ))}
            </div>
            <span className="numeral shrink-0 text-xs text-ink-3">
              {state.currentRound + 1} / {state.roundCount}
            </span>
          </div>

          <div className="mb-5 flex flex-wrap items-center gap-2.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[0.65rem] uppercase tracking-[0.14em]"
              style={{ borderColor: `${meta?.accent}66`, color: meta?.accent }}
            >
              <span aria-hidden="true">{meta?.glyph}</span>
              {meta?.label ?? state.question.discipline}
            </span>
            <span className="eyebrow">Depth tier {state.question.difficulty}</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.h1
              key={state.currentRound}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.4 }}
              className="display text-[1.5rem] leading-snug text-ink sm:text-[1.9rem]"
            >
              {state.question.prompt}
            </motion.h1>
          </AnimatePresence>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Panel className="px-4 py-3.5">
              <Eyebrow>Counts</Eyebrow>
              <p className="mt-1.5 text-[0.82rem] leading-relaxed text-ink-2">{state.question.inclusion}</p>
            </Panel>
            <Panel className="px-4 py-3.5">
              <Eyebrow>Does not count</Eyebrow>
              <p className="mt-1.5 text-[0.82rem] leading-relaxed text-ink-2">{state.question.exclusion}</p>
            </Panel>
          </div>

          <Panel lit className="mt-6 px-5 py-5 sm:px-6">
            <Countdown
              key={state.currentRound}
              remainingMs={state.remainingMs}
              roundMs={state.roundMs}
              fullCreditMs={state.fullCreditMs}
              onExpire={() => { /* the server advances the room, not the client */ }}
              frozen={Boolean(state.yourResult)}
            />

            {state.yourResult ? (
              <div className="mt-5 rounded-xl border border-good/25 bg-good/[0.06] px-4 py-4">
                <p className="text-sm text-good">
                  Locked in: <span className="text-ink">{state.yourResult.canonical}</span>
                </p>
                <p className="numeral mt-2 text-2xl text-violet-soft">
                  +{state.yourResult.points}
                  <span className="ml-2 text-xs text-ink-3">
                    rarity {Math.round(state.yourResult.rarity)}
                  </span>
                </p>
                <p className="mt-2 text-xs text-ink-3">
                  Waiting for the round to end. One answer per player per round.
                </p>
              </div>
            ) : (
              <>
                <form
                  className="mt-5"
                  onSubmit={(e) => { e.preventDefault(); void send(answer); }}
                >
                  <label htmlFor="arena-answer" className="sr-only">Your answer</label>
                  <div className="flex gap-2.5">
                    <input
                      id="arena-answer"
                      ref={inputRef}
                      value={answer}
                      onChange={(e) => { setAnswer(e.target.value); setSuggestion(null); }}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      maxLength={200}
                      placeholder="Type an answer…"
                      className="w-full rounded-xl border border-rule bg-abyss/80 px-4 py-3.5 text-[1.05rem] text-ink
                                 placeholder:text-ink-3 transition-colors focus:border-violet/70 focus:bg-abyss"
                    />
                    <Button type="submit" busy={busy} className="shrink-0 px-5">
                      <CornerDownLeft size={15} />
                      <span className="hidden sm:inline">Submit</span>
                    </Button>
                  </div>
                </form>

                {suggestion && (
                  <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-cyan/25 bg-cyan/[0.06] px-4 py-3">
                    <p className="text-sm text-cyan-soft">
                      Did you mean <span className="font-medium text-ink">{suggestion}</span>?
                    </p>
                    <div className="ml-auto flex gap-2">
                      <Button tone="ghost" className="px-3 py-1.5 text-xs" onClick={() => setSuggestion(null)}>
                        No
                      </Button>
                      <Button className="px-3 py-1.5 text-xs" busy={busy}
                        onClick={() => void send(suggestion, suggestion)}>
                        Yes
                      </Button>
                    </div>
                  </div>
                )}

                <p className="mt-4 text-xs text-ink-3">
                  Unlimited attempts until one lands. The first accepted answer
                  is final for this round.
                </p>
              </>
            )}
          </Panel>

          {/* live standings, without anyone's current answer */}
          <div className="mt-6">
            <Eyebrow className="mb-3">Standings</Eyebrow>
            <Panel className="divide-y divide-white/[0.06]">
              {ranked.map((p, i) => (
                <div
                  key={p.userId}
                  className={cx('flex items-center gap-3 px-5 py-3', p.isYou && 'bg-violet/[0.07]')}
                >
                  <span className="numeral w-5 shrink-0 text-xs text-ink-3">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {p.displayName}
                    {p.isYou && <span className="ml-2 text-xs text-violet-soft">you</span>}
                  </span>
                  {p.answeredThisRound ? (
                    <Pill tone="good"><Check size={10} /> in</Pill>
                  ) : (
                    <Pill>thinking</Pill>
                  )}
                  <span className="numeral w-12 shrink-0 text-right text-sm text-ink">{p.score}</span>
                </div>
              ))}
            </Panel>
          </div>
        </>
      )}

      {/* ------------------------------------------------------- complete */}
      {state.status === 'complete' && (
        <>
          <Panel lit className="px-6 py-8 text-center">
            <Trophy size={22} className="mx-auto text-warn" />
            <h1 className="display mt-4 text-2xl text-ink">
              {ranked[0]?.isYou ? 'You took the room' : `${ranked[0]?.displayName} took the room`}
            </h1>
            <p className="numeral mt-4 text-5xl text-violet-soft">{me?.score ?? 0}</p>
            <p className="mt-2 text-sm text-ink-3">your score, out of {state.roundCount * 100}</p>
          </Panel>

          <div className="mt-6">
            <Eyebrow className="mb-3">Final standings</Eyebrow>
            <Panel className="divide-y divide-white/[0.06]">
              {ranked.map((p, i) => (
                <div
                  key={p.userId}
                  className={cx('flex items-center gap-3 px-5 py-3.5', p.isYou && 'bg-violet/[0.07]')}
                >
                  <span
                    className={cx(
                      'numeral w-6 shrink-0 text-sm',
                      i === 0 ? 'text-warn' : 'text-ink-3',
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {p.displayName}
                    {p.isYou && <span className="ml-2 text-xs text-violet-soft">you</span>}
                  </span>
                  <span className="numeral shrink-0 text-base text-ink">{p.score}</span>
                </div>
              ))}
            </Panel>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href="/arena" tone="ghost">Back to the Arena</LinkButton>
            <LinkButton href="/dashboard">Dashboard</LinkButton>
          </div>

          <p className="mt-6 text-xs text-ink-3">
            Scored with engine version{' '}
            <span className="numeral text-ink-2">{state.scoringVersion}</span>, the
            same one every other mode uses.
          </p>
        </>
      )}

      {state.status === 'abandoned' && (
        <Empty>Everybody left this room.</Empty>
      )}
    </div>
  );
}
