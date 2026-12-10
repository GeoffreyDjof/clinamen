// Ce que la langue 2 promet, et que rien d'autre ne défendait : mêmes bits dans tous les moteurs, rien de tiré hors
// de la graine, la première langue intacte, et le son des Livres qui ne change que par un acte volontaire.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';
import * as exact from '../src/langue/exact.js';
import { preparerTamponSpectral } from '../src/son/organes/spectre.js';
import { empreinteDuSon, DOSSIER_LIVRES } from '../tools/empreinte.mjs';

const LANGUE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'langue');

// ------------------------------------------------------------------------------------- arithmétique des moteurs

// Les modules où se décide une partition en langue 2. compile.js et parse.js servent aussi la première langue.
const MODULES = ['exact.js', 'noyau.js', 'souvenir.js', 'temperament.js', 'surprise.js', 'memoire.js', 'compile.js', 'parse.js', 'decharges.js'];
// Fonctions que chaque moteur approche à sa façon (ou tire au sort), et les deux conversions de solfege.js qui en
// dépendent : aucune ne doit se trouver sur un chemin de la langue 2.
const INTERDIT = /\bMath\.(pow|exp|expm1|log|log2|log10|log1p|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|cbrt|hypot|random)\b|\b(midiVersHz|hzVersMidi)\b|\.gauss\(/;
// Liste blanche : la ligne exacte, et pourquoi elle ne décide de rien en langue 2. Une entrée qui ne sert plus fait échouer le test.
const PERMIS = {
  'compile.js': [
    ["import { midiVersHz, hzVersMidi, midiVersNom, bornerEtirement } from '../solfege.js';", 'importées pour la première langue seulement (les deux lignes suivantes)'],
    ['const versHz = v2 ? midiVersHzExact : midiVersHz;', 'la langue 2 prend la branche exacte ; Math.pow reste à la première langue, qui ne doit pas changer d’un bit'],
    ['const versMidi = v2 ? hzVersMidiExact : hzVersMidi;', 'idem'],
    ['const deux = v2 ? exp2 : (x) => Math.pow(2, x);', 'idem'],
    ['const hzNote = v2 ? versHz(n.midiExact + cents / 100) : n.hz * Math.pow(2, cents / 1200);', 'idem : la branche de droite est celle de la première langue'],
  ],
};

// Le code d'une ligne, sans son commentaire de fin (les guillemets et les gabarits sont respectés).
function sansCommentaire(ligne) {
  let guillemet = null;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (guillemet) {
      if (c === '\\') i++;
      else if (c === guillemet) guillemet = null;
    } else if (c === "'" || c === '"' || c === '`') guillemet = c;
    else if (c === '/' && ligne[i + 1] === '/') return ligne.slice(0, i);
  }
  return ligne;
}

test('langue 2 : aucune fonction approchée par le moteur, aucun hasard hors graine, dans les modules où elle se décide', () => {
  for (const module of MODULES) {
    const permis = new Map((PERMIS[module] ?? []).map(([ligne]) => [ligne, 0]));
    fs.readFileSync(path.join(LANGUE, module), 'utf8').split('\n').forEach((ligne, i) => {
      const code = sansCommentaire(ligne).trim();
      if (!INTERDIT.test(code)) return;
      assert.ok(permis.has(code), `${module}:${i + 1} — ${code}\n  Math.pow, exp, log, sin… et Math.random n'ont pas leur place ici : passer par exact.js et hasard.js (ou l'ajouter à la liste blanche, avec sa raison)`);
      permis.set(code, permis.get(code) + 1);
    });
    for (const [ligne, vues] of permis) assert.equal(vues, 1, `${module} : la ligne permise « ${ligne} » n'existe plus telle quelle — retirer ou mettre à jour l'entrée`);
  }
  // Le témoin : le détecteur voit bien ce qu'il cherche, et pas ce qui est sûr
  assert.ok(INTERDIT.test('const f = 440 * Math.pow(2, x);') && INTERDIT.test('if (Math.random() < p)') && INTERDIT.test('hz: midiVersHz(m)'));
  assert.ok(!INTERDIT.test('Math.sqrt(v) + Math.round(x) + Math.floor(y) + Math.abs(z) + midiVersHzExact(m)'));
  assert.equal(sansCommentaire("const a = 'http://x'; // Math.pow"), "const a = 'http://x'; ");
});

// Motif de bits (IEEE-754, 16 chiffres hexadécimaux) d'un nombre.
const bits = (x) => {
  const vue = new DataView(new ArrayBuffer(8));
  vue.setFloat64(0, x);
  return vue.getBigUint64(0).toString(16).padStart(16, '0');
};

// Table d'or de exact.js. Ces fonctions n'emploient que + − × ÷ dans un ordre fixe : leurs résultats sont les mêmes,
// au bit près, dans tous les moteurs — par construction. La table le fige : un changement d'un seul bit ici déplace
// des fréquences et des tirages dans tous les Livres.
const TABLE_EXACTE = [
  ['ln', [1], '0000000000000000'],
  ['ln', [2], '3fe62e42fefa39ef'],
  ['ln', [3], '3ff193ea7aad030b'],
  ['ln', [10], '40026bb1bbb55516'],
  ['ln', [0.5], 'bfe62e42fefa39ef'],
  ['ln', [0.1], 'c0026bb1bbb55515'],
  ['ln', [1.5], '3fd9f323ecbf984c'],
  ['ln', [440], '401858db7958d4ac'],
  ['ln', [220.5], '4015956634906773'],
  ['ln', [1e-9], 'c034b927f32bffb8'],
  ['ln', [1000000000], '4034b927f32bffb8'],
  ['ln', [0.7071067811865476], 'bfd62e42fefa39ee'],
  ['ln', [1.4142135623730951], '3fd62e42fefa39f0'],
  ['ln', [1.618033988749895], '3fdecc2caec5160a'],
  ['ln', [53], '400fc32868223cab'],
  ['ln', [0.3333333333333333], 'bff193ea7aad030b'],
  ['ln', [6.02e+23], '404b6094e92cca28'],
  ['ln', [5e-324], 'c0874385446d71c3'],
  ['ln', [0.999999], 'beb0c6f82d74d22f'],
  ['ln', [1.000001], '3eb0c6f713f33a1c'],
  ['exp', [0], '3ff0000000000000'],
  ['exp', [1], '4005bf0a8b14576a'],
  ['exp', [-1], '3fd78b56362cef38'],
  ['exp', [0.5], '3ffa61298e1e069c'],
  ['exp', [-0.5], '3fe368b2fc6f960a'],
  ['exp', [0.34657359027997264], '3ff6a09e667f3bcc'],
  ['exp', [10], '40d5829dcf950560'],
  ['exp', [-10], '3f07cd79b5647c9a'],
  ['exp', [100], '48f3494a9b171bf5'],
  ['exp', [-100], '36ea8c1f14e2af5d'],
  ['exp', [700], '7f0d945df4f8ec8e'],
  ['exp', [-700], '00d14f2b0fb9307f'],
  ['exp', [1e-10], '3ff000000006df38'],
  ['exp', [-1e-10], '3feffffffff24190'],
  ['exp', [2.302585092994046], '4024000000000001'],
  ['exp', [0.05776226504666211], '3ff0f38f92d97963'],
  ['exp', [-3.7], '3f99511fc6871044'],
  ['exp', [12.345], '410c0d80ffb740c4'],
  ['exp', [709], '7fdd422d2be5dc9b'],
  ['exp', [-745], '0000000000000000'],
  ['exp2', [0], '3ff0000000000000'],
  ['exp2', [1], '4000000000000000'],
  ['exp2', [-1], '3fe0000000000000'],
  ['exp2', [0.5], '3ff6a09e667f3bcc'],
  ['exp2', [0.08333333333333333], '3ff0f38f92d97963'],
  ['exp2', [0.5833333333333334], '3ff7f910d768cfb0'],
  ['exp2', [-0.75], '3fe306fe0a31b715'],
  ['exp2', [0.5849056603773585], '3ff7ffc2084a737a'],
  ['exp2', [0.32075471698113206], '3ff3fbd664d71f45'],
  ['exp2', [3], '401ffffffffffffe'],
  ['exp2', [10], '4090000000000000'],
  ['exp2', [-10], '3f50000000000000'],
  ['exp2', [0.0004166666666666667], '3ff0012ee2656f6d'],
  ['exp2', [1.618033988749895], '40088e77d62aa7b4'],
  ['exp2', [0.6931471805599453], '3ff9de70ac53b8aa'],
  ['exp2', [100.5], '4636a09e667f3bde'],
  ['exp2', [-100.5], '39a6a09e667f3bbc'],
  ['exp2', [0.0008333333333333334], '3ff0025ddb308dd3'],
  ['exp2', [-0.0004166666666666667], '3feffda267fd2f5d'],
  ['exp2', [1023], '7fe000000000008d'],
  ['puissance', [2,0.5], '3ff6a09e667f3bcc'],
  ['puissance', [2,10], '4090000000000000'],
  ['puissance', [10,3], '408f400000000006'],
  ['puissance', [10,-3], '3f50624dd2f1a9f9'],
  ['puissance', [1.5,2], '4002000000000000'],
  ['puissance', [3,0.3333333333333333], '3ff7137449123ef6'],
  ['puissance', [1.618033988749895,2], '4004f1bbcdcbfa54'],
  ['puissance', [2,1.618033988749895], '40088e77d62aa7b4'],
  ['puissance', [16,0.25], '4000000000000000'],
  ['puissance', [0.5,12], '3f30000000000003'],
  ['puissance', [7,1.618033988749895], '40374d5e7b2cb392'],
  ['puissance', [24,2.5], '40a60b9fd68a4555'],
  ['puissance', [96,0.5], '4023988e1409212e'],
  ['puissance', [1.0594630943592953,12], '4000000000000002'],
  ['puissance', [9,0.5], '4008000000000000'],
  ['puissance', [2,-0.5], '3fe6a09e667f3bcc'],
  ['puissance', [100,0.01], '3ff0c109dd4962a0'],
  ['puissance', [0.3,7.7], '3f18ae7e5b4e6bb0'],
  ['puissance', [5,0], '3ff0000000000000'],
  ['puissance', [0,2], '0000000000000000'],
  ['log2', [1], '0000000000000000'],
  ['log2', [2], '3ff0000000000000'],
  ['log2', [8], '4007ffffffffffff'],
  ['log2', [3], '3ff95c01a39fbd69'],
  ['log2', [0.75], 'bfda8ff971810a5d'],
  ['log2', [53], '4016e963fac9c0eb'],
  ['log2', [12], '400cae00d1cfdeb4'],
  ['log2', [0.018867924528301886], 'c016e963fac9c0eb'],
  ['midiVersHzExact', [69], '407b800000000000'],
  ['midiVersHzExact', [57], '406b800000000000'],
  ['midiVersHzExact', [60], '40705a0250c2b956'],
  ['midiVersHzExact', [60.84905660377358], '40712c6c3ea8dedf'],
  ['midiVersHzExact', [81], '408b800000000000'],
  ['midiVersHzExact', [0], '40205a0250c2b956'],
  ['midiVersHzExact', [127], '40c87fed4e47adfe'],
  ['midiVersHzExact', [36.5], '4050d4ab21026361'],
  ['midiVersHzExact', [69.005], '407b8208951e5782'],
  ['hzVersMidiExact', [440], '4051400000000000'],
  ['hzVersMidiExact', [220], '404c800000000000'],
  ['hzVersMidiExact', [261.6255653005986], '404e000000000000'],
  ['hzVersMidiExact', [4200], '405b03b27378af66'],
  ['hzVersMidiExact', [110], '4046800000000000'],
  ['boltzmann', [[5,3,1,1],1], '3fe0000000000000 3fd3333333333334 3fb999999999999a 3fb999999999999a'],
  ['boltzmann', [[5,3,1,1],0.5], '3fe638e38e38e38d 3fd0000000000001 3f9c71c71c71c71d 3f9c71c71c71c71d'],
  ['boltzmann', [[6,2],1], '3fe7ffffffffffff 3fd0000000000000'],
  ['boltzmann', [[1,1,1],2], '3fd5555555555555 3fd5555555555555 3fd5555555555555'],
  ['boltzmann', [[9,1],3.3], '3fe5235f1f33f3b0 3fd5b941c19818a0'],
  ['entropie', [[0.5,0.3,0.1,0.1]], '3ffaf7b4f1fceaa0'],
  ['entropie', [[0.75,0.25]], '3fe9f5fd8a9063e3'],
  ['entropie', [[1,0,0]], '0000000000000000'],
];

test('exact : table d’or — les mêmes bits, par construction, dans tout moteur', () => {
  assert.ok(TABLE_EXACTE.length >= 100);
  for (const [nom, args, attendu] of TABLE_EXACTE) {
    const rendu = exact[nom](...args);
    assert.equal(Array.isArray(rendu) ? rendu.map(bits).join(' ') : bits(rendu), attendu, `${nom}(${JSON.stringify(args).slice(1, -1)})`);
  }
  for (const nom of ['ln', 'exp', 'exp2', 'puissance']) assert.ok(TABLE_EXACTE.filter(([n]) => n === nom).length >= 20, nom);
});

// ------------------------------------------------------------------------------------- identité et hasard

// Remplace toute fréquence « hz » d'un arbre par une valeur absurde.
function fausserLesHz(valeur) {
  if (Array.isArray(valeur)) return valeur.map(fausserLesHz);
  if (valeur === null || typeof valeur !== 'object') return valeur;
  if (valeur instanceof Map || valeur instanceof Set) return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [cle, cle === 'hz' && typeof v === 'number' ? -123 : fausserLesHz(v)]));
}

test('langue 2 : une fréquence calculée à la lecture ne décide de rien — ni identité, ni écart, ni hauteur jouée', () => {
  const source = `langue 2
graine 21
tempérament 53 sur la3
clinamen 0.9
mémoire mot = 0° 17° _ 31° la4+12c
possibles p = 0° ×3 | 31° 53° | mot transpose 7 | do5 | _
à 0s corde ré4 fa4+7c la4
à 1s verre motif 0° _ 17° sol4 toutes 0.5s répète 2
à 4s cloche rappelle mot rétrograde transpose 12 toutes 0.5s
à 8s orgue tire p toutes 0.5s répète 12 halo 0.5
à 15s corde rappelle ~ 0° la4 netteté 2 toutes 0.5s
mémoire trace = écoute de 0s à 4s toutes 0.5s
à 18s verre rappelle trace transpose -5 toutes 0.5s
de 20s à 24s pluie hauteur 31° densité 0.2
à 25s chœur « la » sur 0° mi4`;
  const temoin = compiler(parser(source));
  assert.equal(temoin.ok, true, JSON.stringify(temoin.erreurs));
  assert.ok(temoin.stats.nbDevies > 5 && temoin.evenements.length > 40);
  const fausse = compiler(fausserLesHz(parser(source)));
  const sansFonctions = (c) => JSON.parse(JSON.stringify({ evenements: c.evenements, tirages: c.tirages, rappels: c.rappels, captures: c.captures, surprises: c.surprises, stats: c.stats }));
  assert.deepEqual(sansFonctions(fausse), sansFonctions(temoin));
});

test('langue 2 : rien ne se tire hors de la graine — ni à la compilation, ni quand un spectre prépare son tampon', () => {
  const origine = Math.random;
  let appels = 0;
  Math.random = () => {
    appels++;
    return origine();
  };
  try {
    for (const f of fs.readdirSync(DOSSIER_LIVRES).filter((x) => x.endsWith('.clinamen'))) {
      assert.equal(compiler(fs.readFileSync(path.join(DOSSIER_LIVRES, f), 'utf8')).ok, true, f);
    }
    const c = compiler('langue 2\ngraine 3\nclinamen 0.5\nmémoire secret = la3 do4\npossibles p = la2 mi3 | do3\nde 0s à 2.3s spectre fondamentale 97Hz partiels 8 chiffre secret\nà 3s spectre tire p durée 0.5s partiels 6 toutes 0.5s répète 2');
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    for (const e of c.evenements.filter((x) => x.organe === 'spectre')) {
      for (const hz of e.params.fondamentale !== undefined ? [e.params.fondamentale] : e.notes.map((n) => n.hz)) preparerTamponSpectral(e, hz, 22050, new Map());
    }
  } finally {
    Math.random = origine;
  }
  assert.equal(appels, 0, `Math.random appelé ${appels} fois`);
});

// ------------------------------------------------------------------------------------- première langue

test('première langue : aucun mot de la langue 2 n’y existe — directives refusées, paramètres ignorés avec un avertissement', () => {
  const directives = [
    'mémoire vol = ré4 fa4', 'choix clarté = aube 1 | nuit 1', 'possibles éveil = ré5 | fa5', 'étalon 0.15', 'tempérament 53 sur la3',
    'gamme selon spectre', 'mondes 2', 'mémoire trace = écoute de 0s à 2s',
  ];
  for (const directive of directives) {
    const c = compiler(`${directive}\nà 0s verre la4`);
    assert.equal(c.ok, false, directive);
    assert.equal(c.erreurs[0].ligne, 1, directive);
  }
  assert.equal(compiler('à 0s verre la4\nlangue 2').ok, false, '« langue 2 » ailleurs qu’en première instruction');
  const parametres = ['noyau 0.8', 'halo 0.3', 'netteté 4', 'oubli 10', 'résumé 0.5', 'surprise 2', 'delta 0.5', 'trame 1', 'génération 3', 'échantillon 12'];
  for (const parametre of parametres) {
    const c = compiler(`à 0s verre la4 ${parametre}`);
    assert.equal(c.ok, true, parametre);
    assert.match(c.avertissements[0]?.message ?? '', /paramètre inconnu/, parametre);
    assert.deepEqual(Object.keys(c.evenements[0].params), [], parametre);
  }
  for (const ligne of ['à 0s verre tire éveil', 'à 0s verre rappelle vol', 'à 0s verre 17°', 'à 0s verre la4 horloge', 'à 0s spectre la2 chiffre vol']) {
    const c = compiler(ligne);
    assert.ok(!c.ok || c.avertissements.length > 0, ligne);
    assert.ok(c.evenements.every((e) => e.rappel === undefined && e.tirage === undefined && e.params.chiffre === undefined && e.params.horloge === undefined), ligne);
  }
  // Et ce qu'elle rend ne porte aucun champ de la langue 2
  const v1 = compiler('graine 3\nà 0s verre la4\nà 1s corde motif ré4 fa4 toutes 0.5s');
  for (const champ of ['choix', 'tirages', 'rappels', 'captures', 'messages', 'surprises', 'bifurcation']) assert.equal(v1[champ], undefined, champ);
  assert.deepEqual(v1.evenements.map((e) => e.id), ['e1', 'e2', 'e3']);
});

// ------------------------------------------------------------------------------------- fautes restées vertes

test('langue 2 : neuf fautes que la relecture avait glissées sans faire rougir la suite', async () => {
  const v2 = (source) => {
    const c = compiler('langue 2\n' + source);
    assert.equal(c.ok, true, `${source} : ${JSON.stringify(c.erreurs)}`);
    return c;
  };
  // Deux rappels par ressemblance identiques : deux identités, donc deux tirages
  const jumeaux = v2('graine 4\nclinamen 0\nmémoire a = do4 mi4 sol4 si4\nmémoire b = ré4 fa4 la4 do5\nà 0s corde rappelle ~ do4 netteté 0 toutes 0.25s\nà 0s corde rappelle ~ do4 netteté 0 toutes 0.25s');
  assert.equal(new Set(jumeaux.evenements.map((e) => e.id)).size, jumeaux.evenements.length);
  assert.equal(jumeaux.rappels.length, 2);

  // Une lignée dépend de la taille de l'échantillon : deux tailles, deux lois à la même génération
  const loi = 'possibles monde = do4 ×6 | ré4 ×5 | mi4 ×4 | fa4 ×3 | sol4 ×3 | la4 ×2 | si4 ×2 | do5 | ré5 | mi5';
  const lignees = v2(`graine 9\nclinamen 0\n${loi}\nà 0s verre tire monde température 1 génération 5 échantillon 12\nà 5s cloche tire monde température 1 génération 5 échantillon 40`);
  assert.notDeepEqual(lignees.evenements[0].tirage.loi, lignees.evenements[1].tirage.loi);

  // Halo : jamais plus de cinq fantômes, même quand sept possibles non tirés se valent
  const halo = v2('graine 2\nclinamen 0\npossibles p = do4 | ré4 | mi4 | fa4 | sol4 | la4 | si4 | do5\nà 0s cloche tire p température 1 halo 1');
  assert.equal(halo.evenements.filter((e) => e.halo).length, 5);

  // Horloge : un degré négatif fait le tour lui aussi (−1° vaut 52° en tempérament 53)
  assert.deepEqual(v2('tempérament 53 sur la3\nclinamen 0\nà 0s corde -1° -54° 53° horloge').evenements[0].notes.map((n) => n.degre), [52, 52, 0]);

  // delta : ses deux bornes, et leurs voisins de l'extérieur
  for (const [delta, permis] of [['0.04c', false], ['0.05c', true], ['20c', true], ['20.1c', false]]) {
    const c = compiler(`langue 2\nmémoire s = la3 do4\nde 0s à 6s spectre fondamentale 97Hz partiels 8 chiffre s delta ${delta}`);
    assert.equal(c.ok, permis, `delta ${delta}`);
    if (!permis) assert.match(c.erreurs[0].message, /^ligne 3 : delta attendu entre 0\.05 et 20 cents/);
  }

  // Bifurcation : le plus ancien écart, non le premier que le compilateur a rencontré. Une longue ligne commencée tôt
  // est déroulée tout entière avant une ligne commencée plus tard : son premier écart peut venir après celui de l'autre.
  let vues = 0;
  for (let graine = 1; graine <= 200 && vues < 4; graine++) {
    const c = v2(`mondes 2\ngraine ${graine}\nclinamen 0\npossibles long = do4 ×30 | ré4\npossibles bref = mi4 | fa4\nà 0s verre tire long toutes 1s répète 20 température 1\nà 5s corde tire bref toutes 1s répète 4 température 1`);
    const deB = new Map(c.tirages.filter((x) => x.monde === 'B').map((x) => [x.cle, x]));
    const ecarts = c.tirages.filter((x) => x.monde === 'A' && deB.get(x.cle).choisi !== x.choisi);
    const [long, bref] = ['long', 'bref'].map((nom) => ecarts.find((x) => x.nom === nom));
    // On ne garde que les graines qui départagent : la longue ligne s'écarte, mais après la brève
    if (!long || !bref || bref.t >= long.t) continue;
    vues++;
    assert.deepEqual([c.bifurcation.t, c.bifurcation.nom, c.bifurcation.mondeA], [bref.t, 'bref', bref.valeur]);
  }
  assert.equal(vues, 4);

  // Écoute : sur un pas, la note la plus proche de son instant, non la première venue
  const proche = v2('clinamen 0\nà 1.6s corde do4\nà 2.1s corde mi4\nmémoire f = écoute de 1s à 3s toutes 1s\nà 5s verre rappelle f toutes 1s');
  assert.deepEqual(proche.evenements.filter((e) => e.organe === 'verre').map((e) => [e.t, e.notes[0].nom]), [[6, 'mi4']]);

  // Double écoute : le désaccord joué est celui qui est écrit, et le décodeur lit le son, non ce qu'on lui dit d'attendre
  const { decoderMessage } = await import('../tools/double-ecoute.mjs');
  for (const delta of [0.5, 4]) {
    const c = v2(`clinamen 0\nmémoire s = la3 _ mi4\nde 0s à 2.3s spectre fondamentale 131Hz partiels 16 chiffre s delta ${delta}c`);
    const [m] = c.messages;
    const evt = c.evenements.find((e) => e.id === m.id);
    const tampon = preparerTamponSpectral(evt, evt.params.fondamentale, 44100, new Map());
    const inverse = [...m.bits].map((b) => (b === '1' ? '0' : '1')).join('');
    const r = decoderMessage(Float64Array.from(tampon.canaux[0]), 44100, { ...m, t: 0, bits: inverse });
    assert.equal(r.majorite, m.bits, 'le décodeur rend ce que le son porte, quoi qu’on lui annonce');
    assert.equal(r.justes, 0);
    assert.ok(Math.abs(r.centsMoyen - delta) < 0.1 * delta, `désaccord relu ${r.centsMoyen.toFixed(3)} cent pour ${delta} écrit`);
  }
});

// ------------------------------------------------------------------------------------- le son des Livres

// Empreinte d'or du son de chaque Livre : sa durée et ses événements compilés (tools/empreinte.mjs).
// La changer est un acte volontaire : réécouter le Livre (tools/ecoute.mjs), vérifier ses portes, puis recopier
// la ligne qu'imprime « node tools/empreinte.mjs ». Un Livre qui s'ajoute y gagne sa ligne de la même façon.
const EMPREINTES_DES_LIVRES = {
  '1-les-atomes-et-le-vide': 'e6eccf082162394b',
  '2-le-clinamen': 'c90656e7d15d9d61',
  '3-l-ame-mortelle': '4f9b38f97fcc85a6',
  '4-les-simulacres': '135202a5f047926e',
  '5-naissance-du-langage': '7715fb135a7c2575',
  '6-les-meteores-et-la-peste': '70b15aaea4e4d6a9',
};

test('Les Six Livres : le son de chacun est celui qui a été écouté (empreinte d’or des événements)', () => {
  const fichiers = fs.readdirSync(DOSSIER_LIVRES).filter((f) => f.endsWith('.clinamen')).sort();
  for (const f of fichiers) {
    const nom = path.basename(f, '.clinamen');
    const c = compiler(fs.readFileSync(path.join(DOSSIER_LIVRES, f), 'utf8'));
    assert.equal(c.ok, true, nom);
    assert.ok(nom in EMPREINTES_DES_LIVRES, `${nom} n'a pas d'empreinte : l'écouter, puis ajouter la ligne de « node tools/empreinte.mjs »`);
    assert.equal(empreinteDuSon(c), EMPREINTES_DES_LIVRES[nom], `les événements de « ${nom} » ont changé : si c'est voulu, réécouter le Livre puis mettre l'empreinte à jour (node tools/empreinte.mjs)`);
  }
  for (const nom of Object.keys(EMPREINTES_DES_LIVRES)) assert.ok(fichiers.includes(`${nom}.clinamen`), `empreinte sans Livre : ${nom}`);
  // L'empreinte voit un seul bit d'une seule fréquence, et rien des journaux
  const c = compiler(fs.readFileSync(path.join(DOSSIER_LIVRES, fichiers[0]), 'utf8'));
  const e = c.evenements.find((x) => x.notes.length > 0);
  const voisin = { ...c, evenements: c.evenements.map((x) => (x === e ? { ...x, notes: [{ ...x.notes[0], hz: x.notes[0].hz * (1 + 2 ** -52) }, ...x.notes.slice(1)] } : x)) };
  assert.notEqual(empreinteDuSon(voisin), empreinteDuSon(c));
  assert.equal(empreinteDuSon({ ...c, tirages: [], stats: {} }), empreinteDuSon(c));
});

test('tools/empreinte.mjs : une partition refusée n’a pas d’empreinte — l’outil dit ses erreurs et sort en échec', async () => {
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const outil = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'empreinte.mjs');
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'clinamen-empreinte-'));
  try {
    const fautive = path.join(dossier, 'fautive.clinamen');
    const juste = path.join(dossier, 'juste.clinamen');
    fs.writeFileSync(fautive, 'à 0:01 cloche rê4\n');
    fs.writeFileSync(juste, 'à 0:01 cloche ré4\n');
    const refus = spawnSync(process.execPath, [outil, fautive], { encoding: 'utf8' });
    assert.equal(refus.status, 1, refus.stdout);
    assert.doesNotMatch(refus.stdout, /'fautive': '/);
    assert.match(refus.stderr, /fautive.*ligne 1 : note inconnue « rê4 »/s);
    const ok = spawnSync(process.execPath, [outil, juste], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /^ {2}'juste': '[0-9a-f]{16}', \/\/ 1 événements/);
  } finally {
    fs.rmSync(dossier, { recursive: true, force: true });
  }
});
