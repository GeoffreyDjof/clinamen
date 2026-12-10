import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';

const compilerV2 = (source) => compiler('langue 2\n' + source);

test('rappel en rétrograde : rythme, silences, transposition et cents à chaque reprise', () => {
  const compilation = compilerV2(`tempo 120
clinamen 0
mémoire vol = ré4+14c _ la3 do4
à 0s corde rappelle vol toutes 1t
à 4s verre rappelle vol rétrograde transpose -2 toutes 0.5t répète 2
à 8s cloche rappelle vol toutes 1t`);
  assert.equal(compilation.ok, true, JSON.stringify(compilation.erreurs));
  const parcours = compilation.evenements.map((e) => [e.t, e.notes[0].midi]);
  assert.deepEqual(parcours, [
    [0, 62.14], [1, 57], [1.5, 60],
    [4, 58], [4.25, 55], [4.75, 60.14], [5, 58], [5.25, 55], [5.75, 60.14],
    [8, 62.14], [9, 57], [9.5, 60],
  ]);
  assert.equal(compilation.evenements[5].notes[0].nom, 'do4+14c');
  assert.ok(compilation.evenements.every((evt) => evt.rappel === 'vol'));
});

test('un tirage pondéré attribue l’appel et la coda au même pupitre', () => {
  const exemple = (graine, autreChoix = '') => `graine ${graine}
clinamen 0
${autreChoix}
choix héritier = bronze 3 | bois 1
mémoire vol = si ré
section « Appel »
à 0s cloche rappelle vol si héritier bronze
à 0s corde rappelle vol si héritier bois
section « Coda »
à 8s cloche rappelle vol rétrograde si héritier bronze
à 8s corde rappelle vol rétrograde si héritier bois`;
  let bronze = 0;
  for (let graine = 0; graine < 128; graine++) {
    const source = exemple(graine);
    const c = compilerV2(source);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    const option = c.choix.héritier;
    assert.equal(compilerV2(exemple(graine, 'choix saison = hiver 5 | été 7')).choix.héritier, option);
    const parties = c.evenements.filter((e) => e.organe !== 'section');
    assert.equal(parties.length, 4);
    assert.ok(parties.every((e) => e.condition.option === option));
    assert.deepEqual(parties.map((e) => e.notes[0].midi), [71, 62, 62, 71]);
    assert.deepEqual(new Set(parties.map((e) => e.organe)), new Set([option === 'bronze' ? 'cloche' : 'corde']));
    if (option === 'bronze') bronze++;
  }
  assert.ok(bronze >= 78 && bronze <= 112, `le bronze a remporté ${bronze} tirages`);
});

test('une condition inactive ne change ni le mode ni la probabilité des notes qui suivent', () => {
  const c = compilerV2(`graine 13
choix vent = nord 1 | sud 1
à 0s mode fa lydien si vent nord
à 0s mode la dorien si vent sud
à 0s clinamen 0 si vent nord
à 0s clinamen 2 si vent sud
à 1s corde si do ré`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const nord = c.choix.vent === 'nord';
  assert.equal(c.clinamenA(1), nord ? 0 : 2);
  assert.equal(c.modeA(1).tonique, nord ? 5 : 9);
  assert.equal(c.evenements.filter((e) => e.organe === 'mode').length, 1);
});

test('mode : la tonique « si » n’est pas une condition, même quand un choix porte le nom du mode', () => {
  const sansCondition = compilerV2('choix dorien = haut 1 | bas 1\nà 0s mode si dorien\nà 1s corde si3');
  assert.equal(sansCondition.ok, true, JSON.stringify(sansCondition.erreurs));
  const mode = sansCondition.evenements.find((e) => e.organe === 'mode');
  assert.deepEqual([mode.params.mode.toniqueNom, mode.params.mode.nom, mode.condition], ['si', 'dorien', undefined]);
  const conditionne = compilerV2('graine 2\nchoix dorien = haut 1 | bas 1\nà 0s mode si dorien si dorien haut\nà 0s mode ré dorien si dorien bas\nà 1s corde si3');
  assert.equal(conditionne.ok, true, JSON.stringify(conditionne.erreurs));
  const joue = conditionne.evenements.find((e) => e.organe === 'mode');
  assert.deepEqual(joue.condition, { nom: 'dorien', option: conditionne.choix.dorien });
  assert.equal(joue.params.mode.toniqueNom, conditionne.choix.dorien === 'haut' ? 'si' : 'ré');
});

test('les commentaires et les autres pupitres conservent les identités, les graines de synthèse et les collisions', () => {
  const partition = `graine 394
clinamen 2
mémoire aile = la3 do#4 si3
section « Aile »
à 2s corde rappelle aile toutes 1t
à 2s corde rappelle aile toutes 1t
à 5s pluie hauteur si force 0.3`;
  const nettoyer = (c) => c.evenements.filter((e) => e.section === 'Aile').map(({ ligne, ...evt }) => evt);
  const a = compilerV2(partition);
  const b = compilerV2(partition.replace('section « Aile »', 'à 0s verre la4\n# Interlude\n\nsection « Aile »')
    .replace('toutes 1t', 'toutes 1t # ce commentaire contient si aile bois'));
  assert.equal(b.ok, true, JSON.stringify(b.erreurs));
  assert.deepEqual(nettoyer(a), nettoyer(b));
  assert.equal(new Set(a.evenements.map((e) => e.id)).size, a.evenements.length);
  const ids = new Set(a.evenements.filter((e) => !e.ecart.collision).map((e) => e.id));
  const collisions = a.evenements.filter((e) => e.ecart.collision);
  assert.ok(collisions.length > 0);
  assert.ok(collisions.every((e) => ids.has(e.ecart.parent)));
  const depuisAst = compiler(JSON.parse(JSON.stringify(parser('langue 2\n' + partition))));
  assert.deepEqual(depuisAst.evenements, a.evenements);
});

test('si reste une note dans les accords, les motifs à silence et les textes', () => {
  const c = compilerV2(`clinamen 0
à 0s cloche si do ré
à 2s corde motif si _ la
à 4s orgue si jeu flûte
à 7s chœur « si l’on danse » sur si do ré
à 9s pluie hauteur si`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.evenements.map((e) => e.organe), ['cloche', 'corde', 'corde', 'orgue', 'choeur', 'pluie']);
});

test('une partition signale les erreurs de mémoire, de branche et de version à la ligne physique', () => {
  const cas = [
    ['mémoire feu = la3\nmémoire feu = la4', 3, /déjà déclaré/],
    ['mémoire feu = la4 fam', 2, /note inconnue/],
    ['mémoire feu = si9', 2, /tessiture/],
    ['mémoire feu =', 2, /déclaration incomplète/],
    ['à 1s corde rappelle absent', 2, /mémoire inconnue/],
    ['mémoire feu = si3\nà 1s corde rappelle feu transpose 1.5', 3, /intervalle entier/],
    ['mémoire feu = si3\nà 1s corde rappelle feu transpose 999', 3, /tessiture/],
    ['mémoire feu = si3\nà 1s corde rappelle feu rétrograde rétrograde', 3, /répété/],
    ['mémoire feu = si3\nà 1s corde rappelle feu motif la3', 3, /seule source/],
    ['mémoire feu = si3\nà 1s batterie rappelle feu', 3, /rappel se joue/],
    ['choix vent = nord 0 | sud 1', 2, /poids strictement/],
    ['choix vent = nord -2 | sud 1', 2, /poids strictement/],
    ['choix vent = nord 2 | nord 1', 2, /option répétée/],
    ['choix vent = nord 2 |', 2, /séparer les options/],
    ['choix vent = nord 2', 2, /deux options/],
    ['choix la = nord 2 | sud 1', 2, /distinct des notes/],
    ['choix vent = nord 2 | sud 1\nà 1s cloche si3 si vent brume', 3, /option inconnue/],
    ['à 1s cloche si3 si ailleurs brume', 2, /choix inconnu/],
    ['choix vent = nord 2 | sud 1\nà 1s tempo 145 si vent nord', 3, /tempo et le nom de section/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = compilerV2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif);
    assert.deepEqual(res.evenements, []);
  }
  assert.equal(compiler('titre « E »\nlangue 2').ok, false);
  assert.equal(compiler('langue 341').ok, false);
  assert.equal(compiler('mémoire feu = la4').ok, false);
});
