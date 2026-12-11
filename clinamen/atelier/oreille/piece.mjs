import { SR, MS, PIX, Take, slot, round } from './feuille.mjs';
import { TEST } from './appuis.mjs';
import { authored, encounter, DUO_PAIRS, totalMS, testPlan, solitude } from './protocole.mjs';
export const CONCERT = 19,
  PAD = 800,
  PAGE = 40,
  GAIN = 0.25;
const tailPlan = 760,
  tailTrials = 880;
const fade = (i, n) => Math.min(1, i / (0.012 * SR), (n - 1 - i) / (0.028 * SR));
function padding(ms) {
  return Math.ceil(ms / PAGE) * PAGE - ms;
}
function part(ms, tail) {
  return new Take(ms + tail + padding(ms + tail));
}
// Physically let the last state die; no artificial reverb and no normalisation
// of an isolated residue. Padding to 25 fps keeps film and PCM on one clock.
function finish(t, plate) {
  let n = t.pcm.length / MS - t.ms;
  if (n > 0) slot(plate, -1, n, 0, t, false);
  let f = t.pcm;
  for (let i = 0; i < f.length; i++) f[i] *= fade(i, f.length);
  return t;
}
function subtract(a, b) {
  if (a.ms !== b.ms) throw Error('prises non synchrones');
  let t = new Take(a.ms);
  t.ms = a.ms;
  for (let i = 0; i < t.pcm.length; i++) t.pcm[i] = a.pcm[i] - b.pcm[i];
  t.frames = a.frames.map((row, i) => row.map((v, j) => v - b.frames[i][j]));
  return t;
}
const magnitude = (v) => {
  let peak = 0,
    power = 0;
  for (let x of v) {
    peak = Math.max(peak, Math.abs(x));
    power += x * x;
  }
  return { peak, rms: Math.sqrt(power / v.length) };
};
export function piece(seed = CONCERT) {
  let seq = authored(seed),
    from = seq.length - DUO_PAIRS,
    duo = part(totalMS(seq.slice(from)), tailPlan);
  let trained = encounter(seed, seq, { take: duo, takeFrom: from }),
    solitary = encounter(seed, seq, { a: null });
  finish(duo, trained.plate);
  let after = testPlan(seed, TEST[0], 14),
    ms = totalMS(after),
    alpha = part(ms, tailTrials),
    beta = part(ms, tailTrials),
    a = solitude(trained.b, after, { take: alpha }),
    b = solitude(solitary.b, after, { take: beta });
  finish(alpha, a.plate);
  finish(beta, b.plate);
  let rest = subtract(alpha, beta),
    zero = subtract(beta, beta);
  let sections = [
      ['duo', duo],
      ['empreinte', alpha],
      ['temoin', beta],
      ['reste', rest],
    ],
    spans = {},
    now = 0,
    peak = 0;
  for (let [key, tk] of sections) {
    spans[key] = [now, now + tk.ms];
    peak = Math.max(peak, magnitude(tk.pcm).peak);
    now += tk.ms + PAD;
  }
  now -= PAD;
  let gain = Math.min(GAIN, 0.78 / Math.max(1e-8, peak)),
    pcm = new Float32Array(now * MS),
    frames = [],
    blank = Array(PIX).fill(0);
  for (let [key, tk] of sections) {
    let at = spans[key][0] * MS;
    for (let i = 0; i < tk.pcm.length; i++) pcm[at + i] = gain * tk.pcm[i];
    while (frames.length < at / MS / PAGE) frames.push(blank);
    for (let f of tk.frames) frames.push(f);
  }
  let stats = {
    seed,
    sr: SR,
    ms: now,
    spans,
    pin: TEST[0],
    actions: {
      duoA: trained.actions.slice(from),
      duoB: trained.responses.slice(from),
      apresRencontre: a.acts,
      jumelle: b.acts,
    },
    distinct: a.acts.filter((x, i) => x !== b.acts[i]).length,
    essais: a.acts.length,
    gainCommun: gain,
    differenceRMS: round(magnitude(rest.pcm).rms * gain),
    nullPeak: magnitude(zero.pcm).peak,
    peak: round(magnitude(pcm).peak),
    frames: frames.length,
  };
  return { pcm, frames, spans, gain, stats, zero };
}
