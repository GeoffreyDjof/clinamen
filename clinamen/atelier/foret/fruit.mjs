// A fruit can travel alone. It never contains an address in the forest.
import { readSpore } from '../place-vide/futurs.mjs';

export const FORMAT = 'clinamen/spore-2';
export const CAPACITE = 64;
export const vivant = ({ gestes, traces }) => gestes.length + traces.length > 0;

// v1 remains a letter, not a save of the garden. Six signed currents per
// interrupted circuit. No all-zero current to hold open a dead line.
export function fruit(raw) {
  const ancien = raw?.format === 'clinamen/spore-1';
  if (
    !ancien &&
    (raw?.format !== FORMAT ||
      !Array.isArray(raw.traces) ||
      Object.keys(raw).length !== 3 ||
      !['format', 'gestes', 'traces'].every((k) => Object.hasOwn(raw, k)))
  )
    throw Error('Fruit illisible.');
  if (!Array.isArray(raw.gestes) || raw.gestes.length > CAPACITE)
    throw Error('Trop de contacts pour cette chambre.');
  const { gestes } = readSpore(ancien ? raw : { format: 'clinamen/spore-1', gestes: raw.gestes });
  const traces = ancien ? [] : Array.from(raw.traces);
  if (traces.length > 3) throw Error('Plus de trois courants.');
  for (const v of traces) {
    if (
      !Array.isArray(v) ||
      v.length !== 6 ||
      !Array.from(v).every((n) => Number.isInteger(n) && Math.abs(n) <= 127) ||
      !v.some(Boolean)
    )
      throw Error('Courant illisible.');
  }
  return {
    format: FORMAT,
    gestes,
    traces: traces
      .map((v) => v.slice())
      .sort((a, b) => {
        for (let i = 0; i < 6; i++) if (a[i] !== b[i]) return a[i] - b[i];
        return 0;
      }),
  };
}

// At is the first frame NOT heard. Neither table nor prediction archive is
// consulted; duplicated contacts are legitimate, never coalesced by pitch.
export function suspendre(at, attente, mains) {
  return fruit({
    format: FORMAT,
    gestes: attente.map(({ at: t, reed, force, kind }) => ({ at: t - at, reed, force, kind })),
    traces: mains.flatMap((m) => m.reste()),
  });
}

// Branching without copying: each unspent element lives in exactly one child.
// Deal contacts first so that, if there are two, both children can sound.
export function diviser(source, fourche) {
  const f = fruit(source);
  if (!vivant(f)) return [];
  if (!fourche || f.gestes.length + f.traces.length < 2) return [f];
  const soeurs = [0, 1].map(() => ({ format: FORMAT, gestes: [], traces: [] }));
  let i = 0;
  for (const cle of ['gestes', 'traces']) for (const x of f[cle]) soeurs[i++ % 2][cle].push(x);
  return soeurs;
}
