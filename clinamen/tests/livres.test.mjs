import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';

const DOSSIER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'oeuvres', 'livres');
const fichiers = fs.readdirSync(DOSSIER).filter((f) => f.endsWith('.clinamen')).sort();

test('Les Six Livres : chaque fichier porte son rang (1 à 6, sans doublon), ce que le répertoire affiche', () => {
  assert.ok(fichiers.length >= 5, `${fichiers.length} Livres trouvés`);
  const rangs = fichiers.map((f) => /^([1-6])-/.exec(f)?.[1]);
  assert.ok(rangs.every(Boolean), `nom sans rang : ${fichiers.filter((f, i) => !rangs[i]).join(', ')}`);
  assert.equal(new Set(rangs).size, rangs.length, `rangs en double : ${rangs.join(' ')}`);
});

test('Les Six Livres : chacun est en langue 2, compile sans erreur ni avertissement, et tient dans sa durée', () => {
  for (const f of fichiers) {
    const c = compiler(fs.readFileSync(path.join(DOSSIER, f), 'utf8'));
    assert.equal(c.ok, true, `${f} : ${JSON.stringify(c.erreurs)}`);
    assert.equal(c.meta.langue, 2, f);
    assert.deepEqual(c.avertissements, [], f);
    assert.ok(c.meta.titre && c.meta.sousTitre && c.meta.duree > 60, `${f} : titre, sous-titre et durée attendus`);
    assert.ok(c.evenements.length > 50, `${f} : ${c.evenements.length} événements`);
    assert.ok(c.evenements.every((e) => e.t >= 0 && e.t <= c.duree), `${f} : un événement sonne hors de la durée déclarée`);
    assert.equal(new Set(c.evenements.map((e) => e.id)).size, c.evenements.length, `${f} : identifiants en double`);
  }
});

// ------------------------------------------------------------------------------------- ce que les Livres affirment

// Tout ce qu'un Livre écrit doit se retrouver dans le son. Ces deux tests tiennent deux affirmations que les pièces
// font d'elles-mêmes : les retoucher sans le vouloir les ferait mentir.

const lire = (prefixe) => fs.readFileSync(path.join(DOSSIER, fichiers.find((f) => f.startsWith(prefixe))), 'utf8');
const estRampe = (v) => Boolean(v) && typeof v === 'object' && 'de' in v && v.de !== v.a;

test('Livre I : pendant le refroidissement, seule la température change — voix, paramètres, débit, fond et lumière tenus ; rien n’entre', () => {
  const source = lire('1-');
  const ast = parser(source);
  const experience = ast.evenements.filter((e) => e.tire && estRampe(e.params.temperature));
  assert.ok(experience.length >= 8, `${experience.length} lignes de tirage refroidissent`);
  const finDe = (e) => e.t + e.params.repete * e.params.toutes;
  const debut = Math.min(...experience.map((e) => e.t));
  const fin = Math.min(...experience.filter((e) => !experience.some((x) => x.organe === e.organe && x.params.pan === e.params.pan && x.t > e.t)).map(finDe));
  assert.ok(fin - debut >= 30, `l'expérience dure ${fin - debut} s`);

  // Chaque voix (un organe, une place) : mêmes paramètres d'une ligne à la suivante, sauf la température ; pas de trou
  const voix = new Map();
  for (const e of experience) {
    const cle = `${e.organe} ${e.params.pan}`;
    voix.set(cle, [...(voix.get(cle) ?? []), e]);
  }
  assert.ok(voix.size >= 2);
  for (const [cle, lignes] of voix) {
    lignes.sort((a, b) => a.t - b.t);
    const sansTemperature = ({ temperature, ...reste }) => reste;
    for (const e of lignes) {
      assert.deepEqual(sansTemperature(e.params), sansTemperature(lignes[0].params), `voix ${cle}, ligne ${e.ligne} : un paramètre change`);
      assert.equal(e.dur, lignes[0].dur, `voix ${cle}, ligne ${e.ligne} : la durée change`);
      assert.ok(Object.entries(e.params).every(([k, v]) => k === 'temperature' || !estRampe(v)), `voix ${cle}, ligne ${e.ligne} : une rampe autre que la température`);
      assert.ok(e.params.temperature.a < e.params.temperature.de, `voix ${cle}, ligne ${e.ligne} : la température ne descend pas`);
    }
    for (let i = 1; i < lignes.length; i++) {
      assert.ok(Math.abs(lignes[i].t - finDe(lignes[i - 1])) < 1e-9, `voix ${cle} : un trou ou un chevauchement avant la ligne ${lignes[i].ligne}`);
      assert.equal(lignes[i].params.temperature.de, lignes[i - 1].params.temperature.a, `voix ${cle} : la température saute à la ligne ${lignes[i].ligne}`);
    }
  }
  assert.equal(new Set(experience.map((e) => e.params.toutes)).size, 1, 'toutes les voix ont le même débit');
  assert.equal(new Set(experience.map((e) => `${e.params.temperature.de}→${e.params.temperature.a} à ${Math.floor(e.t)}`)).size, experience.length / voix.size, 'toutes les voix suivent la même température');

  // Tout le reste de la partition : rien ne commence, ne finit ni ne bouge entre le premier et le dernier tirage de
  // l'expérience (une pensée est un surtitre : elle ne sonne pas)
  for (const e of ast.evenements) {
    if (experience.includes(e) || e.organe === 'pensee' || e.organe === 'section') continue;
    const avant = e.t < debut && e.t + (e.dur ?? 0) <= debut + 1e-9;
    if (avant || e.t >= fin - 1e-9) continue;
    assert.ok(e.t <= debut + 1e-9, `ligne ${e.ligne} (${e.organe}) entre pendant l'expérience, à ${e.t} s`);
    assert.ok(!e.dur || e.t + e.dur >= fin - 1e-9, `ligne ${e.ligne} (${e.organe}) s'arrête pendant l'expérience`);
    assert.ok(Object.values(e.params).every((v) => !estRampe(v)), `ligne ${e.ligne} (${e.organe}) : un paramètre bouge pendant l'expérience`);
  }

  // Dans ce qui est compilé : un débit constant, une température qui ne remonte jamais, et le froid ordonne
  const c = compiler(source);
  const tirages = c.tirages.filter((x) => x.t >= debut - 1e-9 && x.t < fin - 1e-9).sort((a, b) => a.t - b.t);
  const sonnent = c.evenements.filter((e) => e.tirage && e.t >= debut - 1e-9 && e.t < fin - 1e-9);
  assert.equal(sonnent.length, tirages.length, 'chaque tirage de l’expérience sonne');
  for (let i = 1; i < tirages.length; i++) {
    assert.ok(Math.abs(tirages[i].t - tirages[i - 1].t - (tirages[1].t - tirages[0].t)) < 1e-9, `le débit change à ${tirages[i].t} s`);
    assert.ok(tirages[i].temperature <= tirages[i - 1].temperature + 0.2, `la température remonte à ${tirages[i].t} s`);
  }
  const bits = (t0, t1) => {
    const liste = tirages.filter((x) => x.t >= t0 && x.t < t1);
    return liste.reduce((s, x) => s + x.entropie, 0) / liste.length;
  };
  assert.ok(bits(debut, debut + 10) > 5.5 && bits(fin - 10, fin) < 3, `du gaz au cristal : ${bits(debut, debut + 10).toFixed(2)} → ${bits(fin - 10, fin).toFixed(2)} bits par tirage`);
});

test('Livre III : chaque indice est une question posée à la mémoire, la fenêtre se referme, et à la fin c’est la mémoire qui ne répond plus', () => {
  const source = lire('3-');
  const ast = parser(source);
  const hauteurs = (notes) => notes.filter(Boolean).map((n) => n.midi).join(' ');
  const indices = ast.evenements.filter((e) => e.organe === 'cloche' && e.motif).sort((a, b) => a.t - b.t);
  const questions = ast.evenements.filter((e) => e.rappelAssocie).sort((a, b) => a.t - b.t);
  // La partition ne se tait jamais à la place de la mémoire : après chaque indice, la question est écrite
  assert.equal(questions.length, indices.length, 'autant de questions que d’indices');
  indices.forEach((indice, i) => {
    assert.ok(questions[i].t > indice.t && questions[i].t - indice.t <= 4, `l'indice de la ligne ${indice.ligne} n'est pas suivi de sa question`);
    assert.equal(hauteurs(questions[i].rappelAssocie.indice), hauteurs(indice.motif), `la question de la ligne ${questions[i].ligne} ne présente pas l'indice sonné`);
  });
  // La fenêtre se referme
  const fenetres = questions.map((q) => q.params.oubli).filter((x) => x !== undefined);
  assert.ok(fenetres.length >= 6);
  for (let i = 1; i < fenetres.length; i++) assert.ok(fenetres[i] < fenetres[i - 1], `la fenêtre ne se referme pas : ${fenetres.join(', ')}`);

  const c = compiler(source);
  assert.equal(c.rappels.length, questions.length);
  // C'est la dernière capture, plus que tout autre souvenir, que chaque rappel retrouve
  const captures = c.captures.map((x) => x.nom);
  c.rappels.forEach((r, i) => {
    const derniere = c.captures.filter((x) => x.t <= r.t).at(-1)?.nom ?? 'chant';
    assert.equal(r.dominant, derniere, `rappel de ${r.t} s : dominant « ${r.dominant} », dernière capture « ${derniere} »`);
  });
  assert.ok(captures.length >= 4);
  // Une érosion sans rebond : jamais plus de notes qu'au rappel d'avant
  const jouees = c.rappels.map((r) => c.evenements.filter((e) => e.ligne === r.ligne && e.notes.length > 0).length);
  for (let i = 1; i < jouees.length; i++) assert.ok(jouees[i] <= jouees[i - 1], `rebond : ${jouees.join(', ')}`);
  // Le dernier indice est présenté, la question est posée, et rien ne répond : ni la mémoire, ni la partition
  const dernier = c.rappels.at(-1);
  assert.equal(dernier.notes, 0, 'le dernier rappel rend encore quelque chose');
  assert.equal(jouees.at(-1), 0);
  assert.ok(jouees.at(-2) >= 1, 'l’avant-dernier rappel doit encore rendre quelque chose');
  assert.deepEqual(c.evenements.filter((e) => e.notes.length > 0 && e.t >= dernier.t).map((e) => `${e.organe} à ${e.t}`), [], 'une note sonne après la dernière question');
});

test('Livre V : dans la classe seul l’âge de l’élève change ; trois tours du même départ, à température nulle — zéro pas, quelques pas, le tour entier ; l’épilogue s’arrête à « par cœur »', () => {
  const source = lire('5-');
  const ast = parser(source);
  const lignes = ast.evenements.filter((e) => e.interroge);

  // La classe : d'une ligne à la suivante et d'une oreille à l'autre, chaque rôle garde son organe, son octave et tous
  // ses paramètres (température, noyau, halo, force…) ; seules changent les époques, l'oreille (pan) et la longueur
  const classe = lignes.filter((e) => e.interroge.role !== 'seul');
  for (const role of ['question', 'réponse', 'vérité']) {
    const duRole = classe.filter((e) => e.interroge.role === role);
    assert.ok(duRole.length >= 14, `${duRole.length} lignes « ${role} »`);
    const tenu = ({ organe, dur, params: { pan, repete, ...params }, interroge: { octave } }) => ({ organe, dur, octave, params });
    for (const e of duRole) {
      assert.deepEqual(tenu(e), tenu(duRole[0]), `ligne ${e.ligne} : la voix « ${role} » change en cours de classe`);
      assert.equal(e.params.pan, e.interroge.ensemble === 'vues' ? -0.8 : 0.8, `ligne ${e.ligne} : les paires vues à gauche, les inédites à droite`);
      assert.ok(Object.entries(e.params).every(([, v]) => !estRampe(v)), `ligne ${e.ligne} : un paramètre bouge pendant la ligne`);
    }
  }
  const reponse = classe.find((e) => e.interroge.role === 'réponse');
  assert.ok(reponse.params.temperature > 0 && reponse.params.noyau > 0 && reponse.params.halo > 0, 'la classe se lit à température tenue, avec un halo');

  // Les trois tours : la même ligne, à l'âge et à la longueur près ; le départ est joué juste avant, sans écart
  const seuls = lignes.filter((e) => e.interroge.role === 'seul').sort((a, b) => a.t - b.t);
  assert.equal(seuls.length, 3);
  const duTour = ({ organe, params: { repete, ...params }, interroge: { nom, depart, octave } }) => ({ organe, params, nom, depart, octave });
  for (const e of seuls) {
    assert.deepEqual(duTour(e), duTour(seuls[0]), `ligne ${e.ligne} : le tour n'est pas lu comme les autres`);
    assert.equal(e.params.temperature, 0, `ligne ${e.ligne} : un tour se lit à température nulle`);
  }
  assert.equal(seuls[2].params.repete, undefined, 'le troisième tour est entier');

  const c = compiler(source);
  const [eleve, noms] = c.reseaux;
  assert.deepEqual([eleve.tache, noms.tache], ['prolonge', 'transpose']);
  // L'écoute a des conséquences : le pouls de l'oiseau est celui de la classe et des tours
  const pouls = c.ecoutes.find((x) => x.nom === 'pouls');
  assert.ok(pouls && !pouls.repli && pouls.attaques >= 20);
  assert.ok(c.interrogations.every((x) => Math.abs(x.pas - 6 * pouls.valeur) < 1e-9), 'la mesure de la classe vaut six pouls');
  assert.ok(c.tours.every((x) => Math.abs(x.toutes - pouls.valeur) < 1e-9), 'un pas de tour vaut un pouls');
  for (const [k, x] of c.tours.entries()) {
    const depart = c.evenements.filter((e) => e.organe === 'corde' && !e.interrogation && e.t > x.t - 2.5 * x.toutes && e.t < x.t).map((e) => [e.notes[0].degre % 53, e.params.devie]);
    assert.deepEqual(depart, [[x.depart[0], 0], [x.depart[1], 0]], `tour ${k + 1} : les deux notes de départ ne sont pas données juste avant lui`);
  }

  // Il récite, il commence à comprendre, il a compris
  const [un, deux, trois] = c.tours;
  assert.ok(eleve.tParCoeur < un.t && un.epoque < deux.epoque && deux.epoque < eleve.comprend && eleve.tComprend < trois.t && trois.epoque >= eleve.comprend + 50,
    `par cœur à ${eleve.tParCoeur} s, comprend à ${eleve.tComprend} s (époque ${eleve.comprend}) ; tours aux époques ${c.tours.map((x) => x.epoque).join(', ')}`);
  assert.equal(un.justes, 0, 'premier tour : il déraille au premier pas');
  assert.ok(deux.justes >= 3 && deux.justes <= deux.pas / 2, `deuxième tour : ${deux.justes} pas justes sur ${deux.pas}`);
  assert.deepEqual([trois.pas, trois.justes, trois.ferme, trois.visites, trois.degres.at(-1)], [52, 52, true, 53, trois.depart[0]], 'troisième tour : cinquante-deux réponses justes, et la première note revient');

  // La section à ne pas raccourcir : de « par cœur » au premier tour, la gauche sait, la droite se trompe sans hésiter
  const reponses = c.interrogations.filter((x) => x.role === 'réponse');
  const plateau = reponses.filter((x) => x.reseau === eleve.nom && x.t >= eleve.tParCoeur && x.t < un.t);
  const [gauche, droite] = ['vues', 'inédites'].map((ensemble) => plateau.filter((x) => x.ensemble === ensemble));
  const bits = (liste) => liste.reduce((s, x) => s + x.entropie, 0) / liste.length;
  assert.ok(droite.length >= 14 && gauche.every((x) => x.juste) && droite.filter((x) => x.juste).length <= 1, 'sur le plateau : gauche juste, droite fausse');
  assert.ok(bits(gauche) < 0.3 && bits(droite) < 0.3, `sur le plateau, les deux oreilles sont nettes (${bits(gauche).toFixed(2)} et ${bits(droite).toFixed(2)} bit)`);
  const nuage = reponses.filter((x) => x.reseau === eleve.nom && x.epoque === 0);
  assert.ok(bits(nuage) > 3, 'à l’époque 0, les deux oreilles sont un nuage');

  // L'épilogue : su par cœur, pas compris ; à la dernière mesure, la gauche est juste et la droite fausse
  assert.ok(noms.parCoeur !== null && noms.comprend === null && noms.epoqueMax < 100);
  const fin = reponses.filter((x) => x.reseau === noms.nom);
  assert.ok(fin.length >= 16 && fin.every((x) => x.t > trois.t));
  assert.deepEqual(['vues', 'inédites'].map((ensemble) => fin.filter((x) => x.ensemble === ensemble).at(-1).juste), [true, false]);
});
