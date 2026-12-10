// clinamen/README.md dit vrai : ses renvois mènent à des fichiers, et la table des couleurs de « L'instrument » est celle
// que calcule la synesthésie.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { indiceQuintes, teinteMidi } from '../src/lumiere/synesthesie.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const texte = fs.readFileSync(path.join(RACINE, 'README.md'), 'utf8');

test('README.md : chaque fichier vers lequel la page renvoie est dans le dépôt', () => {
  const renvois = [...texte.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((r) => !/^[a-z]+:/i.test(r));
  assert.ok(renvois.length >= 5, `${renvois.length} renvois trouvés`);
  for (const renvoi of new Set(renvois)) {
    assert.ok(fs.existsSync(path.join(RACINE, renvoi.replace(/#.*$/, ''))), `renvoi sans fichier : ${renvoi}`);
  }
});

test('README.md : la table des teintes de « L’instrument » est celle de la synesthésie, classe par classe', () => {
  const classes = { 'Do': 0, 'Do♯ / Ré♭': 1, 'Ré': 2, 'Ré♯ / Mi♭': 3, 'Mi': 4, 'Fa': 5, 'Fa♯ / Sol♭': 6, 'Sol': 7, 'Sol♯ / La♭': 8, 'La': 9, 'La♯ / Si♭': 10, 'Si': 11 };
  const lignes = [...texte.matchAll(/^\| ([^|]+?) \| (\d+) \| (\d+)° \| [^|]+ \|$/gm)];
  assert.deepEqual(lignes.map((m) => m[1]).sort(), Object.keys(classes).sort());
  for (const [, nom, indice, teinte] of lignes) {
    const classe = classes[nom];
    assert.equal(indiceQuintes(classe), Number(indice), `${nom} : indice des quintes`);
    // teinte(classe) = (45° + 30° × indiceQuintes(classe)) mod 360°, et c'est la teinte d'une note de cette classe
    assert.equal((45 + 30 * Number(indice)) % 360, Number(teinte), `${nom} : la formule`);
    assert.equal(teinteMidi(60 + classe), Number(teinte), `${nom} : la teinte calculée`);
  }
  // « le triton donne la couleur complémentaire exacte »
  for (let c = 0; c < 12; c++) assert.equal((teinteMidi(60 + c + 6) - teinteMidi(60 + c) + 360) % 360, 180);
});
