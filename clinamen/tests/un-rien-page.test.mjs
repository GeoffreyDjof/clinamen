// La page « Un rien » : ses deux portes vers « Écrire » (télécharger, ouvrir), et le fichier autonome que la
// construction en tire — rien du dehors, aucun réglage à l'écran, la palette de la page d'accueil.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLE_ECRIRE, CLE_PRECEDENTE, adresseEcrire, nomFichier, deposerDansEcrire } from '../src/un-rien/portes.js';
import { fauxElement } from './faux-navigateur.mjs';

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

// Un stockage comme celui du navigateur, en mémoire.
function fauxStockage(depart = {}) {
  const cases = new Map(Object.entries(depart));
  return {
    getItem: (cle) => (cases.has(cle) ? cases.get(cle) : null),
    setItem: (cle, valeur) => { cases.set(cle, String(valeur)); },
    contenu: () => Object.fromEntries(cases),
  };
}
const LOI = 'langue 2\ntitre « un rien »\ngraine 1962962960\npossibles pluie = ré5 ×2 | la4 | _\nà 0s verre tire pluie toutes 0.4s répète 100 température 1→0 halo 0.4';
const A_MOI = 'titre « à moi »\nà 0s cloche ré4';

test('Un rien → Écrire : la loi n’efface pas sans trace une partition déjà sauvegardée — elle la garde sous « clinamen.ecrire.precedente »', () => {
  assert.equal(CLE_PRECEDENTE, 'clinamen.ecrire.precedente');
  assert.equal(lire('src', 'ecran', 'ecrire.js').match(/const CLE_PRECEDENTE = '([^']+)'/)[1], CLE_PRECEDENTE, '« Écrire » relit la même clé');
  // Rien n'était sauvegardé : rien à garder
  const vide = fauxStockage();
  deposerDansEcrire(vide, LOI);
  assert.deepEqual(vide.contenu(), { [CLE_ECRIRE]: LOI });
  // Une partition était sauvegardée : elle passe sous la clé de la précédente
  const occupe = fauxStockage({ [CLE_ECRIRE]: A_MOI });
  deposerDansEcrire(occupe, LOI);
  assert.deepEqual(occupe.contenu(), { [CLE_ECRIRE]: LOI, [CLE_PRECEDENTE]: A_MOI });
  // Le même texte, déposé de nouveau, ne change rien : la précédente reste la précédente
  deposerDansEcrire(occupe, LOI);
  assert.deepEqual(occupe.contenu(), { [CLE_ECRIRE]: LOI, [CLE_PRECEDENTE]: A_MOI });
  // Une zone vidée n'est pas une partition : elle ne remplace pas la précédente
  const videe = fauxStockage({ [CLE_ECRIRE]: '', [CLE_PRECEDENTE]: A_MOI });
  deposerDansEcrire(videe, LOI);
  assert.deepEqual(videe.contenu(), { [CLE_ECRIRE]: LOI, [CLE_PRECEDENTE]: A_MOI });
  // Si la précédente ne peut pas être gardée, la loi n'est pas déposée : rien n'est effacé
  const plein = fauxStockage({ [CLE_ECRIRE]: A_MOI });
  plein.setItem = () => { throw new Error('stockage plein'); };
  assert.throws(() => deposerDansEcrire(plein, LOI), /stockage plein/);
  assert.deepEqual(plein.contenu(), { [CLE_ECRIRE]: A_MOI });
});

// Monte « Écrire » sur le faux DOM avec ce stockage ; rend ce que « Charger… » propose, groupe par groupe, et l'écran.
async function chargerDansEcrire(stockage) {
  const { monterEcrire } = await import('../src/ecran/ecrire.js');
  const avant = { window: globalThis.window, document: globalThis.document, raf: globalThis.requestAnimationFrame, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') };
  const groupes = [];
  const statuts = [];
  let options = [];
  // Les options s'ajoutent à leur groupe, puis le groupe à la liste : un groupe porte « label », une option « value ».
  const surAjout = (enfant) => {
    if (typeof enfant.label === 'string') {
      groupes.push({ etiquette: enfant.label, options });
      options = [];
    } else if (typeof enfant.value === 'string' && typeof enfant.textContent === 'string') {
      options.push({ id: enfant.value, titre: enfant.textContent });
    } else if (typeof enfant.textContent === 'string') {
      statuts.push(enfant.textContent);
    }
  };
  globalThis.window = fauxElement();
  globalThis.document = { createElement: () => fauxElement(surAjout) };
  globalThis.requestAnimationFrame = () => {};
  Object.defineProperty(globalThis, 'localStorage', { value: stockage, configurable: true });
  let ecran = null;
  const demonter = monterEcrire({ appendChild: (el) => { ecran = el; } }, { oeuvres: [], definirOrdonnanceurActif() {} });
  const choisir = (id) => {
    const liste = ecran.querySelector('.ecrire-select');
    liste.value = id;
    liste.ecouteurs.change();
    return ecran.querySelector('.ecrire-zone').value;
  };
  const fermer = () => {
    demonter();
    for (const cle of ['window', 'document']) {
      if (avant[cle] === undefined) delete globalThis[cle];
      else globalThis[cle] = avant[cle];
    }
    globalThis.requestAnimationFrame = avant.raf;
    if (avant.localStorage) Object.defineProperty(globalThis, 'localStorage', avant.localStorage);
    else delete globalThis.localStorage;
  };
  return { groupes, statuts, ecran, choisir, fermer };
}

test('Écrire : « Charger… » propose « La partition précédente » dans « Pour commencer », seulement si elle existe, et la rend', async () => {
  // Sans partition précédente : la cloche seule, comme avant
  const sans = await chargerDansEcrire(fauxStockage({ [CLE_ECRIRE]: LOI }));
  try {
    assert.equal(sans.groupes[0].etiquette, 'Pour commencer');
    assert.deepEqual(sans.groupes[0].options.map((o) => o.titre), ['La cloche — quatre lignes, huit tirages']);
    assert.ok(!sans.groupes.flatMap((g) => g.options).some((o) => /précédente/.test(o.titre)));
  } finally {
    sans.fermer();
  }
  // Avec : elle suit la cloche, et la choisir la remet dans la zone de texte et dans la sauvegarde
  const stockage = fauxStockage({ [CLE_ECRIRE]: LOI, [CLE_PRECEDENTE]: A_MOI });
  const avec = await chargerDansEcrire(stockage);
  try {
    assert.equal(avec.ecran.querySelector('.ecrire-zone').value, LOI, '« Écrire » s’ouvre sur la loi');
    assert.equal(avec.groupes[0].etiquette, 'Pour commencer');
    assert.deepEqual(avec.groupes[0].options.map((o) => o.titre), ['La cloche — quatre lignes, huit tirages', 'La partition précédente']);
    assert.deepEqual(avec.groupes.slice(1).map((g) => g.etiquette), sans.groupes.slice(1).map((g) => g.etiquette), 'les autres groupes ne changent pas');
    const id = avec.groupes[0].options[1].id;
    assert.equal(avec.choisir(id), A_MOI);
    assert.equal(stockage.getItem(CLE_ECRIRE), A_MOI, 'la partition retrouvée redevient la partition sauvegardée');
    assert.equal(stockage.getItem(CLE_PRECEDENTE), LOI, 'et la loi qu’elle remplace devient la précédente : rien ne se perd');
  } finally {
    avec.fermer();
  }
  // Une clé vide n'est pas une partition
  const vide = await chargerDansEcrire(fauxStockage({ [CLE_PRECEDENTE]: '' }));
  try {
    assert.deepEqual(vide.groupes[0].options.map((o) => o.titre), ['La cloche — quatre lignes, huit tirages']);
  } finally {
    vide.fermer();
  }
});

test('Écrire : si la partition en cours ne peut pas être mise de côté, « La partition précédente » ne la remplace pas', async () => {
  // Un stockage plein : il se lit, mais n'accepte plus rien sous la clé de la précédente.
  const stockage = fauxStockage({ [CLE_ECRIRE]: LOI, [CLE_PRECEDENTE]: A_MOI });
  const ecrireDans = stockage.setItem;
  stockage.setItem = (cle, valeur) => {
    if (cle === CLE_PRECEDENTE) throw new Error('stockage plein');
    ecrireDans(cle, valeur);
  };
  const ecran = await chargerDansEcrire(stockage);
  try {
    const id = ecran.groupes[0].options[1].id;
    assert.equal(ecran.choisir(id), LOI, 'la partition en cours reste dans la zone de texte');
    assert.deepEqual(stockage.contenu(), { [CLE_ECRIRE]: LOI, [CLE_PRECEDENTE]: A_MOI }, 'rien n’est écrasé');
    const avis = ecran.statuts.find((texte) => /mise de côté/.test(texte));
    assert.ok(avis, `l’écran le dit : ${ecran.statuts.join(' | ')}`);
    assert.match(avis, /Téléchargez d’abord la partition en cours\.$/, 'et nomme la partition à télécharger, sans pronom qui renverrait à l’autre');
    assert.ok(!ecran.statuts.some((texte) => /^Partition « .* » chargée\.$/.test(texte)), 'et ne dit pas qu’elle est chargée');
  } finally {
    ecran.fermer();
  }
});
