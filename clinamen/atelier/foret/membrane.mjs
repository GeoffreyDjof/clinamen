import { creerPRNG } from '../../src/hasard.js';

const six = (f) => Array.from({ length: 6 }, (_, i) => f(i));
const somme = (a) => a.reduce((s, x) => s + x, 0);
const timbres = [
  ['peau', 'grain'],
  ['pince', 'retient'],
  ['trait', 'halo'],
];

// Six membranes à deux faces. Une déviation n'est pas encore une note.
// Le passage du seuil décharge ensemble les six membranes.
export class Pousse {
  constructor(seed, { voix = 0, traces = [], plastic = true, deaf = false } = {}) {
    this.voix = voix;
    this.plastic = plastic;
    this.deaf = deaf;
    this.rng = creerPRNG((seed ^ Math.imul(voix + 1, 0x9e3779b9)) >>> 0);

    // Chaque naissance recommence à apprendre les rapports entre capteurs.
    this.w = six((i) => six((j) => (i === j ? 0.32 : 0) + 0.28 * (this.rng.next() - 0.5)));
    this.avant = six(() => 0);

    // Les déviations opposées s'annulent, mais leur rencontre rend
    // la matière plus perméable, même après la première décharge.
    const n = Math.max(1, traces.length);
    this.v = six((i) => somme(traces.map((t) => t[i])) / (128 * n));
    const masse = somme(traces.map((t) => somme(t.map(Math.abs)))) / 128;
    this.porosite = 1 - Math.exp(-masse / 2.4);

    this.vent = 0;
    this.repos = 0;
  }

  pas(ear) {
    const x = six((i) => (this.deaf ? 0 : Math.sqrt(ear[i])));
    const son = Math.tanh(2.8 * (x[3] + 0.55 * x[4] + 0.2 * (x[0] + x[1] + x[2])));
    x[5] *= son;

    // Prédire le bloc suivant ; les écarts signés poussent les membranes.
    const a = this.avant;
    const d = six((i) => x[i] - somme(this.w[i].map((w, j) => w * a[j])));
    const erreur = Math.sqrt(somme(d.map((e) => e * e)) / 6);
    if (this.plastic) {
      const pas = 0.14 / (0.25 + somme(a.map((z) => z * z)));
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) this.w[i][j] += pas * d[i] * a[j];
    }
    this.avant = x;

    // Même bande de hasard par bloc, que l'on joue ou non.
    const rafale = this.rng.next();
    const air = six(() => 2 * this.rng.next() - 1);
    const souffle = this.rng.next();
    this.vent = rafale < [0.072, 0.061, 0.052][this.voix] ? 1 : Math.max(0, this.vent - 0.042);

    if (this.repos > 0) {
      this.repos--;
      return { geste: null, tension: 0, erreur };
    }

    const v = this.v;
    const charge = somme(v.map((z) => z * z));
    const fuite = 0.925 + 0.048 * this.porosite;
    const agitation =
      (0.55 * this.vent + son * (0.4 - 0.31 * this.vent)) * (1 + 0.18 * this.porosite);

    // Chaque membrane entend aussi, à rebours, une autre région du son.
    // Les autres courants lui disputent la capacité de persister.
    const courant = six((i) => {
      const j = (i + 1 + this.voix) % 6;
      const surprise = 0.21 * Math.tanh(3 * (d[i] - 0.72 * d[j]));
      const rivalite = 0.055 * (charge - v[i] * v[i]);
      const z = (fuite - rivalite) * v[i] + surprise + 0.065 * (x[i] - x[j]) + agitation * air[i];
      return Math.sign(z) * Math.max(0, Math.abs(z) - 0.008);
    });

    let k = 0;
    for (let i = 1; i < 6; i++) if (Math.abs(courant[i]) > Math.abs(courant[k])) k = i;

    const tension = Math.abs(courant[k]);
    if (tension < 1) {
      this.v = courant;
      return { geste: null, tension, erreur };
    }

    const attaque = Math.abs(courant[k] - v[k]);
    const reed = (2 * k + Number(courant[k] < 0) + 5 * this.voix) % 12;
    const kind = timbres[this.voix][attaque < 0.32 ? 1 : 0];
    const force = Math.min(1, 0.14 + 1.15 * attaque + 0.13 * son);

    this.v = six(() => 0);
    this.repos = 5 + 2 * this.voix + Math.floor(10 * souffle);
    return { geste: { kind, reed, force }, tension: 1, erreur };
  }

  // Au rideau, rien que la déformation encore présente.
  reste() {
    const t = this.v.map((z) => Math.trunc(128 * z) || 0);
    return t.some((z) => z !== 0) ? [t] : [];
  }
}
