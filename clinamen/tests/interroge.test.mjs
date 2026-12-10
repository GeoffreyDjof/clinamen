import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';
import { avancer, decrire, demander, poidsDeLecture, sortie } from '../src/langue/reseau.js';

const v2 = (source) => compiler('langue 2\n' + source);
const PETIT = 'tempérament 11 sur la3\nréseau élève = transpose neurones 8';
const TROIS = `graine 21
clinamen 0
${PETIT}
à 2s corde interroge élève inédites question toutes 1.2s répète 8 époques 0→35 octave -1
à 2s verre interroge élève inédites réponse toutes 1.2s répète 8 époques 0→35 température 1
à 2s cloche interroge élève inédites vérité toutes 1.2s répète 8 époques 0→35 octave 1`;
const proche = (a, b) => Math.abs(a - b) < 1e-9;
const hzDegre = (k) => 220 * Math.pow(2, k / 11);

test('interroge : trois rôles aux mêmes instants posent la même question, sur une mesure à trois temps', () => {
  const c = v2(TROIS);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.equal(c.interrogations.length, 24);
  const paires = new Set();
  for (let k = 0; k < 8; k++) {
    const t = 2 + k * 1.2;
    const mesure = c.interrogations.filter((x) => proche(x.t, t));
    assert.deepEqual(mesure.map((x) => x.role), ['question', 'réponse', 'vérité']);
    const [question, reponse, verite] = mesure;
    for (const x of mesure) {
      assert.deepEqual([x.reseau, x.ensemble, x.epoque, x.a, x.b, x.attendu], ['élève', 'inédites', 5 * k, question.a, question.b, (question.a + question.b) % 11]);
    }
    paires.add(`${question.a},${question.b}`);
    // Premier temps : le degré a ; deuxième : le degré b (une octave sous la réponse) ; troisième : réponse et vérité.
    const { a, b, attendu } = question;
    const corde = c.evenements.filter((e) => e.organe === 'corde' && e.t > t - 1e-9 && e.t < t + 1.2 - 1e-9);
    assert.deepEqual(corde.map((e) => e.notes[0].degre), [a - 11, b - 11]);
    assert.ok(proche(corde[0].t, t) && proche(corde[1].t, t + 0.4));
    const verre = c.evenements.find((e) => e.organe === 'verre' && proche(e.t, t + 0.8));
    const cloche = c.evenements.find((e) => e.organe === 'cloche' && proche(e.t, t + 0.8));
    assert.equal(verre.notes[0].degre, reponse.repondu);
    assert.deepEqual([question.id, reponse.id, verite.id], [corde[0].id, verre.id, cloche.id]);
    assert.equal(cloche.notes[0].degre, attendu + 11);
    assert.equal(reponse.juste, reponse.repondu === attendu);
    assert.ok(proche(reponse.instant, t + 0.8) && proche(verite.instant, t + 0.8) && proche(question.instant, t));
    assert.ok(proche(reponse.hz, hzDegre(reponse.repondu)) && proche(verite.hz, hzDegre(attendu + 11)));
    assert.ok(proche(question.hz[0], hzDegre(a - 11)) && proche(question.hz[1], hzDegre(b - 11)));
    // Chaque événement dit d'où il vient.
    for (const e of [...corde, verre, cloche]) assert.deepEqual([e.interrogation.a, e.interrogation.b, e.interrogation.epoque], [a, b, 5 * k]);
  }
  assert.ok(paires.size >= 6, `${paires.size} questions différentes sur 8 mesures`);
  assert.equal(new Set(c.evenements.map((e) => e.id)).size, c.evenements.length);
});

test('interroge sur « prolonge » : la question joue a puis b, la vérité joue le degré qui continue le geste', () => {
  const c = v2(TROIS.replace('= transpose', '= prolonge'));
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.equal(c.interrogations.length, 24);
  for (let k = 0; k < 8; k++) {
    const t = 2 + k * 1.2;
    const [question, reponse, verite] = c.interrogations.filter((x) => proche(x.t, t));
    const { a, b } = question;
    const suite = (((2 * b - a) % 11) + 11) % 11;
    assert.deepEqual([question.attendu, reponse.attendu, verite.attendu], [suite, suite, suite]);
    // L'intervalle de a à b, puis le même de b à la vérité, sur l'horloge des onze degrés.
    assert.equal((((suite - b) % 11) + 11) % 11, (((b - a) % 11) + 11) % 11);
    const corde = c.evenements.filter((e) => e.organe === 'corde' && e.t > t - 1e-9 && e.t < t + 1.2 - 1e-9);
    assert.deepEqual(corde.map((e) => e.notes[0].degre), [a - 11, b - 11]);
    const cloche = c.evenements.find((e) => e.organe === 'cloche' && proche(e.t, t + 0.8));
    assert.equal(cloche.notes[0].degre, suite + 11);
    assert.equal(cloche.interrogation.attendu, suite);
    assert.equal(reponse.juste, reponse.repondu === suite);
  }
});

test('interroge : « vues » tire dans les paires de l’entraînement, « inédites » dans les autres', () => {
  const c = v2(`graine 21\nclinamen 0\n${PETIT}\nà 0s verre interroge élève vues vérité toutes 0.3s répète 60 époques 0\nà 0s corde interroge élève inédites vérité toutes 0.3s répète 60 époques 0`);
  const entree = demander(decrire(21, 'élève', { neurones: 8, vues: 0.3 }, 11), [0]);
  avancer(entree);
  const vues = new Set(Array.from(entree.ordre.slice(0, entree.nVues)));
  assert.equal(vues.size, Math.round(0.3 * 121));
  const dans = (ensemble) => c.interrogations.filter((x) => x.ensemble === ensemble).map((x) => vues.has(x.a * 11 + x.b));
  assert.ok(dans('vues').every(Boolean));
  assert.ok(dans('inédites').every((v) => !v));
  assert.ok(new Set(c.interrogations.filter((x) => x.ensemble === 'vues').map((x) => `${x.a},${x.b}`)).size > 15);
});

test('interroge : « dévie 0 » est imposé aux trois rôles, même au plus fort du clinamen', () => {
  const c = v2(TROIS.replace('clinamen 0', 'clinamen 2').replace('température 1', 'température 1 halo 0.6') + '\nà 2s corde motif 0° 3° 5° 7° toutes 0.5s répète 6');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const interroges = c.evenements.filter((e) => e.interrogation);
  assert.ok(interroges.length >= 32);
  assert.ok(interroges.some((e) => e.halo), 'des fantômes du halo sonnent autour de la réponse');
  for (const e of interroges) {
    assert.equal(e.params.devie, 0);
    assert.deepEqual([e.ecart.devie, e.ecart.cents, e.ecart.dt, e.notes[0].devie, e.notes[0].cents], [false, 0, 0, false, 0]);
    assert.ok(proche(e.notes[0].hz, hzDegre(e.notes[0].degre)));
  }
  assert.ok(c.evenements.filter((e) => !e.interrogation && e.notes?.length && !e.ecart.collision).some((e) => e.ecart.devie), 'les autres lignes dévient');
  assert.equal(c.evenements.filter((e) => e.ecart.collision && e.interrogation).length, 0);
  // « dévie 0 » peut s'écrire ; toute autre valeur est refusée.
  assert.equal(v2(`${PETIT}\nà 0s verre interroge élève vues réponse époques 3 dévie 0`).ok, true);
});

test('interroge : la réponse est un tirage dans la sortie du réseau — température, noyau, halo, journal', () => {
  const ligne = (suite) => v2(`graine 21\nclinamen 0.3\n${PETIT}\nà 0s verre interroge élève vues réponse toutes 0.6s répète 12 époques 0→44 ${suite}`);
  const entree = demander(decrire(21, 'élève', { neurones: 8, vues: 0.3 }, 11), [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44]);
  avancer(entree);
  // Température nulle : le destin — la sortie la plus forte, entropie nulle.
  const destin = ligne('température 0');
  assert.equal(destin.ok, true, JSON.stringify(destin.erreurs));
  for (const x of destin.interrogations) {
    const f = sortie(entree, x.epoque, x.a, x.b);
    assert.equal(x.repondu, f.indexOf(Math.max(...f)));
    assert.deepEqual([x.entropie, x.temperature], [0, 0]);
  }
  // Température de la ligne : la loi tirée est boltzmann(exp((f − max f) / 0,1), T).
  const chaude = ligne('température 2');
  assert.equal(chaude.tirages.length, 12);
  assert.equal(chaude.stats.nbTirages, 12);
  chaude.interrogations.forEach((x, i) => {
    const evt = chaude.evenements.filter((e) => e.tirage)[i];
    const f = sortie(entree, x.epoque, x.a, x.b);
    const max = Math.max(...f);
    const brute = Array.from(f, (v) => Math.exp((v - max) / 0.1 / 2));
    const somme = brute.reduce((s, v) => s + v, 0);
    brute.forEach((v, q) => assert.ok(Math.abs(evt.tirage.loi[q] - v / somme) < 1e-12));
    assert.equal(evt.tirage.nom, 'élève');
    assert.equal(evt.tirage.choisi, x.repondu);
    assert.equal(x.probabiliteJuste, evt.tirage.loi[x.attendu]);
    assert.equal(chaude.tirages[i].valeur, `${x.repondu}°`);
    assert.equal(x.temperature, 2);
  });
  // Sans « température » : T = clinamen(t) / étalon, à l'instant où la réponse sonne.
  assert.ok(ligne('').interrogations.every((x) => proche(x.temperature, 2)));
  // Noyau : la queue de la loi est écartée ; halo : les réponses non tirées murmurent, sans dévier.
  const serre = ligne('température 2 noyau 0.5 halo 0.5 force 0.8');
  for (const e of serre.evenements.filter((x) => x.tirage)) {
    assert.ok(e.tirage.loi.filter((v) => v === 0).length >= 1);
    assert.ok(proche(e.tirage.loi.reduce((s, v) => s + v, 0), 1));
  }
  const fantomes = serre.evenements.filter((e) => e.halo);
  assert.ok(fantomes.length > 0);
  for (const f of fantomes) {
    assert.ok(proche(f.params.force, 0.8 * 0.5 * Math.sqrt(f.halo.probabilite)));
    assert.equal(f.halo.nom, 'élève');
    assert.equal(f.ecart.devie, false);
  }
  assert.equal(serre.evenements.find((e) => e.tirage).params.noyau, undefined);
});

test('interroge : la question ne dépend que du réseau, de l’ensemble et de l’instant', () => {
  const a = v2(TROIS);
  // Autre organe, autres paramètres, un commentaire, une autre voix : les mêmes questions, les mêmes réponses.
  const b = v2(TROIS.replace('à 2s corde interroge', '# la classe\n\nà 0s orgue 0° 4° durée 4s\nà 2s orgue interroge').replace('octave -1', 'octave -2 force 0.3 pan -0.5'));
  assert.equal(b.ok, true, JSON.stringify(b.erreurs));
  const questions = (c) => c.interrogations.map((x) => [x.t, x.role, x.a, x.b, x.epoque, x.repondu]);
  assert.deepEqual(questions(b), questions(a));
  const reponses = (c) => c.evenements.filter((e) => e.tirage).map(({ ligne, ...e }) => e);
  assert.deepEqual(reponses(b), reponses(a));
  // L'autre ensemble, un autre instant ou un autre réseau posent d'autres questions.
  const suite = (c) => c.interrogations.filter((x) => x.role === 'vérité').map((x) => `${x.a},${x.b}`).join(' ');
  assert.notEqual(suite(v2(TROIS.replaceAll('inédites', 'vues'))), suite(a));
  assert.notEqual(suite(v2(TROIS.replaceAll('à 2s', 'à 2.5s'))), suite(a));
  assert.notEqual(suite(v2(TROIS.replaceAll('élève', 'autre'))), suite(a));
});

test('interroge : chaque réponse tient son tirage de sa propre ligne — permuter deux lignes ne les échange pas', () => {
  // M9 de la relecture : deux réponses qui ne différaient que par « octave » n'étaient départagées que par leur rang.
  const tete = `graine 21\nclinamen 0\n${PETIT}\n`;
  const grave = 'à 0s verre interroge élève vues réponse toutes 0.9s répète 10 époques 0 température 2';
  const aigue = `${grave} octave 1`;
  const a = v2(`${tete}${grave}\n${aigue}`);
  const b = v2(`${tete}${aigue}\n${grave}`);
  assert.equal(a.ok && b.ok, true);
  const reponses = (c, octave) => c.interrogations.filter((x) => x.octave === octave).map((x) => [x.t, x.a, x.b, x.repondu, x.id]);
  assert.equal(reponses(a, 0).length, 10);
  assert.deepEqual(reponses(b, 0), reponses(a, 0));
  assert.deepEqual(reponses(b, 1), reponses(a, 1));
  // Mêmes questions aux deux octaves, tirages indépendants : à l'époque 0 et à T = 2, elles ne répondent pas pareil.
  assert.deepEqual(reponses(a, 1).map((x) => x.slice(0, 3)), reponses(a, 0).map((x) => x.slice(0, 3)));
  assert.notDeepEqual(reponses(a, 1).map((x) => x[3]), reponses(a, 0).map((x) => x[3]));
  // L'octave de la ligne s'entend sur la réponse elle-même.
  for (const x of a.interrogations) {
    const evt = a.evenements.find((e) => e.id === x.id);
    assert.equal(evt.notes[0].degre, x.repondu + 11 * x.octave);
    assert.ok(proche(x.hz, hzDegre(x.repondu + 11 * x.octave)));
  }
  // Deux lignes rigoureusement identiques restent deux tirages (elles sont indiscernables : leur ordre ne compte pas).
  const jumelles = v2(`${tete}${grave}\n${grave}`);
  assert.equal(new Set(jumelles.evenements.map((e) => e.id)).size, jumelles.evenements.length);
  const moities = [0, 1].map((r) => jumelles.interrogations.filter((_, i) => i % 2 === r).map((x) => x.repondu));
  assert.notDeepEqual(moities[0], moities[1]);
});

test('interroge : le journal dit la fréquence qui sonne, même quand un spectre étiré lit ses degrés à sa façon', () => {
  // M12 de la relecture : sous « gamme selon spectre », la hauteur d'un degré dépend de l'étirement de l'événement.
  const c = v2(`graine 21
clinamen 0
tempérament 11 sur la3
gamme selon spectre
réseau élève = prolonge neurones 8
à 0s spectre interroge élève vues question toutes 1.2s répète 4 époques 0 étirement 1.3 partiels 6 durée 0.3s
à 0s spectre interroge élève vues réponse toutes 1.2s répète 4 époques 0 étirement 1.3 partiels 6 durée 0.3s température 1
à 0s chimère interroge élève vues vérité toutes 1.2s répète 4 époques 0 étirement 0.8 octave 1
à 0s verre interroge élève vues vérité toutes 1.2s répète 4 époques 0`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const parId = new Map(c.evenements.map((e) => [e.id, e]));
  let etires = 0;
  for (const x of c.interrogations) {
    const evt = parId.get(x.id);
    if (x.role === 'question') {
      const second = parId.get(x.id.replace(/\.a\.0$/, '.b.0'));
      assert.deepEqual(x.hz, [evt.notes[0].hz, second.notes[0].hz]);
    } else {
      assert.equal(x.hz, evt.notes[0].hz);
    }
    // Le verre lit la grille du tempérament ; spectre et chimère, la leur.
    const degre = evt.notes[0].degre;
    if (evt.organe === 'verre') assert.ok(proche(evt.notes[0].hz, hzDegre(degre)));
    else if (degre !== 0 && Math.abs(evt.notes[0].hz - hzDegre(degre)) > 0.5) etires++;
  }
  assert.ok(etires >= 6, `${etires} notes étirées au journal`);
});

test('interroge : la rampe « époques » est arrondie pas à pas ; sans « toutes », la mesure dure trois temps du tempo', () => {
  const c = v2(`tempo 90\nclinamen 0\n${PETIT}\nà 1s verre interroge élève vues vérité répète 4 époques 0→10\nà 20s verre interroge élève vues vérité époques 7 durée 3s`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.interrogations.map((x) => [x.t, x.epoque, x.pas]), [[1, 0, 2], [3, 3, 2], [5, 7, 2], [7, 10, 2], [20, 7, 2]]);
  assert.deepEqual(c.reseaux[0].courbe.map((x) => [x.epoque, x.t]), [[0, 1], [3, 3], [7, 5], [10, 7]]);
  // Durée d'une note : celle de la ligne, sinon un peu moins d'un temps.
  assert.ok(proche(c.evenements[0].dur, (2 / 3) * 0.95));
  assert.equal(c.evenements[4].dur, 3);
  assert.ok(proche(c.evenements[4].t, 20 + 4 / 3));
});

test('interroge : la rampe « époques » passe par les mêmes époques en montant et en descendant ; le pas par défaut vaut « 3t »', () => {
  // M15 : 0 + 45 × 0,7 vaut 31,499… et 45 − 45 × 0,3 vaut 31,5 — la rampe se calcule désormais sur des entiers.
  const rampe = (epoques) => v2(`clinamen 0\n${PETIT}\nà 0s verre interroge élève vues vérité toutes 0.5s répète 11 époques ${epoques}`).interrogations.map((x) => x.epoque);
  assert.deepEqual(rampe('0→45'), [0, 5, 9, 14, 18, 23, 27, 32, 36, 41, 45]);
  assert.deepEqual(rampe('45→0'), [...rampe('0→45')].reverse());
  assert.deepEqual(rampe('7→7'), Array(11).fill(7));
  // M10 : au tempo 50, depuis 0.0625s, « trois temps » et « toutes 3t » sont les mêmes instants, donc les mêmes questions.
  const questions = (toutes) => v2(`tempo 50\nclinamen 0\n${PETIT}\nà 0.0625s verre interroge élève vues vérité répète 12 époques 0 ${toutes}`).interrogations.map((x) => [x.t, x.a, x.b]);
  assert.deepEqual(questions(''), questions('toutes 3t'));
});

test('interroge : une ligne sous condition n’est interrogée, et apprise, que si son option est retenue', () => {
  const source = (graine) => `graine ${graine}\nclinamen 0\n${PETIT}\nchoix voie = courte 1 | longue 1\nà 0s verre interroge élève vues réponse époques 3 si voie courte\nà 0s verre interroge élève vues réponse époques 9 si voie longue`;
  const vus = new Set();
  for (let graine = 1; graine <= 12; graine++) {
    const c = v2(source(graine));
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.equal(c.interrogations.length, 1);
    assert.equal(c.reseaux[0].epoqueMax, c.choix.voie === 'courte' ? 3 : 9);
    vus.add(c.choix.voie);
  }
  assert.equal(vus.size, 2);
});

test('interroge : compiler deux fois le même arbre ne le modifie pas', () => {
  const arbre = parser('langue 2\n' + TROIS);
  const avant = JSON.stringify(arbre);
  const a = compiler(arbre);
  const b = compiler(arbre);
  assert.equal(JSON.stringify(arbre), avant);
  assert.deepEqual(b.evenements, a.evenements);
  assert.deepEqual(compiler(JSON.parse(avant)).evenements, a.evenements);
  assert.deepEqual(arbre.meta.reseaux, [['élève', { tache: 'transpose', neurones: 8, vues: 0.3 }]]);
});

test('échelle de lecture : les poids sont rapportés à la plus grande sortie et ne débordent jamais', () => {
  assert.deepEqual(poidsDeLecture([1, 1, 1]), [1, 1, 1]);
  const [juste, proche1, loin] = poidsDeLecture([1, 0.9, 0]);
  assert.equal(juste, 1);
  assert.ok(Math.abs(proche1 - Math.exp(-1)) < 1e-12 && Math.abs(loin - Math.exp(-10)) < 1e-15);
  // Un réseau divergent : des sorties énormes, infinies, ou qui ne sont plus des nombres.
  assert.deepEqual(poidsDeLecture([1e308, -1e308, 0]), [1, 0, 0]);
  assert.deepEqual(poidsDeLecture([NaN, 3, Infinity, -Infinity, 3]), [0, 1, 0, 0, 1]);
  assert.deepEqual(poidsDeLecture([NaN, Infinity]), [1, 1]);
  assert.ok(poidsDeLecture(Float64Array.from([0.2, 0.7])).every((w) => w > 0 && w <= 1));
});

test('interroge : des notes hors de la tessiture MIDI 0–127 sont une erreur à la ligne, comme un degré écrit', () => {
  // Avant : « tempérament 11 sur la7 étiré 2.5 » et « octave 3 » jouaient jusqu'à 2,2 MHz sans un mot.
  const ligne = (role, octave) => `à 0s verre interroge élève ${role} toutes 1s répète 2 époques 0 octave ${octave}`;
  // Le degré nommé est le plus aigu qui dépasse, sinon le plus grave.
  for (const [temperament, octave, degre] of [['la7 étiré 2.5', 0, '10°'], ['la7 étiré 2.5', 3, '43°'], ['la7', 1, '21°'], ['do0', -3, '-33°']]) {
    for (const role of ['vues réponse', 'vues question', 'inédites vérité']) {
      const c = v2(`tempérament 11 sur ${temperament}\nréseau élève = transpose neurones 8\n${ligne(role, octave)}`);
      assert.equal(c.ok, false, `${temperament}, octave ${octave}, ${role}`);
      assert.equal(c.erreurs[0].ligne, 4);
      assert.equal(c.erreurs[0].message, `ligne 4 : degré « ${degre} » hors de la tessiture MIDI 0–127 : « interroge élève » le jouerait à l’octave ${octave}`);
    }
  }
  const seul = v2('tempérament 11 sur la7\nréseau élève = transpose neurones 8\nà 0s verre interroge élève seul depuis 0° 3° époques 0 octave 2');
  assert.match(seul.erreurs[0]?.message ?? '', /degré « 32° » hors de la tessiture/);
  // Témoins, près des bords : tout sonne (la7 et ses dix degrés montent jusqu'à MIDI 115,9 ; la3 trois octaves plus
  // bas descend à MIDI 21).
  for (const [temperament, octave] of [['la7', 0], ['la3', 2], ['do0', 0], ['la3', -3]]) {
    const c = v2(`tempérament 11 sur ${temperament}\nréseau élève = transpose neurones 8\n${ligne('vues réponse', octave)}`);
    assert.equal(c.ok, true, `${temperament}, octave ${octave} : ${JSON.stringify(c.erreurs)}`);
    assert.ok(c.evenements.every((e) => !e.notes?.length || e.notes.every((n) => n.midi >= 0 && n.midi <= 127)));
  }
});

test('interroge : « horloge » fait tourner les notes que la ligne interroge, comme toutes celles qu’une ligne joue', () => {
  const tete = 'graine 3\ntempérament 11 sur la3\nréseau élève = prolonge neurones 32 vues 0.5\n';
  const ligne = (role, fin) => `à 0s verre interroge élève ${role} époques 0 ${fin} répète 2 température 0`;
  const notes = (c) => c.evenements.filter((e) => e.notes?.length).map((e) => e.notes.map((n) => [n.nom, n.midiExact]));
  for (const role of ['vues réponse', 'inédites question', 'seul depuis 0° 3°']) {
    // Refusée avant : « cette ligne n’en porte aucune ».
    const tourne = v2(tete + ligne(role, 'octave 1 horloge'));
    assert.equal(tourne.ok, true, `${role} : ${JSON.stringify(tourne.erreurs)}`);
    // Une octave plus haut, ramenée sur le cercle de la référence : les notes de l'octave 0.
    const temoin = v2(tete + ligne(role, 'octave 0'));
    assert.ok(notes(temoin).length > 0);
    assert.deepEqual(notes(tourne), notes(temoin), role);
    assert.notDeepEqual(notes(v2(tete + ligne(role, 'octave 1'))), notes(temoin), `${role} : sans horloge, l’octave 1 reste où elle est`);
  }
  // Une ligne qui ne porte vraiment aucune hauteur reste refusée, avec ce message.
  const sans = v2(tete + 'à 0s pluie densité 0.1 durée 2s horloge');
  assert.equal(sans.ok, false);
  assert.match(sans.erreurs[0].message, /« horloge » fait tourner des hauteurs, et cette ligne n’en porte aucune/);
});

test('interroge : erreurs dites à la ligne, en français', () => {
  const cas = [
    ['à 0s verre interroge inconnu vues réponse époques 3', 4, /réseau inconnu « inconnu »/],
    ['à 0s verre interroge élève vues réponse', 4, /attend « époques E » ou « époques E0→E1 »/],
    ['à 0s verre interroge élève vues réponse époques trois', 4, /attend « époques E »/],
    ['à 0s verre interroge élève vues réponse époques', 4, /attend « époques E »/],
    ['à 0s verre interroge élève toutes réponse époques 3', 4, /vues\|inédites question\|réponse\|vérité/],
    ['à 0s verre interroge élève vues chante époques 3', 4, /vues\|inédites question\|réponse\|vérité/],
    ['à 0s verre interroge élève', 4, /vues\|inédites question\|réponse\|vérité/],
    ['à 0s batterie interroge élève vues réponse époques 3', 4, /organe à hauteurs/],
    ['à 0s chœur interroge élève vues réponse époques 3', 4, /organe à hauteurs/],
    ['à 0s verre interroge élève vues réponse époques 3 4°', 4, /seule source de notes/],
    ['à 0s verre interroge élève vues réponse époques 3 motif 0° 1°', 4, /seule source de notes/],
    ['possibles deux = 0° | 1°\nà 0s verre tire deux interroge élève vues réponse époques 3', 5, /une seule source de notes/],
    ['à 0s verre interroge élève vues réponse époques 3 génération 4', 4, /« génération » ne s’emploie qu’avec « tire »/],
    ['à 0s verre interroge élève vues réponse époques 3 surprise 2', 4, /ne s’emploie qu’avec « tire »/],
    ['à 0s verre interroge élève vues réponse époques 3 dévie 0.2', 4, /« dévie » n’a pas cours/],
    ['à 0s verre interroge élève vues réponse époques 6000', 4, /entre 0 et 5000/],
    ['à 0s verre interroge élève vues réponse époques -1→5', 4, /entre 0 et 5000/],
    ['à 0s verre interroge élève vues réponse époques 3 octave 4', 4, /entier entre -3 et 3/],
    ['à 0s verre interroge élève vues réponse époques 3 octave', 4, /entier entre -3 et 3/],
    ['à 0s verre interroge élève vues réponse époques 3 toutes zéro', 4, /durée invalide/],
    // Mots hérités de Object.prototype : ce ne sont ni des ensembles ni des rôles.
    ['à 0s verre interroge élève constructor constructor époques 3', 4, /vues\|inédites question\|réponse\|vérité/],
    ['à 0s verre interroge élève vues toString époques 3', 4, /vues\|inédites question\|réponse\|vérité/],
    ['à 0s verre interroge élève constructor réponse époques 3', 4, /vues\|inédites question\|réponse\|vérité/],
    // « fondamentale » donnerait au spectre une autre hauteur que celle que dit le journal.
    ['à 0s spectre interroge élève vues question époques 3 fondamentale 880Hz', 4, /« fondamentale » fixerait la hauteur du spectre/],
    // Écrit deux fois, « répète » garde sa dernière valeur : le plafond d'époques distinctes la voit.
    ['à 0s verre interroge élève vues réponse toutes 0.01s répète 1 répète 256 époques 0→255\nà 0s verre interroge élève vues réponse toutes 0.01s répète 1 répète 256 époques 256→511\nà 0s verre interroge élève vues réponse toutes 0.01s répète 2 époques 512→513', 6, /trop d’époques distinctes/],
    // Plafond d'époques distinctes (512 pour un réseau de cette taille) : il se dit à la ligne qui le dépasse.
    ['à 0s verre interroge élève vues réponse toutes 0.01s répète 256 époques 0→255\nà 0s verre interroge élève vues réponse toutes 0.01s répète 256 époques 256→511\nà 0s verre interroge élève vues réponse toutes 0.01s répète 2 époques 512→513', 6, /trop d’époques distinctes interrogées sur « élève » \(512 au plus/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(`${PETIT}\n${source}`);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
  }
  // Les mots propres à « interroge » ne sont pas réservés ailleurs : ce sont des noms comme les autres.
  const c = v2('clinamen 0\nmémoire question = la3 do4\npossibles vues = la3 | do4\nà 0s corde rappelle question\nà 4s verre tire vues');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
});
