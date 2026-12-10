import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { creerPRNG } from '../src/hasard.js';
import { avancer, compteurs, decrire, demander, fabriqueReseau, viderReseaux, BORNES } from '../src/langue/reseau.js';

const v2 = (source) => compiler('langue 2\n' + source);
// Un réseau minuscule (11 degrés, 8 neurones) suffit à tout ce qui n'est pas la courbe d'apprentissage.
const PETIT = 'tempérament 11 sur la3\nclinamen 0\nréseau élève = transpose neurones 8';
const classe = (epoques, graine = 7) => `graine ${graine}
${PETIT}
à 0s verre interroge élève vues réponse toutes 0.9s répète 6 époques ${epoques} température 1
à 0s corde interroge élève inédites réponse toutes 0.9s répète 6 époques ${epoques} température 1`;
const remettreCompteurs = () => Object.keys(compteurs).forEach((cle) => { compteurs[cle] = 0; });

test('réseau : deux compilations donnent la même empreinte des poids et les mêmes événements', () => {
  viderReseaux();
  const a = v2(classe('0→40'));
  viderReseaux();
  const b = v2(classe('0→40'));
  assert.equal(a.ok, true, JSON.stringify(a.erreurs));
  assert.match(a.reseaux[0].empreinte, /^[0-9a-f]{16}$/);
  assert.equal(a.reseaux[0].empreinte, b.reseaux[0].empreinte);
  assert.deepEqual(a.evenements, b.evenements);
  assert.deepEqual(a.interrogations, b.interrogations);
  assert.deepEqual(a.reseaux.map(({ nom, p, neurones, vues, epoqueMax }) => [nom, p, neurones, vues, epoqueMax]), [['élève', 11, 8, 0.3, 40]]);
  assert.deepEqual(a.reseaux[0].courbe.map((c) => c.epoque), [0, 8, 16, 24, 32, 40]);
  // Une autre graine, ou un autre nom, est un autre réseau.
  assert.notEqual(v2(classe('0→40', 8)).reseaux[0].empreinte, a.reseaux[0].empreinte);
  assert.notEqual(v2(classe('0→40').replaceAll('élève', 'autre')).reseaux[0].empreinte, a.reseaux[0].empreinte);
});

test('réseau : cache froid ou chaud, même réponse ; cache chaud, il ne reste rien à apprendre', () => {
  viderReseaux();
  remettreCompteurs();
  const froid = v2(classe('0→40'));
  assert.ok(compteurs.gradients > 0 && compteurs.evaluations > 0);
  remettreCompteurs();
  const chaud = v2(classe('0→40'));
  assert.deepEqual(chaud.evenements, froid.evenements);
  assert.deepEqual(chaud.reseaux, froid.reseaux);
  assert.deepEqual(chaud.interrogations, froid.interrogations);
  // Seules les douze réponses interrogent le réseau : ni gradient, ni mesure de justesse.
  assert.deepEqual({ ...compteurs }, { gradients: 0, evaluations: 0, lectures: 12 });
});

test('réseau : une époque demandée après une époque plus tardive donne la même réponse', () => {
  const ligne = (epoques) => `graine 3\n${PETIT}\nà 0s verre interroge élève inédites réponse toutes 0.9s répète 4 époques ${epoques} température 1`;
  viderReseaux();
  const seule = v2(ligne('5→20'));
  viderReseaux();
  const tardive = v2(ligne('60'));
  remettreCompteurs();
  const apres = v2(ligne('5→20'));
  assert.ok(compteurs.gradients > 0, 'les époques 5 à 20, dépassées et non mémorisées, sont recalculées depuis zéro');
  assert.deepEqual(apres.evenements, seule.evenements);
  assert.deepEqual(apres.reseaux, seule.reseaux);
  assert.deepEqual(apres.reseaux[0].courbe.map((c) => c.epoque), [5, 10, 15, 20]);
  // L'époque tardive, mémorisée, reste ce qu'elle était — sans nouvel apprentissage.
  remettreCompteurs();
  const encore = v2(ligne('60'));
  assert.equal(compteurs.gradients, 0);
  assert.deepEqual(encore.evenements, tardive.evenements);
  assert.equal(encore.reseaux[0].empreinte, tardive.reseaux[0].empreinte);
  // Et dans l'autre sens : une époque plus tardive que le front prolonge l'entraînement là où il en était.
  viderReseaux();
  const directe = v2(ligne('60'));
  assert.equal(directe.reseaux[0].empreinte, tardive.reseaux[0].empreinte);
});

test('entraîneur : interrompu au milieu d’une époque, il reprend sans changer un bit', () => {
  const desc = decrire(5, 'élève', { neurones: 8, vues: 0.5 }, 11);
  const epoques = [0, 3, 7];
  viderReseaux();
  const entier = demander(desc, epoques);
  assert.equal(avancer(entier), true);
  const attendu = epoques.map((e) => [entier.instantanes.get(e).empreinte, entier.instantanes.get(e).justesse]);
  viderReseaux();
  const hache = demander(desc, epoques);
  let tranches = 0;
  // Échéance déjà passée : chaque appel ne traite que quelques paires, puis rend la main.
  while (!avancer(hache, 0)) tranches++;
  assert.ok(tranches > 100, `${tranches} tranches`);
  assert.deepEqual(epoques.map((e) => [hache.instantanes.get(e).empreinte, hache.instantanes.get(e).justesse]), attendu);
  assert.notEqual(attendu[0][0], attendu[2][0]);
});

test('entraîneur : le texte de la fabrique se suffit (aucune référence au module) et donne les mêmes poids', () => {
  // Le texte de notre propre fonction, réévalué hors du module (portée globale seule) : c'est ainsi qu'elle
  // voyagera vers le worker. Une référence à la portée du module lèverait ici une ReferenceError.
  const fabrique = new Function(`return (${fabriqueReseau.toString()})`)();
  const machine = fabrique();
  const desc = decrire(9, 'élève', { neurones: 8, vues: 0.3 }, 11);
  const isole = machine.creerEntree(desc);
  machine.demander(isole, [0, 12]);
  assert.equal(machine.avancer(isole), true);
  viderReseaux();
  const module = demander(desc, [0, 12]);
  avancer(module);
  assert.equal(isole.instantanes.get(0).empreinte, module.instantanes.get(0).empreinte);
  assert.equal(isole.instantanes.get(12).empreinte, module.instantanes.get(12).empreinte);
  // Le générateur recopié dans la fabrique est celui de hasard.js.
  const suite = machine.suite(20261209);
  const hasard = creerPRNG(20261209);
  for (let i = 0; i < 500; i++) assert.equal(suite(), hasard.next());
});

test('réseau : erreurs dites à la ligne, en français', () => {
  const cas = [
    ['réseau élève = transpose', 2, /après un tempérament/],
    ['tempérament 4 sur la3\nréseau élève = transpose', 3, /5 à 97 degrés/],
    ['tempérament 120 sur la3\nréseau élève = transpose', 3, /5 à 97 degrés/],
    ['tempérament 11\nréseau élève = apprend', 3, /attendu « réseau élève = transpose »/],
    ['tempérament 11\nréseau élève = apprend', 3, /^ligne 3 : réseau « élève » : attendu « réseau élève = transpose » ou « réseau élève = prolonge » \(les deux leçons connues\)$/],
    ['tempérament 11\nréseau élève = constructor', 3, /les deux leçons connues/],
    ['tempérament 11\nréseau élève', 3, /attendu « réseau élève = transpose »/],
    ['tempérament 11\nréseau élève = transpose neurones 4', 3, /neurones attendu entre 8 et 256/],
    ['tempérament 11\nréseau élève = transpose neurones 12.5', 3, /neurones attendu entre 8 et 256/],
    ['tempérament 11\nréseau élève = transpose vues 0.95', 3, /paires vues attendue entre 0.1 et 0.9/],
    ['tempérament 11\nréseau élève = transpose couches 3', 3, /« couches » inattendu/],
    ['tempérament 11\nréseau la = transpose', 3, /distinct des notes/],
    ['tempérament 11\nréseau force = transpose', 3, /distinct des notes et des paramètres/],
    ['tempérament 11\nréseau 3x = transpose', 3, /identifiant attendu/],
    ['tempérament 11\nmémoire élève = 0° 1°\nréseau élève = transpose', 4, /déjà déclaré/],
    ['tempérament 11\nréseau élève = transpose\npossibles élève = 0° | 1°', 4, /déjà déclaré/],
    ['tempérament 11\nréseau élève = transpose\nréseau élève = transpose', 4, /déjà déclaré/],
    ['tempérament 11\nmondes 2\nréseau élève = transpose', 4, /ne s’emploie pas avec « mondes 2 »/],
    ['tempérament 11\nréseau élève = transpose\nmondes 2', 4, /« mondes 2 » ne s’emploie pas avec un réseau/],
    ['tempérament 11\nréseau a = transpose\nréseau b = transpose\nréseau c = transpose\nréseau d = transpose', 6, /3 réseaux au plus/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
    assert.match(res.erreurs[0].message, new RegExp(`^ligne ${ligne} : `), source);
  }
  // « mondes 1 » ne gêne pas ; les valeurs par défaut sont celles du régime mesuré.
  const c = v2('tempérament 53 sur la3\nmondes 1\nréseau élève = transpose');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.meta.reseaux, [['élève', { tache: 'transpose', neurones: BORNES.neuronesDefaut, vues: BORNES.vuesDefaut }]]);
  assert.deepEqual(c.reseaux, [], 'un réseau déclaré mais jamais interrogé n’apprend rien');
});

test('réseau : « prolonge » et « transpose » sont deux leçons, deux apprentissages, deux entrées du cache', () => {
  const lecon = (tache, epoques = '0→40') => classe(epoques).replace('= transpose', `= ${tache}`);
  viderReseaux();
  const t = v2(lecon('transpose'));
  remettreCompteurs();
  const p = v2(lecon('prolonge'));
  assert.equal(p.ok, true, JSON.stringify(p.erreurs));
  assert.ok(compteurs.gradients > 0, 'la leçon « transpose » déjà apprise ne sert pas à « prolonge »');
  assert.deepEqual(p.meta.reseaux, [['élève', { tache: 'prolonge', neurones: 8, vues: 0.3 }]]);
  assert.deepEqual([t.reseaux[0].tache, p.reseaux[0].tache], ['transpose', 'prolonge']);
  assert.notEqual(p.reseaux[0].empreinte, t.reseaux[0].empreinte);
  // Mêmes questions (mêmes paires, mêmes instants), autres réponses attendues.
  assert.deepEqual(p.interrogations.map((x) => [x.t, x.a, x.b]), t.interrogations.map((x) => [x.t, x.a, x.b]));
  for (const x of t.interrogations) assert.equal(x.attendu, (x.a + x.b) % 11);
  for (const x of p.interrogations) assert.equal(x.attendu, (((2 * x.b - x.a) % 11) + 11) % 11);
  assert.ok(p.interrogations.some((x) => 2 * x.b - x.a < 0) && p.interrogations.some((x) => 2 * x.b - x.a >= 11));
  // Cache chaud pour les deux à la fois : plus rien à apprendre, et chacune retrouve les siens.
  remettreCompteurs();
  assert.deepEqual(v2(lecon('transpose')).reseaux, t.reseaux);
  assert.deepEqual(v2(lecon('prolonge')).evenements, p.evenements);
  assert.equal(compteurs.gradients, 0);
  // Majuscules admises, comme pour les autres mots.
  assert.equal(v2(lecon('Prolonge')).reseaux[0].empreinte, p.reseaux[0].empreinte);
});

test('réseau : le tempérament ne se redéclare pas après un réseau (ses degrés sont ceux de l’apprentissage)', () => {
  // I1 de la relecture : un second tempérament contournait la borne de 5 à 97 degrés — notes NaN, coût sans limite.
  for (const second of ['tempérament 2 sur la3', 'tempérament 311 sur la3', 'tempérament 53 sur la3', 'tempérament 11 sur la3 étiré 1.5']) {
    const res = v2(`tempérament 53 sur la3\nréseau élève = transpose neurones 8 vues 0.9\n${second}\nà 0s verre interroge élève inédites question époques 3`);
    assert.equal(res.ok, false, second);
    assert.deepEqual(res.erreurs.map((e) => e.ligne), [4], second);
    assert.match(res.erreurs[0].message, /^ligne 4 : le tempérament se déclare avant les mémoires, les possibles, les réseaux et les événements$/);
  }
  // Dans l'ordre : le tempérament, puis le réseau.
  const c = v2('tempérament 53 sur la3\nréseau élève = transpose neurones 8 vues 0.9\nà 0s verre interroge élève inédites question époques 3');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.ok(c.evenements.every((e) => e.notes.every((n) => Number.isFinite(n.hz) && Number.isFinite(n.midi))));
});

test('première langue : ni « réseau » ni « interroge » n’y sont reconnus', () => {
  assert.equal(compiler('tempérament 11\nréseau élève = transpose').ok, false);
  // Le message est celui de la première langue : le lecteur de la langue 2 n'est pas consulté.
  assert.deepEqual(compiler('réseau élève = transpose').erreurs.map((e) => e.message), ['ligne 1 : directive ou repère temporel inconnu « réseau »']);
  assert.deepEqual(compiler('réseau élève = prolonge').erreurs.map((e) => e.message), ['ligne 1 : directive ou repère temporel inconnu « réseau »']);
  assert.equal(compiler('réseau élève = transpose\nà 0s verre la4').ok, false);
  const c = compiler('à 0s verre interroge élève vues réponse époques 3');
  assert.equal(c.ok, false);
  assert.match(c.erreurs[0].message, /note inconnue « interroge »/);
  assert.equal(compiler('à 0s verre la4').reseaux, undefined);
  assert.equal(compiler('à 0s verre la4').interrogations, undefined);
  assert.deepEqual(v2('à 0s verre la4').interrogations, []);
});

test('réseau par défaut (53 degrés, 112 neurones, 30 % de paires vues) : il sait par cœur, puis il comprend', () => {
  viderReseaux();
  const c = v2(`graine 4
tempérament 53 sur la3
clinamen 0.15
réseau élève = transpose
à 0s verre interroge élève vues réponse toutes 1.8s répète 16 époques 0→300 pan -0.8
à 0s verre interroge élève inédites réponse toutes 1.8s répète 16 époques 0→300 pan 0.8`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const [r] = c.reseaux;
  assert.deepEqual([r.p, r.neurones, r.vues, r.epoqueMax], [53, 112, 0.3, 300]);
  // Par cœur d'abord : les paires vues sont justes alors que les inédites ne le sont pas encore du tout.
  assert.ok(r.parCoeur !== null && r.parCoeur <= 40, `par cœur à l'époque ${r.parCoeur}`);
  assert.ok(r.courbe.find((x) => x.epoque === r.parCoeur).inedites < 0.1);
  // Puis comprendre, bien plus tard, et dans le budget de la ligne.
  assert.ok(r.comprend !== null && r.comprend >= r.parCoeur + 100 && r.comprend <= 300, `comprend à l'époque ${r.comprend}`);
  assert.equal(r.tParCoeur, (r.parCoeur / 20) * 1.8);
  assert.equal(r.tComprend, (r.comprend / 20) * 1.8);
  const fin = r.courbe[r.courbe.length - 1];
  assert.ok(fin.vues === 1 && fin.inedites >= 0.99);
  // Échelle de lecture, à T = clinamen / étalon = 1 : sans rien avoir appris, un nuage ; à la fin, presque sûr.
  const reponses = (epoque) => c.interrogations.filter((x) => x.role === 'réponse' && x.epoque === epoque);
  for (const x of reponses(0)) {
    assert.equal(x.temperature, 1);
    assert.ok(Math.abs(x.probabiliteJuste - 1 / 53) < 0.002 && x.entropie > 5.72, `époque 0 : ${x.probabiliteJuste}, ${x.entropie} bits`);
  }
  for (const x of reponses(300)) assert.ok(x.probabiliteJuste > 0.9 && x.entropie < 1, `époque 300 : ${x.probabiliteJuste}`);
});
