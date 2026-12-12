// Les relèves (oeuvres/monde/releves.clinamen, src/monde/releves.js) : la mécanique, sur une année fabriquée à la main
// — quelques lois, un poids détaché, une collision de noms, une mort-née. La vraie année est vérifiée à part
// (tests/releves-annee.test.mjs) : elle peut n'avoir aucune mort-née là où l'on regarde.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parser } from '../src/langue/parse.js';
import { lireLoi, compilerPage } from '../src/monde/loi.js';
import { estReponse } from '../src/monde/lecture.js';
import { empreinteDuSon } from '../tools/empreinte.mjs';
import {
  lireReleves, normaliser, consigne, VERSION_DE_LA_CONSIGNE, familleDuRang, identifiant, instantDeLaReleve, PLANNING, FAMILLES, RANG_ZERO,
  ESSAIS, permutation, PHRASES,
} from '../src/monde/releves.js';
import { entendre } from '../tools/releves/entendre.mjs';
import { chercherPlanning, verifierPlanning } from '../tools/releves/planning.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_MONDE = fs.readFileSync(path.join(RACINE, 'oeuvres', 'monde', 'monde.clinamen'), 'utf8');
const SOURCE = fs.readFileSync(path.join(RACINE, 'oeuvres', 'monde', 'releves.clinamen'), 'utf8');
const MONDE = lireLoi(SOURCE_MONDE);
const pageDe = (ms) => Math.floor(ms / 60000);
const ORGANE = { matin: 'corde', soir: 'verre' };
const bloc = (...l) => `\`\`\`\n${l.join('\n')}\n\`\`\``;

// L'année fabriquée : six relèves, du 1er janvier 2027, 6 h, au 3 janvier, 18 h.
const REPONSES = [
  // rang 0, matin : née du premier coup.
  [[bloc('mémoire geai = do5 _ ré5 _ mi5 _ _ _', 'possibles naissance = geai ×50 | geai transpose 2 ×30 | geai transpose -2 ×20'), 'née']],
  // rang 1, soir : un poids détaché et la mémoire nommée comme la loi — recollé, renommé.
  [['```clinamen\nmémoire naissance = la5 _ _ _ la4 la4 _ _\npossibles naissance = naissance ×5 | naissance transpose 3 × 2 | _ ×1\n```', 'née']],
  // rang 2, matin : mort-née — un accord, une mémoire de neuf éléments, une loi muette.
  [
    [bloc('possibles naissance = do4 mi4 ×2 | ré4 ×1'), 'accord (plusieurs notes hors d’une mémoire)'],
    [bloc('mémoire m = do4 ré4 mi4 fa4 sol4 la4 si4 do5 ré5', 'possibles naissance = m ×1 | m transpose 2 ×1'), 'mémoire de 9 éléments (huit au plus)'],
    [bloc('mémoire m = _ _ _ _', 'possibles naissance = m ×1 | _ ×1'), 'loi muette'],
  ],
  // rang 3, soir : née au deuxième essai.
  [
    ['Voici :\npossibles naissance = ré5 ×3\n', 'deux possibles au moins sont attendus dans « loi-n0003 »'],
    [bloc('mémoire chouette = sol5 _ sol5 _ _ _ _ _', 'possibles naissance = chouette ×3 | fa5 ×1'), 'née'],
  ],
  // rang 4, matin : née, après la mort-née (rien entendu).
  [[bloc('mémoire aube = ré4 fa4 la4 _ _ _ _ _', 'mémoire aube2 = la3 _ _ _ _ _ _ _', 'possibles naissance = aube ×4 | aube2 ×2 | aube transpose 5 ×1'), 'née']],
  // rang 5, soir : une mémoire au nom d'un choix de la partition — renommée, elle ne gêne rien.
  [[bloc('mémoire soir = do6 _ _ _ _ _ _ _', 'possibles naissance = soir ×1 | sol5 ×1'), 'née']],
];
const LIGNES = REPONSES.flatMap((essais, rang) => essais.map(([texte, verdict], essai) => ({ rang, essai, famille: familleDuRang(rang), consigne: '-', entendue: null, texte, verdict })));
const LOI = lireReleves(SOURCE, LIGNES);
const VIDE = lireReleves(SOURCE, []);

// --------------------------------------------------------------------------------------------- 1. le monde, inchangé

test('1. hors de l’année, une page des relèves a les événements de la page du monde — et les empreintes d’or tiennent', () => {
  const OR = { 29979719: '75cbcf17263ece56', 29979720: '4746285e9e56e2d5', 29980232: '0f5e54caefb79b9c' };
  for (const [page, attendue] of Object.entries(OR)) {
    assert.equal(empreinteDuSon(compilerPage(MONDE, Number(page)).compile), attendue, `le monde a changé à la page ${page}`);
    assert.equal(empreinteDuSon(compilerPage(VIDE, Number(page)).compile), attendue, `sans année, les relèves diffèrent du monde à la page ${page}`);
  }
  // Avec une année : avant la première relève, et après la mort de la dernière lignée écrite.
  const avant = pageDe(instantDeLaReleve(0));
  const apres = pageDe(instantDeLaReleve(LOI.releves + 1));
  const pages = [];
  for (let k = 1; k <= 1440; k += 37) pages.push(avant - k, apres + k - 1);
  for (const page of pages) {
    const m = compilerPage(MONDE, page);
    const r = compilerPage(LOI, page);
    assert.ok(r.compile.ok, `page ${page} refusée`);
    assert.equal(empreinteDuSon(r.compile), empreinteDuSon(m.compile), `page ${page} : les relèves diffèrent du monde`);
    assert.deepEqual(r.etat.optionsDeCompilation, m.etat.optionsDeCompilation);
  }
  // Les manières du monde restent les siennes : « écrite » et « nommée » n'en sont pas.
  assert.deepEqual(LOI.manieres, MONDE.manieres);
});

// --------------------------------------------------------------------------------------------- 2. mot pour mot

test('2. mot pour mot : la normalisation publiée, appliquée au texte figé, redonne le verdict et la loi que la page compile', () => {
  for (const l of LIGNES) {
    const n = normaliser(l.texte, l.rang);
    assert.equal(n.ok ? 'née' : n.cause, l.verdict, `rang ${l.rang}, essai ${l.essai}`);
  }
  for (let rang = 0; rang < LOI.releves; rang++) {
    const e = LOI.ecrite(rang);
    if (!e.nee) continue;
    // La première page où la lignée joue : celle qui suit sa relève.
    const page = pageDe(instantDeLaReleve(rang)) + 1;
    const { etat, compile } = compilerPage(LOI, page);
    assert.ok(compile.ok && compile.avertissements.length === 0, `page ${page} : ${compile.erreurs.map((x) => x.message).join(' ; ')}`);
    for (const ligne of e.retenu.bloc) assert.ok(etat.texte.split('\n').includes(ligne), `rang ${rang} : « ${ligne} » manque à la page`);
    const options = new Map(parser(etat.texte).possibles).get(`loi-${e.id}`);
    assert.deepEqual(options.map((o) => o.poids), e.retenu.gestes.map((g) => g.poids));
    options.forEach((o, i) => {
      assert.equal(o.motif.length, 24);
      assert.deepEqual(o.motif.slice(0, 8).map((n) => (n ? n.nom : '_')).join(' '), e.retenu.gestes[i].geste);
      assert.ok(o.motif.slice(8).every((n) => n === null), 'le geste tient dans ses huit premiers pas');
    });
    assert.ok(compile.tirages.some((t) => t.nom === `loi-${e.id}`), `rang ${rang} : la page ne tire pas loi-${e.id}`);
  }
  // Les opérations mécaniques sont notées : le poids détaché recollé, la collision renommée.
  assert.deepEqual(LOI.ecrite(1).retenu.operations, ['extraire', 'recoller le poids', 'renommer', 'mettre en cellule']);
  assert.deepEqual(LOI.ecrite(1).retenu.renomme, ['mémoire n0001a = la5 _ _ _ la4 la4 _ _', 'possibles loi-n0001 = n0001a ×5 | n0001a transpose 3 ×2 | _ ×1']);
  assert.equal(LOI.ecrite(1).retenu.nomDonne, 'naissance');
});

test('2 bis. le nom : la première note des trois gestes sonores les plus lourds, dit par l’orgue à 0:18 ; deux notes s’il n’y a que deux gestes sonores', () => {
  assert.deepEqual(LOI.ecrite(0).retenu.nom, ['do5', 'ré5', 'sib4']);
  assert.deepEqual(LOI.ecrite(1).retenu.nom, ['la5', 'do6']);
  for (const rang of [0, 1, 3, 4, 5]) {
    const { compile } = compilerPage(LOI, pageDe(instantDeLaReleve(rang)));
    const nom = compile.evenements.filter((e) => e.organe === 'orgue' && /^(ton|ton-haut|nom-écrite-)/.test(e.rappel ?? ''));
    assert.deepEqual(nom.map((e) => e.notes[0].nom), LOI.ecrite(rang).retenu.nom, `rang ${rang}`);
    assert.deepEqual(nom.map((e) => e.tNominal), [18, 19.4, 20.8].slice(0, nom.length));
    // À l'heure, la nouvelle-née se tait : rien ne sonne de sa place qui soit un geste.
    const place = rang % 2 ? 'soir' : 'matin';
    assert.equal(compile.evenements.filter((e) => e.organe === ORGANE[place] && e.tirage).length, 0);
  }
});

// --------------------------------------------------------------------------------------------- 5. le planning

test('5. planning contrebalancé : chaque suite de trois familles distinctes passe une fois ; trois fois par place ; chaque famille succède une fois à chacune, à chaque place', () => {
  assert.equal(verifierPlanning(PLANNING), true);
  const s = [...PLANNING].map(Number);
  assert.equal(s.length, 24);
  const suites = new Set(s.map((_, i) => `${s[i]}${s[(i + 1) % 24]}${s[(i + 2) % 24]}`));
  assert.equal(suites.size, 24);
  for (const t of suites) assert.equal(new Set(t).size, 3);
  for (const place of [0, 1]) for (const f of [0, 1, 2, 3]) assert.equal(s.filter((x, i) => x === f && i % 2 === place).length, 3);
  const paires = new Map();
  s.forEach((f, i) => paires.set(`${i % 2}:${s[(i + 22) % 24]}>${f}`, (paires.get(`${i % 2}:${s[(i + 22) % 24]}>${f}`) ?? 0) + 1));
  assert.equal(paires.size, 24);
  assert.ok([...paires.values()].every((n) => n === 1));
  assert.equal(chercherPlanning(), PLANNING, 'la recherche retrouve le planning publié');
  assert.deepEqual([0, 1, 2, 23, 24].map(familleDuRang), [FAMILLES[0], FAMILLES[1], FAMILLES[2], FAMILLES[3], FAMILLES[0]]);
});

// --------------------------------------------------------------------------------------------- 6. la mort-née

test('6. mort-née : nom tu, place vide 1 440 pages, aucune réponse, consigne suivante « rien entendu »', () => {
  const e = LOI.ecrite(2);
  assert.equal(e.nee, false);
  assert.equal(e.essais.length, ESSAIS);
  const releve = pageDe(instantDeLaReleve(2));
  // Le nom tu : l'orgue ne dit rien à 0:18.
  const { compile } = compilerPage(LOI, releve);
  assert.equal(compile.evenements.filter((x) => x.organe === 'orgue' && /^(ton|nom-écrite-)/.test(x.rappel ?? '')).length, 0);
  // La place vide 1 440 pages : rien sur la corde, aucune réponse, pas d'avertissement.
  let pages = 0;
  for (let p = releve; p < releve + 1440; p++) {
    const r = compilerPage(LOI, p);
    assert.ok(r.compile.ok && r.compile.avertissements.length === 0, `page ${p} : ${[...r.compile.erreurs, ...r.compile.avertissements].map((x) => x.message).join(' ; ')}`);
    assert.equal(r.compile.evenements.filter((x) => x.organe === 'corde' && x.notes?.length).length, 0, `page ${p} : la corde sonne`);
    assert.equal(r.compile.evenements.filter(estReponse).length, 0, `page ${p} : une réponse`);
    pages++;
  }
  assert.equal(pages, 1440);
  // Avant, la place sonnait ; après, la suivante y sonne.
  assert.ok(compilerPage(LOI, releve - 1).compile.evenements.some((x) => x.organe === 'corde' && x.tirage));
  assert.ok(compilerPage(LOI, releve + 1441).compile.evenements.some((x) => x.organe === 'corde' && x.tirage));
  // La consigne suivante, à cette place : rien entendu.
  const suite = entendre(LOI, 4);
  assert.equal(suite.entendue, null);
  assert.equal(suite.comptes.size, 0);
  assert.ok(consigne(suite.entendue).includes('De la lignée qui meurt, on n’a rien entendu pendant ses douze dernières heures.'.replace('’', "'")));
});

// --------------------------------------------------------------------------------------------- l'oreille, la consigne

test('la loi entendue : la cadette compte les gestes de l’aînée pendant ses douze dernières heures ; le geste le plus fréquent devient une mémoire', () => {
  // Rang 0 : la mourante est une alouette du monde ; rang 2 : la mère est la lignée écrite du rang 0.
  const zero = entendre(LOI, 0);
  assert.equal(zero.nom, 'alouette');
  assert.match(zero.entendue, /^mémoire alouette = /);
  assert.match(zero.entendue.split('\n').at(-1), /^possibles loi-alouette = alouette ×\d+/);
  const total = [...zero.comptes.values()].reduce((s, c) => s + c, 0);
  assert.ok(total > 1000, `${total} cellules entendues en douze heures`);
  const deux = entendre(LOI, 2);
  assert.equal(deux.nom, 'geai');
  for (const geste of deux.comptes.keys()) assert.ok(LOI.ecrite(0).retenu.gestes.some((g) => g.geste === geste), `geste inconnu « ${geste} »`);
  // La consigne cite la loi entendue, et rien d'autre de la pièce.
  const texte = consigne(zero.entendue);
  assert.ok(texte.includes(`\`\`\`\n${zero.entendue}\n\`\`\``));
  assert.ok(!texte.includes('écoute') && !texte.includes('génération'));
});

const ALOUETTE = 'mémoire alouette = do5 do5 do5 _ do5 _ _ _\npossibles loi-alouette = alouette ×40 | alouette transpose -7 ×36 | alouette transpose -5 ×23 | alouette transpose -8 ×1';

test('la consigne v3 : la v2, plus une phrase — les mémoires de la loi entendue ne sont pas données — et rien d’autre', () => {
  assert.equal(VERSION_DE_LA_CONSIGNE, 3);
  const phrase = ' Les mémoires de la loi entendue ne lui sont pas données : déclare dans ton bloc chaque mémoire que ta loi nomme.';
  for (const entendue of [ALOUETTE, null]) {
    assert.equal(consigne(entendue), consigne(entendue, 2).replace('tous les autres réunis.', `tous les autres réunis.${phrase}`));
  }
});

test('la consigne v2 : celle de la conception, plus une exigence dans la dernière phrase, et rien d’autre', () => {
  assert.equal(consigne(ALOUETTE, 2), consigne(ALOUETTE, 1).replace(
    'Écris la loi du nouveau-né. Réponds',
    'Écris la loi du nouveau-né : trois possibles au moins, et aucun ne pèse plus que tous les autres réunis. Réponds',
  ));
  assert.notEqual(consigne(ALOUETTE, 2), consigne(ALOUETTE, 1));
  assert.equal(consigne(null, 2), consigne(null, 1).replace('nouveau-né. Réponds', 'nouveau-né : trois possibles au moins, et aucun ne pèse plus que tous les autres réunis. Réponds'));
});

test('la consigne de la conception (v1), mot pour mot', () => {
  const entendue = ALOUETTE;
  assert.equal(consigne(entendue, 1), `Clinamen est une langue de partition musicale. Une loi de probabilité s'y écrit en une ligne :
possibles <nom> = <valeur> ×<poids> | <valeur> ×<poids> | …
Une valeur est une note (do ré mi fa sol la si, altération # ou b, octave : ré4, fa#3, sib5), le silence _, ou une mémoire déclarée plus haut, suivie au besoin de « transpose N » (N demi-tons). Une mémoire s'écrit : mémoire <nom> = <notes ou _, séparées par des espaces>, un élément par quart de seconde, huit éléments au plus. Le poids est un entier positif ; deux possibles au moins.

Dans une pièce sans fin, deux lignées se relaient. À chaque relève, l'une meurt et un nouveau-né prend sa place. Voici la loi de la lignée qui meurt, telle qu'on l'a entendue pendant ses douze dernières heures (un poids : combien de fois sur cent) :

\`\`\`
mémoire alouette = do5 do5 do5 _ do5 _ _ _
possibles loi-alouette = alouette ×40 | alouette transpose -7 ×36 | alouette transpose -5 ×23 | alouette transpose -8 ×1
\`\`\`

Écris la loi du nouveau-né. Réponds seulement par un bloc de code : au plus deux lignes « mémoire », puis la ligne « possibles naissance = … ».`);
});

test('normaliser : les rejets de la conception, et rien d’autre que les quatre opérations', () => {
  const n = (t) => normaliser(t, 412);
  assert.equal(n('pas de loi').cause, 'aucune ligne « possibles »');
  assert.match(n(bloc('possibles naissance = do4 ×1 | oiseau ×1')).cause, /oiseau/);
  assert.match(n(bloc('mémoire a = do4 _ mi4', 'possibles naissance = a ×1 | a transpose 80 ×1')).cause, /tessiture/);
  assert.equal(n(bloc('mémoire a = do4 _ _ _', 'possibles naissance = a ×2 | a ×3')).cause, 'un seul geste distinct');
  const ok = n(bloc('mémoire a = do4 _ mi4', 'possibles naissance = a×2 | a transpose 7 × 3 | _ ×1'));
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.renomme, ['mémoire n0412a = do4 _ mi4', 'possibles loi-n0412 = n0412a ×2 | n0412a transpose 7 ×3 | _ ×1']);
  assert.deepEqual(ok.bloc, [
    `mémoire n0412g1 = do4 _ mi4 _ _ _ _ _ ${Array(16).fill('_').join(' ')}`,
    `mémoire n0412g2 = sol4 _ si4 _ _ _ _ _ ${Array(16).fill('_').join(' ')}`,
    `mémoire n0412g3 = _ _ _ _ _ _ _ _ ${Array(16).fill('_').join(' ')}`,
    'possibles loi-n0412 = n0412g1 ×2 | n0412g2 ×3 | n0412g3 ×1',
  ]);
  assert.deepEqual(ok.nom, ['sol4', 'do4']);
  assert.equal(identifiant(412), 'n0412');
  assert.equal(RANG_ZERO, 41638);
});

test('le test de permutation : des familles qui diffèrent se séparent, des étiquettes au hasard non', () => {
  const points = [];
  for (let i = 0; i < 96; i++) points.push({ famille: FAMILLES[i % 4], place: i % 8 < 4 ? 'matin' : 'soir', part: (i % 4 < 2 ? 0.8 : 0.2) + ((i * 7) % 5) / 50 });
  assert.ok(permutation(points, { n: 2000 }).p < 0.01);
  const melange = points.map((p, i) => ({ ...p, part: ((i * 37) % 11) / 10 }));
  assert.ok(permutation(melange, { n: 2000 }).p > 0.05);
  assert.notEqual(PHRASES.separees, PHRASES.confondues);
});

test('le mois d’une relève se compte sans calendrier, et c’est celui du calendrier', async () => {
  const { moisDuRang } = await import('../src/monde/releves.js');
  for (let r = 0; r < 730; r++) assert.equal(moisDuRang(r), new Date(instantDeLaReleve(r)).getUTCMonth() + 1, `rang ${r}`);
  assert.equal(instantDeLaReleve(0), Date.UTC(2027, 0, 1, 6));
  assert.equal(instantDeLaReleve(729), Date.UTC(2027, 11, 31, 18));
});
