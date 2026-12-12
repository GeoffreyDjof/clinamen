import { hashChaine } from '../../src/hasard.js';
import { creerPercepteurTampon } from '../../src/son/perception.js';
import { Table, SR, SAMPLES } from '../place-vide/table.mjs';
import { GHOST, MAX_AHEAD, contact } from '../place-vide/futurs.mjs';
import { Pousse } from './nerf.mjs';
import { Pousse as Membrane } from './membrane.mjs';
import { CAPACITE, fruit, suspendre } from './fruit.mjs';

// A duet has two physical tables. A third voice has no score, strings or
// release: it is the instantaneous product of their two pressures. Zero on
// either side means zero in the middle, even when the other plays loudly.
export class Bouche {
  constructor() {
    this.lr = [new Float32Array(SAMPLES), new Float32Array(SAMPLES)];
    this.ear = creerPercepteurTampon({
      sampleRate: SR,
      numberOfChannels: 2,
      getChannelData: (i) => this.lr[i],
    });
  }
  croiser(a, b) {
    const [l, r] = this.lr,
      pcm = new Int16Array(SAMPLES * 2);
    let masse = 0;
    for (let k = 0; k < SAMPLES; k++) {
      const x = (a.pcm[k * 2] + a.pcm[k * 2 + 1]) / 65536;
      const y = (b.pcm[k * 2] + b.pcm[k * 2 + 1]) / 65536;
      const z = 5 * x * y;
      masse += z * z;
      l[k] = 0.88 * Math.tanh(x + 0.15 * y + z);
      r[k] = 0.88 * Math.tanh(y + 0.15 * x + z);
      pcm[k * 2] = Math.round(32767 * l[k]);
      pcm[k * 2 + 1] = Math.round(32767 * r[k]);
    }
    const { rms, bandes: d, flux, centroide } = this.ear.evaluer(0);
    const sensory = [
      Math.tanh(1.7 * (d[0] + d[1])),
      Math.tanh(2.4 * (d[2] + d[3])),
      Math.tanh(9 * (d[4] + d[5] + d[6])),
      Math.tanh(3.2 * rms),
      Math.min(1, 2.7 * flux),
      Math.min(1, centroide / 2300),
    ];
    return {
      pcm,
      sensory,
      field: a.field.map((v, i) => Math.hypot(v, b.field[i])),
      croisement: Math.sqrt(masse / SAMPLES),
    };
  }
}

// The chamber knows nothing about the trees, the calendar, or the end of
// its night. Actors hear the stereo they made together on the PREVIOUS tick.
export class Chambre {
  constructor(seed, sources, { plastic = true, deaf = false, souche = false } = {}) {
    const fruits = sources.map(fruit);
    if (fruits.length < 1 || fruits.length > 2) throw Error('Une ou deux entrées.');
    this.tables = fruits.map((_, i) => new Table(hashChaine(seed, 'bois', i)));
    this.bouche = fruits.length === 2 ? new Bouche() : null;
    this.attente = fruits.flatMap((f, cote) => f.gestes.map((g) => ({ ...g, cote, id: GHOST })));
    if (this.attente.length > CAPACITE) throw Error('Rencontre trop dense.');
    this.at = 0;
    this.gauche = 0;
    this.droite = 0;
    this.ear = [0, 0, 0, 0, 0, 0];
    const traces = fruits.flatMap((f) => f.traces);
    // Two forms of prediction. The sign of a PAIR of unfinished currents,
    // not a family ID, changes which learning rule a fresh voice receives.
    // Zero cancels to the default. The older relay remains reproducible.
    this.mains = [0, 1, 2].map((voix) => {
      const charge = traces.reduce((n, v) => n + v[voix] + v[voix + 3], 0);
      const pore = !souche && (charge === 0 ? voix === 1 : charge < 0);
      const Main = pore ? Membrane : Pousse;
      return new Main(hashChaine(seed, 'nerf', voix), { voix, traces, plastic, deaf });
    });
    this.peaux = this.mains.map((m) => Number(m instanceof Membrane));
    this.tensions = [0, 0, 0];
  }
  // Untrusted players can only choose a contact, never a clock or a seat.
  proposer(g, dans, cote = 0) {
    if (
      !g ||
      !contact(g) ||
      g.kind === 'vide' ||
      !Number.isInteger(dans) ||
      dans < 1 ||
      dans > MAX_AHEAD ||
      !Number.isInteger(cote) ||
      !this.tables[cote] ||
      this.attente.length >= CAPACITE
    )
      return false;
    const { kind, reed, force } = g;
    this.attente.push({ at: this.at + dans, id: 6, cote, kind, reed, force });
    return true;
  }
  couper() {
    return suspendre(this.at, this.attente, this.mains);
  }
  pas() {
    const t = this.at,
      contacts = this.attente.filter((g) => g.at === t);
    this.attente = this.attente.filter((g) => g.at > t);
    const decisions = [];
    for (const [id, m] of this.mains.entries()) {
      const { geste, tension } = m.pas(this.ear);
      this.tensions[id] = tension;
      if (!geste || this.attente.length >= CAPACITE) continue;
      const { kind, reed, force } = geste;
      // In a graft, the third hand plays into the quieter wood. The others
      // belong to opposite tables but all three hear the common product.
      const cote = !this.bouche ? 0 : id < 2 ? id : Number(this.droite < this.gauche);
      const g = { id, cote, kind, reed, force, at: t + [14, 6, 25][id] };
      this.attente.push(g);
      decisions.push(g);
    }
    for (const g of contacts) this.tables[g.cote].excite(g, t);
    let son = this.tables[0].render();
    if (this.bouche) {
      const b = this.tables[1].render();
      this.gauche = son.sensory[3];
      this.droite = b.sensory[3];
      son = this.bouche.croiser(son, b);
    }
    this.ear = son.sensory;
    this.at++;
    return { ...son, contacts, decisions };
  }
}
