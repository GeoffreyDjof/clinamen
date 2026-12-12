import { hashChaine } from '../../src/hasard.js';
import { Fleuve, naissance, origine } from './rives.mjs';
import { DUREE, sondes, matrice } from './sondes.mjs';
import { comparer, conclusion } from './calcul.mjs';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
const pilote = process.argv.includes('--pilote');
const dossier = new URL('./tirage/', import.meta.url);
mkdirSync(dossier, { recursive: true });
const banc = sondes();
function grandir(famille, duo) {
  const direct = naissance(famille, duo);
  const jumelles = naissance(famille, duo);
  const bande = naissance(famille, duo, true);
  const fleuve = new Fleuve(direct, hashChaine(famille, duo));
  const attaques = [[], []];
  for (let t = 0; t < DUREE; t++) {
    const { entrees, gestes } = fleuve.jouer();
    for (let i = 0; i < 2; i++) {
      // Bande lue au fil de l'eau, jamais réinjectée. Conserver les mêmes
      // spectres ne demande pas de garder trois minutes d'audio en mémoire.
      bande[i].entendre(entrees[i]);
      const copie = jumelles[i].entendre(entrees[i]);
      if (gestes[i]) attaques[i].push([t, gestes[i].doigt]);
      assert.deepEqual(copie, gestes[i]);
    }
  }
  const poids = direct.map((m) => m.empreinte());
  assert.deepEqual(
    jumelles.map((m) => m.empreinte()),
    poids,
  );
  const ruban = bande.map((m) => m.empreinte());
  return {
    poids,
    ruban,
    attaques,
    direct: poids.map((p, i) => matrice(p, i, banc)),
    bande: ruban.map((p, i) => matrice(p, i, banc)),
    sourd: poids.map((p, i) => matrice(p, i, banc, true)),
    initial: poids.map((_, i) => matrice(origine(famille, i), i, banc)),
  };
}
const mesures = [];
for (let f = 0; f < (pilote ? 3 : 12); f++) {
  const famille = (pilote ? 501 : 2401) + f;
  const duos = [0, 1].map((d) => grandir(famille, d));
  const item = { famille };
  for (const nom of ['direct', 'bande', 'sourd', 'initial']) {
    const p = duos.map((d) => d[nom]);
    item[nom] = comparer(p);
    if (nom === 'direct' || nom === 'bande') {
      item[nom].brut = comparer(p, true);
      item[nom].matrices = p;
    } else assert(Math.abs(item[nom].D) < 1e-10);
  }
  item.attaques = duos.map((d) => d.attaques.map((a) => a.length));
  mesures.push(item);
  writeFileSync(new URL(`${famille}.json`, dossier), JSON.stringify(duos));
  console.log(
    famille,
    item.attaques.flat().join('/'),
    'D',
    item.direct.D.toFixed(5),
    'bande',
    item.bande.D.toFixed(5),
    'écart',
    (item.direct.D - item.bande.D).toFixed(5),
  );
}
const decision = conclusion(mesures);
console.log(decision);
writeFileSync(
  new URL(pilote ? 'pilote.json' : 'resultats.json', dossier),
  JSON.stringify({ mesures, decision }, null, 1) + '\n',
);
