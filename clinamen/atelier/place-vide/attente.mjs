import { creerPRNG } from '../../src/hasard.js';

// A delayed, self-supervised target: in H frames, what will be sounding?
// The two tanh layers have different time constants. For the gradient we
// truncate the recurrence at a single step and keep the original activations.
const N = 14,
  D = 10,
  F = Float64Array,
  clamp = (x) => Math.max(0, Math.min(1, x));
function dot(a, b) {
  let v = 0;
  for (let i = 0; i < a.length; i++) v += a[i] * b[i];
  return v;
}
function matrix(n, m, r, scale) {
  return Array.from({ length: n }, () => F.from({ length: m }, () => r.entre(-scale, scale)));
}
function learn(layer, inputs, delta, rate) {
  let back = new F(inputs.length);
  for (let j = 0; j < layer.length; j++) {
    let row = layer[j];
    for (let i = 0; i < row.length; i++) {
      back[i] += row[i] * delta[j];
      row[i] += rate * delta[j] * inputs[i];
    }
  }
  return back;
}
export class Expectation {
  constructor(seed, horizon, plastic = true) {
    this.horizon = horizon;
    this.plastic = plastic;
    const r = creerPRNG(seed);
    this.w1 = matrix(N, 1 + 6 + N, r, 0.21);
    this.w2 = matrix(D, 1 + N + D, r, 0.23);
    this.out = matrix(4, 1 + D, r, 0.09);
    this.h = new F(N);
    this.v = new F(D);
    this.queue = [];
    this.updates = 0;
  }
  observe(x) {
    // x: three register envelopes, one total envelope, transient flux, centroid.
    let old = this.queue.length === this.horizon ? this.queue.shift() : null;
    let pred = old ? old.y : new F(4),
      err = F.from(pred, (y, i) => x[i] - y);
    if (old && this.plastic) {
      let dv = learn(this.out, old.b, err, 0.057);
      let dz = F.from(old.v, (v, i) => 0.42 * (1 - v * v) * dv[i + 1]);
      let dh = learn(this.w2, old.a, dz, 0.026);
      let du = F.from(old.h, (h, i) => 0.72 * (1 - h * h) * dh[i + 1]);
      learn(this.w1, old.x, du, 0.019);
      this.updates++;
    }
    let feature = [1, ...x, ...this.h],
      h = this.w1.map((w) => Math.tanh(dot(feature, w)));
    this.h = this.h.map((v, i) => 0.28 * v + 0.72 * h[i]);
    let a = [1, ...this.h, ...this.v],
      v = this.w2.map((w) => Math.tanh(dot(a, w)));
    this.v = this.v.map((z, i) => 0.58 * z + 0.42 * v[i]);
    let b = [1, ...this.v];
    let y = this.out.map((w) => clamp(dot(b, w) + 0.09));
    this.queue.push({ x: feature, a, b, h, v, y });
    return { y, err, pred };
  }
}

// The three bodies do not share random state, a metronome or a list of attacks.
// A fixed number of counterfactual draws per tick keeps mute trials comparable.
export class Resident {
  constructor(id, seed, { plastic = true, deaf = false } = {}) {
    this.id = id;
    this.net = new Expectation(seed, [11, 6, 16][id], plastic);
    this.r = creerPRNG(seed ^ 0x387514);
    this.deaf = deaf;
    this.ref = [0, 5, 14][id];
    this.fatigue = 0;
    this.surge = 0;
    this.tension = 0;
    this.last = [1, 4, 8][id];
    this.ago = 80;
    this.period = [22, 9, 16][id];
    this.since = 99;
    this.prev = 0;
  }
  listen(perception) {
    const x = this.deaf ? [0, 0, 0, 0, 0, 0] : perception,
      i = this.id,
      { y, pred, err } = this.net.observe(x);
    const high = x[2],
      level = x[3],
      flux = x[4];
    const lost = Math.max(0, -err[(i + 1) % 3], -err[3]),
      arrived = Math.max(0, err[(i + 2) % 3], err[3]);
    this.since++;
    if (flux > 0.105 && flux > this.prev * 1.35 && this.since >= 4) {
      if (this.since <= 34) this.period = 0.68 * this.period + 0.32 * this.since;
      this.since = 0;
    }
    this.prev = flux;
    this.surge =
      0.74 * this.surge +
      [lost * 0.5 + arrived * 0.07, arrived * 0.29 + flux * 0.18, lost * 0.43 + high * 0.06][i];
    this.fatigue *= 0.967;
    this.tension = clamp(this.tension + 0.022 * (0.43 - level));
    const pulse = Math.exp(-0.32 * (this.since - this.period) ** 2);
    const want = [
      0.02 + 0.22 * this.surge + 0.12 * lost,
      0.016 + 0.29 * this.surge + 0.1 * arrived,
      0.012 + 0.21 * this.surge + 0.09 * lost,
    ][i];
    const prob = Math.min(
      0.74,
      (want + 0.24 * pulse + 0.035 * this.tension + [0.032, 0.018, 0.021][i] * (1 - level) ** 4) *
        Math.exp(-1.6 * this.fatigue - 1.6 * level),
    );
    let [coin, dice, color, shape, wait, pressure] = Array.from({ length: 6 }, () => this.r.next());
    let fire = --this.ref <= 0 && (coin < prob || this.ago > [85, 99, 128][i]);
    let gesture = null;
    this.ago++;
    if (fire) {
      // The readout selects the underheard (or newly arrived) register; a repeated
      // touch can acquire an audible short-long rhythm without transmitting an ID.
      const val = [0, 1, 2].map(
        (j) =>
          [1.2 * (pred[j] - x[j]), 0.93 * err[j], 0.91 * (y[j] - x[j])][i] + (i === j ? 0.31 : 0),
      );
      const weights = val.map((v) => Math.exp(3 * v));
      let pick = weights.reduce((a, b) => a + b) * dice;
      const reg = pick < weights[0] ? 0 : pick < weights[0] + weights[1] ? 1 : 2;
      let reed = reg * 4 + Math.floor(clamp(0.67 * color + 0.33 * (y[i] + x[5]) * 0.5) * 3.999);
      if (color < 0.16) reed = this.last;
      this.last = reed;
      const kind =
        i === 0
          ? shape < 0.65
            ? 'peau'
            : 'trait'
          : i === 1
            ? shape < 0.41
              ? 'grain'
              : shape < 0.8
                ? 'pince'
                : 'retient'
            : shape < 0.68
              ? 'halo'
              : 'pince';
      const force = clamp(0.27 + 0.42 * pressure + 0.46 * this.surge + 0.22 * Math.max(...y));
      gesture = { kind, reed, force: Math.round(force * 100) / 100 };
      this.ref = Math.round([12, 4, 19][i] + wait * [14, 7, 22][i] + (kind === 'trait' ? 9 : 0));
      this.fatigue += 0.52;
      this.tension *= 0.53;
      this.ago = 0;
    }
    return { gesture, forecast: [...pred], loss: lost, prob, level };
  }
}
