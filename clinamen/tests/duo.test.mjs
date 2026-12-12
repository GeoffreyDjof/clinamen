// Duo : ce qui répond à la main n'est pas l'auteur, c'est une loi. Pendant que la main joue la cloche, le Jeu libre
// tient le journal de ses notes ; au premier silence, il les écrit dans une partition de langue 2, y ajoute la
// réponse (la phrase captée, rendue à l'envers une octave plus bas, au pouls mesuré), recompile, et ne joue que ce
// qui est nouveau. La partition grandit sans se renier : ces tests la recomptent.

import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parserNote, midiVersNom } from '../src/solfege.js';
import { creerDuo, SILENCE_S, PAS_S, DUREE_MAX_S } from '../src/duo/duo.js';

const midi = (nom) => parserNote(nom).midi;
const nomsDe = (evts) => evts.map((e) => e.notes.map((n) => n.nom).join(' '));
const empreinte = (e) => JSON.stringify({ id: e.id, t: e.t, organe: e.organe, notes: e.notes.map((n) => [n.nom, n.midi, n.hz]), dur: e.dur });

// Joue une phrase de la main, puis se tait : le tour se ferme au premier silence de 0,6 s.
function phrase(duo, notes) {
  for (const [t, nom] of notes) duo.noter(t, midi(nom));
  const derniere = notes[notes.length - 1][0];
  return duo.fermer(derniere + SILENCE_S);
}

// Une main fixe, pseudo-aléatoire mais reproductible : n tours de 1 à 7 notes, dans la tessiture de la cloche.
function journalFixe(n) {
  let x = 12345;
  const alea = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  const tours = [];
  let t = 0.4;
  for (let k = 0; k < n; k++) {
    const notes = [];
    const nb = 1 + Math.floor(alea() * 7);
    for (let i = 0; i < nb; i++) {
      notes.push([Math.round(t * 100) / 100, midiVersNom(52 + Math.floor(alea() * 33))]);
      t += 0.05 + alea() * 0.5;
    }
    tours.push(notes);
    t += SILENCE_S + 0.2 + alea() * 1.5;
  }
  return tours;
}

test('Duo : l’exemple du §6.1 de duo.md compile tel quel ; pouls 0,38 s ; le verre rend sol4, la4, fa4, ré4', () => {
  const r = compiler(`langue 2
graine 7
clinamen 0.15
mémoire appel-1 = écoute cloche de 0s à 2s toutes 0.25s
soit pouls-1 = écoute pouls cloche de 0s à 2s
à 0.00s cloche ré5 dévie 0
à 0.31s cloche fa5 dévie 0
à 0.74s cloche la5 dévie 0
à 1.12s cloche sol5 dévie 0
à 2.6s verre rappelle appel-1 rétrograde transpose -12 toutes pouls-1 dévie 0
`);
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  assert.deepEqual(r.avertissements, []);
  assert.equal(r.ecoutes[0].valeur.toFixed(2), '0.38');
  assert.deepEqual(nomsDe(r.evenements.filter((e) => e.organe === 'verre')), ['sol4', 'la4', 'fa4', 'ré4']);
});

test('Duo : la réponse d’un tour est la phrase à l’envers, une octave plus bas, au pouls mesuré', () => {
  const duo = creerDuo({ graine: 7 });
  const tour = phrase(duo, [[0, 'ré5'], [0.31, 'fa5'], [0.74, 'la5'], [1.12, 'sol5']]);
  assert.ok(tour, 'un appel reçoit une réponse');
  const r = tour.resultat;
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  assert.deepEqual(r.avertissements, []);
  const ecoute = r.ecoutes.find((e) => e.nom === 'pouls-1');
  assert.equal(ecoute.valeur.toFixed(2), '0.38');
  assert.equal(ecoute.attaques, 4);
  // Ce qui sonne : la réponse seule, au verre ; les cloches de la main ont déjà sonné sous la main.
  assert.ok(tour.aJouer.every((e) => e.organe === 'verre'));
  assert.deepEqual(nomsDe(tour.aJouer), ['sol4', 'la4', 'fa4', 'ré4']);
  assert.deepEqual(tour.main.map((e) => e.organe), ['cloche', 'cloche', 'cloche', 'cloche']);
  // La fenêtre finit au pas de la dernière note : la réponse commence par elle, sans silence devant.
  assert.ok(tour.aJouer[0].t >= SILENCE_S + 1.12 - 1e-9, 'la réponse vient après le silence');
  assert.ok(tour.aJouer[0].t - (1.12 + SILENCE_S) < 0.3, 'et tout de suite après');
  // Au pouls : chaque note de la réponse tombe sur un multiple du pouls depuis la première.
  for (const e of tour.aJouer) {
    const pas = (e.t - tour.aJouer[0].t) / ecoute.valeur;
    assert.ok(Math.abs(pas - Math.round(pas)) < 1e-6, `${e.t} est sur la grille du pouls`);
  }
  // Une octave plus bas que la capture, à l'envers.
  const capture = r.captures.find((c) => c.nom === 'appel-1');
  assert.ok(capture);
  const texte = duo.texte();
  assert.match(texte, /^mémoire appel-1 = écoute cloche de 0\.00s à 1\.25s toutes 0\.25s$/m);
  assert.match(texte, /^soit pouls-1 = écoute pouls cloche de 0\.00s à 1\.25s$/m);
  assert.match(texte, /^à 1\.\d\ds verre rappelle appel-1 rétrograde transpose -12 toutes pouls-1 dévie 0$/m);
  assert.match(texte, /^à 0\.31s cloche fa5 dévie 0$/m);
});

test('Duo : sans appel, aucune réponse ; si la main se tait, Clinamen se tait', () => {
  const duo = creerDuo({ graine: 7 });
  assert.equal(duo.fermer(5), null);
  assert.equal(duo.fermer(12), null);
  const r = compiler(duo.texte());
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  assert.equal(r.evenements.length, 0);
  assert.equal(duo.tours(), 0);
  // Après un tour, un second silence sans note ne rend rien non plus.
  phrase(duo, [[0, 'ré5'], [0.4, 'la4']]);
  const avant = duo.texte();
  assert.equal(duo.fermer(20), null);
  assert.equal(duo.texte(), avant);
});

test('Duo : une seule note est un appel ; elle reçoit sa réponse sans avertissement', () => {
  const duo = creerDuo({ graine: 3 });
  const tour = phrase(duo, [[1.5, 'mi5']]);
  assert.ok(tour.resultat.ok, JSON.stringify(tour.resultat.erreurs));
  assert.deepEqual(tour.resultat.avertissements, []);
  assert.deepEqual(nomsDe(tour.aJouer), ['mi4']);
  // Deux frappes à moins de 30 ms ne font qu'une attaque : même règle (sur un premier tour : à partir du deuxième, la
  // réponse est tirée dans une loi, voir tests/duo-loi.test.mjs).
  const t2 = phrase(creerDuo({ graine: 3 }), [[4, 'sol5'], [4.02, 'do6']]);
  assert.deepEqual(t2.resultat.avertissements, []);
  assert.equal(t2.aJouer.length, 1);
});

test('Duo : un appel de plus de seize secondes est coupé en tours ; aucune fenêtre ne dépasse 64 pas', () => {
  const duo = creerDuo({ graine: 5 });
  const tours = [];
  for (let k = 0; k < 90; k++) {
    const t = Math.round(k * 0.4 * 100) / 100;
    const ferme = duo.noter(t, midi(k % 2 ? 'la4' : 'ré5'));
    if (ferme) tours.push(ferme);
  }
  tours.push(duo.fermer(89 * 0.4 + SILENCE_S));
  assert.ok(tours.length >= 3, `${tours.length} tours`);
  const r = compiler(duo.texte());
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  assert.deepEqual(r.avertissements, []);
  for (const c of r.captures) assert.ok(c.pas <= 64);
  // Toute note de la main est dans le texte, et chaque fenêtre précède la note suivante.
  assert.equal(r.evenements.filter((e) => e.organe === 'cloche').length, 90);
});

test('Duo : cent tours — la partition finale compile sans erreur ni avertissement, contient tout ce qui a sonné, et chaque tour laisse intacts les précédents', () => {
  const duo = creerDuo({ graine: 11 });
  const joue = new Map();
  let precedents = [];
  let nbMain = 0;
  for (const notes of journalFixe(100)) {
    nbMain += notes.length;
    const tour = phrase(duo, notes);
    assert.ok(tour.resultat.ok, JSON.stringify(tour.resultat.erreurs));
    assert.deepEqual(tour.resultat.avertissements, [], `tour ${duo.tours()}`);
    // Ajouter un tour ne déplace aucun événement déjà joué : mêmes identifiants, mêmes instants, mêmes notes.
    const parId = new Map(tour.resultat.evenements.map((e) => [e.id, e]));
    for (const ancien of precedents) {
      const nouveau = parId.get(ancien.id);
      assert.ok(nouveau, `l’événement ${ancien.id} survit au tour ${duo.tours()}`);
      assert.equal(empreinte(nouveau), empreinte(ancien));
    }
    // Ne sont nouveaux que la main de ce tour (déjà sonnée) et sa réponse.
    assert.equal(tour.main.length, notes.length);
    for (const e of [...tour.main, ...tour.aJouer]) {
      assert.ok(!joue.has(e.id), `${e.id} n’a pas déjà sonné`);
      joue.set(e.id, e);
    }
    assert.equal(tour.resultat.evenements.length, joue.size);
    precedents = tour.resultat.evenements;
  }
  assert.equal(duo.tours(), 100);
  const final = compiler(duo.texte());
  assert.ok(final.ok);
  assert.deepEqual(final.avertissements, []);
  assert.equal(final.evenements.filter((e) => e.organe === 'cloche').length, nbMain, 'toutes les notes de la main');
  assert.equal(final.evenements.length, joue.size, 'main et réponses, rien d’autre');
  for (const e of final.evenements) assert.equal(empreinte(e), empreinte(joue.get(e.id)));
  // Tout est écrit « dévie 0 » : ni le clinamen ni la main du spectateur n'y touchent en concert.
  assert.ok(final.evenements.every((e) => e.ecart.devie === false && e.params.devie === 0));
});

test('Duo : la partition téléchargée, recompilée, donne les mêmes événements que le duo joué', () => {
  const duo = creerDuo({ graine: 42 });
  const joues = [];
  for (const notes of journalFixe(12)) {
    const tour = phrase(duo, notes);
    joues.push(...tour.main, ...tour.aJouer);
  }
  const telechargee = duo.texte();
  assert.match(telechargee, /^langue 2\ntitre « Duo »\ngraine 42\n/);
  const r = compiler(telechargee);
  const attendu = joues.map(empreinte).sort();
  assert.deepEqual(r.evenements.map(empreinte).sort(), attendu);
  // La graine et le texte de la main redonnent la pièce : un second duo, même graine, même main, même texte.
  const bis = creerDuo({ graine: 42 });
  for (const notes of journalFixe(12)) phrase(bis, notes);
  assert.equal(bis.texte(), telechargee);
});

test('Duo : chaque nom de la tessiture de la cloche se relit à la même hauteur ; les instants au-delà d’une minute aussi', () => {
  const duo = creerDuo({ graine: 1 });
  let t = 61.37;
  for (let m = 52; m <= 84; m++) {
    duo.noter(t, m);
    t += 0.3;
  }
  duo.fermer(t + SILENCE_S);
  const r = compiler(duo.texte());
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  const cloches = r.evenements.filter((e) => e.organe === 'cloche');
  assert.deepEqual(cloches.map((e) => e.notes[0].midi), Array.from({ length: 33 }, (_, i) => 52 + i));
  assert.equal(cloches[0].t, 61.37);
});

test('Duo : au-delà de dix minutes, le duo s’arrête et le dit ; la partition reste entière', () => {
  const duo = creerDuo({ graine: 2 });
  phrase(duo, [[DUREE_MAX_S - 3, 'ré5'], [DUREE_MAX_S - 2.6, 'fa5']]);
  assert.equal(duo.termine(), false);
  const avant = duo.texte();
  assert.equal(duo.noter(DUREE_MAX_S + 1, midi('la5')), null);
  assert.equal(duo.termine(), true);
  assert.equal(duo.texte(), avant, 'une note après la fin n’est plus écrite');
  assert.ok(PAS_S > 0);
});

test('Duo : une horloge figée (tour fermé à l’instant même de la dernière note) garde la dernière note dans la fenêtre', () => {
  const duo = creerDuo({ graine: 9 });
  duo.noter(2, midi('mi5'));
  const seul = duo.fermer(2);
  assert.ok(seul.resultat.ok, JSON.stringify(seul.resultat.erreurs));
  assert.deepEqual(seul.resultat.avertissements, []);
  assert.deepEqual(nomsDe(seul.aJouer), ['mi4']);
  // Deux notes, sur un premier tour (à partir du deuxième, la réponse est tirée dans une loi) : même horloge figée.
  const second = creerDuo({ graine: 9 });
  second.noter(5, midi('ré5'));
  second.noter(5.4, midi('la5'));
  const deux = second.fermer(5.4);
  assert.deepEqual(deux.resultat.avertissements, []);
  assert.deepEqual(nomsDe(deux.aJouer), ['la4', 'ré4']);
  // Une note frappée au même centième que la fermeture forcée s'écrit après la fenêtre, jamais dedans.
  const long = creerDuo({ graine: 9 });
  for (let k = 0; k <= 63; k++) long.noter(k * 0.25, midi('ré5'));
  assert.equal(long.noter(15.87, midi('sol5')), null, 'au pas 63, la note tient encore dans l’appel');
  const ferme = long.noter(15.9, midi('la5'));
  assert.ok(ferme, 'la note qui déborde ferme le tour');
  const r = compiler(long.texte());
  assert.ok(r.ok);
  assert.match(long.texte(), /^mémoire appel-1 = écoute cloche de 0\.00s à 15\.90s toutes 0\.25s$/m);
  long.fermer(20);
  const fin = compiler(long.texte());
  assert.ok(fin.ok, JSON.stringify(fin.erreurs));
  assert.deepEqual(fin.avertissements, []);
  assert.equal(fin.evenements.filter((e) => e.organe === 'cloche').length, 66);
  assert.match(long.texte(), /^à 15\.90s cloche la5 dévie 0$/m, 'la note qui déborde est écrite à l’instant où elle a sonné, après la fenêtre');
});

test('Duo : la fenêtre raccourcie garde toujours le pas de la dernière note — la réponse commence par elle', () => {
  // Fermé à l'instant même de la dernière note (horloge figée, ou duo arrêté aussitôt) : 0, 0,25, 0,40 s.
  const duo = creerDuo({ graine: 4 });
  duo.noter(0, midi('ré5'));
  duo.noter(0.25, midi('fa5'));
  duo.noter(0.4, midi('la5'));
  const tour = duo.fermer(0.4);
  assert.deepEqual(tour.resultat.avertissements, []);
  assert.deepEqual(nomsDe(tour.aJouer), ['la4', 'fa4', 'ré4']);
  // Un appel coupé à 64 pas : la note du dernier pas (15,75 s) est la première de la réponse, sans perte.
  const long = creerDuo({ graine: 4 });
  for (let k = 0; k <= 63; k++) long.noter(k * 0.25, k === 63 ? midi('do6') : midi(k % 2 ? 'la4' : 'ré5'));
  const coupe = long.noter(15.9, midi('mi5'));
  assert.ok(coupe, 'la note du pas 64 ferme l’appel');
  assert.equal(coupe.resultat.captures[0].pas, 64);
  assert.equal(coupe.aJouer.length, 64);
  assert.equal(nomsDe(coupe.aJouer)[0], 'do5');
});

test('Duo : à dix minutes, même sans nouvelle note, le duo se termine ; l’appel en cours reçoit encore sa réponse', () => {
  const duo = creerDuo({ graine: 6 });
  duo.noter(DUREE_MAX_S - 0.5, midi('ré5'));
  duo.noter(DUREE_MAX_S - 0.1, midi('fa5'));
  const tour = duo.terminer(DUREE_MAX_S);
  assert.ok(tour, 'l’appel en cours est rendu');
  assert.deepEqual(nomsDe(tour.aJouer), ['fa4', 'ré4']);
  assert.equal(duo.termine(), true);
  assert.equal(duo.noter(DUREE_MAX_S + 2, midi('la5')), null);
  assert.equal(duo.fermer(DUREE_MAX_S + 3), null);
  const vide = creerDuo({ graine: 6 });
  assert.equal(vide.terminer(DUREE_MAX_S), null);
  assert.equal(vide.termine(), true);
});
