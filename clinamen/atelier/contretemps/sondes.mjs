import { hashChaine } from '../../src/hasard.js';
import { Table, HZ } from '../place-vide/table.mjs';
import { contact, Main, Oreille, DOIGTS, silence } from './rives.mjs';

export const DUREE = 180 * HZ,
  PRISES = 32,
  ECOUTE = 40;
export function impulsion(rive, doigt, prise) {
  const seed = hashChaine('sonde', rive, prise);
  const table = new Table(seed);
  table.excite(contact(rive, doigt, 0.52 + (0.31 * ((prise * 13) % 32)) / 31), 0);
  return table;
}
// Change le son, jamais la suite des tirages entre doigts ou entre jumelles.
export function bruit(rive, prise) {
  return hashChaine('geste', rive, prise);
}
export function sondes() {
  return [0, 1].map((rive) =>
    Array.from({ length: PRISES }, (_, prise) =>
      Array.from({ length: DOIGTS }, (_, doigt) => {
        const table = impulsion(1 - rive, doigt, prise);
        const oreille = new Oreille();
        return Array.from({ length: ECOUTE }, () => oreille.lire(table.render().pcm));
      }),
    ),
  );
}
export function demander(poids, seed, air, sourd = false) {
  const main = new Main(poids, seed, false);
  for (let i = 0; i < air.length; i++) {
    const g = main.entendre(sourd ? silence : air[i]);
    if (g) return g.doigt;
  }
  return -1;
}
export function matrice(poids, rive, banc, sourd = false) {
  const p = Array.from({ length: DOIGTS }, () => Array(DOIGTS).fill(0));
  for (const [prise, appels] of banc[rive].entries()) {
    for (const [i, air] of appels.entries()) {
      const j = demander(poids, bruit(rive, prise), air, sourd);
      if (j !== -1) p[i][j] += 1 / banc[rive].length;
    }
  }
  return p;
}
