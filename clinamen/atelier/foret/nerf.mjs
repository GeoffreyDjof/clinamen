// A reference instrument: a predictor and six competing motor currents.
// A fired cell discharges the whole pool. The predictor, fatigue, and random
// stream never travel. Opposed pressures can cancel when two fruits arrive.
import { Expectation } from '../place-vide/attente.mjs';
import { creerPRNG, hashChaine } from '../../src/hasard.js';
const clamp = (x) => Math.max(0, Math.min(1, x));
const muet = [0, 0, 0, 0, 0, 0];
export class Pousse {
  constructor(seed, { voix = 0, traces = [], plastic = true, deaf = false } = {}) {
    this.i = voix;
    this.deaf = deaf;
    this.r = creerPRNG(hashChaine(seed, 'motricité'));
    this.net = new Expectation(seed, [13, 6, 23][voix], plastic);
    this.refractaire = 0;
    this.c = Array.from({ length: 6 }, (_, k) =>
      Math.tanh(traces.reduce((x, v) => x + v[k] / 127, 0)),
    );
    // A residue changes the excitability of a new cell, not just its start.
    this.gain = this.c.map((x) => Math.exp(0.8 * x));
    this.pente = [0.043, 0.071, 0.032][voix] * this.r.entre(0.85, 1.15);
  }
  pas(ear) {
    const e = this.deaf ? muet : ear,
      i = this.i,
      { err, y } = this.net.observe(e);
    const [couleur, elan, bruit] = [this.r.next(), this.r.next(), this.r.next()];
    let geste = null;
    const erreur = Math.abs(err[3]);
    if (this.refractaire > 0) {
      this.refractaire--;
      return { geste, tension: 0, erreur };
    }
    let fort = -1,
      cellule = 0;
    for (let k = 0; k < 6; k++) {
      const bande = k % 3,
        signe = k < 3 ? 1 : -1;
      const ecoute = signe * (err[bande] + 0.58 * err[3]);
      const envie = this.pente * (bande === i ? 1 : 0.76) * this.gain[k];
      const v =
        0.956 * this.c[k] +
        envie * (0.46 + 0.76 * this.r.next()) * (1 - 0.82 * e[3]) +
        0.25 * ecoute +
        0.035 * e[4] -
        0.006;
      this.c[k] = Math.max(-0.99, v);
      if (v > fort) {
        fort = v;
        cellule = k;
      }
    }
    if (fort >= 1) {
      const b = cellule % 3,
        kind = [
          ['peau', 'pince'],
          ['grain', 'pince'],
          ['trait', 'halo'],
        ][i][Number(cellule >= 3)];
      const reed =
        4 * b + Math.min(3, Math.floor(4 * clamp(0.65 * couleur + 0.24 * e[5] + 0.3 * y[b])));
      geste = { kind, reed, force: 0.29 + 0.37 * elan + 0.27 * clamp(2 * erreur) };
      this.refractaire = Math.floor([8, 3, 18][i] + bruit * 13);
      this.c.fill(0);
    }
    return { geste, tension: clamp(fort), erreur };
  }
  reste() {
    return Math.max(...this.c) < 0.48 ? [] : [this.c.map((x) => Math.round(x * 127))];
  }
}
