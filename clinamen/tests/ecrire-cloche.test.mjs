// « Écrire » s'ouvre sur la cloche du manifeste, commentée : ses quatre lignes sont celles de la page, et chaque essai
// que ses commentaires proposent fait ce qu'ils disent.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { CLOCHE } from '../src/ecran/cloche.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifeste = fs.readFileSync(path.join(RACINE, 'MANIFESTE.md'), 'utf8');
const premierExemple = manifeste.match(/```clinamen\n([\s\S]*?)```/)[1];
const code = (source) => source.split('\n').filter((l) => l.trim() && !l.trimStart().startsWith('#'));
const commentaires = CLOCHE.split('\n').filter((l) => l.trimStart().startsWith('#')).join('\n');
const valeurs = (c) => c.tirages.map((t) => t.valeur);
const ligneTire = /^(à 0s cloche tire .*)$/m;

test('Écrire : la première partition est la cloche du manifeste, ligne pour ligne, et elle compile sans avertissement', () => {
  assert.deepEqual(code(CLOCHE), code(premierExemple));
  const c = compiler(CLOCHE);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements.map((a) => a.message), []);
  assert.equal(c.tirages.length, 8, 'huit tirages');
  assert.deepEqual(c.evenements[0].tirage.loi, [0.5, 0.25, 0.25], 'ré deux fois sur quatre, la une fois, le silence une fois');
  assert.ok(c.evenements.every((e) => e.params.devie === 0), '« dévie 0 » sur chaque note qui sonne');
});

test('Écrire : ce que les commentaires de la cloche promettent, le compilateur le donne', () => {
  const c = compiler(CLOCHE);
  // « Changez la graine : une autre suite de la même loi »
  assert.match(commentaires, /Changez la graine/);
  const autre = compiler(CLOCHE.replace(/^graine 9$/m, 'graine 10'));
  assert.deepEqual(autre.evenements[0].tirage.loi, c.evenements[0].tirage.loi);
  assert.notDeepEqual(valeurs(autre), valeurs(c));
  // « température 0 » : il ne reste que ré
  assert.match(commentaires, /« température 0 »/);
  const froide = compiler(CLOCHE.replace(ligneTire, '$1 température 0'));
  assert.deepEqual(valeurs(froide), Array(8).fill('ré5'));
  // « température 5 » : les trois issues se valent presque
  assert.match(commentaires, /« température 5 »/);
  const chaude = compiler(CLOCHE.replace(ligneTire, '$1 température 5'));
  const loi = chaude.evenements[0].tirage.loi;
  assert.ok(Math.max(...loi) - Math.min(...loi) < 0.1, `loi à 5 : ${loi}`);
});
