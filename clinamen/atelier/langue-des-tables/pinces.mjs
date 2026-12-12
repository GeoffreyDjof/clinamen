// Ce sont les sons, pas des numéros de corde, que recevra la seconde main.
import { Table, SAMPLES, SR } from '../place-vide/table.mjs';
import { hashChaine } from '../../src/hasard.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const registres = [2, 5, 9],
  matieres = ['peau', 'trait', 'grain'];
export function prise(kind, reed, seed, blocs = 6) {
  const table = new Table(seed);
  table.excite({ kind, reed, id: 7, force: 0.68 }, 0);
  const mono = new Int16Array(SAMPLES * blocs);
  for (let b = 0; b < blocs; b++) {
    const { pcm } = table.render();
    for (let i = 0; i < SAMPLES; i++) {
      const j = b * SAMPLES + i;
      const fade = Math.min(1, (mono.length - 1 - j) / 256);
      mono[j] = Math.round((fade * (pcm[2 * i] + pcm[2 * i + 1])) / 2);
    }
  }
  return mono;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (SR !== 25600 || SAMPLES !== 1024 || new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1)
    throw Error('Format de la table incompatible.');
  mkdirSync('prises', { recursive: true });
  // Variation de grain sans corrélation avec la demande. Deux banques disjointes.
  for (const [phase, n] of [
    ['jeu', 96],
    ['gel', 32],
  ]) {
    const sons = [];
    for (let j = 0; j < n; j++)
      for (const p of [0, 1])
        for (const reed of [0, 6, 11])
          sons.push(Buffer.from(prise('pince', reed, hashChaine('pluie', phase, j, p)).buffer));
    writeFileSync(`prises/${phase}.pcm`, Buffer.concat(sons));
  }
}
