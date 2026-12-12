import { Resident } from './attente.mjs';
import { Table, NAMES } from './table.mjs';
import { hashChaine } from '../../src/hasard.js';
import { MAX_AHEAD, GHOST, readSpore, contact } from './futurs.mjs';
export { MAX_AHEAD };
export function valid(g) {
  return Boolean(
    g &&
    typeof g === 'object' &&
    Number.isSafeInteger(g.at) &&
    g.at >= 0 &&
    Number.isInteger(g.id) &&
    g.id >= 0 &&
    g.id < NAMES.length &&
    (g.id < 3 ? typeof g.away === 'boolean' : contact(g)),
  );
}
// The actual clock is owned by an audio scheduler or a monotonic server, not by
// the network. Every tick renders first from past decisions, then hears the mix.
export class Scene {
  constructor(seed = 53, options = {}) {
    this.seed = seed;
    this.at = 0;
    this.board = new Table(seed);
    this.residents = [0, 1, 2].map((i) => new Resident(i, hashChaine(seed, i), options));
    this.away = [false, false, false];
    this.pending = new Map();
    this.last = [0, 0, 0, 0, 0, 0];
    this.history = [];
    if (options.spore !== undefined) {
      this.flight = new Map();
      for (const g of readSpore(options.spore).gestes) this.commit({ ...g, id: GHOST });
    }
  }
  commit(g) {
    const list = this.flight.get(g.at) || [];
    list.push(g);
    this.flight.set(g.at, list);
  }
  offer(g) {
    if (!valid(g)) return 'invalide';
    if (g.at < this.at) return 'tardif';
    if (g.at > this.at + MAX_AHEAD) return 'lointain';
    const list = this.pending.get(g.at) || [];
    if (list.some((v) => v.id === g.id)) return 'doublon';
    list.push({ ...g });
    this.pending.set(g.at, list);
    return 'reçu';
  }
  tick() {
    let t = this.at,
      ext = (this.pending.get(t) || []).sort((a, b) => a.id - b.id);
    this.pending.delete(t);
    const gestures = this.flight?.get(t) || [];
    this.flight?.delete(t);
    for (let e of ext)
      if (e.id < 3) this.away[e.id] = e.away;
      else gestures.push(e);
    let traces = this.residents.map((r, id) => {
      let { gesture, forecast, loss, prob } = r.listen(this.last);
      if (gesture && !this.away[id]) {
        // A decision cannot be recalled. Six of this hand's prediction
        // horizons between leaving the body and touching the string.
        if (this.flight) this.commit({ id, at: t + 6 * r.net.horizon, ...gesture });
        else gestures.push({ id, at: t, ...gesture });
      }
      return [forecast[id], loss, prob];
    });
    for (let e of gestures) this.board.excite(e, t);
    let { pcm, field, sensory } = this.board.render();
    this.last = sensory;
    this.history.push(sensory);
    if (this.history.length > 100) this.history.shift();
    this.at++;
    const frame = { t, field, traces, ear: sensory, away: [...this.away], gestures };
    if (this.flight) {
      frame.flight = Array.from(this.flight.values()).flat();
      // View only: visitors see their own journey. The models still hear PCM.
      for (const list of this.pending.values())
        for (const g of list) if (g.id === 6 && g.kind !== 'vide') frame.flight.push(g);
    }
    return { pcm, frame };
  }
  observation() {
    // Recent envelopes averaged over 400 ms windows, no event lists or agent IDs.
    const bars = [];
    for (let i = Math.max(0, this.history.length - 100); i < this.history.length; i += 10) {
      const w = this.history.slice(i, i + 10);
      bars.push(
        [0, 1, 2, 3, 4].map((k) => Math.round((9 * w.reduce((s, v) => s + v[k], 0)) / w.length)),
      );
    }
    return { at: this.at, bars };
  }
}
export function partition(letters) {
  let by = new Map();
  for (let g of letters) {
    if (!valid(g)) throw Error('geste illisible');
    let list = by.get(g.at) || [];
    list.push(g);
    by.set(g.at, list);
  }
  return (scene) => {
    for (let g of by.get(scene.at) || []) {
      let status = scene.offer(g);
      if (status !== 'reçu') throw Error(status);
    }
    return scene.tick();
  };
}

// v1: the Studio premiere. v2: the same inputs plus an anonymous spore.
export function replay(doc) {
  const scene = new Scene(doc.seed, { spore: doc.spore });
  const step = partition(doc.events);
  return () => step(scene);
}
