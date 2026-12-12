import { Plate, slot, listen, rng, NACT } from './feuille.mjs';
import { TRAIN, TEST } from './appuis.mjs';
import { Player } from './reseaux.mjs';
export const TRAIN_PAIRS = 504,
  DUO_PAIRS = 42,
  TEST_PAIRS = 22;
// Durations and alternation belong to the score, not to the learnt policy.
export function plan(seed, n, clamps, concert = false) {
  let r = rng(seed),
    arr = [],
    c = -1,
    rest = 0;
  for (let i = 0; i < n; i++) {
    if (rest-- <= 0) {
      let s = Math.floor(r() * (clamps.length - 1));
      c = c < 0 ? Math.floor(r() * clamps.length) : (c + 1 + s) % clamps.length;
      rest = 5 + Math.floor(r() * 7);
    }
    let gap = (a, b) => a + Math.floor(r() * b);
    arr.push({
      c,
      clamp: clamps[c],
      la: gap(142, 191) + (concert && i % 7 === 5 ? 274 : 0),
      lb: gap(171, 272) + (concert && i % 9 === 8 ? 345 : 0),
      na: (r() - 0.5) * 0.045,
      nb: (r() - 0.5) * 0.045,
      ea: r(),
      ma: r(),
      eb: r(),
      mb: r(),
    });
  }
  return arr;
}
export function authored(seed) {
  let seq = plan(0x410000 + seed, TRAIN_PAIRS, TRAIN, true);
  return seq;
}
export const totalMS = (p) => p.reduce((s, v) => s + v.la + v.lb, 0);
export const freshB = (seed) => new Player('ear', seed + 0x2300),
  freshA = (seed) => new Player('eye', seed + 0x4600);
// Same initial states, external noise, time budget and exploration draws. No
// word, peer action, pin, elapsed time or return travels between the players.
export function encounter(
  seed,
  seq,
  {
    a = freshA(seed),
    b = freshB(seed),
    adaptA = true,
    adaptB = true,
    motors = null,
    record = false,
    tape = null,
    shift = 0,
    take = null,
    takeFrom = 0,
  } = {},
) {
  let p = new Plate(seq[0].clamp),
    actions = [],
    responses = [],
    raw = [],
    prev = -1;
  let look = !!a && a.sense === 'eye';
  for (let i = 0; i < seq.length; i++) {
    let s = seq[i],
      rec = take && i >= takeFrom ? take : null;
    if (s.c !== prev) {
      p.setClamp(s.clamp);
      prev = s.c;
    }
    let ep = 0.42 - (0.23 * i) / seq.length,
      phiA = a?.phi,
      ia = motors ? motors[i] : a ? a.motor(s.ea, s.ma, adaptA ? ep : 0) : -1;
    let o = slot(p, ia, s.la, s.na, rec, look);
    if (a) a.observe(o);
    let f = tape ? tape[(i + shift) % tape.length] : null;
    b.observe(f ? listen(f[0]) : o);
    let phiB = b.phi,
      ib = b.motor(s.eb, s.mb, ep);
    let z = slot(p, ib, s.lb, s.nb, rec, look);
    if (a) a.observe(z);
    let oz = f ? listen(f[1]) : z;
    b.observe(oz);
    if (adaptA && a && ia >= 0) a.adjust(ia, phiA, 0.3 * a.measure(o) + 0.7 * a.measure(z));
    if (adaptB) b.adjust(ib, phiB, oz.heard);
    actions.push(ia);
    responses.push(ib);
    if (record) raw.push([o.samples, z.samples]);
  }
  return { a, b, actions, responses, raw, plate: p };
}
// Solitudes: freeze durable weights; start every pin from zero field, zero quick
// state. No partner actions. A rule-based controller gets the same number of
// tickets: one survey of the nine contacts then repeat its own loudest one.
export function solitude(player, seq, { take = null, probe = false, fixed = null } = {}) {
  let b = player.clone(),
    p = new Plate(seq[0].clamp),
    acts = [],
    power = [],
    peak = -1,
    best = 0;
  for (let i = 0; i < seq.length; i++) {
    let s = seq[i];
    if (i && s.c !== seq[i - 1].c) p.setClamp(s.clamp);
    let quiet = slot(p, -1, s.la, s.na, take, false);
    b.observe(quiet);
    let ib = fixed !== null ? fixed : probe ? (i < NACT ? i : best) : b.motor();
    let z = slot(p, ib, s.lb, s.nb, take, false);
    b.observe(z);
    if (i < NACT && z.heard > peak) {
      peak = z.heard;
      best = ib;
    }
    acts.push(ib);
    power.push((quiet.heard * s.la + z.heard * s.lb) / 1000);
  }
  return { acts, power, plate: p };
}
export function testPlan(seed, c, n = TEST_PAIRS) {
  return plan(0xab0000 + seed + 991 * TEST.indexOf(c), n, [c]);
}
export function evalPlayer(seed, b, options) {
  let power = [],
    acts = [];
  for (let c of TEST) {
    let row = solitude(b, testPlan(seed, c), options);
    power.push(...row.power);
    acts.push(row.acts);
  }
  return { score: power.reduce((u, v) => u + v, 0) / power.length, acts };
}
export function sameWeights(a, b) {
  return a.weights.every((w, i) => w.every((v, j) => v === b.weights[i][j]));
}
