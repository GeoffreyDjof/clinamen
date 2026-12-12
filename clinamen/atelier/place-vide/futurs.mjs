// A spore is not a miniature receipt. No seat, seed, sound, analysis, model
// name or absolute clock crosses the cut. Equal attacks are NOT deduplicated.
import { HZ, KINDS } from './table.mjs';
export const MAX_AHEAD = HZ * 16;
const format = 'clinamen/spore-1';
export const MAX_BYTES = 512 * 1024;
export const GHOST = 7; // unoccupied, central, never a new guest seat
const empty = () => ({ format, gestes: [] });
const exact = (obj, keys) =>
  obj &&
  typeof obj === 'object' &&
  !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length &&
  keys.every((k) => Object.hasOwn(obj, k));
const cmp = (a, b) =>
  a.at - b.at ||
  a.reed - b.reed ||
  KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) ||
  a.force - b.force;
export function contact(g) {
  return (
    KINDS.includes(g.kind) &&
    Number.isInteger(g.reed) &&
    g.reed >= 0 &&
    g.reed < 12 &&
    Number.isFinite(g.force) &&
    g.force >= 0.05 &&
    g.force <= 1
  );
}
// Canonical order so even the insertion order of two authors is forgotten.
export function readSpore(raw) {
  if (
    !exact(raw, ['format', 'gestes']) ||
    raw.format !== format ||
    !Array.isArray(raw.gestes) ||
    raw.gestes.length > 4096
  )
    throw Error('Spore illisible.');
  const s = empty();
  for (const g of raw.gestes) {
    if (
      !exact(g, ['at', 'kind', 'reed', 'force']) ||
      !Number.isInteger(g.at) ||
      g.at < 0 ||
      g.at > MAX_AHEAD ||
      !contact(g) ||
      g.kind === 'vide'
    )
      throw Error('Geste de spore illisible.');
    s.gestes.push({ at: g.at, kind: g.kind, reed: g.reed, force: g.force });
  }
  s.gestes.sort(cmp);
  return s;
}
// Three kinds of real appointments can survive: a previous spore not yet
// spent, a movement already begun, an outside contact accepted by the clock.
// This reads a queue; it never ticks a model past the curtain.
export function remains(scene) {
  const s = empty();
  for (const queue of [scene.pending, scene.flight]) {
    if (!queue) continue;
    for (const list of queue.values())
      for (const { at, id, kind, reed, force } of list) {
        if ((queue === scene.flight || id >= 3) && kind && kind !== 'vide')
          s.gestes.push({ at: at - scene.at, kind, reed, force });
      }
  }
  return readSpore(s);
}
