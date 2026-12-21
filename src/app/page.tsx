'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/Session';
import { Button, LinkButton, Mark, Panel, Eyebrow, Pill } from '@/components/ui';
import { DISCIPLINES, DISCIPLINE_META } from '@/data/questions/types';

/**
 * The landing page.
 *
 * It has one job: make the single rule of the game unmistakable before
 * anyone signs up — a correct answer nobody else gives is worth more than a
 * correct answer everybody gives.
 */

const fade = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.55, ease: [0.2, 0.7, 0.2, 1] as const },
  }),
};

export default function Landing() {
  const { user, loading, playAsGuest } = useSession();
  const router = useRouter();
  const [starting, setStarting] = React.useState(false);
  const [guestError, setGuestError] = React.useState<string | null>(null);

  const startGuest = React.useCallback(async () => {
    setStarting(true);
    setGuestError(null);
    try {
      await playAsGuest();
      router.push('/play');
    } catch (e) {
      setGuestError(e instanceof Error ? e.message : 'Could not start a game. Try again.');
      setStarting(false);
    }
  }, [playAsGuest, router]);

  return (
    <div className="mx-auto max-w-6xl px-5">
      {/* ----------------------------------------------------------- hero */}
      <section className="relative pt-20 pb-24 sm:pt-28">
        <motion.div initial="hidden" animate="show" custom={0} variants={fade}>
          <Pill tone="violet">
            <Sparkles size={11} /> Daily Deep Dive · 7 rounds
          </Pill>
        </motion.div>

        <motion.h1
          initial="hidden"
          animate="show"
          custom={1}
          variants={fade}
          className="display mt-6 max-w-4xl text-[2.6rem] leading-[1.06] text-ink sm:text-6xl lg:text-[4.2rem]"
        >
          Knowledge is common.
          <br />
          <span className="bg-gradient-to-r from-violet-soft via-violet to-cyan bg-clip-text text-transparent">
            Obscurity is an art.
          </span>
        </motion.h1>

        {!loading && !user && (
          <motion.p custom={4} variants={fade} className="mt-3 text-sm text-ink-3">
            {guestError ?? 'No account needed. Your score is kept in this browser; create an account later to keep it for good.'}
          </motion.p>
        )}

        <motion.p
          initial="hidden"
          animate="show"
          custom={2}
          variants={fade}
          className="mt-7 max-w-xl text-[1.05rem] leading-relaxed text-ink-2"
        >
          QRILLION asks open-ended scientific questions with dozens of correct
          answers. Everyone can name one. Almost nobody names the rare one —
          and that is the only thing worth points here.
        </motion.p>

        <motion.div
          initial="hidden"
          animate="show"
          custom={3}
          variants={fade}
          className="mt-10 flex flex-wrap items-center gap-3"
        >
          {loading ? null : user ? (
            <LinkButton href="/dashboard" className="px-6 py-3">
              Continue <ArrowRight size={15} />
            </LinkButton>
          ) : (
            <>
              <Button
                className="px-6 py-3"
                busy={starting}
                onClick={startGuest}
              >
                Play now <ArrowRight size={15} />
              </Button>
              <LinkButton href="/register" tone="ghost" className="px-6 py-3">
                Create an account
              </LinkButton>
              <LinkButton href="/login" tone="ghost" className="px-6 py-3">
                Sign in
              </LinkButton>
            </>
          )}
        </motion.div>

        <motion.p
          initial="hidden"
          animate="show"
          custom={4}
          variants={fade}
          className="eyebrow mt-8"
        >
          Think beyond the known.
        </motion.p>
      </section>

      {/* ------------------------------------------------------- the rule */}
      <section className="pb-24">
        <Panel lit className="overflow-hidden">
          <div className="grid gap-px bg-white/[0.06] sm:grid-cols-3">
            {[
              {
                head: 'Carbon has allotropes.',
                body: 'Name one. So will everyone else.',
                answer: 'Diamond',
                note: 'Textbook trap',
                tone: 'warn' as const,
              },
              {
                head: 'A few look deeper.',
                body: 'Correct, and much less travelled.',
                answer: 'Lonsdaleite',
                note: 'Uncommon',
                tone: 'cyan' as const,
              },
              {
                head: 'One answer is almost unheard of.',
                body: 'Synthesised in 2019, still correct.',
                answer: 'Cyclocarbon',
                note: 'Rare',
                tone: 'violet' as const,
              },
            ].map((c) => (
              <div key={c.answer} className="bg-navy/60 px-6 py-7">
                <Pill tone={c.tone}>{c.note}</Pill>
                <p className="display mt-4 text-lg text-ink">{c.head}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-3">{c.body}</p>
                <p className="numeral mt-5 text-sm text-ink-2">{c.answer}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-white/[0.06] bg-abyss/60 px-6 py-4">
            <p className="text-xs leading-relaxed text-ink-3">
              Rarity is measured against what other players actually submit,
              smoothed by documented familiarity data so the scoring is
              meaningful from the very first run. Points are shown at the
              reveal — never guessed at here.
            </p>
          </div>
        </Panel>
      </section>

      {/* ----------------------------------------------------- the fields */}
      <section className="pb-24">
        <Eyebrow className="mb-6">Six fields</Eyebrow>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DISCIPLINES.map((d, i) => {
            const m = DISCIPLINE_META[d];
            return (
              <motion.div
                key={d}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ delay: i * 0.05, duration: 0.5 }}
              >
                <Panel
                  className="h-full px-5 py-5 transition-colors duration-300 hover:border-white/20"
                  style={{ borderLeft: `2px solid ${m.accent}` }}
                >
                  <p className="text-xl" aria-hidden="true">{m.glyph}</p>
                  <h3 className="display mt-3 text-base text-ink">{m.label}</h3>
                  <p className="mt-1.5 text-[0.82rem] leading-relaxed text-ink-3">{m.blurb}</p>
                </Panel>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* --------------------------------------------------------- how it */}
      <section className="pb-24">
        <Eyebrow className="mb-6">How a run works</Eyebrow>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              icon: Layers,
              title: 'Seven rounds, descending',
              body:
                'Each round sits one tier deeper than the last. Difficulty is '
                + 'how hard the question is; rarity is how unusual your answer '
                + 'is. They are scored separately, and never confused.',
            },
            {
              icon: Clock,
              title: 'Sixty seconds, forty free',
              body:
                'Answer within 40 seconds and nothing is deducted. The last 20 '
                + 'taper your score down to a floor. Wrong guesses cost nothing '
                + 'but time — try as many as you like.',
            },
            {
              icon: ShieldCheck,
              title: 'Judged on the server',
              body:
                'The clock, the accepted answers and the score are all decided '
                + 'server-side. The answer set never reaches your browser, so '
                + 'there is nothing to inspect and nothing to game.',
            },
          ].map((s, i) => (
            <motion.div
              key={s.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: i * 0.06, duration: 0.5 }}
            >
              <Panel className="h-full px-6 py-6">
                <s.icon size={18} className="text-violet-soft" />
                <h3 className="display mt-4 text-base text-ink">{s.title}</h3>
                <p className="mt-2 text-[0.85rem] leading-relaxed text-ink-3">{s.body}</p>
              </Panel>
            </motion.div>
          ))}
        </div>
      </section>

      <footer className="rule flex flex-col gap-4 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <Mark size={18} />
          <span className="eyebrow">Qrillion</span>
        </div>
        <nav className="flex gap-5 text-xs text-ink-3">
          <Link href="/leaderboard" className="transition-colors hover:text-ink-2">
            Leaderboard
          </Link>
          <Link href="/login" className="transition-colors hover:text-ink-2">
            Sign in
          </Link>
        </nav>
      </footer>
    </div>
  );
}
