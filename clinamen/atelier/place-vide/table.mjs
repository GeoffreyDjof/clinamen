import { creerPRNG, hashChaine } from '../../src/hasard.js';
import { creerPercepteurTampon } from '../../src/son/perception.js';
import { midiVersHz } from '../../src/solfege.js';
export const SR = 25600,
  SAMPLES = 1024,
  MS = 40,
  HZ = 25;
export const KINDS = ['peau', 'pince', 'grain', 'trait', 'halo', 'retient', 'vide'];
export const NAMES = ['Terre', 'Éclisse', 'Iris', 'Qwen', 'Gemma', 'Astra', 'Salle'];
export const DEGREES = [0, 22, 31, 44, 53, 62, 75, 84, 97, 106, 108, 137];
const angles = DEGREES.map((d) => (2 * Math.PI * midiVersHz(38) * 2 ** (d / 53)) / SR);
const tau = 2 * Math.PI;
const params = {
  // length, attack, fall, friction, detune through attack, modal colours.
  peau: [0.91, 0.002, 5.6, 0.18, 0.58, [1, 0.68, 0.23, 0.17, 0.22]],
  pince: [1.49, 0.003, 4.1, 0.08, 0.019, [0.63, 0.67, 0.34, 0.37, 0.31]],
  grain: [0.39, 0.003, 8.2, 0.88, 0.041, [0.22, 0.29, 0.35, 0.82, 0.39]],
  trait: [1.63, 0.31, 2.4, 0.14, -0.095, [0.64, 0.42, 0.29, 0.18, 0.19]],
  halo: [2.98, 0.83, 1.9, 0.042, 0.016, [0.31, 0.27, 0.25, 0.19, 0.13]],
};
class Excitation {
  constructor({ kind, reed, force, id }, seed) {
    this.kind = kind;
    this.reed = reed;
    this.force = force;
    this.param = params[kind];
    this.age = 0;
    this.press = 1;
    this.damping = 1;
    this.r = creerPRNG(seed);
    this.noise = 0;
    this.bend = this.r.entre(-0.004, 0.004);
    this.w = angles[reed];
    this.phase = this.r.entre(0.3, 1.7);
    const pan = [-0.39, 0.58, 0.02, -0.75, 0.75, -0.09, 0.07, 0][id] + 0.12 * Math.sin(reed * 3.1);
    this.l = Math.sqrt((1 - pan) * 0.5);
    this.rg = Math.sqrt((1 + pan) * 0.5);
  }
  block(l, r, field) {
    const [dur, rise, fall, air, bend, modes] = this.param;
    let ang = this.phase;
    let pwr = 0;
    const soft = this.kind === 'halo',
      rub = this.kind === 'trait',
      dust = this.kind === 'grain';
    let start = this.age / SR,
      amp = 0;
    for (let k = 0; k < SAMPLES; k++) {
      const t = start + k / SR;
      if (t >= dur) break;
      this.press *= this.damping;
      const a =
        Math.min(1, t / rise) *
        Math.exp(-fall * Math.max(0, t - rise)) *
        Math.min(1, (dur - t) * 11);
      const fil = dust
        ? 0.16 + 0.84 * Math.cos(88 * t + 75 * t * t) ** 10
        : rub
          ? 0.74 + 0.26 * Math.cos(39 * t + 10 * t * t)
          : 1;
      amp = a * fil * this.force * this.press;
      const w =
        this.w *
        (1 +
          bend * Math.exp(-t * (rub ? 3 : 38)) +
          this.bend +
          0.0045 * Math.sin(29 * t + this.reed) * Math.min(1, t * 3));
      ang += w;
      const n = this.r.entre(-1, 1);
      this.noise += 0.31 * (n - this.noise);
      const thin = Math.exp(-t * (soft ? 0.12 : 3.3));
      let sig =
        modes[0] * Math.sin(ang) +
        modes[1] * Math.sin(ang * (soft ? 1.008 : 2.001)) +
        thin *
          (modes[2] * Math.sin(ang * 3.016) +
            modes[3] * Math.sin(ang * (dust ? 6.74 : 4.19)) +
            modes[4] * Math.sin(ang * 7.083));
      sig =
        amp * (sig + air * (this.noise * 0.9 + n * 0.24) * (dust || rub ? 1 : Math.exp(-t * 18)));
      pwr += sig * sig;
      l[k] += sig * this.l;
      r[k] += sig * this.rg;
    }
    this.phase = ang;
    this.age += SAMPLES;
    field[this.reed] += Math.sqrt(pwr / SAMPLES);
    return this.age < dur * SR && this.press > 0.0001;
  }
}
// Global stereo cavity, sampled after summing all hands. A contact named
// 'retient' damps *other hands' motion too*, rather than playing a mute sample.
export class Table {
  constructor(seed) {
    this.seed = seed;
    this.strikes = [];
    this.lines = [new Float32Array(2767), new Float32Array(3691)];
    this.ptr = [0, 0];
    this.lp = [0, 0];
    this.channels = [new Float32Array(SAMPLES), new Float32Array(SAMPLES)];
    this.ear = creerPercepteurTampon({
      sampleRate: SR,
      numberOfChannels: 2,
      getChannelData: (i) => this.channels[i],
    });
  }
  excite(g, t) {
    if (g.kind === 'vide') return;
    if (g.kind === 'retient') {
      for (const v of this.strikes) {
        if (Math.abs(v.reed - g.reed) <= 1) v.damping = 1 - (0.0009 + 0.004 * g.force);
      }
      return;
    }
    this.strikes.push(new Excitation(g, hashChaine(this.seed, t, g.id, g.reed, g.kind)));
    if (this.strikes.length > 32) this.strikes.shift();
  }
  render() {
    let [l, r] = this.channels;
    l.fill(0);
    r.fill(0);
    let field = new Float32Array(12);
    this.strikes = this.strikes.filter((v) => v.block(l, r, field));
    for (let k = 0; k < SAMPLES; k++) {
      const a = this.lines[0][this.ptr[0]],
        b = this.lines[1][this.ptr[1]];
      this.lp[0] += 0.56 * (b - this.lp[0]);
      this.lp[1] += 0.56 * (a - this.lp[1]);
      this.lines[0][this.ptr[0]] = l[k] + this.lp[0] * 0.59;
      this.lines[1][this.ptr[1]] = r[k] + this.lp[1] * 0.61;
      this.ptr[0] = (this.ptr[0] + 1) % 2767;
      this.ptr[1] = (this.ptr[1] + 1) % 3691;
      l[k] = 0.8 * Math.tanh(0.53 * (l[k] + 0.31 * a));
      r[k] = 0.8 * Math.tanh(0.53 * (r[k] + 0.31 * b));
    }
    const { rms, bandes: b, centroide, flux } = this.ear.evaluer(0);
    const clip = (v) => Math.min(1, v),
      compress = (v) => Math.tanh(v);
    const sensory = [
      compress(1.7 * (b[0] + b[1])),
      compress(2.4 * (b[2] + b[3])),
      compress(9 * (b[4] + b[5] + b[6])),
      compress(3.2 * rms),
      clip(flux * 2.7),
      clip(centroide / 2300),
    ];
    const pcm = new Int16Array(SAMPLES * 2);
    for (let k = 0; k < SAMPLES; k++) {
      pcm[k * 2] = Math.round(l[k] * 32767);
      pcm[2 * k + 1] = Math.round(r[k] * 32767);
    }
    return { pcm, sensory, field: Array.from(field) };
  }
}
