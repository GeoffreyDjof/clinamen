// Options de compilation (langue 2) : la même partition, compilée à une adresse.
// compiler(source, { graine, choixImposes, variables, naissances }) — sans options, rien ne change.

import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';
import { ecrireNombre } from '../src/langue/variables.js';

const sansHz = (evenements) => JSON.stringify(evenements, (cle, valeur) => (cle === 'hz' ? undefined : valeur));
const messages = (c) => c.erreurs.map((e) => e.message);

const LOI = (graine = 9) => `langue 2
graine ${graine}
clinamen 0.2
choix héritier = bronze 3 | bois 1
mémoire vol = si3 ré4 mi4
possibles ciel = mi4 ×5 | si4 ×4 | sol4 ×4 | la4 ×3 | ré5 ×3 | fa4 ×2 | do5 | _ ×2
à 0s cloche rappelle vol si héritier bronze
à 0s corde rappelle vol si héritier bois
à 2s corde tire ciel toutes 0.25s répète 24 génération 6 échantillon 14 température 1
à 8s verre tire ciel toutes 0.5s répète 8
`;

test('sans options, la compilation ne change pas ; une graine égale à celle de l’en-tête non plus', () => {
  const nue = compiler(LOI());
  assert.equal(nue.ok, true);
  assert.equal(sansHz(compiler(LOI(), undefined).evenements), sansHz(nue.evenements));
  assert.equal(sansHz(compiler(LOI(), null).evenements), sansHz(nue.evenements));
  const meme = compiler(LOI(), { graine: 9 });
  assert.equal(sansHz(meme.evenements), sansHz(nue.evenements));
  assert.deepEqual(meme.choix, nue.choix);
  assert.equal(nue.meta.graineEcrite, undefined, 'sans options, « meta » ne gagne aucun champ');
});

test('graine : l’option remplace celle de l’en-tête, et l’en-tête reste lisible', () => {
  const ecrite = compiler(LOI(7));
  const donnee = compiler(LOI(9), { graine: 7 });
  assert.equal(donnee.ok, true);
  assert.equal(sansHz(donnee.evenements), sansHz(ecrite.evenements));
  assert.deepEqual(donnee.tirages, ecrite.tirages);
  assert.equal(donnee.meta.graine, 7);
  assert.equal(donnee.meta.graineEcrite, 9);
  assert.notEqual(sansHz(donnee.evenements), sansHz(compiler(LOI(9)).evenements));
  assert.deepEqual(messages(compiler(LOI(), { graine: 1.5 })), ['option « graine » : entier attendu']);
});

test('choixImposes : un choix déclaré n’est plus tiré, il est imposé', () => {
  for (const option of ['bronze', 'bois']) {
    const c = compiler(LOI(), { choixImposes: { héritier: option } });
    assert.equal(c.ok, true);
    assert.equal(c.choix.héritier, option);
    const organes = new Set(c.evenements.filter((e) => e.rappel === 'vol').map((e) => e.organe));
    assert.deepEqual([...organes], [option === 'bronze' ? 'cloche' : 'corde']);
  }
  // Tout le reste de la page est le même : imposer un choix ne déplace aucun tirage.
  const tirages = (c) => c.tirages.map((t) => t.valeur).join(' ');
  assert.equal(tirages(compiler(LOI(), { choixImposes: { héritier: 'bois' } })), tirages(compiler(LOI())));
  assert.deepEqual(messages(compiler(LOI(), { choixImposes: { parrain: 'bois' } })), ['option « choixImposes » : choix inconnu « parrain »']);
  assert.deepEqual(messages(compiler(LOI(), { choixImposes: { héritier: 'fer' } })), ['option « choixImposes » : option inconnue « fer » dans « héritier »']);
  assert.deepEqual(messages(compiler(LOI(), { choixImposes: ['bois'] })), ['option « choixImposes » : attendu un objet { nom: option }']);
});

test('choixImposes : une option qui n’est pas un texte est refusée, sans exception hors de compiler', () => {
  // Un Symbol ou un objet sans prototype ne se convertissent pas en texte : le message d'avant les interpolait.
  for (const [cas, option] of [['Symbol', Symbol('bois')], ['objet sans prototype', Object.create(null)], ['objet', {}], ['nombre', 5]]) {
    let c;
    assert.doesNotThrow(() => {
      c = compiler(LOI(), { choixImposes: { héritier: option } });
    }, cas);
    assert.equal(c.ok, false, cas);
    assert.deepEqual(messages(c), ['option « choixImposes » : texte attendu pour « héritier »'], cas);
  }
  assert.equal(compiler(LOI(), { choixImposes: { héritier: 'bois' } }).ok, true, 'témoin');
});

test('choixImposes sous « mondes 2 » : les deux mondes reçoivent le même choix', () => {
  const source = LOI().replace('graine 9', 'graine 9\nmondes 2');
  const c = compiler(source, { choixImposes: { héritier: 'bois' } });
  assert.equal(c.ok, true);
  assert.deepEqual(c.choix, { A: { héritier: 'bois' }, B: { héritier: 'bois' } });
});

test('variables : là où un nombre est attendu, le nom vaut sa valeur — même page que le texte écrit en chiffres', () => {
  const avec = (g, t, ton, depart, haleine) => `langue 2
graine 4
clinamen ${haleine}
mémoire vol = si3 ré4 mi4
possibles ciel = mi4 ×5 | si4 ×4 | sol4 ×4 | la4 ×3 | ré5 ×3 | fa4 ×2 | do5 | _ ×2
de 0s à 6s clinamen ${haleine}→0
à ${depart} corde tire ciel toutes 0.25s répète 24 génération ${g} échantillon 14 température 0.5→${t}
à 8s verre rappelle vol transpose ${ton} toutes 0.5s force 0.3→${t}
`;
  const ecrit = compiler(avec(5, 1.25, -5, 2, 0.3));
  const nomme = compiler(avec('âge', 'chaleur', 'ton', 'départ', 'haleine'), {
    variables: { âge: 5, chaleur: 1.25, ton: -5, départ: 2, haleine: 0.3 },
  });
  assert.equal(ecrit.ok, true);
  assert.deepEqual(messages(nomme), []);
  assert.equal(sansHz(nomme.evenements), sansHz(ecrit.evenements));
  assert.deepEqual(nomme.tirages, ecrit.tirages);
  assert.equal(nomme.meta.clinamen, 0.3);
});

test('variables : sans sa valeur, la ligne qui nomme une variable est une erreur à la ligne, jamais un paramètre ignoré', () => {
  const source = `langue 2
clinamen 0.1
possibles ciel = mi4 ×5 | si4 ×4
mémoire vol = si3 ré4
à 0s corde tire ciel génération âge
à 1s verre rappelle vol transpose ton
à départ corde mi4
`;
  const c = compiler(source);
  assert.equal(c.ok, false);
  assert.deepEqual(c.erreurs.map((e) => e.ligne), [5, 6, 7]);
  assert.deepEqual(c.avertissements, []);
  assert.match(c.erreurs[0].message, /ligne 5 : valeur numérique invalide « âge » pour « génération »/);
  assert.equal(compiler(source, { variables: { âge: 2, ton: 7, départ: 3 } }).ok, true);
});

test('variables : un nom qui heurte un mot de la langue, une note ou un nom déjà pris est une erreur dite', () => {
  const source = 'langue 2\nmémoire vol = si3 ré4\nà 0s corde rappelle vol\n';
  const refus = (variables) => messages(compiler(source, { variables }));
  assert.deepEqual(refus({ force: 1 }), ['option « variables » : « force » est un mot de la langue']);
  assert.deepEqual(refus({ Corde: 1 }), ['option « variables » : « Corde » est un mot de la langue']);
  assert.deepEqual(refus({ génération: 1 }), ['option « variables » : « génération » est un mot de la langue']);
  assert.deepEqual(refus({ transpose: 1 }), ['option « variables » : « transpose » est un mot de la langue']);
  assert.deepEqual(refus({ abîme: 1 }), ['option « variables » : « abîme » est un mot de la langue']);
  assert.deepEqual(refus({ si: 1 }), ['option « variables » : « si » est un mot de la langue']);
  assert.deepEqual(refus({ ré4: 1 }), ['option « variables » : « ré4 » est une note']);
  assert.deepEqual(refus({ la: 1 }), ['option « variables » : « la » est une note']);
  assert.deepEqual(refus({ '3x': 1 }), ['option « variables » : « 3x » n’est pas un identifiant (une lettre, puis lettres, chiffres, _ ou -)']);
  assert.deepEqual(refus({ âge: Infinity }), ['option « variables » : nombre fini attendu pour « âge »']);
  assert.deepEqual(refus({ âge: '3' }), ['option « variables » : nombre fini attendu pour « âge »']);
  assert.deepEqual(refus([1, 2]), ['option « variables » : attendu un objet { nom: nombre }']);
  // Un nom déjà pris par la partition : dit à la ligne qui le déclare.
  assert.equal(refus({ vol: 1 })[0], 'ligne 2 : nom déjà déclaré « vol »');
  assert.deepEqual(refus({ souffle: 1 }), ['option « variables » : « souffle » est un mot de la langue']);
  const pris = (declaration) => messages(compiler(`langue 2\n${declaration}\nà 0s corde mi4\n`, { variables: { âge: 1 } }));
  assert.deepEqual(pris('possibles âge = mi4 | si4'), ['ligne 2 : nom déjà déclaré « âge »']);
  assert.deepEqual(pris('choix âge = jeune 1 | vieux 1'), ['ligne 2 : « âge » est une variable de compilation : nom déjà pris']);
  assert.deepEqual(pris('choix saison = âge 1 | hiver 1'), ['ligne 2 : « âge » est une variable de compilation : nom déjà pris']);
  assert.deepEqual(pris('mémoire trace = écoute corde de 0s à 2s\nmémoire âge = écoute corde de 0s à 2s'), ['ligne 3 : nom déjà déclaré « âge »']);
});

test('variables : le poids d’une option de « choix » est un nombre, la variable y vaut sa valeur ; une option qui porte son nom reste refusée', () => {
  const source = (choix) => `langue 2\ngraine 7\n${choix}\nà 0s cloche do4 si vent nord\nà 0s corde mi4 si vent sud\n`;
  for (const [ecrit, chiffres] of [['nord poids | sud 1', 'nord 2 | sud 1'], ['nord 1 | sud poids', 'nord 1 | sud 2'], ['nord poids | sud poids', 'nord 2 | sud 2']]) {
    const c = compiler(source(`choix vent = ${ecrit}`), { variables: { poids: 2 } });
    assert.equal(c.ok, true, `${ecrit} : ${JSON.stringify(c.erreurs)}`);
    const t = compiler(source(`choix vent = ${chiffres}`), { variables: { poids: 2 } });
    assert.equal(t.ok, true, chiffres);
    assert.deepEqual(c.choix, t.choix, ecrit);
    assert.equal(sansHz(c.evenements), sansHz(t.evenements), ecrit);
  }
  // Un poids qui vaut zéro est refusé comme le zéro écrit en chiffres.
  assert.deepEqual(messages(compiler(source('choix vent = nord rien | sud 1'), { variables: { rien: 0 } })), messages(compiler(source('choix vent = nord 0 | sud 1'))));
  // Au rang d'un nom — celui du choix ou d'une option —, la variable reste un nom déjà pris.
  for (const choix of ['choix vent = poids 1 | sud 1', 'choix vent = nord 1 | poids 1', 'choix vent = nord | poids', 'choix poids = nord 1 | sud 1']) {
    assert.equal(messages(compiler(source(choix), { variables: { poids: 2 } }))[0], 'ligne 3 : « poids » est une variable de compilation : nom déjà pris', choix);
  }
});

test('variables : un mode, une voyelle, le nombre d’or sont des mots de la langue — refusés d’emblée, avec ce qu’ils sont', () => {
  // Avant : « mode invalide » ou « transition de voyelles inconnue » à la ligne qui les écrit (la faute semblait
  // celle de la partition), et « φ » changeait l'étirement sans un mot.
  const source = 'langue 2\ngraine 1\ntempérament 12 étiré φ\nmode ré dorien\nà 0s mode fa lydien\nà 0s corde 0° 7° durée 1s\nà 1s soupir voyelle ou→o durée 2s\n';
  assert.equal(compiler(source).ok, true);
  const refus = (variables) => messages(compiler(source, { variables }));
  for (const mode of ['dorien', 'lydien', 'éolien', 'eolien', 'Mineur', 'majeur', 'pentatonique', 'chromatique', 'ionien', 'phrygien', 'mixolydien', 'locrien']) {
    assert.deepEqual(refus({ [mode]: 2 }), [`option « variables » : « ${mode} » est un mot de la langue (un mode)`], mode);
  }
  for (const voyelle of ['o', 'ou', 'é', 'è', 'i', 'ɔ', 'u', 'eu', 'e', 'an', 'on', 'in']) {
    assert.deepEqual(refus({ [voyelle]: 2 }), [`option « variables » : « ${voyelle} » est un mot de la langue (une voyelle)`], voyelle);
  }
  assert.deepEqual(refus({ φ: 2 }), ['option « variables » : « φ » est un mot de la langue']);
  // « a » était déjà refusé (c'est aussi « à ») ; un nom voisin reste permis.
  assert.deepEqual(refus({ a: 2 }), ['option « variables » : « a » est un mot de la langue']);
  assert.deepEqual(refus({ dorienne: 2 }), []);
});

test('variables : « transpose » veut un entier ; un nombre s’écrit sans exposant et se relit au bit près', () => {
  const source = 'langue 2\nmémoire vol = si3 ré4\nà 0s corde rappelle vol transpose ton\n';
  assert.deepEqual(messages(compiler(source, { variables: { ton: 2.5 } })), [
    'ligne 3 : « transpose » attend un nombre entier de demi-tons : « ton » vaut 2.5',
  ]);
  for (const v of [1e-7, -3.25e-9, 1.5e21, 0.1 + 0.2, 123456789.125, -40, 7]) {
    const ecrit = ecrireNombre(v);
    assert.doesNotMatch(ecrit, /e/i);
    assert.equal(parseFloat(ecrit), v);
  }
  const fine = compiler('langue 2\nclinamen 0\nà 0s corde mi4 force poids\n', { variables: { poids: 1e-7 } });
  assert.equal(fine.evenements[0].params.force, 1e-7);
});

test('variables : le texte d’un chœur ou d’une pensée n’est pas touché', () => {
  const c = compiler('langue 2\nclinamen 0\nà 0s pensée « âge »\nà 1s corde mi4 force âge\n', { variables: { âge: 0.5 } });
  assert.equal(c.ok, true);
  assert.equal(c.evenements[0].texte, 'âge');
  assert.equal(c.evenements[1].params.force, 0.5);
});

// Le support d'une loi à chaque génération : les possibles encore vivants.
function supports(c) {
  const parGeneration = new Map();
  for (const e of c.evenements) {
    if (!e.tirage) continue;
    const t = c.tirages.find((x) => x.cle === e.id.replace(/\.\d+$/, '') || `${x.cle}.0` === e.id);
    if (!t) continue;
    parGeneration.set(t.generation ?? 0, e.tirage.loi.map((p) => (p > 0 ? 1 : 0)).join(''));
  }
  return JSON.stringify([...parGeneration].sort((a, b) => a[0] - b[0]));
}

test('naissances : la lignée d’une loi se tire de sa graine de naissance, ses gestes de la graine de la page', () => {
  const source = `langue 2
graine 1
clinamen 0.15
possibles ciel = mi4 ×5 | si4 ×4 | sol4 ×4 | la4 ×3 | ré5 ×3 | fa4 ×2 | do5 | _ ×2
à 0s corde tire ciel toutes 0.25s répète 60 génération 0→10 échantillon 14 température 1
`;
  const page = (graine, naissance) => compiler(source, { graine, ...(naissance !== undefined && { naissances: { ciel: naissance } }) });
  const a = page(101, 6);
  const b = page(202, 6);
  assert.equal(a.ok && b.ok, true);
  assert.notEqual(supports(a), '[]');
  assert.equal(supports(a), supports(b), 'même naissance, deux pages : la même lignée');
  assert.notDeepEqual(a.tirages.map((t) => t.choisi), b.tirages.map((t) => t.choisi), 'deux pages : d’autres gestes');
  assert.notEqual(supports(page(101, 7)), supports(a), 'autre naissance : autre lignée');
  // Sans graine de naissance, la lignée suit la graine de la compilation, comme avant.
  assert.equal(supports(page(101)), supports(compiler(source.replace('graine 1', 'graine 101'))));
  assert.notEqual(supports(page(101)), supports(page(202)));
  // La même page, deux fois : la même page.
  assert.equal(sansHz(page(101, 6).evenements), sansHz(a.evenements));
  assert.deepEqual(messages(compiler(source, { naissances: { terre: 3 } })), ['option « naissances » : possibles inconnus « terre »']);
  assert.deepEqual(messages(compiler(source, { naissances: { ciel: 0.5 } })), ['option « naissances » : graine entière attendue pour « ciel »']);
});

test('options : langue 2 seulement, sur le texte, et rien d’inconnu', () => {
  const premiere = 'titre « Avant »\ngraine 3\nà 0:01 cloche ré4\n';
  assert.equal(compiler(premiere).ok, true);
  const refus = compiler(premiere, { graine: 5 });
  assert.equal(refus.ok, false);
  assert.deepEqual(messages(refus), ['les options de compilation demandent « langue 2 » en première instruction']);
  assert.deepEqual(messages(compiler(LOI(), { grain: 5 })), ['option de compilation inconnue « grain »']);
  assert.deepEqual(messages(compiler(parser(LOI()), { graine: 5 })), ['les options de compilation demandent le texte de la partition']);
  assert.deepEqual(messages(compiler(LOI(), 'vite')), ['options de compilation : attendu un objet { graine, choixImposes, variables, naissances }']);
  // Une valeur fausse n'est pas une absence d'options : refusée comme « vite » ou « true », non compilée en silence.
  for (const faux of [false, 0, '', NaN]) {
    assert.deepEqual(messages(compiler(LOI(), faux)), ['options de compilation : attendu un objet { graine, choixImposes, variables, naissances }'], String(faux));
  }
  // Seules l'absence d'options et « null » valent « sans options ».
  assert.equal(sansHz(compiler(LOI(), null).evenements), sansHz(compiler(LOI()).evenements));
  assert.equal(compiler(LOI(), undefined).ok, true);
  // Une erreur de la partition reste dite à sa ligne.
  const fautive = compiler('langue 2\nà 0s corde rê4\n', { graine: 2 });
  assert.equal(fautive.ok, false);
  assert.equal(fautive.erreurs[0].ligne, 2);
});

// ---------------------------------------------------------------------- un seul espace de noms avec « soit »

// Une valeur écoutée (« soit nom = écoute … ») et une variable de compilation sont deux façons de donner un nombre
// à une ligne : leurs noms vivent dans le même espace que les mémoires, les choix, les possibles et les réseaux.
const ECOUTE = (nom) => `langue 2
tempo 60
clinamen 0
à 0s verre motif la4 la4 do5 la4 mi5 toutes 0.5s
soit ${nom} = écoute pouls verre de 0s à 4s
à 4s corde motif ré3 la3 ré4 toutes ${nom} force voile
`;

test('variables et « soit » : un seul espace de noms — un doublon est une erreur dite, à la ligne de l’écoute', () => {
  // Témoin : deux noms différents. L'écoute lie son demi-temps, la variable donne sa force, sur la même ligne.
  const temoin = compiler(ECOUTE('battue'), { variables: { voile: 0.4 } });
  assert.equal(temoin.ok, true, JSON.stringify(temoin.erreurs));
  assert.deepEqual(temoin.ecoutes.map((e) => [e.nom, e.valeur]), [['battue', 0.5]]);
  const cordes = temoin.evenements.filter((e) => e.organe === 'corde');
  assert.deepEqual(cordes.map((e) => [e.t, e.params.force]), [[4, 0.4], [4.5, 0.4], [5, 0.4]]);
  // Le même nom des deux côtés : refusé, et dit pour ce qu'il est (non « identifiant attendu »).
  const doublon = compiler(ECOUTE('battue'), { variables: { voile: 0.4, battue: 2 } });
  assert.equal(doublon.ok, false);
  assert.deepEqual(messages(doublon), ['ligne 5 : nom déjà déclaré « battue »']);
  assert.equal(doublon.erreurs[0].ligne, 5);
  // Composé ou décomposé (« é » tapé e + accent), c'est le même nom.
  const accent = compiler(ECOUTE('durée-du-geste'.normalize('NFD')).replace(' force voile', ''), { variables: { 'durée-du-geste': 2 } });
  assert.deepEqual(messages(accent), ['ligne 5 : nom déjà déclaré « durée-du-geste »']);
  // Une variable donnée mais que la partition n'emploie pas reste un nom pris.
  const muette = compiler(ECOUTE('battue').replace(' force voile', ''), { variables: { battue: 2 } });
  assert.deepEqual(messages(muette), ['ligne 5 : nom déjà déclaré « battue »']);
  // Sans options, « soit » ne change pas : la partition compile comme avant.
  assert.equal(compiler(ECOUTE('battue').replace(' force voile', '')).ok, true);
});

test('variables et réseaux : le nom d’un réseau n’est pas celui d’une variable', () => {
  const classe = 'langue 2\ntempérament 11 sur la3\nclinamen 0\nréseau élève = transpose neurones 8\n';
  assert.deepEqual(messages(compiler(classe, { variables: { élève: 3 } })), ['ligne 4 : nom déjà déclaré « élève »']);
  assert.equal(compiler(classe, { variables: { âge: 3 } }).ok, true);
});

test('variables : les mots de « soit », de « réseau » et d’« interroge » sont des mots de la langue', () => {
  const source = 'langue 2\nà 0s corde mi4\n';
  const mots = ['soit', 'réseau', 'reseau', 'interroge', 'prolonge', 'seul', 'pouls', 'neurones', 'vues', 'inédites', 'inedites',
    'question', 'réponse', 'reponse', 'vérité', 'verite', 'depuis', 'époques', 'epoques', 'octave'];
  for (const mot of mots) {
    assert.deepEqual(messages(compiler(source, { variables: { [mot]: 1 } })), [`option « variables » : « ${mot} » est un mot de la langue`], mot);
  }
  // La mesure d'une écoute se lit donc toujours : « pouls » ne peut pas être remplacé par un nombre.
  const mesure = compiler(ECOUTE('battue').replace(' force voile', ''), { variables: { pouls: 2 } });
  assert.deepEqual(messages(mesure), ['option « variables » : « pouls » est un mot de la langue']);
});

test('options et partition fautives ensemble : les refus des options d’abord, puis les erreurs dans l’ordre des lignes', () => {
  // Sous « mondes 2 », le refus d'un fondu conditionné retrie les erreurs par ligne : celles des options, sans ligne, restent en tête.
  const source = 'langue 2\nmondes 2\nchoix voie = a 1 | b 1\nà 0s corde rê4\nde 0s à 2s fondu 0→1 si voie a\nà 1s corde mi4\n';
  const c = compiler(source, { variables: { force: 1 } });
  assert.equal(c.ok, false);
  assert.deepEqual(c.erreurs.map((e) => e.ligne), [null, 4, 5]);
  assert.equal(c.erreurs[0].message, 'option « variables » : « force » est un mot de la langue');
});
