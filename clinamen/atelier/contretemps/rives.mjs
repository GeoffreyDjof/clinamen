// Deux corps, chacun avec six contacts possibles, pas de lexique partagé.
import { creerPRNG, hashChaine } from '../../src/hasard.js';
import { Table, SAMPLES } from '../place-vide/table.mjs';

export const corps = [
  [
    ['peau', 0],
    ['pince', 2],
    ['grain', 4],
    ['trait', 6],
    ['pince', 8],
    ['grain', 11],
  ],
  [
    ['pince', 0],
    ['grain', 2],
    ['peau', 4],
    ['pince', 6],
    ['trait', 8],
    ['pince', 11],
  ],
];
export const DOIGTS = corps[0].length;
export function contact(rive, doigt, force) {
  const [kind, reed] = corps[rive][doigt];
  return { id: rive ? 4 : 3, kind, reed, force };
}
const cases = [...Array.from({ length: 28 }, (_, i) => i + 2), 33, 38, 44, 51, 60, 72, 90, 115];
const hann = Float64Array.from(
  { length: SAMPLES },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SAMPLES),
);
const poles = cases.map((n) => 2 * Math.cos((2 * Math.PI * n) / SAMPLES));
export const silence = new Float64Array(cases.length);
const norme = (x) => Math.sqrt(produit(x, x));
function produit(u, v) {
  let s = 0;
  for (let i = 0; i < u.length; i++) s += u[i] * v[i];
  return s;
}
function unitaire(x) {
  const n = norme(x);
  if (n > 0) for (let i = 0; i < x.length; i++) x[i] /= n;
  return x;
}

// Aucune donnée de Table.field, du générateur ou du journal moteur.
// Fenêtre de Hann, résonateurs de Goertzel, redressement des variations
// positives. L'oreille rend seulement les montées, y compris celle du trait.
export class Oreille {
  ancien = silence.slice();
  mono = new Float64Array(SAMPLES);
  lire(pcm) {
    const x = this.mono;
    for (let i = 0; i < SAMPLES; i++) x[i] = (hann[i] * (pcm[i * 2] + pcm[i * 2 + 1])) / 65536;
    const y = silence.slice();
    for (let k = 0; k < y.length; k++) {
      let a = 0,
        b = 0;
      const p = poles[k];
      for (let j = 0; j < SAMPLES; j++) {
        const z = x[j] + p * a - b;
        b = a;
        a = z;
      }
      const amp = (Math.sqrt(Math.max(0, a * a + b * b - p * a * b)) * 4) / SAMPLES;
      y[k] = Math.max(0, amp - this.ancien[k] * 0.98);
      this.ancien[k] = amp;
    }
    const n = norme(y);
    if (n > 0) {
      const gain = Math.tanh(17 * n) / n;
      for (let i = 0; i < y.length; i++) y[i] *= gain;
    }
    return y;
  }
}

const six = (f) => Array.from({ length: DOIGTS }, (_, i) => f(i));
export function origine(famille, rive) {
  const r = creerPRNG(hashChaine('peau', famille, rive));
  return six(() => Array.from(unitaire(silence.map(() => Math.max(0, r.gauss())))));
}

// Une synapse entend ce qui précède ET ce qui suit un mouvement :
// attraction de la dendrite active, faible inhibition latérale, norme bornée.
// Ni propagation d'un gradient à l'autre main ni évaluation du couple.
function associer(poids, actif, x, eta) {
  const n = norme(x);
  if (n < 1e-8 || eta < 1e-5) return;
  for (let i = 0; i < poids.length; i++) {
    const w = poids[i];
    const gain = ((i === actif ? 1 : -0.24) * eta) / n;
    for (let k = 0; k < x.length; k++) w[k] = Math.max(0, w[k] + gain * x[k]);
    unitaire(w);
  }
}

export class Main {
  trace = silence.slice();
  fatigue = six(() => 0);
  dernier = -1;
  age = 50;
  souffle = 0;
  constructor(poids, bruit, plastique = true) {
    this.poids = poids.map((w) => Float64Array.from(w));
    this.bruit = creerPRNG(bruit);
    this.plastique = plastique;
  }
  empreinte() {
    return this.poids.map((w) => Array.from(w));
  }
  // Un tirage par neurone, un pour le seuil et un pour la pression, même
  // quand la main est trop fatiguée : un autre son ne décale pas le hasard.
  entendre(x) {
    this.age++;
    const e = norme(x),
      r = this.bruit;
    this.souffle *= 0.965;
    const mem = this.trace;
    for (let i = 0; i < mem.length; i++) mem[i] = 0.67 * mem[i] + x[i];
    const n = norme(mem);
    if (this.plastique && this.dernier !== -1) {
      associer(this.poids, this.dernier, x, 0.68 * e * e * Math.exp(-this.age / 8));
    }
    let max = -Infinity,
      doigt = -1;
    for (let i = 0; i < DOIGTS; i++) {
      this.fatigue[i] *= 0.975;
      const a = produit(mem, this.poids[i]) / (0.19 + n);
      const z = 10 * a - this.fatigue[i] - Math.log(-Math.log(1 - r.next()));
      if (z > max) {
        max = z;
        doigt = i;
      }
    }
    const repos = 1 - Math.exp(-0.32 * Math.max(0, this.age - 6));
    const seuil = 0.005 + 0.00036 * Math.min(80, this.age) + (0.83 * n * n) / (0.42 + n * n);
    const amorce = r.next(),
      pression = r.next();
    if (amorce >= repos * seuil * Math.exp(-1.1 * this.souffle)) return null;
    const force = Math.min(0.91, 0.31 + 0.38 * pression + (0.27 * n) / (0.5 + n));
    this.fatigue[doigt] += 3.2;
    this.souffle += 0.44;
    this.dernier = doigt;
    this.age = 0;
    if (this.plastique) associer(this.poids, doigt, mem, (0.58 * n * n) / (0.31 + n * n));
    return { doigt, force };
  }
}

export function naissance(famille, duo, bande = false) {
  return [0, 1].map(
    (rive) =>
      new Main(origine(famille, rive), hashChaine(bande ? 'bande' : 'vent', famille, duo, rive)),
  );
}

// Les deux décisions lisent des échantillons déjà produits. Même latence
// pour les deux rives, même en cas d'attaques simultanées.
export class Fleuve {
  t = 0;
  air = [silence, silence];
  oreilles = [new Oreille(), new Oreille()];
  constructor(mains, seed) {
    this.mains = mains;
    this.tables = [0, 1].map((i) => new Table(hashChaine('bois', seed, i)));
  }
  jouer({ isoler = false, toucher = [] } = {}) {
    const t = this.t++;
    const entrees = isoler ? [silence, silence] : this.air;
    const gestes = this.mains.map((m, i) => m.entendre(entrees[i]));
    const pcm = this.tables.map((table, i) => {
      const g = gestes[i];
      if (g) table.excite(contact(i, g.doigt, g.force), t);
      if (toucher[i] != null) table.excite(contact(i, toucher[i], 0.8), t);
      return table.render().pcm;
    });
    this.air = this.oreilles.map((o, i) => o.lire(pcm[1 - i]));
    return { t, entrees, gestes, pcm };
  }
}
