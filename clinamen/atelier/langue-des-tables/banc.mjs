// Nouvelles prises B. Les mains ne connaissent ni l'ordre de ce banc ni son nom.
import { hashChaine } from '../../src/hasard.js';
import { prise, registres, matieres } from './pinces.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('prises', { recursive: true });
function imprimer(nom, n, empreinte) {
  const sons = [];
  for (let i = 0; i < n; i++) {
    const seed = hashChaine('voisines', nom, i);
    for (const son of empreinte(seed)) sons.push(Buffer.from(son.buffer));
  }
  writeFileSync('prises/' + nom + '.pcm', Buffer.concat(sons));
}
const appels = (s) =>
  [0, 1].flatMap((k) => [0, 6, 11].map((reed) => prise('pince', reed, hashChaine(s, k))));
const reponses = (s) =>
  matieres.flatMap((kind) => registres.map((reed) => prise(kind, reed, s, 24)));
imprimer('concert', 128, appels);
imprimer('apres', 32, appels);
imprimer('repons', 16, reponses);
imprimer('seule', 1, reponses);
