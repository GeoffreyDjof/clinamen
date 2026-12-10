import test from 'node:test';
import assert from 'node:assert/strict';
import { parser } from '../src/langue/parse.js';
import { compiler } from '../src/langue/compile.js';

test('parseur : temps (m:ss, s, t, +, &), rampes, textes, motifs batterie', () => {
  const src = `
# Commentaire
titre « Essai »
graine 12
tempo 120
espace stade
clinamen 0.2
mode mi éolien

à 0:02 cloche ré4 fa#4 force 0.5→0.9 résonance 1.5
+2t verre la4 # +1s à 120 BPM → 3s
& orgue mi2 si2 jeu roue durée 4s
de 0:04 à 0:10 pluie densité 0.1->0.6 hauteur mi4 force 0.4
à 0:06 batterie motif "k.h.s.h." toutes 0.5t répète 2 force 0.8
à 0:08 porte durée 2s tension 0.7 renverse vitesse 0.5 sillon 0.5s ×4 filtre grave 900
`;
  const ast = parser(src);
  assert.equal(ast.ok, true, JSON.stringify(ast.erreurs));
  assert.equal(ast.meta.titre, 'Essai');
  assert.equal(ast.meta.graine, 12);
  assert.equal(ast.meta.tempo, 120);
  assert.equal(ast.meta.espace, 'stade');
  assert.equal(ast.evenements.length, 6);

  assert.equal(ast.evenements[0].t, 2);
  assert.deepEqual(ast.evenements[0].params.force, { de: 0.5, a: 0.9 });
  assert.equal(ast.evenements[1].t, 3);
  assert.equal(ast.evenements[2].t, 3);
  assert.equal(ast.evenements[3].t, 4);
  assert.equal(ast.evenements[3].dur, 6);
  assert.equal(ast.evenements[4].motif, 'k.h.s.h.');
  assert.equal(ast.evenements[5].params.renverse, true);
  assert.deepEqual(ast.evenements[5].params.sillon, { duree: 0.5, repetitions: 4 });
  assert.deepEqual(ast.evenements[5].params.filtre, { type: 'grave', freq: 900 });
});

test('parseur : erreurs en français avec numéro de ligne', () => {
  const src = `
titre « Faux »
# ligne 3
à 0:01 cloche rê4
à 0:02 orgue_inconnu ré4
de 0:10 à 0:05 pluie force 0.5
à 0:03 pensée « non fermée
`;
  const ast = parser(src);
  assert.equal(ast.ok, false);
  assert.equal(ast.erreurs.length, 4);
  assert.match(ast.erreurs[0].message, /^ligne 4 : note inconnue « rê4 »$/);
  assert.match(ast.erreurs[1].message, /^ligne 5 : organe inconnu/);
  assert.match(ast.erreurs[2].message, /^ligne 6 : temps de fin/);
  assert.match(ast.erreurs[3].message, /^ligne 7 : guillemet/);
});

test('parseur : paramètre inconnu produit un avertissement et non une erreur', () => {
  const ast = parser('à 0:00 cloche ré4 brillance 0.7 force 0.5');
  assert.equal(ast.ok, true);
  assert.equal(ast.avertissements.length, 1);
  assert.match(ast.avertissements[0].message, /ligne 1 : paramètre inconnu « brillance »/);
});

test('compilation : déterminisme par graine et variation entre graines', () => {
  const base = (graine) => `
graine ${graine}
clinamen 0.9
à 0:01 cloche ré4 fa4 la4
à 0:03 cloche mi4 sol4 si4
à 0:05 cloche do5 mi5 sol5
à 0:07 cloche la4 do5 mi5
`;
  const a1 = compiler(base(101));
  const a2 = compiler(base(101));
  const b = compiler(base(202));

  assert.equal(a1.ok, true);
  assert.deepEqual(a1.evenements, a2.evenements);
  assert.notDeepEqual(
    a1.evenements.map((e) => [e.t, e.notes.map((n) => n.cents)]),
    b.evenements.map((e) => [e.t, e.notes.map((n) => n.cents)])
  );
  assert.ok(a1.stats.nbDevies > 0);
});

test('compilation : dévie 0 supprime tout écart et toute collision', () => {
  const res = compiler(`
graine 99
clinamen 1.5
à 0:01 cloche ré4 fa4 la4 dévie 0
à 0:03 cloche sol4 si4 ré5 dévie 0
`);
  assert.equal(res.ok, true);
  assert.equal(res.stats.nbDevies, 0);
  assert.equal(res.stats.nbCollisions, 0);
  for (const e of res.evenements) {
    assert.equal(e.ecart.devie, false);
    assert.equal(e.ecart.cents, 0);
    assert.equal(e.ecart.dt, 0);
  }
});

test('compilation : modifier une ligne ne change pas les écarts des autres lignes', () => {
  const v1 = compiler(`
graine 77
clinamen 0.85
à 0:01 cloche ré4 fa4 la4
à 0:04 cloche mi4 sol4 si4
à 0:07 cloche do5 mi5 sol5
`);
  const v2 = compiler(`
graine 77
clinamen 0.85
à 0:01 cloche ré4 fa4 la4
à 0:04 cloche fa4 la4 do5 force 0.9
à 0:07 cloche do5 mi5 sol5
`);

  const parLigne = (res, ligne) => res.evenements.filter((e) => e.ligne === ligne && !e.ecart.collision);
  assert.deepEqual(parLigne(v1, 4)[0].ecart, parLigne(v2, 4)[0].ecart);
  assert.deepEqual(parLigne(v1, 4)[0].notes, parLigne(v2, 4)[0].notes);
  assert.deepEqual(parLigne(v1, 6)[0].ecart, parLigne(v2, 6)[0].ecart);
  assert.deepEqual(parLigne(v1, 6)[0].notes, parLigne(v2, 6)[0].notes);
});

test('compilation : collisions marquées et glossolalie du chœur', () => {
  const res = compiler(`
graine 33
clinamen 1.2
à 0:01 cloche ré4 fa4 la4 do5 mi5 sol5 si5 ré5
à 0:05 chœur « on tombait droit dans la nuit » sur mi3 sol3 si3 mi4 glossolalie 1.0
`);
  assert.equal(res.ok, true);
  const cols = res.evenements.filter((e) => e.ecart.collision);
  assert.ok(cols.length > 0, 'des collisions doivent apparaître à clinamen 1.2');
  for (const c of cols) {
    assert.equal(c.organe, 'verre');
    assert.ok(c.ecart.parent);
    assert.equal(c.ecart.devie, true);
  }

  const choeur = res.evenements.find((e) => e.organe === 'choeur');
  assert.ok(choeur.syllabes.length >= 6);
  assert.ok(choeur.syllabes.some((s) => s.mutee));
});

test('parseur : & hérite de la durée de de…à sauf durée explicite et pas après à', () => {
  const ast = parser(`
de 0:04 à 0:12 chœur « a » sur ré4
& chœur « a » sur la3
& chœur « a » sur fa3
& chœur « a » sur do3 durée 3s
à 0:15 cloche ré5
& cloche la5
`);
  assert.equal(ast.ok, true, JSON.stringify(ast.erreurs));
  assert.equal(ast.evenements.length, 6);
  assert.equal(ast.evenements[0].dur, 8);
  assert.equal(ast.evenements[1].t, 4);
  assert.equal(ast.evenements[1].dur, 8);
  assert.equal(ast.evenements[2].t, 4);
  assert.equal(ast.evenements[2].dur, 8);
  assert.equal(ast.evenements[3].t, 4);
  assert.equal(ast.evenements[3].dur, 3);
  assert.equal(ast.evenements[4].dur, null);
  assert.equal(ast.evenements[5].t, 15);
  assert.equal(ast.evenements[5].dur, null);
});

test('compilation : clinamenA(t) est borné à [0, 2] même sur rampe hors bornes', () => {
  const res = compiler(`
graine 5
de 0:00 à 0:10 clinamen -0.5→3.5
à 0:05 cloche ré4
`);
  assert.equal(res.ok, true, JSON.stringify(res.erreurs));
  assert.equal(res.clinamenA(0), 0);
  assert.equal(res.clinamenA(10), 2);
});
