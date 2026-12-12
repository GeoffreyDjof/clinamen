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
  assert.deepEqual(locaux.sort(), ['cloche.svg', 'instrument/', 'un-rien/']);
  assert.match(pipeline, /cp site\/index\.html \.\.\/_site\/index\.html/);
  assert.match(pipeline, /cp dist\/clinamen\.html \.\.\/_site\/instrument\/index\.html/);
  assert.match(pipeline, /cp docs\/schemas\/cloche\.svg \.\.\/_site\/cloche\.svg/);
  // « Un rien », la page à côté : construite comme l'instrument, publiée sous un-rien/, et tenue égale aux sources.
  assert.match(pipeline, /mkdir -p [^\n]*\.\.\/_site\/un-rien\b/);
  assert.match(pipeline, /cp dist\/un-rien\.html \.\.\/_site\/un-rien\/index\.html/);
  assert.match(pipeline, /git diff --exit-code -- dist\/clinamen\.html dist\/un-rien\.html/);
});

test('accueil : rien ne se charge du dehors, et les renvois vers le dépôt mènent à des fichiers qui existent', () => {
  assert.doesNotMatch(page, /<script[^>]+src=|<link[^>]+stylesheet[^>]+href="https?:|<img[^>]+src="https?:|@import|url\(\s*["']?https?:/i);
  const renvois = [...page.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((r) => r.startsWith(DEPOT));
  assert.ok(renvois.length >= 2, 'le manifeste et la langue au moins');
  for (const r of renvois) assert.ok(fs.existsSync(path.join(RACINE, '..', r.slice(DEPOT.length).split('#')[0])), r);
});

test('accueil : une adresse qui visait l’instrument (#aeronef, #ecrire, ?aeronef=1, ?debug) y mène, requête et fragment compris ; un lien partagé (?fbclid, ?utm_source) reste à l’accueil', () => {
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1, 'un seul script, en ligne');
  const renvois = [];
  const essayer = (search, hash) => {
    const location = { search, hash, replace: (vers) => renvois.push(vers) };
    new Function('location', 'URLSearchParams', scripts[0])(location, URLSearchParams);
  };
  essayer('', '#aeronef');
  essayer('?aeronef=1', '');
  essayer('?debug', '#x');
  essayer('?fbclid=IwAR0abc', '');
  essayer('?utm_source=mastodon&utm_medium=social', '');
  essayer('', '#ce-qui-est-neuf');
  essayer('', '');
  essayer('', '#ecrire');
  essayer('?utm_source=mastodon', '#ecrire');
  assert.deepEqual(renvois, ['instrument/#aeronef', 'instrument/?aeronef=1', 'instrument/?debug#x', 'instrument/#ecrire', 'instrument/?utm_source=mastodon#ecrire']);
  // Ce sont bien les seules adresses que l'instrument lit
  const main = fs.readFileSync(path.join(RACINE, 'src', 'main.js'), 'utf8');
  const lus = [...main.matchAll(/\.has\('([a-z]+)'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(lus, ['aeronef', 'debug']);
  assert.match(main, /window\.location\.hash === '#aeronef'/);
  // « #ecrire » ouvre « Écrire », qui relit la partition sauvegardée : c'est par là qu'« Un rien » passe sa loi.
  assert.match(main, /window\.location\.hash === '#ecrire'/);
  const fragments = [...main.matchAll(/window\.location\.hash === '(#[a-z]+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(fragments, ['#aeronef', '#ecrire']);
});
