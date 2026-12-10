import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';
import { adopter, avancer, compteurs, consulter, decrire, demander, fabriqueReseau, journalReseaux, obtenir, plafondEpoques, ranger, viderReseaux } from '../src/langue/reseau.js';

// Le cache des réseaux, ses clés, ses cibles et son front ; les bornes et les dates des journaux. Des petits tests
// à côté des assertions musicales : la relecture a montré que ces fautes-là laissaient la suite verte.

const v2 = (source) => compiler('langue 2\n' + source);
const desc = (reglages = {}, nom = 'élève') => decrire(7, nom, { neurones: 8, vues: 0.3, ...reglages }, 11);
const PETIT = 'graine 7\nclinamen 0\ntempérament 11 sur la3\nréseau élève = transpose neurones 8';

test('cache : la clé d’un réseau porte tout ce qui le décrit — part vue, leçon, taille, nom, graine', () => {
  viderReseaux();
  const base = obtenir(desc());
  assert.equal(obtenir(desc()), base, 'même description, même entrée');
  assert.equal(base.nVues, 36);
  assert.equal(obtenir(desc({ vues: 0.5 })).nVues, 61);
  viderReseaux();
  const entrees = [desc(), desc({ vues: 0.5 }), desc({ tache: 'prolonge' })].map(obtenir);
  assert.equal(new Set(entrees).size, 3);
  viderReseaux();
  assert.equal(new Set([desc(), desc({ neurones: 9 }), desc({}, 'autre')].map(obtenir)).size, 3);
  viderReseaux();
  assert.notEqual(obtenir(desc()), obtenir(decrire(8, 'élève', { neurones: 8, vues: 0.3 }, 11)));
  assert.notEqual(obtenir(desc()), obtenir(decrire(7, 'élève', { neurones: 8, vues: 0.3 }, 13)));
});

test('cache : trois réseaux au plus, et c’est le moins récemment employé qui s’en va', () => {
  viderReseaux();
  const a = obtenir(desc({}, 'a'));
  obtenir(desc({}, 'b'));
  obtenir(desc({}, 'c'));
  assert.equal(obtenir(desc({}, 'a')), a, 'a vient de resservir');
  obtenir(desc({}, 'd'));
  // b, le plus ancien sans emploi, est parti ; a est resté.
  assert.equal(obtenir(desc({}, 'a')), a);
  const b = obtenir(desc({}, 'b'));
  assert.equal(b.instantanes.size, 0);
  assert.equal(b.front, null);
});

test('cache : le plafond d’époques compte les trois matrices, et les instantanés déjà acquis', () => {
  // 32 Mio de nombres de 8 octets, trois matrices de N × p : 235 époques à la taille par défaut, 56 à la plus grande.
  assert.deepEqual([plafondEpoques(112, 53), plafondEpoques(256, 97), plafondEpoques(8, 11), plafondEpoques(64, 53)], [235, 56, 512, 412]);
  const machine = fabriqueReseau();
  const e = machine.creerEntree(desc());
  machine.demander(e, [0, 1], 2);
  machine.avancer(e);
  assert.deepEqual([...e.instantanes.keys()], [0, 1]);
  // Une troisième époque dépasserait le plafond de deux : on ne garde que ce qui est demandé maintenant.
  machine.demander(e, [2], 2);
  machine.avancer(e);
  assert.deepEqual([...e.instantanes.keys()], [2]);
  // Sous le plafond, rien ne s'oublie.
  machine.demander(e, [2, 3], 2);
  machine.avancer(e);
  assert.deepEqual([...e.instantanes.keys()], [2, 3]);
});

test('cache : ranger un instantané venu d’ailleurs ne retire que sa cible ; un front en retard n’écrase pas un front plus avancé', () => {
  viderReseaux();
  const e = demander(desc(), [0, 2]);
  const ailleurs = fabriqueReseau();
  const isole = ailleurs.creerEntree(desc());
  ailleurs.demander(isole, [0, 1]);
  ailleurs.avancer(isole);
  ranger(desc(), 0, isole.instantanes.get(0));
  assert.deepEqual(e.cibles, [2], 'l’époque 2 reste due');
  avancer(e);
  assert.deepEqual([...e.instantanes.keys()].sort(), [0, 2]);
  assert.equal(e.front.epoque, 2);
  // Le front de l'autre s'est arrêté à l'époque 1 : il n'est pas adopté.
  adopter(desc(), isole.front);
  assert.equal(e.front.epoque, 2);
  // Un front plus avancé l'est.
  ailleurs.demander(isole, [5]);
  ailleurs.avancer(isole);
  adopter(desc(), isole.front);
  assert.equal(e.front.epoque, 5);
  adopter(desc(), null);
  assert.equal(e.front.epoque, 5);
});

test('cache : l’instantané rangé d’ailleurs clôt la mesure locale de la même époque — la compilation qui suit ne la finit pas sur le fil principal', () => {
  viderReseaux();
  // Un apprentissage par tranches, arrêté pendant la mesure de l'époque 0 (échéance déjà passée : huit paires).
  const e = demander(desc(), [0]);
  assert.equal(avancer(e, 0), false);
  assert.equal(e.mesure?.epoque, 0, 'une mesure est entamée');
  // Le worker livre ensuite l'instantané complet de cette époque.
  const ailleurs = fabriqueReseau();
  const isole = ailleurs.creerEntree(desc());
  ailleurs.demander(isole, [0]);
  ailleurs.avancer(isole);
  const livre = isole.instantanes.get(0);
  ranger(desc(), 0, livre);
  assert.equal(consulter(desc()).mesure, null, 'la mesure de l’époque livrée est close');
  // La compilation ne fait que lire : aucune passe avant, et l'instantané reste celui qui a été livré.
  Object.keys(compteurs).forEach((cle) => {
    compteurs[cle] = 0;
  });
  const c = v2(`${PETIT}\nà 0s verre interroge élève vues réponse époques 0`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.equal(compteurs.evaluations, 0, `${compteurs.evaluations} passes avant sur le fil principal`);
  assert.equal(consulter(desc()).instantanes.get(0), livre);
});

test('réseau et interroge : les bornes sont admises des deux côtés', () => {
  for (const reglage of ['vues 0.1', 'vues 0.9', 'neurones 8', 'neurones 256']) {
    const a = parser(`langue 2\ntempérament 5 sur la3\nréseau élève = transpose ${reglage}`);
    assert.deepEqual(a.erreurs, [], reglage);
  }
  for (const p of [5, 97]) assert.deepEqual(parser(`langue 2\ntempérament ${p} sur la3\nréseau élève = prolonge`).erreurs, []);
  for (const suite of ['époques 5000', 'époques 0', 'époques 0→5000', 'époques 3 octave -3', 'époques 3 octave 3']) {
    const a = parser(`langue 2\n${PETIT}\nà 0s verre interroge élève vues vérité ${suite}`);
    assert.deepEqual(a.erreurs, [], suite);
  }
  for (const [suite, motif] of [['époques 5001', /entre 0 et 5000/], ['époques 3 octave -4', /entre -3 et 3/]]) {
    assert.match(parser(`langue 2\n${PETIT}\nà 0s verre interroge élève vues vérité ${suite}`).erreurs[0].message, motif);
  }
});

test('interroge : deux lignes aux mêmes instants posent la même question, quelle que soit l’époque qu’elles interrogent', () => {
  const c = v2(`${PETIT}
à 0s corde interroge élève vues question toutes 0.9s répète 12 époques 0
à 0s verre interroge élève vues vérité toutes 0.9s répète 12 époques 1→12`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const paires = (role) => c.interrogations.filter((x) => x.role === role).map((x) => [x.t, x.a, x.b]);
  assert.deepEqual(paires('vérité'), paires('question'));
  assert.ok(new Set(paires('question').map(([, a, b]) => `${a},${b}`)).size >= 6);
  assert.deepEqual(c.interrogations.filter((x) => x.role === 'vérité').map((x) => x.epoque), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('journal des réseaux : la date d’un seuil est le premier instant où il est atteint, non l’instant de la plus petite époque', () => {
  // Deux époques au seuil ; la plus petite (100) est interrogée après la plus grande (101).
  const interrogees = new Map([[100, 4], [101, 0], [3, 2]]);
  const justesse = (epoque) => (epoque >= 100 ? { vues: 1, inedites: 0.995 } : { vues: 0.5, inedites: 0 });
  const instantanes = new Map([...interrogees.keys()].map((k) => [k, { justesse: justesse(k), empreinte: `e${k}` }]));
  const [r] = journalReseaux({ reseaux: new Map([['élève', { desc: desc(), interrogees, entree: { instantanes } }]]) });
  assert.deepEqual([r.parCoeur, r.tParCoeur, r.comprend, r.tComprend, r.epoqueMax, r.empreinte], [100, 0, 100, 0, 101, 'e101']);
  assert.deepEqual(r.courbe.map((x) => [x.epoque, x.t]), [[3, 2], [100, 4], [101, 0]]);
  // Par la langue : une rampe qui descend.
  const c = v2(`${PETIT.replace('neurones 8', 'neurones 24 vues 0.9')}\nà 0s verre interroge élève vues vérité toutes 1s répète 3 époques 200→0`);
  const [journal] = c.reseaux;
  assert.deepEqual([journal.parCoeur, journal.tParCoeur], [100, 0]);
});
