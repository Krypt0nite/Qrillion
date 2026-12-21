/**
 * Load the question bank into the database.
 *
 *   npm run seed
 *
 * Idempotent: re-running updates content in place and preserves every live
 * counter (Answer.realPicks, QuestionStat.totalPlayers), because wiping those
 * would silently rewrite the rarity of answers players have already been
 * scored on.
 *
 * Priors are BLENDED, not replaced. See scripts/fetch-priors.ts for why a
 * pageview count is a biased proxy and must not stand alone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../src/lib/db.js';
import { QUESTION_BANK, SMALL_SET_THRESHOLD } from '../src/data/questions/index.js';
import { normalize } from '../src/lib/engine/normalize.js';
import { ACHIEVEMENTS } from '../src/lib/progression.js';

const PRIORS_PATH = path.join('src', 'data', 'priors.json');
/** Weight given to the pageview signal when blending. 0 = ignore it entirely. */
const PAGEVIEW_WEIGHT = 0.45;

interface PriorEntry { views: number; resolved: boolean }

function loadPriors(): Record<string, PriorEntry> {
  if (!fs.existsSync(PRIORS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(PRIORS_PATH, 'utf8'));
  } catch {
    return {};
  }
}

const priors = loadPriors();
const havePriors = Object.keys(priors).length > 0;

/**
 * Blend the curated weight with the pageview signal on a log scale.
 *
 * Log scale because both quantities are heavy-tailed: raw views span five
 * orders of magnitude, and a linear blend would let one famous article
 * swamp an entire pool. The geometric mean keeps both voices audible.
 */
function blendedPrior(curated: number, wiki?: string): { value: number; source: string; raw: number } {
  const entry = wiki ? priors[wiki] : undefined;
  if (!entry || !entry.resolved || entry.views <= 0) {
    return { value: curated, source: 'curated', raw: 0 };
  }
  const c = Math.max(curated, 0.01);
  // Scale views into the same rough band as the curated weights (0.1 .. 100)
  // before blending, so neither term dominates by units alone.
  const v = Math.max(Math.log10(entry.views + 1), 0.01);
  const blended = Math.pow(c, 1 - PAGEVIEW_WEIGHT) * Math.pow(v, PAGEVIEW_WEIGHT);
  return { value: blended, source: 'blended', raw: entry.views };
}

async function main() {
  console.log('='.repeat(64));
  console.log('QRILLION seed');
  console.log('='.repeat(64));
  console.log(havePriors
    ? `pageview priors: ${Object.keys(priors).length} cached, blend weight ${PAGEVIEW_WEIGHT}`
    : 'pageview priors: none cached — using curated weights only ' +
      '(run `npm run priors:fetch` to add the real-data signal)');

  let qCreated = 0;
  let qUpdated = 0;
  let aUpserted = 0;
  let aRemoved = 0;
  let picksPreserved = 0;

  for (const spec of QUESTION_BANK) {
    const existing = await db.question.findUnique({ where: { id: spec.id } });

    const data = {
      discipline: spec.discipline,
      prompt: spec.prompt,
      inclusionCriteria: spec.inclusion,
      exclusionCriteria: spec.exclusion,
      difficulty: spec.difficulty,
      isSmallSet: spec.answers.length < SMALL_SET_THRESHOLD,
      sourcesJson: JSON.stringify(spec.sources ?? []),
      notes: spec.notes ?? null,
    };

    if (existing) {
      await db.question.update({ where: { id: spec.id }, data });
      qUpdated += 1;
    } else {
      await db.question.create({ data: { id: spec.id, ...data } });
      qCreated += 1;
    }

    await db.questionStat.upsert({
      where: { questionId: spec.id },
      create: { questionId: spec.id, totalPlayers: 0 },
      update: {},
    });

    // ---- answers ----
    const seenKeys = new Set<string>();

    for (const ans of spec.answers) {
      const key = normalize(ans.canonical);
      seenKeys.add(key);

      const aliasKeys = [...new Set(
        (ans.aliases ?? []).map((x) => normalize(x)).filter((x) => x && x !== key),
      )];

      const { value, source, raw } = blendedPrior(ans.prior ?? 1, ans.wiki);

      const prior = await db.answer.findUnique({
        where: { questionId_normalized: { questionId: spec.id, normalized: key } },
      });
      if (prior) picksPreserved += prior.realPicks;

      await db.answer.upsert({
        where: { questionId_normalized: { questionId: spec.id, normalized: key } },
        create: {
          questionId: spec.id,
          canonical: ans.canonical,
          normalized: key,
          aliasesJson: JSON.stringify(aliasKeys),
          description: ans.description,
          sourcesJson: JSON.stringify(ans.sources ?? spec.sources ?? []),
          priorFamiliarity: value,
          priorRawSignal: raw,
          priorSource: source,
          isTrap: Boolean(ans.trap),
          trapPoints: null,
          realPicks: 0,
        },
        update: {
          // realPicks is deliberately absent: live counts survive a reseed.
          canonical: ans.canonical,
          aliasesJson: JSON.stringify(aliasKeys),
          description: ans.description,
          sourcesJson: JSON.stringify(ans.sources ?? spec.sources ?? []),
          priorFamiliarity: value,
          priorRawSignal: raw,
          priorSource: source,
          isTrap: Boolean(ans.trap),
        },
      });
      aUpserted += 1;
    }

    // Remove answers that have been deleted from the bank, so a retracted
    // entry stops being accepted.
    const stale = await db.answer.findMany({ where: { questionId: spec.id } });
    for (const row of stale) {
      if (!seenKeys.has(row.normalized)) {
        await db.answer.delete({ where: { id: row.id } });
        aRemoved += 1;
      }
    }
  }

  // Remove questions no longer in the bank.
  const liveIds = new Set(QUESTION_BANK.map((q) => q.id));
  const dbQuestions = await db.question.findMany({ select: { id: true } });
  let qRemoved = 0;
  for (const row of dbQuestions) {
    if (!liveIds.has(row.id)) {
      await db.question.delete({ where: { id: row.id } });
      qRemoved += 1;
    }
  }

  // ---- achievements ----
  for (const ach of ACHIEVEMENTS) {
    await db.achievement.upsert({
      where: { id: ach.id },
      create: { id: ach.id, name: ach.name, description: ach.description, icon: ach.icon, xpReward: ach.xpReward },
      update: { name: ach.name, description: ach.description, icon: ach.icon, xpReward: ach.xpReward },
    });
  }

  // ---- report ----
  const totalQ = await db.question.count();
  const totalA = await db.answer.count();
  const blended = await db.answer.count({ where: { priorSource: 'blended' } });

  console.log('');
  console.log(`questions   : ${qCreated} created, ${qUpdated} updated, ${qRemoved} removed  -> ${totalQ} total`);
  console.log(`answers     : ${aUpserted} upserted, ${aRemoved} removed  -> ${totalA} total`);
  console.log(`priors      : ${blended} blended with pageviews, ${totalA - blended} curated only`);
  console.log(`achievements: ${ACHIEVEMENTS.length}`);
  console.log(`live submission counts preserved across reseed: ${picksPreserved}`);
  console.log('\nseed complete.');

  await db.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
