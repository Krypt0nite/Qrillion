# QRILLION — question expansion report

Batch A. Written at the end of the run it describes, from the commands it
records. Numbers here are the ones the gates actually printed.

---

## 1. Before and after

| | before | after |
|---|---:|---:|
| Questions | 166 | **178** |
| Accepted answers | 3,396 | **3,658** |
| Mean pool size | 20.5 | 20.6 |
| Traps flagged | 560 | 622 |
| Answers with a Wikipedia handle | 3,396 / 3,396 | 3,658 / 3,658 |
| Pools under 20 answers | 60 | 61 |

Per discipline and depth tier:

| Discipline | T1 | T2 | T3 | T4 | T5 | T6 | T7 | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Chemistry | 5 | 9 | 9 | 10 | 8 | 5 | 4 | 50 |
| Physics | 5 | 4 | 7 | 5 | 7 | 6 | 5 | 39 |
| Quantum | 2 | 2 | **3** | 3 | **4** | 4 | 4 | 22 |
| Mathematics | **3** | **3** | 3 | 3 | 5 | 3 | 4 | 24 |
| Astronomy | 2 | 2 | 3 | 3 | 3 | 3 | 4 | 20 |
| Curiosities | **3** | **3** | **4** | 2 | **3** | 4 | 4 | 23 |
| **Total** | 20 | 23 | 29 | 26 | 30 | 25 | 25 | **178** |

**The two cells the brief named first are closed.** Quantum tier 3 held one
question and now holds three. Curiosities tier 5 held one and now holds three.
Neither was padded to get there: each new prompt stands on its own subject.

This is 178 of a 1,100-question MVP target. **It is not 1,100, and this report
does not claim otherwise.** What stopped the run is recorded in section 7.

---

## 2. What shipped

Twelve questions, 262 answers, in `src/data/questions/expansion-a.ts`, wired
through the existing `index.ts`.

| id | disc | tier | pool | traps | prompt |
|---|---|---:|---:|---:|---|
| `exp.qm.qubit-platform` | quantum | 3 | 20 | 4 | Name a physical system used as a qubit. |
| `exp.qm.algorithm` | quantum | 3 | 20 | 4 | Name a quantum algorithm. |
| `exp.qm.noise-channel` | quantum | 5 | 20 | 5 | Name a quantum noise channel or a source of decoherence. |
| `exp.qm.exactly-solvable` | quantum | 5 | 21 | 5 | Name a quantum system solved exactly in closed form. |
| `exp.cur.sky-optics` | curiosities | 1 | 22 | 4 | Name an optical phenomenon seen in the sky. |
| `exp.cur.cloud-type` | curiosities | 2 | 23 | 4 | Name a type of cloud. |
| `exp.cur.non-si-unit` | curiosities | 3 | 25 | 6 | Name a unit of measurement that is not an SI unit. |
| `exp.cur.restricted-substance` | curiosities | 5 | 23 | 6 | Name a substance once in common use and now banned or heavily restricted. |
| `exp.cur.obsolete-theory` | curiosities | 5 | 22 | 6 | Name a scientific theory or model once accepted and now rejected. |
| `exp.math.solid` | mathematics | 1 | 23 | 7 | Name a three-dimensional geometric solid. |
| `exp.math.statistic` | mathematics | 2 | 24 | 7 | Name a statistic used to summarise a set of data. |
| `exp.math.triangle-centre` | mathematics | 4 | 19 | 4 | Name a triangle centre. |

Every pool is 19 or larger. No thin pool was created to reach a count.

---

## 3. Rejected, and why

**`exp.cur.eponymous-law`** — drafted, gated, **rejected before it shipped**.
Its pool overlapped the existing `found.named-law` by 66 percent, 21 of 32
answers shared. That is the near-duplicate the authoring rules forbid: a player
meeting both would be scored on two different rarity scales for the same
knowledge. `exp.cur.restricted-substance` took its slot in Curiosities tier 5
and shares no answer with any existing pool. The rejection is recorded in a
comment at the point in the file where the question would have been.

From the earlier audit of `data/drafts/QRILLION_180_Question_Drafts.json`, two
candidates are rejected and not imported:

- **`expand.qm.002`** — 100 percent pool overlap with `chem.element-any`. It is
  "name any element", filed under Quantum.
- **`expand.math.005`** — 11 candidate answers, "perfect square or perfect cube
  below 100". Both the thin pool and the unrelated "A or B" arithmetic union the
  rules warn against.

The remaining 178 drafts are **not** imported and **not** approved. They sit in
`data/drafts/`, outside `public/`, and no runtime code reads them.

---

## 4. Duplication: what the new test found

`tests/dedup.test.ts` is new. It compares **every** pair of questions in the
bank, not just the new ones, on prompt wording (word Jaccard) and on answer-pool
overlap.

The pool measure is **symmetric** Jaccard, not a fraction of the smaller pool.
That choice matters: `chem.element-actinide` shares 100 percent of its answers
with `chem.element-any`, because every actinide is an element. Containment is by
design — the broader prompt says it is broader, and priors and submission counts
are per question. Measured symmetrically it scores 0.13 and correctly does not
flag.

**Batch A introduced no duplicates.** Every pair that still flags predates it.

Five are genuine duplication, now logged as item 16 in `KNOWN_ISSUES.md`:

| pair | prompt | pool Jaccard |
|---|---:|---:|
| `phys.dimensionless-number` / `exam.cur.dimensionless-number` | 0.40 | **0.91** |
| `phys.si-derived` / `found.si-unit-person` | 0.18 | 0.68 |
| `phys.decay-mode` / `exam.phys.radiation-decay` | 0.67 | 0.45 |
| `astro.transient-event` / `exam.astro.transient` | **1.00** | 0.41 |
| `qm.entanglement-concept` / `exam.qm.information` | 0.56 | 0.37 |

A sixth, `exam.astro.observatory` / `astro.telescope-observatory`, asks the same
thing at tiers 4 and 7 just under the threshold.

These are **not fixed in this batch.** Resolving them means retiring or
rewriting one prompt from each pair, which changes ids that live scheduling and
player history point at; that needs its own migration. Each is exempted in the
test **by name with its reason**, so the gate still fails on any new
duplication rather than going quiet.

Four further pairs are exempted as subset or intrinsic-overlap relations and are
not defects — for instance synthetic elements and elements with no stable
isotope are near-coextensive as a fact about nuclei, and separating them would
mean inventing elements.

One pair in batch A was examined and kept: `exp.cur.sky-optics` against
`phys.optical-phenomenon`. The prompts collide on wording, but the physics
question asks for mechanisms at tier 4 and this asks what is visible overhead at
tier 1, and the pools share 4 answers of 22. The prompt and exclusion criteria
were tightened to make the split explicit, and the reason is written into the
question's `notes`.

---

## 5. Sources

Eight sources were added to `SRC` in `src/data/questions/types.ts`, plus two
regulatory ones. **Every URL was fetched and returned HTTP 200 before it was
written into the file.**

| key | source | status |
|---|---|---|
| `ibmq` | IBM Quantum Documentation | 200 |
| `openstax` | OpenStax, University Physics Volume 3 | 200 |
| `wmo` | WMO International Cloud Atlas | 200 |
| `cern` | CERN — Accelerators | 200 |
| `planetnames` | IAU/USGS Gazetteer of Planetary Nomenclature | 200 |
| `mdc` | IAU Meteor Data Center | 200 |
| `nasauniv` | NASA Science — Universe | 200 |
| `iau` | International Astronomical Union | 200 |
| `pops` | Stockholm Convention — Persistent Organic Pollutants | 200 |
| `iarc` | IARC Monographs | 200 |

Four candidate sources were checked and **rejected rather than cited**:

| rejected | status |
|---|---|
| `https://www.aavso.org/vsx/` | 403 |
| `https://simbad.u-strasbg.fr/simbad/` and the `cds.unistra.fr` form | 404 |
| `https://www.usgs.gov/programs/mineral-resources-program` | 403 |
| `https://www.imo.net/resources/calendar/` | 404 |

A variable-star question was dropped from this batch rather than cite a source
that would not serve. `cern`, `planetnames`, `mdc`, `nasauniv` and `iau` are
registered but **not yet used by any shipped question**; they were verified for
the astronomy batch that section 7 explains did not ship.

No DOI, citation, Wikipedia URL or source title in this batch was generated. The
2,977 candidate answers in the drafts file were treated as unverified
suggestions, not as evidence.

### Limitations

- `goldbook.iupac.org` returns 403 to a command-line fetch. It is a pre-existing
  citation, blocked by user-agent filtering rather than dead, and was left alone.
- Wikipedia handles are used for prior calibration, not as scientific authority.
  Every answer carries a real source reference separately.

---

## 6. Commands run, and their output

| command | result |
|---|---|
| `npm run data:verify` | **PASS — no errors.** 178 questions, 3,658 answers |
| `npm test` | **232 passed (9 files), 0 failed** — up from 228, the 4 new ones being the dedup gate |
| `npx tsc --noEmit` | exit 0 |
| `npx eslint .` | exit 0 |
| `npm run data:index` | `QUESTION_BANK.md written: 178 questions, 3658 answers, 2 gap notes` |
| `npm run build` | 34 routes, succeeded |

`npm run priors:fetch` was run against the live Wikimedia pageviews API for the
new answers, rate-limited and additive, under the generic user agent
`qrillion-dataset-builder/0.1`. It does not send any user or project identity.
The cache grew from 2,473 to **2,696 titles**, 2,600 with pageview data and 96
absent.

`scripts/score-report.ts` was re-run afterwards. The cold-start distribution is
**unchanged**: min 10, p10 15, p25 27, median 50, p75 74, p90 93, max 100, mean
51.4, and **flat pools 0**. All twelve new pools span roughly 15 to 100, so none
of them scores in a narrow band.

### Seeding

Batch A **was** seeded to production, on explicit approval, after the gates
above passed.

| step | result |
|---|---|
| Backup taken first | `backups/qrillion-prod-pre-batchA.sql`, 2,085,467 bytes, sha256 `d7871eac52a4e931…329ace023` |
| `npm run cf:seed:remote` | 11/11 chunks applied to the `qrillion` remote D1 |
| Production content after | **178 questions, 3,658 answers**, 12 with `exp.` ids |
| Live counters after | `SUM(realPicks)` 0, `SUM(totalPlayers)` 0 — unchanged |
| Redeploy | Version `696f380d-2292-4f28-8b9c-a2137e4c2d6f`, startup 495 ms |
| Production smoke gate | **83 passed, 0 failed** |

The order was deliberate: D1 was seeded **before** the Worker was rebuilt.
`src/lib/daily.ts` selects the day's seven questions from the in-code bank, so a
Worker shipped ahead of the seed could have chosen an `exp.` id that the database
did not yet hold, and broken a round. Seeding first makes that impossible.

The seed is an upsert that excludes `realPicks` and `QuestionStat.totalPlayers`
from its `ON CONFLICT DO UPDATE` set, so those columns are written on first
insert and never overwritten. The before-and-after figures above are the
evidence, not the intention.

Residue from the smoke run (5 test users, 2 games, 14 rounds, 7 rate-limit rows
and 7 synthetic `realPicks`) was removed afterwards with
`.wrangler/cleanup/post-smoke.sql`. Final verified state: 0 users, 0 games, 0
rounds, 0 rate-limit rows, 178 questions, 3,658 answers, 0 picks.

---

## 7. What is not done

1. **178 of 1,100.** Reaching the MVP target needs roughly 77 more batches of
   this size. Each question here took real source checking; the rate is the
   honest constraint, not the tooling.
2. **Astronomy is untouched by this batch** and remains the thinnest discipline
   at 20 questions. Five of the verified sources were added for it.
3. **The 178 remaining drafts** are neither reviewed nor imported.
4. **The five duplicate pairs** of section 4 are logged, not fixed.
5. **No multi-year rotation scheduler.** With 178 questions and 7 per day, the
   daily selection draws from a pool that cannot support 1,096 distinct days
   without repetition, and no claim of three years is made anywhere.
6. **No synthetic-scale benchmarks** at 1,100 / 4,000 / 8,000 questions.

---

## 8. Files changed

| file | change |
|---|---|
| `src/data/questions/expansion-a.ts` | new — 12 questions, 262 answers |
| `src/data/questions/index.ts` | wires `EXPANSION_A` into `QUESTION_BANK` |
| `src/data/questions/types.ts` | 10 verified sources added to `SRC` |
| `tests/dedup.test.ts` | new — bank-wide duplication gate, 4 tests |
| `KNOWN_ISSUES.md` | item 16, and a note on why subsets are not duplicates |
| `QUESTION_BANK.md` | regenerated |
| `docs/QUESTION_EXPANSION_REPORT.md` | this file |

Nothing in `src/lib/engine/`, `src/lib/scoring.ts`, `src/lib/daily.ts` or the
Prisma schema was touched. Scoring, matching, daily selection and the live
rarity counters are unchanged.
