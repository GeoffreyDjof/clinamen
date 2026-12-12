import { Plate, slot, rng, ticketEnergy, NACT, round } from './feuille.mjs';
export const TRAIN = [
  [0.21, 0.34],
  [0.24, 0.71],
  [0.51, 0.7],
  [0.44, 0.27],
  [0.73, 0.32],
  [0.77, 0.67],
  [0.55, 0.47],
  [0.32, 0.56],
  [0.69, 0.55],
];
export const TEST = [
  [0.28, 0.39],
  [0.49, 0.62],
  [0.68, 0.37],
  [0.79, 0.58],
  [0.39, 0.69],
  [0.61, 0.27],
];
export const SEEDS = [7, 11, 19, 23, 31, 43, 59, 71, 83, 97, 109, 127];
export function preflight() {
  let curves = TRAIN.concat(TEST).map((c) =>
    Array.from({ length: NACT }, (_, a) => slot(new Plate(c), a, 247, 0).heard),
  );
  let senses = TEST.map((c) => slot(new Plate(c), 0, 247, 0).ear),
    r = rng(411),
    right = 0;
  function distance(a, b) {
    return a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
  }
  for (let t = 0; t < 60; t++) {
    let i = t % TEST.length,
      p = new Plate(TEST[i]);
    p.kick(p.amb, (r() - 0.5) * 0.1);
    let sig = slot(p, 0, 247, (r() - 0.5) * 0.07).ear,
      ds = senses.map((x) => distance(x, sig));
    right += Number(ds.indexOf(Math.min(...ds)) === i);
  }
  let best = curves.map((row) => row.indexOf(Math.max(...row))),
    steps = TRAIN.map((c) => Math.min(...TEST.map((d) => Math.hypot(c[0] - d[0], c[1] - d[1]))));
  return {
    pinID: { right, total: 60, chance: 1 / TEST.length },
    optimalTickets: best,
    curves: curves.map((v) => v.map(round)),
    supportsSeparation: Math.min(...steps),
    forceBudget: Array.from({ length: NACT }, (_, a) => ticketEnergy(a)),
  };
}
