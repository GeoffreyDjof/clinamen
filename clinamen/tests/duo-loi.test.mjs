// Duo, deuxième tranche : la main repondère la loi. Le premier tour reste l'écho ; à partir du deuxième, Clinamen tire
// dans une loi écrite à chaque tour (`possibles loi-k = …`), faite de ce que la main a joué aux tours précédents, des
// hauteurs du mode qu'elle n'a pas jouées et du silence, à une température qui dit l'écart de l'appel à cette loi.

import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parserNote, gammeMode } from '../src/solfege.js';
import { creerDuo, SILENCE_S, temperatureDe } from '../src/duo/duo.js';

const midi = (nom) => parserNote(nom).midi;
const midis = (noms) => noms.split(' ').map(midi);
const nomsDe = (evts) => evts.map((e) => e.notes.map((n) => n.nom).join(' '));
const empreinte = (e) => JSON.stringify({ id: e.id, t: e.t, organe: e.organe, notes: e.notes.map((n) => [n.nom, n.midi, n.hz]), dur: e.dur });
// Le mode du Jeu libre à l'ouverture (Ré dorien), dans la tessiture où le clic choisit la hauteur de la cloche.
const DORIEN = gammeMode(2, 'dorien', 52, 84);

// Une phrase : [t, nom] pour une cloche, [t, 'ré3 la3 ré4', 'corde'] pour un accord ; puis le silence ferme le tour.
function phrase(duo, notes) {
  for (const [t, noms, organe] of notes) duo.noter(t, organe ? midis(noms) : midi(noms), organe);
  return duo.fermer(notes[notes.length - 1][0] + SILENCE_S);
}

const ligne = (texte, debut) => texte.split('\n').find((l) => l.startsWith(debut));

test('Duo, la loi : la température vient de la part de l’appel absente des tours précédents — 0,3 connu, 2 neuf, linéaire au dixième', () => {
  assert.equal(temperatureDe(0), 0.3);
  assert.equal(temperatureDe(1), 2);
  assert.equal(temperatureDe(0.5), 1.2);
  assert.equal(temperatureDe(1 / 3), 0.9);
  assert.equal(temperatureDe(0.25), 0.7);
  for (let k = 0; k <= 20; k++) {
    const T = temperatureDe(k / 20);
    assert.ok(T >= 0.3 && T <= 2, `${k}/20 → ${T}`);
    assert.equal(Math.round(T * 10), T * 10, 'au dixième');
  }
});

test('Duo, la loi : le premier tour reste l’écho — aucun possible, aucun tirage', () => {
  const duo = creerDuo({ graine: 7, gamme: () => DORIEN });
  const tour = phrase(duo, [[0, 'ré5'], [0.31, 'fa5'], [0.74, 'la5'], [1.12, 'sol5']]);
  assert.equal(tour.loi, null);
  assert.doesNotMatch(duo.texte(), /possibles|tire/);
  assert.deepEqual(nomsDe(tour.aJouer), ['sol4', 'la4', 'fa4', 'ré4']);
  assert.deepEqual(tour.resultat.tirages, []);
});

test('Duo, la loi : celle du tour k compte les tours précédents, ajoute le mode non joué et le silence — pas l’appel en cours', () => {
  const duo = creerDuo({ graine: 7, gamme: () => DORIEN });
  phrase(duo, [[0, 'ré5'], [0.3, 'fa5'], [0.6, 'ré5']]);
  const deux = phrase(duo, [[3, 'la5'], [3.3, 'sol5']]);
  assert.ok(deux.resultat.ok, JSON.stringify(deux.resultat.erreurs));
  assert.deepEqual(deux.resultat.avertissements, []);
  // Ce que la main a joué avant, au nombre de fois ; puis le mode non joué, à 1 ; puis le silence, à 1.
  const modeNonJoue = DORIEN.filter((m) => m !== midi('ré5') && m !== midi('fa5'));
  const attendu = [
    { midis: [midi('ré5')], poids: 2 },
    { midis: [midi('fa5')], poids: 1 },
    ...modeNonJoue.map((m) => ({ midis: [m], poids: 1 })),
    { midis: null, poids: 1 },
  ];
  assert.deepEqual(deux.loi.possibles.map(({ midis: m, poids }) => ({ midis: m, poids })), attendu);
  assert.equal(deux.loi.nom, 'loi-2');
  const texte = duo.texte();
  const possibles = ligne(texte, 'possibles loi-2 = ');
  assert.ok(possibles.startsWith('possibles loi-2 = ré5 ×2 | fa5 | '), possibles);
  assert.ok(possibles.endsWith(' | _'), possibles);
  assert.equal(possibles.split(' | ').length, attendu.length);
  // L'appel (la5, sol5) est entièrement neuf : T = 2 ; deux notes, deux tirages, au pouls de l'appel.
  assert.match(texte, /^à \d+\.\d\ds verre tire loi-2 toutes pouls-2 répète 2 température 2 dévie 0$/m);
  assert.equal(deux.loi.temperature, 2);
  // Le tour 3 connaît le tour 2 : la5 et sol5 y sont à 1, sortis du mode.
  const trois = phrase(duo, [[6, 'ré5'], [6.3, 'ré5']]);
  const p3 = new Map(trois.loi.possibles.filter((p) => p.midis).map((p) => [p.midis.join(' '), p.poids]));
  assert.equal(p3.get(String(midi('ré5'))), 2, 'l’appel en cours n’entre pas dans sa propre loi');
  assert.equal(p3.get(String(midi('la5'))), 1);
  assert.equal(trois.loi.possibles.filter((p) => p.midis?.[0] === midi('la5')).length, 1, 'une hauteur jouée n’est pas recomptée au mode');
  // Appel entièrement connu (ré5 ré5) : T = 0,3.
  assert.equal(trois.loi.temperature, 0.3);
  assert.match(duo.texte(), /^à \d+\.\d\ds verre tire loi-3 toutes pouls-3 répète 2 température 0\.3 dévie 0$/m);
});

test('Duo, la loi : N tirages au pouls de l’appel ; ce que tire la langue est ce qui sonne', () => {
  const duo = creerDuo({ graine: 5, gamme: () => DORIEN });
  phrase(duo, [[0, 'ré5'], [0.4, 'fa5'], [0.8, 'la5']]);
  const tour = phrase(duo, [[4, 'ré5'], [4.4, 'mi5'], [4.8, 'fa5'], [5.2, 'ré5'], [5.6, 'do5']]);
  const r = tour.resultat;
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  assert.deepEqual(r.avertissements, []);
  const pouls = r.ecoutes.find((e) => e.nom === 'pouls-2');
  assert.equal(pouls.valeur.toFixed(2), '0.40');
  const tirages = r.tirages.filter((x) => x.nom === 'loi-2');
  assert.equal(tirages.length, 5, 'un tirage par note de l’appel');
  tirages.forEach((x, i) => assert.ok(Math.abs(x.t - tirages[0].t - i * pouls.valeur) < 1e-9, `tirage ${i} au pouls`));
  // ré5 ×2 et fa5 connus, mi5 et do5 neufs : 2/5 absents → T = 0,3 + 1,7 × 0,4 = 0,98 → 1.
  assert.equal(tour.loi.temperature, 1);
  assert.ok(tirages.every((x) => x.temperature === 1));
  // Les silences tirés ne sonnent pas ; tout le reste sonne au verre, rien d'autre.
  const sonores = tirages.filter((x) => x.valeur !== '_');
  assert.equal(tour.aJouer.length, sonores.length);
  assert.ok(tour.aJouer.every((e) => e.organe === 'verre' && e.tirage?.nom === 'loi-2'));
  assert.deepEqual(nomsDe(tour.aJouer), sonores.map((x) => x.valeur));
  // La loi rendue est celle que la langue a appliquée (après température), pour le dessin de l'axe.
  assert.equal(tour.loi.probabilites.length, tour.loi.possibles.length);
  tour.aJouer.forEach((e) => assert.deepEqual(e.tirage.loi, tour.loi.probabilites));
});

test('Duo, la loi : à température 0,3, Clinamen rend surtout ce que la main a le plus joué ; à 2, il s’ouvre', () => {
  // Cent graines : le pacte tenu (appel connu) concentre les tirages, l'appel neuf les disperse.
  let tenu = 0;
  let ouvert = 0;
  let nTenu = 0;
  let nOuvert = 0;
  for (let g = 1; g <= 100; g++) {
    const a = creerDuo({ graine: g, gamme: () => DORIEN });
    phrase(a, [[0, 'ré5'], [0.3, 'ré5'], [0.6, 'ré5'], [0.9, 'fa5']]);
    const connu = phrase(a, [[3, 'ré5'], [3.3, 'fa5'], [3.6, 'ré5'], [3.9, 'ré5']]);
    tenu += connu.aJouer.filter((e) => e.notes[0].nom === 'ré5').length;
    nTenu += connu.aJouer.length;
    const b = creerDuo({ graine: g, gamme: () => DORIEN });
    phrase(b, [[0, 'ré5'], [0.3, 'ré5'], [0.6, 'ré5'], [0.9, 'fa5']]);
    const neuf = phrase(b, [[3, 'do6'], [3.3, 'si5'], [3.6, 'la5'], [3.9, 'sol5']]);
    ouvert += neuf.aJouer.filter((e) => e.notes[0].nom === 'ré5').length;
    nOuvert += neuf.aJouer.length;
  }
  // Loi : ré5 ×3, fa5, dix-huit hauteurs du mode à 1, le silence. À 0,3, ré5 vaut 3^(1/0,3) ≈ 39 contre 19 : les deux
  // tiers des notes rendues ; à 2, √3 ≈ 1,7 contre 18 : moins d'une sur dix.
  assert.ok(tenu / nTenu > 0.55, `appel connu : ré5 ${tenu}/${nTenu}`);
  assert.ok(ouvert / nOuvert < 0.2, `appel neuf : ré5 ${ouvert}/${nOuvert}`);
});

test('Duo, la loi : un accord joué entre dans l’appel à son instant, avec son organe, puis dans la loi comme accord', () => {
  const duo = creerDuo({ graine: 3, gamme: () => DORIEN });
  const un = phrase(duo, [[0, 'ré5'], [0.5, 'ré3 la3 ré4', 'corde'], [1, 'fa5'], [1.5, 'ré4 fa4 la4', 'orgue']]);
  assert.ok(un.resultat.ok, JSON.stringify(un.resultat.erreurs));
  assert.deepEqual(un.resultat.avertissements, []);
  const texte = duo.texte();
  assert.match(texte, /^à 0\.50s corde ré3 la3 ré4 dévie 0$/m);
  assert.match(texte, /^à 1\.50s orgue ré4 fa4 la4 dévie 0$/m);
  assert.deepEqual(un.main.map((e) => e.organe), ['cloche', 'corde', 'cloche', 'orgue']);
  // L'écho entend tout l'appel : quatre attaques, au pouls de 0,5 s, et l'accord rendu par sa première note.
  const pouls = un.resultat.ecoutes.find((e) => e.nom === 'pouls-1');
  assert.equal(pouls.attaques, 4);
  assert.equal(pouls.valeur, 0.5);
  assert.deepEqual(nomsDe(un.aJouer), ['ré3', 'fa4', 'ré2', 'ré4']);
  const deux = phrase(duo, [[4, 'ré3 la3 ré4', 'corde'], [4.5, 'ré5']]);
  assert.ok(deux.resultat.ok, JSON.stringify(deux.resultat.erreurs));
  assert.deepEqual(deux.resultat.avertissements, []);
  const accord = deux.loi.possibles.find((p) => p.midis?.length === 3 && p.midis[0] === midi('ré3'));
  assert.ok(accord, 'l’accord de la corde est un possible');
  assert.deepEqual(accord.midis, midis('ré3 la3 ré4'));
  assert.equal(accord.poids, 1);
  assert.match(ligne(duo.texte(), 'possibles loi-2 = '), /\| ré3 la3 ré4 \|/);
  // Accord et note déjà joués : l'appel est connu, T = 0,3.
  assert.equal(deux.loi.temperature, 0.3);
});

test('Duo, la loi : un premier tour fait d’accords seuls a son écho ; la main qui reprend pendant la réponse n’entend pas le verre', () => {
  const accords = creerDuo({ graine: 8, gamme: () => DORIEN });
  const un = phrase(accords, [[0, 'ré3 la3 ré4', 'corde'], [0.5, 'fa3 do4 fa4', 'corde']]);
  assert.deepEqual(un.resultat.avertissements, []);
  assert.deepEqual(nomsDe(un.aJouer), ['fa2', 'ré2']);
  // Un appel long, sa réponse longue ; la main reprend pendant qu'elle sonne, cloche et accords mêlés.
  const duo = creerDuo({ graine: 8, gamme: () => DORIEN });
  const notes = [];
  for (let k = 0; k < 12; k++) notes.push([k * 0.5, k % 2 ? 'la4' : 'ré5']);
  const long = phrase(duo, notes);
  const fin = long.aJouer[long.aJouer.length - 1].t;
  const debut = long.aJouer[0].t + 0.6;
  assert.ok(fin > debut + 2, 'la réponse sonne encore quand la main reprend');
  const repris = phrase(duo, [[debut, 'fa5'], [debut + 0.25, 'ré3 la3 ré4', 'corde'], [debut + 0.5, 'sol5'], [debut + 1, 'la5'], [debut + 1.5, 'fa5']]);
  assert.ok(repris.resultat.ok, JSON.stringify(repris.resultat.erreurs));
  assert.deepEqual(repris.resultat.avertissements, []);
  const pouls = repris.resultat.ecoutes.find((e) => e.nom === 'pouls-2');
  assert.ok(pouls, 'le pouls est écouté');
  assert.ok(pouls.organe, 'sur un seul organe : le verre de la réponse sonne dans la fenêtre');
  assert.equal(pouls.valeur.toFixed(2), '0.50');
  assert.equal(repris.loi.n, 5);
  assert.match(duo.texte(), /verre tire loi-2 toutes pouls-2 répète 5 /);
});

test('Duo, la loi : la partition téléchargée, recompilée, redonne la main, les échos et les tirages ; un tour ne déplace rien', () => {
  const duo = creerDuo({ graine: 21, gamme: () => DORIEN });
  const joues = [];
  let precedents = [];
  const tours = [
    [[0, 'ré5'], [0.3, 'fa5'], [0.6, 'la5']],
    [[3, 'ré5'], [3.3, 'ré3 la3 ré4', 'corde'], [3.6, 'do6']],
    [[7, 'mi5'], [7.4, 'ré5'], [7.8, 'ré4 fa4 la4', 'orgue'], [8.2, 'ré5']],
    [[12, 'la5'], [12.25, 'la5']],
    [[15, 'do5']],
  ];
  for (const notes of tours) {
    const tour = phrase(duo, notes);
    assert.ok(tour.resultat.ok, JSON.stringify(tour.resultat.erreurs));
    assert.deepEqual(tour.resultat.avertissements, []);
    const parId = new Map(tour.resultat.evenements.map((e) => [e.id, e]));
    for (const ancien of precedents) assert.equal(empreinte(parId.get(ancien.id) ?? {}), empreinte(ancien));
    joues.push(...tour.main, ...tour.aJouer);
    precedents = tour.resultat.evenements;
  }
  assert.ok(joues.some((e) => e.tirage), 'des tirages ont sonné');
  const r = compiler(duo.texte());
  assert.ok(r.ok);
  assert.deepEqual(r.evenements.map(empreinte).sort(), joues.map(empreinte).sort());
  const bis = creerDuo({ graine: 21, gamme: () => DORIEN });
  for (const notes of tours) phrase(bis, notes);
  assert.equal(bis.texte(), duo.texte());
});

test('Duo, la loi : en La lydien, les altérations s’écrivent et se relisent — chaque tirage sonne le possible tiré', () => {
  const LYDIEN = gammeMode(9, 'lydien', 52, 84);
  const duo = creerDuo({ graine: 13, gamme: () => LYDIEN });
  // do#5, ré#5, sol#4 ; puis un accord grave altéré (Maj + chiffre descend jusque vers le MIDI 38).
  const un = phrase(duo, [[0, 'do#5'], [0.3, 'ré#5'], [0.6, 'sol#4'], [0.9, 'ré#2 la#2 ré#3', 'corde']]);
  assert.ok(un.resultat.ok, JSON.stringify(un.resultat.erreurs));
  assert.deepEqual(un.resultat.avertissements, []);
  // La langue écrit l'altération à sa façon (mib2, sib2…) : ce sont les hauteurs qui doivent revenir.
  assert.deepEqual(un.main[3].notes.map((n) => n.midi), midis('ré#2 la#2 ré#3'));
  assert.deepEqual(un.main.slice(0, 3).map((e) => e.notes[0].midi), midis('do#5 ré#5 sol#4'));
  const sorties = [];
  for (let k = 0; k < 6; k++) {
    const t0 = 4 + k * 4;
    const tour = phrase(duo, [[t0, 'fa#5'], [t0 + 0.3, 'do#5'], [t0 + 0.6, 'ré#2 la#2 ré#3', 'corde'], [t0 + 0.9, 'si4']]);
    assert.ok(tour.resultat.ok, JSON.stringify(tour.resultat.erreurs));
    assert.deepEqual(tour.resultat.avertissements, []);
    for (const e of tour.aJouer) {
      const p = tour.loi.possibles[e.tirage.choisi];
      assert.deepEqual(e.notes.map((n) => n.midi), p.midis, `le tirage ${e.tirage.choisi} sonne ${p.midis}`);
      sorties.push(e);
    }
  }
  assert.ok(sorties.some((e) => e.notes.length === 3), 'un accord altéré est tiré et sonne entier');
  const altere = new Set([1, 3, 6, 8, 10]);
  assert.ok(sorties.some((e) => e.notes.length === 1 && altere.has(e.notes[0].midi % 12)), 'une note altérée est tirée');
  const r = compiler(duo.texte());
  assert.ok(r.ok);
  assert.deepEqual(r.avertissements, []);
});

test('Duo, la loi : un appel de plus de 256 notes (un chiffre tenu) est coupé ; chaque tour tire autant que son appel a de notes', () => {
  const duo = creerDuo({ graine: 17, gamme: () => DORIEN });
  phrase(duo, [[0, 'ré5'], [0.3, 'fa5']]);
  // La répétition du clavier : un accord toutes les 30 ms, 300 fois (9 s, moins de 64 pas).
  const tours = [];
  let nb = 0;
  for (let k = 0; k < 300; k++) {
    const ferme = duo.noter(Math.round((2 + k * 0.03) * 100) / 100, midis('ré4 fa4 la4 ré5'), 'orgue');
    nb++;
    if (ferme) tours.push(ferme);
  }
  tours.push(duo.fermer(2 + 299 * 0.03 + SILENCE_S));
  assert.ok(tours.length >= 2, `${tours.length} tours`);
  let total = 0;
  for (const tour of tours) {
    assert.ok(tour.resultat.ok, JSON.stringify(tour.resultat.erreurs));
    assert.deepEqual(tour.resultat.avertissements, []);
    assert.ok(tour.loi.n <= 256, `répète ${tour.loi.n}`);
    assert.equal(tour.resultat.tirages.filter((x) => x.nom === tour.loi.nom).length, tour.loi.n, 'chaque note de l’appel a son tirage');
    total += tour.loi.n;
  }
  assert.equal(total, nb);
});
