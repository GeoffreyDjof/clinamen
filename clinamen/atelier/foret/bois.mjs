import { creerPRNG, hashChaine } from '../../src/hasard.js';
import { SAMPLES } from '../place-vide/table.mjs';
import { Chambre } from './chambre.mjs';
import { CAPACITE, fruit, vivant, diviser } from './fruit.mjs';

// The calendar is NOT sent to a chamber. A dormant fruit is spent once;
// dried bark keeps a location and two edges for the eye, never an old fruit.
export const PLACES = 12;
const ECORCES = 46;
const format = 'clinamen/sol-1';
function nombre(x, max = Number.MAX_SAFE_INTEGER - 10000) {
  if (!Number.isSafeInteger(x) || x < 0 || x > max) throw Error('Sol illisible.');
  return x;
}
function adresse(id) {
  if (id === 1) return { x: 0.5, y: 0.5 };
  const a = 2.39996323 * id,
    r = 0.14 + 0.28 * ((id * 0.271828) % 1);
  return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) };
}
const force = (f) =>
  Math.min(1, 0.2 + 0.45 * Math.max(0, ...f.gestes.map((g) => g.force)) + 0.12 * f.traces.length);
// Complementarity, not identity, attracts: different average registers and
// currents of opposite polarity make a meeting more probable, not mandatory.
function ecart(a, b) {
  const registre = (f) => f.gestes.reduce((s, g) => s + g.reed, 0) / (f.gestes.length || 1);
  const charge = (f) =>
    f.traces.flat().reduce((s, v) => s + v, 0) / (127 * 6 * (f.traces.length || 1));
  return Math.abs(registre(a) - registre(b)) / 11 + 0.5 * Math.abs(charge(a) - charge(b));
}
function lit(sol) {
  if (sol?.format !== format || !Array.isArray(sol.places) || sol.places.length > PLACES)
    throw Error('Sol illisible.');
  const ids = new Set(),
    t = nombre(sol.t),
    nuit = nombre(sol.nuit),
    numero = nombre(sol.numero);
  const places = sol.places.map((p) => {
    const id = nombre(p.id, numero),
      ne = nombre(p.ne, t),
      reveil = nombre(p.reveil, t + 2000),
      f = fruit(p.fruit);
    if (id === 0 || ids.has(id) || !vivant(f) || reveil < ne) throw Error('Dormance illisible.');
    ids.add(id);
    return { id, ne, reveil, fruit: f, parents: [] };
  });
  return {
    t,
    nuit,
    numero,
    seed: nombre(sol.seed, 0xffffffff),
    repos: nombre(sol.repos, t + 14),
    places,
  };
}
export class Bois {
  constructor(seed, sources = [], options = {}) {
    this.seed = nombre(seed, 0xffffffff);
    this.options = options;
    this.t = 0;
    this.nuit = 0;
    this.numero = 0;
    this.places = [];
    this.traces = [];
    this.chambre = null;
    this.jeu = [];
    this.histoire = [];
    this.repos = 0;
    for (const f of sources) this.planter(f);
  }
  static reprendre(sol, options = {}) {
    const etat = lit(sol);
    const b = new Bois(etat.seed, [], options);
    return Object.assign(b, etat);
  }
  get fini() {
    return !this.chambre && !this.places.length;
  }
  // Cold storage is a boundary, not a way of smuggling the hands' weights.
  sauver() {
    if (this.chambre) throw Error('Couper avant de sauver.');
    const { t, nuit, numero, seed } = this;
    const places = this.places.map(({ id, ne, reveil, fruit: f }) => ({
      id,
      ne,
      reveil: Math.max(reveil, this.repos),
      fruit: fruit(f),
    }));
    return { format, t, nuit, numero, seed, repos: this.repos, places };
  }
  planter(source) {
    const f = fruit(source);
    // Reserve room for at least one successor in a busy chamber.
    if (!vivant(f) || this.places.length >= PLACES - Number(!!this.chambre))
      throw Error('Fruit vide ou clairière pleine.');
    return this.entrer(f, this.t, []);
  }
  entrer(f, reveil, parents) {
    const p = {
      id: ++this.numero,
      ne: this.t,
      reveil: Math.max(reveil, this.repos),
      parents,
      fruit: f,
    };
    this.places.push(p);
    return p.id;
  }
  reveiller(id) {
    const p = this.places.find((x) => x.id === id);
    if (!p) return false;
    p.reveil = Math.max(this.t, this.repos);
    return true;
  }
  // A separate draw per function: removing a sibling does not consume any
  // draw that would have gone to the new brains or their acoustic tables.
  ouvrir() {
    const libres = this.places
      .filter((p) => p.reveil <= this.t)
      .sort((a, b) => a.reveil - b.reveil || a.id - b.id);
    if (!libres.length || this.t < this.repos) return false;
    const n = ++this.nuit;
    const r = creerPRNG(hashChaine(this.seed, n, 'rencontre'));
    const a = libres.shift();
    this.jeu = [a];
    let score = -1,
      autre = null;
    for (const p of libres) {
      if (a.fruit.gestes.length + p.fruit.gestes.length > CAPACITE) continue;
      const s = 0.68 * ecart(a.fruit, p.fruit) + r.next();
      if (s > score) {
        autre = p;
        score = s;
      }
    }
    if (autre && score > 0.64 - 0.09 * libres.length) this.jeu.push(autre);
    this.places = this.places.filter((p) => !this.jeu.includes(p));
    this.fin = this.t + creerPRNG(hashChaine(this.seed, n, 'nuit')).entier(112, 285);
    this.chambre = new Chambre(
      hashChaine(this.seed, n, 'pluie'),
      this.jeu.map((p) => p.fruit),
      this.options,
    );
    return true;
  }
  toucher(g, dans = 19, cote = 0) {
    return this.chambre?.proposer(g, dans, cote) ?? false;
  }
  couper() {
    if (!this.chambre) return null;
    const reste = this.chambre.couper();
    const parents = this.jeu.map((p) => p.id);
    const r = creerPRNG(hashChaine(this.seed, this.nuit, 'hiver'));
    const libres = PLACES - this.places.length;
    const fourche = libres >= 2 && (this.places.length < 3 || r.next() < 0.63);
    const fruits = diviser(reste, fourche);
    for (const { id, ne, parents } of this.jeu)
      this.traces.push({ id, ne, parents, fin: !fruits.length });
    this.traces = this.traces.slice(-ECORCES);
    const duree = this.chambre.at;
    const peaux = this.chambre.peaux;
    this.chambre = null;
    this.jeu = [];
    this.histoire = [];
    this.repos = this.t + r.entier(5, 14);
    for (const p of this.places) p.reveil = Math.max(p.reveil, this.repos);
    const enfants = fruits.map((f, i) =>
      this.entrer(f, i ? this.t + r.entier(250, 1090) : this.repos, parents),
    );
    return {
      nuit: this.nuit,
      t: this.t,
      duree,
      peaux,
      parents,
      enfants,
      gestes: reste.gestes.length,
      courants: reste.traces.length,
    };
  }
  image(son = {}) {
    const nodes = [],
      links = [];
    const ajouter = (p, etat) => {
      const { id, ne, parents } = p;
      nodes.push({
        id,
        ...adresse(id),
        age: this.t - ne,
        etat,
        force: p.fruit ? force(p.fruit) : 0.2,
      });
      for (const a of parents) links.push({ a, b: id, greffe: parents.length === 2 });
    };
    for (const p of this.traces) ajouter(p, p.fin ? 'fin' : 'trace');
    for (const p of this.places) ajouter(p, 'veille');
    for (const p of this.jeu) ajouter(p, 'jeu');
    if (this.jeu.length === 2) links.push({ a: this.jeu[0].id, b: this.jeu[1].id, greffe: true });
    const c = this.chambre;
    const pending = c
      ? c.attente.map((g) => ({
          dans: g.at - c.at + 1,
          reed: g.reed,
          force: g.force,
          id: this.jeu[g.cote].id,
        }))
      : [];
    return {
      t: this.t,
      nuit: this.nuit,
      nodes,
      links,
      gestes: this.histoire,
      pending,
      amande: this.t < 45 && this.numero === 1 ? (this.jeu[0] ?? this.places[0])?.fruit : undefined,
      field: son.field ?? Array(12).fill(0),
      ear: son.sensory ?? Array(6).fill(0),
      pulsions: c ? [...c.tensions] : [0, 0, 0],
      croisement: son.croisement || 0,
      fin: c ? this.fin - this.t : 0,
    };
  }
  pas() {
    if (this.fini) return null;
    const debut = !this.chambre && this.ouvrir();
    const son = this.chambre?.pas();
    if (son) {
      this.histoire = this.histoire.filter((g) => this.t - g.t < 32);
      for (const g of son.contacts)
        this.histoire.push({
          t: this.t,
          reed: g.reed,
          force: g.force,
          kind: g.kind,
          id: this.jeu[g.cote].id,
        });
      // Release only in the loudspeakers, not a cue to the nervous systems.
      if (this.fin === this.t + 1)
        for (let k = 0; k < 256; k++)
          for (let d = 0; d < 2; d++) {
            const i = (SAMPLES - 1 - k) * 2 + d;
            son.pcm[i] = Math.round((son.pcm[i] * k) / 255);
          }
    }
    const frame = this.image(son);
    this.t++;
    const bilan = this.chambre && this.t >= this.fin ? this.couper() : null;
    return {
      pcm: son?.pcm ?? new Int16Array(SAMPLES * 2),
      frame,
      bilan,
      debut,
      decisions: son?.decisions ?? [],
    };
  }
}
