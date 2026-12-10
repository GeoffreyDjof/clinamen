import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';
import { apprendre, resteAApprendre } from '../src/langue/apprendre.js';
import { avancer, cible, compteurs, decrire, demander, sortie, viderReseaux } from '../src/langue/reseau.js';

// Le tour sans maître : « interroge <nom> seul depuis <d1> <d2> ». Un petit réseau (11 degrés, 24 neurones,
// 90 % de paires vues) qui a tout compris à l'époque 200 suffit : son tour compte dix réponses.
const v2 = (source) => compiler('langue 2\n' + source);
const classe = (lecon, ligne, graine = 21) => `graine ${graine}
tempo 120
clinamen 0.15
tempérament 11 sur la3
réseau élève = ${lecon} neurones 24 vues 0.9
${ligne}`;
const SEUL = 'à 1s verre interroge élève seul depuis 0° 3°';
const proche = (a, b) => Math.abs(a - b) < 1e-9;
const hzDegre = (k) => 220 * Math.pow(2, k / 11);
const horloge = (k) => ((k % 11) + 11) % 11;
const remettreCompteurs = () => Object.keys(compteurs).forEach((cle) => { compteurs[cle] = 0; });

test('seul : un élève qui a compris « prolonge » marche à intervalle constant, passe par tous les degrés et retombe sur sa première note', () => {
  const c = v2(classe('prolonge', `${SEUL} époques 200 température 0`));
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.equal(c.tours.length, 1);
  const [tour] = c.tours;
  // Sans « répète » : le tour, p − 1 réponses. Le premier pas (de 0° à 3°) est donné ; les dix autres sont à l'élève.
  assert.deepEqual(
    { ...tour, ids: undefined },
    {
      t: 1, ligne: 7, reseau: 'élève', tache: 'prolonge', epoque: 200, depart: [0, 3], pas: 10, tour: 10, justes: 10, ferme: true,
      degres: [6, 9, 1, 4, 7, 10, 2, 5, 8, 0], attendus: [6, 9, 1, 4, 7, 10, 2, 5, 8, 0], premierInedit: tour.premierInedit,
      visites: 11, temperature: 0, toutes: 0.5, octave: 0, ids: undefined,
    },
  );
  assert.equal(tour.degres[tour.tour - 1], tour.depart[0], 'la dernière réponse du tour est le premier degré donné');
  // Une note par pas : la réponse, au temps du tempo, sans écart, dans l'octave de la ligne.
  assert.equal(c.evenements.length, 10);
  c.evenements.forEach((e, k) => {
    assert.ok(proche(e.t, 1 + 0.5 * k));
    assert.deepEqual([e.organe, e.notes[0].degre, e.id, e.params.devie, e.ecart.devie], ['verre', tour.degres[k], tour.ids[k], 0, false]);
    assert.ok(proche(e.notes[0].hz, hzDegre(tour.degres[k])) && proche(e.dur, 0.475));
    // Chaque réponse devient la moitié de la question suivante.
    const [a, b] = k === 0 ? [0, 3] : k === 1 ? [3, tour.degres[0]] : [tour.degres[k - 2], tour.degres[k - 1]];
    assert.deepEqual(e.interrogation, { reseau: 'élève', ensemble: 'seul', role: 'seul', epoque: 200, a, b, attendu: horloge(2 * b - a), pas: k });
    assert.equal(e.tirage.choisi, tour.degres[k]);
  });
  assert.equal(c.tirages.length, 10);
  assert.deepEqual(c.interrogations, [], 'le tour a son journal à lui');
  assert.deepEqual(c.reseaux.map((r) => [r.nom, r.tache, r.epoqueMax, r.courbe.length]), [['élève', 'prolonge', 200, 1]]);
});

test('seul : à chaque pas la réponse est celle du réseau pour ses deux dernières notes — un élève qui n’a rien appris déraille', () => {
  const entree = demander(decrire(21, 'élève', { tache: 'prolonge', neurones: 24, vues: 0.9 }, 11), [0, 20]);
  avancer(entree);
  const vues = new Set(entree.ordre.subarray(0, entree.nVues));
  for (const epoque of [0, 20]) {
    const c = v2(classe('prolonge', `${SEUL} toutes 0.3s répète 16 époques ${epoque} température 0 octave -1 durée 0.2s`));
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    const [tour] = c.tours;
    assert.deepEqual([tour.pas, tour.tour, tour.toutes, tour.octave, tour.ferme], [16, 10, 0.3, -1, false]);
    let [a, b] = tour.depart;
    let justes = 0;
    let deraille = false;
    let premierInedit = null;
    tour.degres.forEach((repondu, k) => {
      // À température nulle : la sortie la plus forte du réseau pour la paire réellement jouée.
      const f = sortie(entree, epoque, a, b);
      assert.equal(repondu, f.indexOf(Math.max(...f)), `pas ${k}`);
      assert.equal(tour.attendus[k], cible(entree, a, b));
      if (premierInedit === null && !vues.has(a * 11 + b)) premierInedit = k;
      if (repondu !== tour.attendus[k]) deraille = true;
      if (!deraille) justes++;
      [a, b] = [b, repondu];
    });
    assert.equal(tour.justes, justes);
    assert.equal(tour.premierInedit, premierInedit);
    assert.ok(tour.justes < 10, `${tour.justes} pas justes à l'époque ${epoque}`);
    assert.equal(tour.visites, new Set([0, 3, ...tour.degres]).size);
    assert.deepEqual(c.evenements.map((e) => [e.notes[0].degre, e.dur]), tour.degres.map((d) => [d - 11, 0.2]));
  }
});

test('seul : le tirage est ordinaire — température de la ligne ou du clinamen, noyau, halo ; chaque ligne garde son tour', () => {
  // Sans « température » : T = clinamen(t) / étalon, pas à pas.
  const tiede = v2(classe('prolonge', `${SEUL} époques 0 répète 12`));
  assert.ok(tiede.tirages.every((x) => proche(x.temperature, 1)));
  assert.ok(proche(tiede.tours[0].temperature, 1));
  assert.ok(tiede.tirages.every((x) => x.entropie > 3), 'époque 0, T = 1 : un nuage');
  const chaude = v2(classe('prolonge', `${SEUL} époques 0 répète 12 température 0.2→3 noyau 0.5 halo 0.5 force 0.6`));
  assert.equal(chaude.tours[0].temperature, 3);
  assert.deepEqual(chaude.tirages.map((x) => x.temperature).slice(0, 1), [0.2]);
  assert.ok(chaude.evenements.some((e) => e.halo), 'les réponses non tirées murmurent');
  assert.ok(chaude.evenements.every((e) => e.params.devie === 0 && e.ecart.devie === false));
  assert.equal(chaude.tours[0].degres.length, 12);
  // Deux tours écrits l'un sous l'autre, puis permutés : chacun garde ses tirages (identité par contenu).
  const haut = 'à 1s verre interroge élève seul depuis 0° 3° époques 0 répète 12 octave 1';
  const bas = 'à 1s verre interroge élève seul depuis 0° 3° époques 0 répète 12';
  const [x, y] = [v2(classe('prolonge', `${haut}\n${bas}`)), v2(classe('prolonge', `${bas}\n${haut}`))];
  const tourDe = (c, octave) => c.tours.find((t) => t.octave === octave);
  assert.deepEqual([tourDe(y, 0).degres, tourDe(y, 1).degres, tourDe(y, 0).ids], [tourDe(x, 0).degres, tourDe(x, 1).degres, tourDe(x, 0).ids]);
  assert.notDeepEqual(tourDe(x, 0).degres, tourDe(x, 1).degres);
  // Une autre graine : un autre élève, un autre tour.
  assert.notDeepEqual(v2(classe('prolonge', `${SEUL} époques 0 répète 12`, 22)).tours[0].degres, tiede.tours[0].degres);
});

test('seul : le tour peut aller au pouls écouté, et plusieurs tours se rangent au journal par instant', () => {
  const c = v2(classe('prolonge', `à 0s corde motif 0° 3° 0° 3° toutes 0.4s
soit pouls = écoute pouls corde de 0s à 2s
à 6s verre interroge élève seul depuis 3° 0° toutes pouls×2 répète 3 époques 200 température 0
à 2s verre interroge élève seul depuis 0° 3° toutes pouls répète 3 époques 200 température 0`));
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.tours.map((t) => [t.t, t.ligne, t.toutes, t.depart, t.degres]), [[2, 10, 0.4, [0, 3], [6, 9, 1]], [6, 9, 0.8, [3, 0], [8, 5, 2]]]);
  const verre = c.evenements.filter((e) => e.organe === 'verre');
  assert.ok([2, 2.4, 2.8, 6, 6.8, 7.6].every((t, i) => proche(verre[i].t, t)));
  assert.ok(c.evenements.every((e) => e._ecrit === undefined && e.liees === undefined));
});

test('seul sur « transpose » : le tour existe — chaque réponse est la somme des deux précédentes — et ne se referme pas sur sa première note', () => {
  const c = v2(classe('transpose', 'à 1s verre interroge élève seul depuis 0° 1° époques 200 température 0 répète 12'));
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const [tour] = c.tours;
  // La suite de Fibonacci sur l'horloge des onze degrés.
  assert.deepEqual(tour.degres, [1, 2, 3, 5, 8, 2, 10, 1, 0, 1, 1, 2]);
  assert.deepEqual([tour.tache, tour.justes, tour.tour, tour.ferme], ['transpose', 12, 10, false]);
  // Sous « transpose », deux fois le même degré est un départ comme un autre (sauf 0° 0°, que la leçon laisse sur place).
  const double = v2(classe('transpose', 'à 1s verre interroge élève seul depuis 4° 4° époques 200 température 0 répète 4'));
  assert.deepEqual(double.tours[0].degres, [8, 1, 9, 10]);
});

test('seul : le réseau s’apprend d’avance comme pour toute ligne « interroge » ; cache froid ou chaud, même tour ; l’arbre n’est pas modifié', async () => {
  const source = 'langue 2\n' + classe('prolonge', `${SEUL} époques 60 température 0`);
  viderReseaux();
  const froid = compiler(source);
  viderReseaux();
  assert.equal(resteAApprendre(source), true);
  assert.equal(await apprendre(source, { tranche: 0 }), true);
  assert.equal(resteAApprendre(source), false);
  remettreCompteurs();
  const arbre = parser(source);
  const avant = JSON.stringify(arbre);
  const chaud = compiler(arbre);
  assert.deepEqual({ ...compteurs }, { gradients: 0, evaluations: 0, lectures: 10 });
  assert.deepEqual(chaud.tours, froid.tours);
  assert.deepEqual(chaud.evenements, froid.evenements);
  assert.equal(JSON.stringify(arbre), avant);
  assert.deepEqual(compiler(arbre).tours, froid.tours);
  assert.deepEqual(arbre.evenements[0].interroge, { nom: 'élève', ensemble: 'seul', role: 'seul', depart: [0, 3], epoques: 60, octave: 0, reseau: { tache: 'prolonge', neurones: 24, vues: 0.9 } });
});

test('seul : erreurs dites à la ligne, en français ; rien n’est reconnu sans « langue 2 »', () => {
  const cas = [
    ['à 0s verre interroge élève seul depuis 4° 4° époques 3', /^ligne 7 : « seul » depuis 4° 4° : la leçon y répond toujours 4°, le tour ne serait qu’une note répétée \(partir de deux degrés différents\)$/],
    ['à 0s verre interroge élève seul depuis 4° 15° époques 3', /« seul » depuis 4° 4° : la leçon y répond toujours 4°/],
    ['à 0s verre interroge élève seul depuis 0° époques 3', /attendu « interroge élève seul depuis <d1> <d2> », deux degrés/],
    ['à 0s verre interroge élève seul 0° 3° époques 3', /attendu « interroge élève seul depuis <d1> <d2> »/],
    ['à 0s verre interroge élève seul depuis la3 do4 époques 3', /attendu « interroge élève seul depuis <d1> <d2> »/],
    ['à 0s verre interroge élève seul', /attendu « interroge élève seul depuis <d1> <d2> »/],
    ['à 0s verre interroge élève seul depuis 0° 3°', /attend « époques E »/],
    ['à 0s verre interroge élève seul depuis 0° 3° époques 0→60', /« seul » se fait à un seul âge du réseau : « époques E », sans rampe/],
    ['à 0s verre interroge élève seul depuis 0° 3° époques 3 5°', /seule source de notes/],
    ['à 0s verre interroge élève seul depuis 0° 3° époques 3 dévie 0.3', /« dévie » n’a pas cours/],
    ['à 0s verre interroge élève seul depuis 0° 3° réponse époques 3', /note inconnue « réponse »/],
    ['à 0s batterie interroge élève seul depuis 0° 3° époques 3', /organe à hauteurs/],
  ];
  for (const [ligne, motif] of cas) {
    const res = v2(classe('prolonge', ligne));
    assert.equal(res.ok, false, ligne);
    assert.equal(res.erreurs[0].ligne, 7, ligne);
    assert.match(res.erreurs[0].message, motif, ligne);
  }
  assert.match(v2(classe('transpose', 'à 0s verre interroge élève seul depuis 0° 11° époques 3')).erreurs[0].message, /la leçon y répond toujours 0°/);
  // Les degrés de départ se lisent sur l'horloge ; « dévie 0 » peut s'écrire ; « seul » et « depuis » restent des noms libres ailleurs.
  const c = v2(classe('prolonge', 'à 0s verre interroge élève seul depuis 11° -8° époques 0 dévie 0 répète 2\nmémoire seul = 0° 1°\npossibles depuis = 0° | 1°\nà 4s corde rappelle seul\nà 6s verre tire depuis'));
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.tours[0].depart, [0, 3]);
  assert.deepEqual(v2('à 0s verre la4').tours, []);
  assert.equal(compiler('à 0s verre la4').tours, undefined);
});

test('seul, réseau par défaut (53 degrés, 112 neurones) : l’élève qui récite déraille dès le premier couple jamais vu ; celui qui a compris fait le tour par quintes et retombe sur sa première note', () => {
  viderReseaux();
  const c = v2(`graine 7
clinamen 0.15
tempérament 53 sur la3
réseau élève = prolonge
à 0s verre interroge élève seul depuis 0° 31° toutes 0.3s époques 20 température 0
à 20s verre interroge élève seul depuis 0° 31° toutes 0.3s époques 300 température 0`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const [r] = c.reseaux;
  assert.deepEqual([r.tache, r.p, r.neurones, r.vues, r.parCoeur, r.comprend], ['prolonge', 53, 112, 0.3, 20, 300]);
  const [recite, compris] = c.tours;
  // Époque 20 : il sait par cœur (99,6 % des paires vues), il n'a rien compris (0,8 % des inédites).
  assert.ok(r.courbe[0].vues >= 0.99 && r.courbe[0].inedites < 0.05);
  assert.deepEqual([recite.epoque, recite.pas, recite.tour, recite.ferme], [20, 52, 52, false]);
  assert.equal(recite.justes, recite.premierInedit, 'il déraille au premier couple qu’il n’a jamais vu');
  assert.ok(recite.justes <= 4 && recite.visites < 40);
  // Époque 300 : cinquante-deux réponses justes, par quintes (31°), tous les degrés visités, retour sur 0°.
  assert.deepEqual([compris.epoque, compris.justes, compris.ferme, compris.visites, compris.temperature], [300, 52, true, 53, 0]);
  assert.deepEqual(compris.degres, Array.from({ length: 52 }, (_, k) => (31 * (k + 2)) % 53));
  assert.equal(compris.degres[51], 0);
});
