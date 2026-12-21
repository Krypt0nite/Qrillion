'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CornerDownLeft, X } from 'lucide-react';
import {
  api, ApiError,
  type GameSummary, type PublicRound, type RevealPayload, type SubmitResult,
} from '@/lib/client';
import { useRequireUser } from '@/components/Session';
import Countdown from '@/components/Countdown';
import Reveal from '@/components/Reveal';
import { Button, Eyebrow, Mark, Notice, Panel, Skeleton, cx } from '@/components/ui';
import { DISCIPLINE_META, type Discipline } from '@/data/questions/types';

/**
 * A round of play.
 *
 * What this screen is NOT allowed to do, and does not:
 *   - decide whether an answer is right. It posts the text and renders what
 *     comes back.
 *   - decide when time is up. The clock is a readout; expiry is confirmed by
 *     the server, which will refuse to close a round that still has time.
 *   - know the answer pool. Nothing in this component ever receives it.
 */

type Phase = 'loading' | 'playing' | 'revealed' | 'error';

export default function RoundPage() {
  const { user, loading } = useRequireUser();
  const router = useRouter();
  const params = useParams<{ gameId: string }>();
  const gameId = params?.gameId ?? '';

  const [phase, setPhase] = React.useState<Phase>('loading');
  const [round, setRound] = React.useState<PublicRound | null>(null);
  const [reveal, setReveal] = React.useState<RevealPayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [answer, setAnswer] = React.useState('');
  const [suggestion, setSuggestion] = React.useState<string | null>(null);
  const [missNote, setMissNote] = React.useState<string | null>(null);
  const [attempts, setAttempts] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [advancing, setAdvancing] = React.useState(false);

  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const closing = React.useRef(false);

  // ------------------------------------------------------------- serving

  const serve = React.useCallback(async (index: number) => {
    setPhase('loading');
    setReveal(null);
    setAnswer('');
    setSuggestion(null);
    setMissNote(null);
    setAttempts([]);
    closing.current = false;
    try {
      const r = await api.post<PublicRound>('/api/game/round', { gameId, index });
      setRound(r);
      if (r.status === 'answered' || r.status === 'expired' || r.remainingMs <= 0) {
        // Resumed onto a round that is already settled: close it out rather
        // than showing a clock that has nothing left to run.
        const rev = await api.post<RevealPayload>('/api/game/expire', { gameId, index })
          .catch(() => null);
        if (rev) {
          setReveal(rev);
          setPhase('revealed');
          return;
        }
      }
      setPhase('playing');
      setAdvancing(false);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the round.');
      setPhase('error');
    }
  }, [gameId]);

  // Resume: find the first round that is still open. A refresh mid-round
  // therefore returns to the same question, with the original deadline.
  React.useEffect(() => {
    if (!user || !gameId) return;
    let alive = true;
    (async () => {
      try {
        const s = await api.get<GameSummary>(`/api/game/summary?gameId=${encodeURIComponent(gameId)}`);
        if (!alive) return;
        if (s.status === 'complete') {
          router.replace(`/results/${gameId}`);
          return;
        }
        const open = s.rounds.find((r) => r.status === 'pending' || r.status === 'active');
        await serve(open ? open.index : 0);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof ApiError ? e.message : 'Could not open this run.');
        setPhase('error');
      }
    })();
    return () => { alive = false; };
  }, [user, gameId, serve, router]);

  // ---------------------------------------------------------- submitting

  async function send(text: string, confirmed?: string) {
    if (!round || busy) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setBusy(true);
    setMissNote(null);
    try {
      const res = await api.post<SubmitResult>('/api/game/submit', {
        gameId,
        index: round.index,
        answer: trimmed,
        ...(confirmed ? { confirmedSuggestion: confirmed } : {}),
      });

      if (res.reveal) {
        setReveal(res.reveal);
        setPhase('revealed');
        return;
      }

      if (res.suggestion) {
        setSuggestion(res.suggestion);
        return;
      }

      // A plain miss. It costs nothing but the clock, and tells the player
      // nothing about the pool.
      setSuggestion(null);
      setAttempts((a) => (a.includes(trimmed) ? a : [...a, trimmed]));
      setMissNote(`“${trimmed}” is not an accepted answer here.`);
      setAnswer('');
      inputRef.current?.focus();
    } catch (e) {
      setMissNote(e instanceof ApiError ? e.message : 'Could not submit that answer.');
    } finally {
      setBusy(false);
    }
  }

  const onExpire = React.useCallback(async () => {
    if (!round || closing.current) return;
    closing.current = true;
    try {
      const rev = await api.post<RevealPayload>('/api/game/expire', {
        gameId, index: round.index,
      });
      setReveal(rev);
      setPhase('revealed');
    } catch {
      // The server may still think there is time left — a clock-skew gap of a
      // few hundred milliseconds. Submitting the typed text resolves it either
      // way, and the server decides which side of the deadline it fell.
      closing.current = false;
      await send(answer || '\u00A0');
    }
  }, [round, gameId, answer]); // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    if (!round) return;
    setAdvancing(true);
    if (round.index + 1 >= round.total) {
      router.push(`/results/${gameId}`);
      return;
    }
    void serve(round.index + 1);
  }

  // ------------------------------------------------------------- render

  if (loading || !user || (phase === 'loading' && !round)) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 px-5 py-16">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <Notice>{error ?? 'Something went wrong.'}</Notice>
        <div className="mt-5 flex gap-3">
          <Button tone="ghost" onClick={() => router.push('/dashboard')}>
            Back to dashboard
          </Button>
        </div>
      </div>
    );
  }

  if (!round) return null;

  const meta = DISCIPLINE_META[round.discipline as Discipline];
  const accent = meta?.accent ?? 'var(--color-violet)';

  return (
    <div className="mx-auto max-w-3xl px-5 pb-20 pt-8 sm:pt-10">
      {/* ------------------------------------------------------ progress */}
      <div className="mb-8 flex items-center justify-between gap-4">
        <button
          onClick={() => router.push('/dashboard')}
          className="flex items-center gap-2 text-ink-3 transition-colors hover:text-ink-2"
          aria-label="Leave the run"
        >
          <Mark size={20} />
        </button>

        <div className="flex flex-1 items-center gap-1.5" aria-hidden="true">
          {Array.from({ length: round.total }, (_, i) => (
            <span
              key={i}
              className={cx(
                'h-[3px] flex-1 rounded-full transition-colors duration-500',
                i < round.index ? 'bg-violet/70' : i === round.index ? 'bg-violet' : 'bg-white/10',
              )}
            />
          ))}
        </div>

        <span className="numeral shrink-0 text-xs text-ink-3">
          {round.index + 1} / {round.total}
        </span>
      </div>

      {/* ------------------------------------------------------ question */}
      <div className="mb-6 flex flex-wrap items-center gap-2.5">
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[0.65rem] uppercase tracking-[0.14em]"
          style={{ borderColor: `${accent}66`, color: accent }}
        >
          <span aria-hidden="true">{meta?.glyph}</span>
          {meta?.label ?? round.discipline}
        </span>
        <span className="eyebrow">Depth tier {round.difficulty}</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.h1
          key={round.index}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}
          className="display text-[1.6rem] leading-snug text-ink sm:text-[2rem]"
        >
          {round.prompt}
        </motion.h1>
      </AnimatePresence>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Panel className="px-4 py-3.5">
          <Eyebrow>Counts</Eyebrow>
          <p className="mt-1.5 text-[0.82rem] leading-relaxed text-ink-2">{round.inclusion}</p>
        </Panel>
        <Panel className="px-4 py-3.5">
          <Eyebrow>Does not count</Eyebrow>
          <p className="mt-1.5 text-[0.82rem] leading-relaxed text-ink-2">{round.exclusion}</p>
        </Panel>
      </div>

      {/* --------------------------------------------------------- play */}
      {phase === 'playing' && (
        <div className="mt-8">
          <Panel lit className="px-5 py-5 sm:px-6">
            <Countdown
              key={round.index}
              remainingMs={round.remainingMs}
              roundMs={round.roundMs}
              fullCreditMs={round.fullCreditMs}
              onExpire={() => void onExpire()}
            />

            <form
              className="mt-5"
              onSubmit={(e) => { e.preventDefault(); void send(answer); }}
            >
              <label htmlFor="answer" className="sr-only">Your answer</label>
              <div className="flex gap-2.5">
                <input
                  id="answer"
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

            {/* One correction, confirmed explicitly. Never auto-applied: the
                difference between a typo and a different answer is exactly
                what this game is about. */}
            <AnimatePresence>
              {suggestion && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-cyan/25 bg-cyan/[0.06] px-4 py-3">
                    <p className="text-sm text-cyan-soft">
                      Did you mean <span className="font-medium text-ink">{suggestion}</span>?
                    </p>
                    <div className="ml-auto flex gap-2">
                      <Button
                        tone="ghost"
                        className="px-3 py-1.5 text-xs"
                        onClick={() => { setSuggestion(null); inputRef.current?.focus(); }}
                      >
                        No
                      </Button>
                      <Button
                        className="px-3 py-1.5 text-xs"
                        busy={busy}
                        onClick={() => void send(suggestion, suggestion)}
                      >
                        Yes, submit it
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {missNote && !suggestion && (
              <p className="mt-4 flex items-center gap-2 text-sm text-ink-3">
                <X size={13} className="shrink-0 text-bad" />
                {missNote}
              </p>
            )}

            <p className="mt-4 text-xs text-ink-3">
              Unlimited attempts. A wrong answer never subtracts points.
            </p>
          </Panel>

          {attempts.length > 0 && (
            <div className="mt-4">
              <Eyebrow className="mb-2">Tried</Eyebrow>
              <div className="flex flex-wrap gap-2">
                {attempts.map((a) => (
                  <span
                    key={a}
                    className="rounded-lg border border-white/8 px-2.5 py-1 text-xs text-ink-3 line-through"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------- reveal */}
      {phase === 'revealed' && reveal && (
        <div className="mt-8">
          <Reveal
            reveal={reveal}
            isLast={round.index + 1 >= round.total}
            onNext={next}
            busy={advancing}
          />
        </div>
      )}

      {phase === 'loading' && round && (
        <div className="mt-8 flex items-center gap-2 text-sm text-ink-3">
          <ArrowRight size={14} /> Loading the next round…
        </div>
      )}
    </div>
  );
}
