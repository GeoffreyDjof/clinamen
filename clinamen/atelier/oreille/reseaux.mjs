import { rng, PIX, NACT } from './feuille.mjs';
const N = 16,
  F = Float64Array,
  dot = (x, y) => x.reduce((s, v, i) => s + v * y[i], 0);
// Nonlinear recurrent reservoir; actions are predictions of the physical return
// at the pickup, not pitch labels. Only the motor readout learns (normalized LMS).
export class Player {
  constructor(sense, seed) {
    this.sense = sense;
    this.seed = seed;
    let d = sense === 'eye' ? PIX : 7,
      r = rng(seed),
      sym = () => 2 * r() - 1;
    this.input = Array.from({ length: N }, () =>
      F.from({ length: d }, () => (sym() * 2.9) / Math.sqrt(d)),
    );
    this.loop = Array.from({ length: N }, () =>
      F.from({ length: N }, () => (sym() * 1.14) / Math.sqrt(N)),
    );
    this.bias = F.from({ length: N }, () => sym() * 0.33);
    this.weights = Array.from({ length: NACT }, () =>
      F.from({ length: N + 1 }, () => sym() * 0.016),
    );
    this.reset();
  }
  reset() {
    this.h = new F(N);
    this.phi = F.from([1, ...this.h]);
    return this;
  }
  observe(o) {
    let x = o[this.sense];
    this.h = F.from(
      this.h,
      (v, i) =>
        0.28 * v +
        0.72 * Math.tanh(this.bias[i] + dot(this.input[i], x) + dot(this.loop[i], this.h)),
    );
    this.phi = F.from([1, ...this.h]);
  }
  motor(coin = 0.99, draw = 0.5, epsilon = 0) {
    if (coin < epsilon) return Math.min(NACT - 1, Math.floor(draw * NACT));
    let best = -1,
      bv = -Infinity;
    for (let a = 0; a < NACT; a++) {
      let v = dot(this.weights[a], this.phi);
      if (v > bv) {
        bv = v;
        best = a;
      }
    }
    return best;
  }
  adjust(a, phi, power) {
    let w = this.weights[a],
      err = Math.log1p(8 * power) - dot(w, phi),
      alpha = 0.21 / (0.2 + dot(phi, phi));
    for (let i = 0; i < w.length; i++) w[i] += alpha * err * phi[i];
  }
  clone(keepState = false) {
    let b = new Player(this.sense, this.seed);
    b.weights = this.weights.map((v) => v.slice());
    if (keepState) {
      b.h = this.h.slice();
      b.phi = this.phi.slice();
    }
    return b;
  }
  measure(o) {
    return this.sense === 'eye' ? o.seen : o.heard;
  }
}
