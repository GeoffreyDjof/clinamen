import { writeFileSync } from 'node:fs';
import { Plate, slot, NACT, round } from './feuille.mjs';
import { SEEDS, TRAIN, TEST, preflight } from './appuis.mjs';
import { Player } from './reseaux.mjs';
import {
  authored,
  encounter,
  freshB,
  evalPlayer,
  testPlan,
  plan,
  sameWeights,
} from './protocole.mjs';
import { permuter } from './permuter.mjs';
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
function reportDelta(a, b) {
  return {
    moyenne: round(mean(a.map((x, i) => x - b[i]))),
    positives: a.filter((x, i) => x > b[i] + 1e-10).length,
    negatives: a.filter((x, i) => x < b[i] - 1e-10).length,
    n: a.length,
  };
}
// Identical state and disturbance at the fork. These are counterfactuals of an
// actual motor intervention, not correlations between labels in the score.
export function forks(seed, brain) {
  let changed = 0,
    identical = 0,
    n = 0,
    transitions = Array.from({ length: NACT }, () => Array(NACT).fill(0)),
    byKind = [0, 0, 0];
  for (let clamp of TEST) {
    let seq = testPlan(seed, clamp, 15),
      p = new Plate(clamp),
      b = brain.clone();
    for (let i = 0; i < seq.length; i++) {
      let s = seq[i],
        kind = i % 3,
        base = (i % 2) * 3 + kind,
        other = 6 + kind;
      function alternative(id) {
        let q = new Plate(clamp);
        q.q.set(p.q);
        q.u.set(p.u);
        q.clock = p.clock;
        let otherB = b.clone(true);
        otherB.observe(slot(q, id, s.la, s.na, null, false));
        return otherB.motor();
      }
      let y = alternative(other),
        x0 = alternative(base);
      b.observe(slot(p, base, s.la, s.na, null, false));
      let x = b.motor();
      identical += Number(x !== x0);
      changed += Number(x !== y);
      byKind[kind] += Number(x !== y);
      transitions[x][y]++;
      n++;
      b.observe(slot(p, x, s.lb, s.nb, null, false));
    }
  }
  return { changed, n, nullChanges: identical, byKind, transitions };
}
function testSeed(seed, constant) {
  let seq = authored(seed),
    live = encounter(seed, seq, { record: true }),
    solo = encounter(seed, seq, { a: null }),
    frozen = encounter(seed, seq, { adaptB: false }),
    tape = encounter(seed, seq, { a: null, tape: live.raw }),
    shiftedTape = encounter(seed, seq, { a: null, tape: live.raw, shift: 79 }),
    motorReplay = encounter(seed, seq, { a: null, motors: live.actions }),
    displaced = encounter(seed, seq, {
      a: null,
      motors: live.actions.slice(79).concat(live.actions.slice(0, 79)),
    });
  let models = {
    duo: [live.b],
    seule: [solo.b],
    gelee: [frozen.b],
    bande: [tape.b],
    bandeDecalee: [shiftedTape.b],
    gestesDecales: [displaced.b],
    sondeFixe: [freshB(seed), { probe: true }],
    contactFixe: [freshB(seed), { fixed: constant }],
  };
  let runs = Object.fromEntries(
      Object.entries(models).map(([k, args]) => [k, evalPlayer(seed, ...args)]),
    ),
    scores = Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, round(v.score)]));
  let dif = runs.duo.acts.flat().filter((x, i) => x !== runs.seule.acts.flat()[i]).length;
  // A third starts from unrelated weights. One teacher is the former ear, the
  // other learned alone. Only their physical actuators are attached to the sheet.
  let seq3 = plan(0x72000 + seed, 336, TRAIN),
    makeThird = () => freshB(0xbc000 + seed),
    third = {},
    swaps = {};
  for (let [nom, source] of Object.entries({
    eleve: live.b,
    solitaire: solo.b,
    vierge: freshB(seed),
    absente: null,
  })) {
    let t = encounter(seed, seq3, { a: source?.clone() ?? null, b: makeThird(), adaptA: false });
    third[nom] = round(evalPlayer(seed, t.b).score);
    if (nom === 'eleve' || nom === 'absente') swaps[nom] = permuter(seed, live.b, t.b);
  }
  let forksLive = forks(seed, live.b),
    forksFixed = forks(seed, frozen.b);
  return {
    seed,
    scores,
    distinctGestures: dif,
    comparisons: runs.duo.acts.flat().length,
    sortiesPlastiques: live.b.weights
      .flatMap((w, i) => Array.from(w, (v, j) => v - solo.b.weights[i][j]))
      .filter((x) => Math.abs(x) > 1e-10).length,
    replayExact: sameWeights(live.b, tape.b) && sameWeights(live.b, motorReplay.b),
    frozenExact: sameWeights(freshB(seed), frozen.b),
    intervention: forksLive,
    interventionGelee: { changed: forksFixed.changed, n: forksFixed.n },
    third,
    swaps,
  };
}
const pre = preflight(),
  best = Array.from({ length: NACT }, (_, a) =>
    mean(pre.curves.slice(0, TRAIN.length).map((x) => x[a])),
  ),
  constant = best.indexOf(Math.max(...best));
let rows = [];
for (let s of SEEDS) {
  let row = testSeed(s, constant);
  rows.push(row);
  console.log(
    `graine ${s}: duo ${row.scores.duo} / seule ${row.scores.seule}; geste remplacé ${row.intervention.changed}/${row.intervention.n}; bande exacte ${row.replayExact}`,
  );
}
const col = (k) => rows.map((x) => x.scores[k]),
  third = (k) => rows.map((x) => x.third[k]),
  sums = (f) => rows.reduce((s, r) => s + f(r), 0);
let stats = {
  unite:
    'intégrale du déplacement à la prise au carré (secondes) par ticket moteur unitaire, sur les deux fenêtres du tour; débit de force fixé, pas des joules ni une sonie',
  preflight: pre,
  contactFixe: constant,
  rows,
  moyennes: Object.fromEntries(Object.keys(rows[0].scores).map((k) => [k, round(mean(col(k)))])),
  ecarts: {
    duoMoinsSeule: reportDelta(col('duo'), col('seule')),
    duoMoinsSonde: reportDelta(col('duo'), col('sondeFixe')),
    troisiemeAvecEleveMoinsAvecSolitaire: reportDelta(third('eleve'), third('solitaire')),
    troisiemeAvecEleveMoinsSansPartenaire: reportDelta(third('eleve'), third('absente')),
  },
  interventions: {
    changed: sums((x) => x.intervention.changed),
    n: sums((x) => x.intervention.n),
    nullChanges: sums((x) => x.intervention.nullChanges),
    frozen: sums((x) => x.interventionGelee.changed),
  },
  replayExact: rows.every((x) => x.replayExact),
};
writeFileSync(new URL('./mesures.json', import.meta.url), JSON.stringify(stats, null, 2) + '\n');
console.log(
  JSON.stringify({
    moyennes: stats.moyennes,
    ecarts: stats.ecarts,
    interventions: stats.interventions,
  }),
);
