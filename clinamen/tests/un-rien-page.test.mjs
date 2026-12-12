// La page « Un rien » : ses deux portes vers « Écrire » (télécharger, ouvrir), et le fichier autonome que la
// construction en tire — rien du dehors, aucun réglage à l'écran, la palette de la page d'accueil.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLE_ECRIRE, adresseEcrire, nomFichier } from '../src/un-rien/portes.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const lire = (...chemin) => fs.readFileSync(path.join(RACINE, ...chemin), 'utf8');

test('Un rien → Écrire : la loi passe par la clé qu’« Écrire » relit, à l’adresse que l’instrument sait lire', () => {
  const ecrire = lire('src', 'ecran', 'ecrire.js');
  assert.equal(ecrire.match(/const CLE_STOCKAGE = '([^']+)'/)[1], CLE_ECRIRE);
  assert.equal(CLE_ECRIRE, 'clinamen.ecrire.source');
  assert.match(lire('src', 'main.js'), /window\.location\.hash === '#ecrire'/);
  // Sur le site, la page est un dossier à côté de instrument/ ; hors ligne, un fichier à côté de clinamen.html.
  assert.equal(adresseEcrire('/clinamen/un-rien/'), '../instrument/#ecrire');
  assert.equal(adresseEcrire('/clinamen/un-rien/index.html'), '../instrument/#ecrire');
  assert.equal(adresseEcrire('/quelque/part/dist/un-rien.html'), 'clinamen.html#ecrire');
  // En studio (« npm run studio »), la page n'est pas construite : son voisin est index.html, l'instrument non construit.
  assert.equal(adresseEcrire('/un-rien.html', { construite: false }), 'index.html#ecrire');
  assert.equal(adresseEcrire('/un-rien.html', { construite: true }), 'clinamen.html#ecrire');
  for (const voisin of ['index.html', 'un-rien.html']) assert.ok(fs.existsSync(path.join(RACINE, voisin)), voisin);
  const pipeline = lire('..', '.github', 'workflows', 'site.yml');
  assert.match(pipeline, /cp dist\/clinamen\.html \.\.\/_site\/instrument\/index\.html/);
  assert.match(pipeline, /cp dist\/un-rien\.html \.\.\/_site\/un-rien\/index\.html/);
  assert.ok(fs.existsSync(path.join(RACINE, 'dist', 'clinamen.html')), 'hors ligne, les deux fichiers sont voisins dans dist/');
});

test('Un rien : « Télécharger » nomme le fichier d’après le titre, comme « Écrire »', () => {
  assert.equal(nomFichier('lucrèce'), 'lucrece.clinamen');
  assert.equal(nomFichier('un rien'), 'un-rien.clinamen');
  assert.equal(nomFichier(''), 'partition.clinamen');
});

test('Un rien : le gabarit de la page n’a aucun réglage — ni champ, ni liste, ni curseur — et ses deux seules commandes sont les portes', () => {
  const gabarit = lire('un-rien.html');
  assert.doesNotMatch(gabarit, /<(?:input|select|textarea|option|label|form)\b/i);
  assert.doesNotMatch(gabarit, /type="(?:range|number|checkbox|radio)"/i);
  const commandes = [...gabarit.matchAll(/<(?:button|a)\b[^>]*>([^<]*)</g)].map((m) => m[1].trim());
  assert.deepEqual(commandes, ['Télécharger', 'Ouvrir dans Écrire']);
  assert.match(gabarit, /<html lang="fr">/);
  assert.match(gabarit, /<title>Un rien — CLINAMEN<\/title>/);
  // Le nombre des colonnes se règle en un seul endroit (HAUTEURS) : le gabarit ne le redit pas.
  assert.doesNotMatch(gabarit, /quinze|\b15\b/i);
});

test('Un rien : la lumière est celle de la page d’accueil — ivoire sur noir, or pour l’écart', () => {
  const sources = lire('src', 'un-rien', 'style.css') + lire('src', 'un-rien', 'pluie.js');
  for (const couleur of ['#050508', '#ede6d6', '#e5c687']) assert.ok(sources.includes(couleur), couleur);
  const accueil = lire('site', 'index.html');
  for (const couleur of ['#050508', '#ede6d6', '#e5c687']) assert.ok(accueil.includes(couleur), `accueil : ${couleur}`);
});

test('Un rien : dist/un-rien.html est autonome — le code et le style y sont, rien ne s’y charge du dehors', () => {
  const page = lire('dist', 'un-rien.html');
  assert.doesNotMatch(page, /(?:src|href)="src\//, 'le gabarit ne garde aucun renvoi vers src/');
  assert.doesNotMatch(page, /<script[^>]+src=|<link[^>]+stylesheet|<img[^>]+src="https?:|@import|url\(\s*["']?https?:/i);
  assert.match(page, /<style id="un-rien-style">/);
  assert.equal([...page.matchAll(/<script>/g)].length, 1, 'un seul script, en ligne');
  // Le même compilateur que l'instrument : la langue 2 y est, avec ses messages.
  assert.ok(page.includes('deux possibles au moins sont attendus'), 'le compilateur de la langue 2 est embarqué');
  assert.ok(page.includes('Ouvrir dans Écrire'));
  // Pas la scène WebGL de l'instrument, ni ses partitions : la page reste légère.
  assert.ok(!page.includes('webgl2'), 'aucune scène WebGL');
  assert.ok(Buffer.byteLength(page) < Buffer.byteLength(lire('dist', 'clinamen.html')) / 2, 'bien plus légère que l’instrument');
});
