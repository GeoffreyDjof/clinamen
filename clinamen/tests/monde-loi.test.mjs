// La loi du monde (oeuvres/monde/monde.clinamen), compilée à son adresse : ce qu'elle promet, page par page.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { lireLoi, compilerPage } from '../src/monde/loi.js';
import { etatDuMonde, etatDeLaPage, CELLULE } from '../src/monde/horloge.js';
import { lireCellules, estGeste, estReponse, estNom } from '../src/monde/lecture.js';
import { tisser } from '../src/monde/tissage.js';
import { empreinteDuSon } from '../tools/empreinte.mjs';

const FICHIER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'oeuvres', 'monde', 'monde.clinamen');
const SOURCE = fs.readFileSync(FICHIER, 'utf8');
const LOI = lireLoi(SOURCE);
const H = 3600000;
const JOUR = 24 * H;
const T0 = Date.UTC(2027, 0, 1);
const pageA = (ms) => Math.floor(ms / (LOI.dureeDePage * 1000));
const AUTRE = { matin: 'soir', soir: 'matin' };
const ORGANE = { matin: 'corde', soir: 'verre' };
const sansHz = (v) => JSON.stringify(v, (cle, valeur) => (cle === 'hz' ? undefined : valeur));

test('la loi se lit : sa graine, sa page d’une minute, ses habitants', () => {
  assert.equal(LOI.dureeDePage, 60);
  assert.ok(Number.isSafeInteger(LOI.graine));
  assert.ok(LOI.manieres.matin.length >= 2 && LOI.manieres.soir.length >= 2);
  assert.ok(!LOI.manieres.matin.includes('naissante'));
  assert.equal(LOI.ecoutes.length, 2 * (60 / CELLULE), 'une écoute par place et par cellule');
});

test('seule, sans l’heure, la page ne compile pas : des erreurs à la ligne, jamais un paramètre ignoré', () => {
  const nue = compiler(SOURCE);
  assert.equal(nue.ok, false);
  assert.ok(nue.erreurs.length > 10);
  assert.ok(nue.erreurs.every((e) => Number.isInteger(e.ligne) && e.message.startsWith(`ligne ${e.ligne} : `)));
  assert.deepEqual(nue.avertissements, []);
});

test('toute page compile, sans avertissement, avec des organes légers et des événements courts', () => {
  const permis = new Set(['corde', 'verre', 'orgue', 'pluie', 'soupir', 'choeur', 'batterie', 'pensee', 'lumiere', 'mode', 'clinamen']);
  // Trois jours, une page toutes les 23 minutes, plus les abords de chaque relève et de chaque région.
  const instants = [];
  for (let m = 0; m < 3 * 1440; m += 23) instants.push(T0 + m * 60000);
  for (let j = 0; j < 2; j++) for (const h of [0, 4, 6, 8, 12, 16, 18, 20]) for (const d of [-2, -1, 0, 1]) instants.push(T0 + j * JOUR + h * H + d * 60000);
  for (const ms of instants) {
    const { etat, compile } = compilerPage(LOI, pageA(ms));
    assert.equal(compile.ok, true, `page ${etat.page} : ${compile.erreurs.map((e) => e.message).join(' ; ')}`);
    assert.deepEqual(compile.avertissements, [], `page ${etat.page}`);
    assert.equal(compile.duree, 60);
    for (const e of compile.evenements) {
      assert.ok(permis.has(e.organe), `page ${etat.page} : organe « ${e.organe} » interdit dans la loi`);
      // (La courbe du clinamen n'est pas un son : elle est résolue à la compilation.)
      if (e.organe !== 'clinamen') assert.ok(e.dur <= 8, `page ${etat.page} : ${e.organe} dure ${e.dur} s (8 s au plus, pour qu’on puisse entrer)`);
      assert.ok(e.t >= 0 && (e.ecart?.collision || (e.tNominal ?? e.t) < 60), `page ${etat.page} : tout ce que joue une page commence chez elle`);
      assert.equal(e.espace, 'cathedrale', 'pas de changement d’espace');
      assert.ok(!e.preecho, 'pas de pré-écho');
    }
  }
});

test('une adresse suffit : la même page, d’où qu’on la demande', () => {
  const ms = T0 + 14 * H + 32 * 60000;
  const a = compilerPage(LOI, pageA(ms));
  const b = compilerPage(LOI, etatDuMonde(ms + 59999, LOI).page);
  assert.equal(sansHz(a.compile.evenements), sansHz(b.compile.evenements));
  assert.deepEqual(a.compile.tirages, b.compile.tirages);
  assert.equal(a.etat.adresse.texte, `monde:${LOI.empreinte}/${LOI.graine}/${pageA(ms)}`);
  assert.notEqual(sansHz(compilerPage(LOI, pageA(ms) + 1).compile.evenements), sansHz(a.compile.evenements));
  // Et le lendemain, à la même heure : une autre page.
  assert.notEqual(sansHz(compilerPage(LOI, pageA(ms) + 1440).compile.evenements.map((e) => [e.t, e.organe, e.notes])), sansHz(a.compile.evenements.map((e) => [e.t, e.organe, e.notes])));
});

test('la cadette répond à son aînée, jamais l’inverse — et seulement à ce que l’aînée a joué à sa place', () => {
  for (let m = 3; m < 2 * 1440; m += 17) {
    const { etat, compile } = compilerPage(LOI, pageA(T0 + m * 60000));
    const [ainee, cadette] = etat.lignees;
    const reponses = compile.evenements.filter(estReponse);
    if (etat.heure === 'relève') {
      assert.equal(reponses.length, 0, 'page de naissance : la survivante écoute la place de la morte, où rien ne sonne');
      continue;
    }
    for (const r of reponses) {
      assert.ok(r.rappel.startsWith(`appel-${ainee.place}-`), `page ${etat.page} : on répond à la place de l’aînée (${ainee.place}), pas à « ${r.rappel} »`);
      assert.equal(r.organe, ORGANE[cadette.place], 'c’est la cadette qui répond, sur son organe');
    }
    // Une réponse par cellule où l'aînée a joué, aucune ailleurs.
    for (const c of lireCellules(compile, 60)) {
      assert.equal(c.reponse.length > 0, c[ainee.place].length > 0, `page ${etat.page}, cellule ${c.rang + 1}`);
      assert.equal(c.reponse.length, c[ainee.place].length, 'autant de notes rendues que de notes entendues');
    }
  }
});

test('la relève : la réponse avant l’heure, son absence après, le geste de la survivante identique, puis le nom', () => {
  for (let j = 0; j < 4; j++) {
    for (const heure of [6, 18]) {
      const bord = T0 + j * JOUR + heure * H;
      const veille = compilerPage(LOI, pageA(bord) - 1);
      const releve = compilerPage(LOI, pageA(bord));
      const suite = compilerPage(LOI, pageA(bord) + 1);
      const [survivante, nee] = releve.etat.lignees;
      const morte = veille.etat.lignees[0];
      const cv = lireCellules(veille.compile, 60);
      const cr = lireCellules(releve.compile, 60);
      const geste = JSON.stringify(cv[9][survivante.place]);
      // Les cinq cellules d'avant l'heure : le geste de la cadette, l'appel de l'aînée, la réponse — toujours les mêmes.
      for (const c of cv.slice(5)) {
        assert.ok(c[morte.place].length > 0 && c[survivante.place].length > 0 && c.reponse.length > 0, `veille de ${heure} h, cellule ${c.rang + 1}`);
        assert.equal(JSON.stringify(c[survivante.place]), geste);
        assert.equal(JSON.stringify(c[morte.place]), JSON.stringify(cv[9][morte.place]));
        assert.equal(JSON.stringify(c.reponse), JSON.stringify(cv[9].reponse));
      }
      // Les trois cellules d'après : le geste revient à sa place, identique ; l'appel et la réponse manquent.
      for (const c of cr.slice(0, 3)) {
        assert.equal(JSON.stringify(c[survivante.place]), geste, `relève de ${heure} h, cellule ${c.rang + 1} : le geste de la survivante`);
        assert.deepEqual(c[nee.place], []);
        assert.deepEqual(c.reponse, []);
        assert.deepEqual(c.nom, []);
      }
      // Rien n'est ajouté pour dire le manque : la question est posée comme avant, et l'écoute revient vide.
      const ecoutes = releve.compile.captures.filter((c) => c.nom.startsWith(`appel-${nee.place}-`));
      assert.equal(ecoutes.length, 10);
      assert.ok(ecoutes.every((c) => c.notes === 0), 'il n’y a plus eu d’appel');
      assert.equal(releve.etat.optionsDeCompilation.choixImposes.répond, survivante.place);
      // Puis le nom du nouveau-né, en clair, à la quatrième cellule : ses trois degrés les plus lourds.
      const nom = releve.compile.evenements.filter(estNom);
      assert.deepEqual(cr.map((c) => c.nom.length), [0, 0, 0, 3, 0, 0, 0, 0, 0, 0]);
      const re = nee.place === 'matin' ? 62 : 74;
      assert.deepEqual(nom.map((e) => e.notes[0].midi), nee.nom.map((d) => re + d));
      assert.ok(nom.every((e) => e.t >= 18 && e.t < 24 && e.params.devie === 0));
      // La nouvelle-née n'attaque pas de toute sa première page ; à la suivante elle a sa voix, et c'est elle qui répond.
      assert.ok(cr.every((c) => c[nee.place].length === 0));
      const cs = lireCellules(suite.compile, 60);
      assert.ok(cs.every((c) => c[nee.place].length > 0), 'première page de voix : elle la tient entière');
      assert.ok(suite.compile.evenements.filter(estReponse).every((e) => e.organe === ORGANE[nee.place]));
      assert.ok(cs.some((c) => c.reponse.length > 0), 'et elle répond à son aînée');
    }
  }
});

test('tout ce qui porte la preuve est écrit « dévie 0 » ; le reste répond au clinamen et à la main', () => {
  let libres = 0;
  let devies = 0;
  for (let m = 0; m < 1440; m += 37) {
    const { compile } = compilerPage(LOI, pageA(T0 + m * 60000));
    for (const e of compile.evenements) {
      if (!e.notes?.length) continue;
      const preuve = estGeste(e, 'matin') || estGeste(e, 'soir') || estReponse(e) || estNom(e);
      if (preuve) {
        assert.equal(e.params.devie, 0, `${e.organe} ${e.rappel}`);
        assert.equal(e.ecart.devie, false);
      } else if (!e.halo && !e.ecart.collision) {
        assert.notEqual(e.params.devie, 0, `ligne ${e.ligne} : une ligne libre ne s’écrit pas « dévie 0 »`);
        libres++;
        if (e.ecart.devie) devies++;
      }
    }
  }
  assert.ok(libres > 200 && devies > 10, `${devies} notes déviées sur ${libres} notes libres`);
});

test('une lignée se reconstruit depuis sa graine de naissance : la même loi usée, d’une page à l’autre', () => {
  // Deux pages de la même heure, donc de la même génération : les mêmes degrés vivants pour chaque place.
  const vivants = (compile, place) => {
    const e = compile.evenements.find((x) => estGeste(x, place));
    return e ? e.tirage.loi.map((p) => (p > 0 ? 1 : 0)).join('') : null;
  };
  const heure = T0 + 15 * H;
  const reference = {};
  let lues = 0;
  for (let m = 2; m < 58; m += 3) {
    const { etat, compile } = compilerPage(LOI, pageA(heure + m * 60000));
    for (const l of etat.lignees) {
      const v = vivants(compile, l.place);
      if (v === null) continue;
      reference[l.place] ??= v;
      assert.equal(v, reference[l.place], `${l.place}, minute ${m}`);
      lues++;
    }
  }
  assert.ok(lues > 20);
  // L'aînée, à quinze heures, a vingt et une heures : elle a perdu des degrés. Aucune des deux n'est muette.
  const { etat } = compilerPage(LOI, pageA(heure));
  const ainee = etat.lignees[0];
  assert.ok(ainee.generation >= 9);
  const restants = [...reference[ainee.place]].filter((c) => c === '1').length;
  assert.ok(restants >= 1 && restants < 7, `${restants} degrés vivants`);
});

test('ablation : sans l’aînée, la phrase de la cadette change — sa réponse n’a plus lieu d’être', () => {
  let changees = 0;
  for (let m = 5; m < 1440; m += 97) {
    const page = pageA(T0 + m * 60000);
    const entiere = compilerPage(LOI, page);
    if (entiere.etat.heure === 'relève') continue;
    const [ainee, cadette] = entiere.etat.lignees;
    const seule = compilerPage(LOI, page, { sans: ainee.place });
    assert.equal(seule.compile.ok, true);
    const a = lireCellules(entiere.compile, 60);
    const b = lireCellules(seule.compile, 60);
    assert.ok(b.every((c) => c[ainee.place].length === 0 && c.reponse.length === 0));
    assert.equal(seule.compile.evenements.filter(estNom).length, 0, 'retirer une voix n’ajoute aucun son : pas même un nom');
    // Tout ce qui n'est ni l'aînée ni la réponse est resté tel quel.
    const reste = (compile) => sansHz(compile.evenements.filter((e) => !estGeste(e, ainee.place) && !estReponse(e)).map((e) => [e.t, e.organe, e.notes, e.dur]));
    assert.equal(reste(seule.compile), reste(entiere.compile));
    assert.equal(JSON.stringify(b.map((c) => c[cadette.place])), JSON.stringify(a.map((c) => c[cadette.place])), 'son geste propre ne dépend pas de l’autre');
    if (a.some((c) => c.reponse.length > 0)) changees++;
  }
  assert.ok(changees >= 10, `${changees} pages où retirer l’aînée change la phrase de la cadette`);
});

test('ablation : sans la cadette, rien ne sonne de sa place — ni son geste, ni sa réponse sur son instrument', () => {
  let muettes = 0;
  for (let m = 5; m < 1440; m += 97) {
    const page = pageA(T0 + m * 60000);
    const entiere = compilerPage(LOI, page);
    if (entiere.etat.heure === 'relève') continue;
    const [ainee, cadette] = entiere.etat.lignees;
    const seule = compilerPage(LOI, page, { sans: cadette.place });
    assert.equal(seule.compile.ok, true);
    assert.deepEqual(seule.compile.avertissements, [], `page ${page}`);
    const a = lireCellules(entiere.compile, 60);
    const b = lireCellules(seule.compile, 60);
    assert.ok(b.every((c) => c[cadette.place].length === 0 && c.reponse.length === 0), `page ${page} : la place vidée sonne encore`);
    assert.equal(seule.compile.evenements.filter(estNom).length, 0, 'pas même un nom');
    // Tout ce qui n'est ni la cadette ni la réponse est resté tel quel, le geste de l'aînée compris.
    const reste = (compile) => sansHz(compile.evenements.filter((e) => !estGeste(e, cadette.place) && !estReponse(e)).map((e) => [e.t, e.organe, e.notes, e.dur]));
    assert.equal(reste(seule.compile), reste(entiere.compile));
    assert.equal(JSON.stringify(b.map((c) => c[ainee.place])), JSON.stringify(a.map((c) => c[ainee.place])));
    if (a.some((c) => c.reponse.length > 0)) muettes++;
  }
  assert.ok(muettes >= 10, `${muettes} pages où la réponse de la cadette se tait avec elle`);
});

test('le temps qu’il fait ne connaît pas l’heure : à la relève les voix gèlent, pas la pluie ni l’air', () => {
  for (let j = 0; j < 6; j++) {
    for (const heure of [6, 18]) {
      const bord = T0 + j * JOUR + heure * H;
      for (const page of [pageA(bord) - 1, pageA(bord)]) {
        const { etat, compile } = compilerPage(LOI, page);
        const chaleur = etat.optionsDeCompilation.variables.chaleur;
        const meteo = compile.tirages.filter((t) => t.nom.startsWith('air-') || t.nom.startsWith('basse-'));
        // Le fond se tait autour de l'heure (test suivant) : il tire cinq fois la veille, six fois à la relève.
        const fond = meteo.filter((t) => t.nom.startsWith('basse-'));
        assert.equal(fond.length, page === pageA(bord) ? 6 : 5);
        assert.ok(meteo.length > fond.length, 'et l’air souffle');
        assert.ok(meteo.every((t) => t.temperature === chaleur && t.entropie > 0), `page ${page} : l’air et le fond gardent leur température`);
        // Les voix, elles, sont au zéro dans les cellules qui entourent l'heure.
        const voix = compile.tirages.filter((t) => t.nom.startsWith('loi-') && (page === pageA(bord) ? t.t < 24 : t.t >= 30));
        assert.ok(voix.length >= 4 && voix.every((t) => t.temperature === 0 && t.entropie === 0));
        // Et l'écart du clinamen reste celui du temps qu'il fait pour tout ce qui n'est pas « dévie 0 ».
        for (const e of compile.evenements) {
          if (e.organe === 'pluie') assert.equal(e.params.clinamen, etat.optionsDeCompilation.variables.météo);
        }
      }
    }
  }
  // Ce qu'une région a de propre ne revient pas à heure fixe dans la page.
  const instants = new Set();
  for (let m = 0; m < 60; m++) {
    const { compile } = compilerPage(LOI, pageA(T0 + 16 * H + m * 60000));
    for (const e of compile.evenements) if (e.organe === 'choeur') instants.add(Math.round(e.tNominal * 10));
  }
  assert.ok(instants.size > 100, `${instants.size} instants différents pour le chœur en une heure`);
});

test('autour de l’heure, le fond se tait et le chœur attend : rien d’eux ne sonne où la réponse sonne, puis manque', () => {
  // Tant que la loi tient le clinamen des voix à zéro — de 0:30 la veille à 0:24 à la relève. Un an de relèves.
  const estFond = (e) => Boolean(e.tirage?.nom.startsWith('basse-'));
  const estPropre = (e) => ['choeur', 'soupir', 'batterie'].includes(e.organe);
  const vus = { fond: 0, choeur: 0, soupir: 0, reponses: 0 };
  for (let j = 0; j < 365; j++) {
    for (const heure of [6, 18]) {
      const bord = T0 + j * JOUR + heure * H;
      const veille = compilerPage(LOI, pageA(bord) - 1);
      const releve = compilerPage(LOI, pageA(bord));
      // Ce que l'horloge donne : les cellules du fond, et les instants de ce que la région a de propre.
      const vv = veille.etat.optionsDeCompilation.variables;
      const vr = releve.etat.optionsDeCompilation.variables;
      assert.deepEqual([vv['départ-fond'], vv['coups-fond'], vr['départ-fond'], vr['coups-fond']], [0, 5, 24, 6]);
      for (const i of [1, 2, 3]) {
        assert.ok(vv[`instant-${i}`] >= 0 && vv[`instant-${i}`] < 25, `veille : instant-${i} = ${vv[`instant-${i}`]}`);
        assert.ok(vr[`instant-${i}`] >= 24 && vr[`instant-${i}`] < 50, `relève : instant-${i} = ${vr[`instant-${i}`]}`);
      }
      // Le fond : cinq tirages la veille, le dernier à 0:24 ; six à la relève, le premier à 0:24.
      assert.deepEqual(veille.compile.tirages.filter((t) => t.nom.startsWith('basse-')).map((t) => t.t), [0, 6, 12, 18, 24]);
      assert.deepEqual(releve.compile.tirages.filter((t) => t.nom.startsWith('basse-')).map((t) => t.t), [24, 30, 36, 42, 48, 54]);
      // La réponse des cinq dernières cellules de la veille ; à la relève, les mêmes instants jusqu'au nom.
      const reponses = veille.compile.evenements.filter((e) => estReponse(e) && e.t >= 30);
      assert.ok(reponses.length >= 5);
      vus.reponses += reponses.length;
      const places = [
        ...reponses.map((e) => ({ page: veille, t: e.t, ou: 'veille' })),
        ...reponses.filter((e) => e.t >= 54).flatMap((e) => [0, 1, 2, 3].map((k) => ({ page: releve, t: e.t - 54 + k * CELLULE, ou: 'relève' }))),
      ];
      for (const { page, t, ou } of places) {
        // Rien du fond ni de la région ne sonne là : ni sur la hauteur de la réponse, ni sur aucune autre.
        const tenus = page.compile.evenements.filter((e) => (estFond(e) || estPropre(e)) && e.t <= t + 0.2 && e.t + e.dur >= t - 0.2);
        assert.deepEqual(tenus.map((e) => `${e.organe} à ${e.t}`), [], `${ou} de ${heure} h, jour ${j}, à ${t} s`);
      }
      // Ils sonnent hors de là : la veille avant le gel, à la relève après le nom.
      for (const e of veille.compile.evenements.filter((x) => estFond(x) || estPropre(x))) {
        assert.ok(e.t + e.dur < 32, `veille : ${e.organe} jusqu’à ${e.t + e.dur} s`);
        vus[estFond(e) ? 'fond' : e.organe]++;
      }
      for (const e of releve.compile.evenements.filter((x) => estFond(x) || estPropre(x))) {
        assert.ok(e.tNominal >= 24, `relève : ${e.organe} à ${e.tNominal} s`);
        vus[estFond(e) ? 'fond' : e.organe]++;
      }
    }
  }
  // L'épreuve n'est pas vide : le fond sonne, les soupirs passent à six heures, le chœur à dix-huit.
  assert.ok(vus.fond > 5000 && vus.choeur > 1500 && vus.soupir > 1000 && vus.reponses > 10000, JSON.stringify(vus));
  // À toute autre heure le fond tient ses dix cellules, et les instants vont où ils veulent dans la page.
  const instants = [];
  for (let m = 2; m < 300; m++) {
    for (const page of [pageA(T0 + 6 * H) - m, pageA(T0 + 6 * H) + m]) {
      const { etat, compile } = compilerPage(LOI, page);
      const v = etat.optionsDeCompilation.variables;
      assert.equal(etat.heure, 'ordinaire');
      assert.deepEqual([v['départ-fond'], v['coups-fond']], [0, 10]);
      assert.equal(compile.tirages.filter((t) => t.nom.startsWith('basse-')).length, 10);
      instants.push(v['instant-1'], v['instant-2'], v['instant-3']);
    }
  }
  assert.ok(Math.min(...instants) < 2 && Math.max(...instants) > 48 && instants.filter((x) => x >= 25).length > instants.length / 3);
});

test('les couches pavent la page : tenue d’une page à l’autre, une couche garde son pas au bord', () => {
  // Les bords se choisissent par l'horloge — la page d'avant tient la couche jusqu'au bord, la suivante la reprend à 0 —,
  // non par les attaques qu'on contrôle : un premier pas retardé faisait sortir son bord de la sélection au lieu de
  // rougir. Les pas se lisent au journal des tirages (silences compris) ; ceux de la pluie, qui ne tire pas, dans ses
  // événements (instants écrits : le clinamen déplace une attaque de quelques centièmes, le pas est écrit).
  const pasDe = { pluie: 7.5, air: 1.5, fond: 6 };
  const vus = { pluie: 0, air: 0, fond: 0 };
  const pas = (compile, nom) => (nom === 'pluie'
    ? compile.evenements.filter((e) => e.organe === 'pluie').map((e) => e.tNominal)
    : compile.tirages.filter((x) => x.nom.startsWith(nom === 'air' ? 'air-' : 'basse-')).map((x) => x.t));
  let avant = compilerPage(LOI, pageA(T0));
  for (let m = 1; m < 600; m++) {
    const apres = compilerPage(LOI, pageA(T0) + m);
    const [va, vp] = [avant, apres].map((x) => x.etat.optionsDeCompilation.variables);
    for (const nom of Object.keys(pasDe)) {
      const tenueAuBord = va[`coups-${nom}`] > 0 && va[`départ-${nom}`] + va[`coups-${nom}`] * pasDe[nom] >= 60 - 1e-9;
      const reprise = vp[`coups-${nom}`] > 0 && vp[`départ-${nom}`] === 0;
      if (!tenueAuBord || !reprise) continue;
      const fin = pas(avant.compile, nom);
      const debut = pas(apres.compile, nom);
      const bord = `${nom}, bord des pages ${avant.etat.page} et ${apres.etat.page}`;
      assert.ok(fin.length > 0 && debut.length > 0, `${bord} : une couche tenue ne joue aucun pas`);
      const dernier = Math.max(...fin);
      const premier = Math.min(...debut);
      // Le dernier pas de la page est celui que l'horloge écrit, et le premier de la suivante tombe sur le bord.
      assert.ok(Math.abs(dernier - (va[`départ-${nom}`] + (va[`coups-${nom}`] - 1) * pasDe[nom])) < 1e-9, `${bord} : dernier pas à ${dernier} s`);
      assert.equal(premier, 0, `${bord} : premier pas à ${premier} s`);
      assert.ok(Math.abs(60 + premier - dernier - pasDe[nom]) < 1e-9, `${bord} : ${60 + premier - dernier} s au bord, ${pasDe[nom]} s ailleurs`);
      vus[nom]++;
    }
    avant = apres;
  }
  assert.ok(vus.pluie > 20 && vus.air > 20 && vus.fond > 100, JSON.stringify(vus));
});

test('règle de profondeur : une réponse de réponse est refusée', () => {
  // On fait écouter à une écoute la fenêtre et l'organe où sonne une réponse.
  const fautive = SOURCE.replace('mémoire appel-soir-2 = écoute verre de 0:08 à 0:10 toutes 0.25s', 'mémoire appel-soir-2 = écoute verre de 0:04 à 0:06 toutes 0.25s');
  assert.notEqual(fautive, SOURCE);
  const loi = lireLoi(fautive);
  let refus = 0;
  for (let m = 0; m < 600; m += 7) {
    const { etat, compile } = compilerPage(loi, pageA(T0 + m * 60000));
    const reponseDansLaFenetre = etat.optionsDeCompilation.choixImposes.répond === 'soir'
      && compilerPage(LOI, etat.page).compile.evenements.some((e) => estReponse(e) && e.organe === 'verre' && e.t >= 4 && e.t < 6);
    assert.equal(compile.ok, !reponseDansLaFenetre, `page ${etat.page}`);
    if (!compile.ok) {
      refus++;
      assert.match(compile.erreurs[0].message, /^ligne \d+ : réponse de réponse — « appel-soir-2 » écouterait le rappel de « appel-matin-1 »/);
    }
  }
  assert.ok(refus > 5);
});

test('une page ne déborde pas : une loi qui fait commencer un son après la fin de sa page est refusée, à sa ligne', () => {
  const page = pageA(T0);
  const ajout = (instant) => lireLoi(`${SOURCE.replace(/\n*$/, '\n')}à ${instant} corde la4 durée 1s dévie 0\n`);
  const ligne = SOURCE.replace(/\n*$/, '\n').split('\n').length;
  const { compile } = compilerPage(ajout('1:01'), page);
  assert.equal(compile.ok, false);
  assert.deepEqual(compile.erreurs.map((e) => e.message), [`ligne ${ligne} : un événement commence après la fin de la page (60 s)`]);
  assert.deepEqual(compile.evenements, []);
  // Juste avant le bord, il est chez elle.
  assert.equal(compilerPage(ajout('0:59.9'), page).compile.ok, true);
});

test('le surtitre nomme l’heure du monde, à la première page d’une région et là seulement', () => {
  const attendus = { 0: /^Minuit au monde\./, 4: /^Quatre heures au monde\./, 8: /^Huit heures au monde\./, 12: /^Midi au monde\./, 16: /^Seize heures au monde\./, 20: /^Vingt heures au monde\./ };
  for (const [h, texte] of Object.entries(attendus)) {
    const seuil = compilerPage(LOI, pageA(T0 + h * H)).compile.evenements.filter((e) => e.organe === 'pensee');
    assert.equal(seuil.length, 1);
    assert.match(seuil[0].texte, texte);
    for (const d of [-1, 1, 77]) {
      assert.equal(compilerPage(LOI, pageA(T0 + h * H) + d).compile.evenements.filter((e) => e.organe === 'pensee').length, 0);
    }
  }
});

test('un habitant de plus : son bloc et son nom dans le choix suffisent, l’horloge le trouve', () => {
  const bloc = `
# --- mésange (matin) — habitant d'essai
mémoire mésange = ré5 _ ré4 _ ré5 _ ré4 _ ${'_ '.repeat(16)}
possibles loi-mésange = mésange transpose matin1 ×8 | mésange transpose matin2 ×5 | mésange transpose matin3 ×4 | mésange transpose matin4 ×2 | mésange transpose matin5 ×2 | mésange transpose matin6 | mésange transpose matin7
à départ-matin corde tire loi-mésange toutes 0.25s répète coups-matin génération usure-matin échantillon 14 durée 0.5s force 0.6 dévie 0 si matin mésange
`;
  const source = SOURCE.replace('| grive 1 | naissante 1', '| grive 1 | mésange 1 | naissante 1') + bloc;
  const loi = lireLoi(source);
  assert.deepEqual(loi.manieres.matin, [...LOI.manieres.matin, 'mésange']);
  let vue = 0;
  for (let j = 0; j < 40 && vue < 2; j++) {
    const ms = T0 + j * JOUR + 9 * H;
    const etat = etatDuMonde(ms, loi);
    if (!etat.lignees.some((l) => l.maniere === 'mésange')) continue;
    const { compile } = compilerPage(loi, etat.page);
    assert.equal(compile.ok, true, compile.erreurs.map((e) => e.message).join(' ; '));
    assert.ok(compile.evenements.some((e) => e.rappel === 'mésange'));
    vue++;
  }
  assert.ok(vue >= 1, 'en quarante jours, une lignée au moins naît mésange');
});

test('tisser : on entre au milieu d’une page, on ne rejoue pas le passé, et la frontière ne se voit pas', () => {
  const debut = T0 + 14 * H + 31 * 60000;
  const entier = tisser(LOI, debut, 120);
  const tardif = tisser(LOI, debut + 37400, 120 - 37.4);
  assert.equal(entier.ok && tardif.ok, true);
  assert.equal(entier.evenements[0].organe, 'fondu');
  assert.deepEqual(entier.evenements[0].params.valeur, { de: 0, a: 1 });
  assert.equal(entier.pages.length, 2);
  assert.equal(tardif.pages.length, 2);
  const journal = (tissu, origine, depuis) => tissu.evenements
    .filter((e) => e.organe !== 'fondu' && e.organe !== 'lumiere')
    .map((e) => `${e.id} ${Math.round(origine + e.t * 1000)}`)
    .filter((ligne) => Number(ligne.split(' ').pop()) >= depuis);
  // Dès l'instant où B est entré, les deux journaux sont le même.
  assert.deepEqual(journal(tardif, debut + 37400, debut + 37400), journal(entier, debut, debut + 37400));
  assert.ok(tardif.evenements.every((e) => e.t >= 0));
  assert.ok(tardif.evenements.some((e) => e.organe === 'lumiere' && e.t === 0), 'l’état de la lumière est retrouvé à l’entrée');
  // Les identifiants portent la page ; le temps court d'une page à l'autre sans trou plus long qu'une cellule.
  const pages = new Set(entier.evenements.filter((e) => e.page).map((e) => e.page));
  assert.equal(pages.size, 2);
  const instants = entier.evenements.filter((e) => e.organe !== 'fondu').map((e) => e.t).sort((x, y) => x - y);
  for (let i = 1; i < instants.length; i++) assert.ok(instants[i] - instants[i - 1] < 2 * CELLULE, `trou de ${instants[i] - instants[i - 1]} s à ${instants[i]} s`);
  // Aucune page ne finit par un fondu à zéro.
  assert.equal(entier.evenements.filter((e) => e.organe === 'fondu').length, 1);
});

test('tisser : une fenêtre qui finit une fraction de milliseconde après un bord lit la page qui commence', () => {
  const bord = T0 + 16 * H; // un changement de région : la lumière y change
  const page = bord / 60000;
  const auBord = (tissu) => tissu.evenements.filter((e) => e.page === page);
  const apres = tisser(LOI, bord - 10000, 10.0005, { fondu: 0 });
  assert.equal(apres.ok, true);
  assert.deepEqual(apres.pages.map((p) => p.page), [page - 1, page]);
  assert.ok(auBord(apres).some((e) => e.organe === 'lumiere' && e.dur === 0), 'le réglage de lumière de la page qui commence');
  // Une fin posée sur le bord l'exclut, comme avant.
  const surLeBord = tisser(LOI, bord - 10000, 10, { fondu: 0 });
  assert.deepEqual(surLeBord.pages.map((p) => p.page), [page - 1]);
  assert.deepEqual(auBord(surLeBord), []);
});

// Empreintes d'or : ce que trois pages donnent à entendre (tools/empreinte.mjs), figé. Les changer est un acte
// volontaire — réécouter le monde à ces heures (node tools/monde-ecoute.mjs ecoute …), vérifier ses portes, puis
// recopier ici ce que la loi donne. Node et Bun donnent les mêmes.
// (Mises à jour quand les sons d'orgue du monde ont reçu leur drapeau « phasePrereglee » : le drapeau ôté, ces trois
// pages redonnent les empreintes d'avant, 08ee4d6e40b04c02, 8af0665aac165696 et 21dc085c9cba38ca — rien d'autre
// n'a bougé, et tests/monde-orgue.test.mjs tient que le drapeau est la seule différence.)
// (La veille et la relève mises à jour quand le fond s'est tu autour de l'heure et que les instants de la région
// en sont sortis : elles valaient bb91c7c09dce2e6e, 142 événements, et 5c62787236bcd669, 60 événements. La page
// ordinaire n'a pas bougé. Réécoutées à 6 h et à 18 h : portes tenues.)
const EMPREINTES = {
  29979719: '75cbcf17263ece56', // 2027-01-01T05:59:00Z, veille de relève — 138 événements
  29979720: '4746285e9e56e2d5', // 2027-01-01T06:00:00Z, relève — 55 événements
  29980232: '0f5e54caefb79b9c', // 2027-01-01T14:32:00Z, région des simulacres — 143 événements
};

test('empreintes d’or : la loi donne à ces adresses exactement ce qui a été écouté', () => {
  for (const [page, attendue] of Object.entries(EMPREINTES)) {
    const { compile } = compilerPage(LOI, Number(page));
    assert.equal(empreinteDuSon(compile), attendue, `page ${page} : la loi ou l’horloge a changé — réécouter, puis mettre à jour`);
  }
});

test('etatDeLaPage et compilerPage s’accordent sur l’adresse', () => {
  const page = pageA(T0 + 3 * H);
  assert.deepEqual(compilerPage(LOI, page).etat.optionsDeCompilation, etatDeLaPage(page, LOI).optionsDeCompilation);
});
