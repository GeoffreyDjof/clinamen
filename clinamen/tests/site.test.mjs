// La page d'accueil du site (site/index.html) dit vrai : sa cloche est celle du manifeste, la suite qu'elle annonce est
// celle que tire le compilateur, ses fichiers sont ceux que le pipeline publie, et elle ne charge rien du dehors.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(RACINE, 'site', 'index.html'), 'utf8');
const pipeline = fs.readFileSync(path.join(RACINE, '..', '.github', 'workflows', 'site.yml'), 'utf8');
const manifeste = fs.readFileSync(path.join(RACINE, 'MANIFESTE.md'), 'utf8');
const DEPOT = 'https://github.com/GeoffreyDjof/clinamen/blob/main/';

test('accueil : la cloche de la page est celle du manifeste, et à la graine 9 elle tire la suite que la page dit', () => {
  const code = page.match(/<pre><code>([\s\S]*?)<\/code><\/pre>/)[1];
  const exemple = manifeste.match(/```clinamen\n([\s\S]*?)```/)[1];
  assert.equal(code.trim(), exemple.trim());
  const dits = { 'ré5': 'ré', 'la4': 'la', _: 'silence' };
  const suite = compiler(exemple).tirages.map((t) => dits[t.valeur]).join(', ');
  // La page met des espaces insécables devant « : » et « ; » ; la phrase se compare espaces ramenés à l'ordinaire.
  assert.ok(page.replace(/[\u00a0\u202f]/g, ' ').includes(`À la graine 9 : ${suite} ;`), `la suite tirée est « ${suite} »`);
});

test('accueil : chaque fichier local que la page demande, le pipeline le publie à cette place', () => {
  const locaux = [...page.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]).filter((r) => !/^(?:[a-z]+:|#)/i.test(r));
  assert.deepEqual(locaux.sort(), ['cloche.svg', 'instrument/']);
  assert.match(pipeline, /cp site\/index\.html \.\.\/_site\/index\.html/);
  assert.match(pipeline, /cp dist\/clinamen\.html \.\.\/_site\/instrument\/index\.html/);
  assert.match(pipeline, /cp docs\/schemas\/cloche\.svg \.\.\/_site\/cloche\.svg/);
});

test('accueil : rien ne se charge du dehors, et les renvois vers le dépôt mènent à des fichiers qui existent', () => {
  assert.doesNotMatch(page, /<script[^>]+src=|<link[^>]+stylesheet[^>]+href="https?:|<img[^>]+src="https?:|@import|url\(\s*["']?https?:/i);
  const renvois = [...page.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((r) => r.startsWith(DEPOT));
  assert.ok(renvois.length >= 2, 'le manifeste et la langue au moins');
  for (const r of renvois) assert.ok(fs.existsSync(path.join(RACINE, '..', r.slice(DEPOT.length).split('#')[0])), r);
});
