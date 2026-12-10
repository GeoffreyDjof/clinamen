// « Le recuit » (oeuvres/hors-livres) : une mémoire chauffée mêle trois souvenirs ; captée, puis refroidie, elle laisse
// un fragment qu'aucun souvenir écrit ne contient rappeler tout le mélange. Ces tests tiennent la forme que la graine
// fait tomber, telle que la compilation la donne.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';
import { ressemblance } from '../src/langue/souvenir.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(RACINE, 'oeuvres', 'hors-livres', '2-le-recuit.clinamen'), 'utf8');
const C = compiler(SOURCE);
const AST = parser(SOURCE);
const ECRITS = ['berceuse', 'appel', 'carillon'];
const MEMOIRES = new Map(AST.memoires);
// Les rappels par ressemblance, dans l'ordre du temps : les deux indices écrits, le fragment avant la capture, les
// deux chaleurs (la seconde est captée), le fragment après la capture.
const RAPPELS = [...C.rappels].sort((a, b) => a.t - b.t);
const LIGNES = new Map(AST.evenements.map((e) => [e.ligne, e]));
const PAS = 0.6;

// Ce qu'une ligne a joué, pas pour pas, en degrés (une note captée n'a pas de degré : on le relit sur sa hauteur).
function joue(r) {
  const motif = new Array(16).fill(null);
  for (const e of C.evenements) {
    if (e.ligne !== r.ligne || !e.notes?.length || e.ecart?.collision) continue;
    motif[Math.round((e.tNominal - r.t) / PAS)] = e.notes[0].degre ?? Math.round(((e.notes[0].midi - 69) * 53) / 12);
  }
  return motif;
}
const degres = (nom) => MEMOIRES.get(nom).map((n) => (n ? n.degre : null));
const sansSilences = (motif) => motif.filter((d) => d !== null);
const contient = (suite, f) => suite.some((_, i) => f.every((d, k) => suite[i + k] === d));

test('Le recuit : langue 2, tempérament 53, de 3 à 4 minutes, compile sans erreur ni avertissement', () => {
  assert.equal(C.ok, true, JSON.stringify(C.erreurs));
  assert.deepEqual(C.avertissements, []);
  assert.equal(C.meta.langue, 2);
  assert.equal(C.meta.temperament.n, 53);
  assert.equal(C.meta.auteur, 'Fable');
  assert.ok(C.duree >= 180 && C.duree <= 240, `${C.duree} s`);
  assert.ok(C.evenements.every((e) => e.t >= 0 && e.t <= C.duree), 'un événement sonne hors de la durée');
  assert.equal(new Set(C.evenements.map((e) => e.id)).size, C.evenements.length, 'identifiants en double');
  assert.equal(RAPPELS.length, 6);
  for (const r of RAPPELS) assert.equal(LIGNES.get(r.ligne).params.toutes, PAS);
});

test('Le recuit : trois souvenirs distincts, chacun dans son registre, et rappelés nets par leurs indices', () => {
  // Trois registres qui ne se recouvrent pas : chaque note d'un mélange dit de quel souvenir elle vient.
  const bornes = ECRITS.map((m) => [Math.min(...sansSilences(degres(m))), Math.max(...sansSilences(degres(m)))]);
  assert.ok(bornes[0][1] < bornes[1][0] && bornes[1][1] < bornes[2][0], JSON.stringify(bornes));
  assert.deepEqual(RAPPELS.slice(0, 2).map((r) => [r.nettete, r.dominant, r.fidelite]), [[40, 'berceuse', 1], [40, 'carillon', 1]]);
  assert.deepEqual(joue(RAPPELS[0]), degres('berceuse'));
  assert.deepEqual(joue(RAPPELS[1]), degres('carillon'));
});

test('Le recuit : le fragment n’est dans aucun souvenir écrit ; avant la capture, il ne rappelle que l’appel', () => {
  const fragment = LIGNES.get(RAPPELS[2].ligne).rappelAssocie.indice;
  const F = fragment.map((n) => n.degre);
  assert.equal(F.length, 3);
  for (const k of [3, 4, 5]) assert.deepEqual(LIGNES.get(RAPPELS[k].ligne).rappelAssocie.indice.map((n) => n.degre), F, 'le même indice');
  for (const m of ECRITS) {
    assert.equal(contient(sansSilences(degres(m)), F), false, `${m} contient le fragment`);
    assert.ok(ressemblance(fragment, MEMOIRES.get(m)) < 0.7, m);
  }
  const avant = RAPPELS[2];
  assert.ok(avant.t < C.captures[0].t);
  assert.deepEqual([avant.nettete, avant.dominant, avant.fidelite], [40, 'appel', 1]);
  assert.deepEqual(joue(avant), degres('appel'));
});

test('Le recuit : chauffée, la mémoire mêle les trois souvenirs ; le mélange capté contient le fragment', () => {
  const [chaleur1, chaleur2] = [RAPPELS[3], RAPPELS[4]];
  const F = LIGNES.get(RAPPELS[2].ligne).rappelAssocie.indice.map((n) => n.degre);
  // Première chaleur : l'appel domine encore, d'autres notes s'y glissent ; le fragment n'y est pas.
  assert.equal(chaleur1.dominant, 'appel');
  assert.ok(chaleur1.nettete < 40 && chaleur1.fidelite < 1);
  assert.equal(contient(sansSilences(joue(chaleur1)), F), false);
  // Seconde chaleur, plus faible netteté : chacun des trois souvenirs donne trois notes au moins, au même pas.
  assert.ok(chaleur2.nettete < chaleur1.nettete);
  const melange = joue(chaleur2);
  for (const m of ECRITS) assert.ok(melange.filter((d, j) => d !== null && d === degres(m)[j]).length >= 3, m);
  assert.ok(melange.every((d, j) => d === null || ECRITS.some((m) => degres(m)[j] === d)), 'chaque note vient d’un souvenir, au même pas');
  // Capté tel qu'il a sonné
  assert.deepEqual(C.captures.map((x) => [x.nom, x.t, x.notes, x.pas]), [['recuit', chaleur2.t + 9.5, sansSilences(melange).length, 16]]);
  assert.ok(contient(sansSilences(melange), F), 'le mélange contient le fragment');
});

test('Le recuit : refroidie, la mémoire rend au fragment tout le mélange qui l’a produit', () => {
  const apres = RAPPELS[5];
  assert.ok(apres.t > C.captures[0].t);
  assert.deepEqual([apres.nettete, apres.dominant, apres.fidelite], [40, 'recuit', 1]);
  // Note pour note, le mélange de la chaleur ; aucun souvenir écrit ne s'y retrouve au-delà de sa part.
  const melange = joue(RAPPELS[4]);
  assert.deepEqual(joue(apres), melange);
  for (const m of ECRITS) assert.ok(melange.filter((d, j) => d !== null && d === degres(m)[j]).length < sansSilences(melange).length / 2, m);
});

test('Le recuit : au répertoire après « Ce qu’un réseau attend », et le manifeste dit que la pièce existe', () => {
  const pieces = fs.readdirSync(path.join(RACINE, 'oeuvres', 'hors-livres')).filter((f) => f.endsWith('.clinamen')).sort();
  // Rangées par le nombre qui ouvre leur nom (tools/build.mjs) : la seconde, juste après la première.
  assert.deepEqual(pieces.slice(0, 2), ['1-ce-qu-un-reseau-attend.clinamen', '2-le-recuit.clinamen']);
  const manifeste = fs.readFileSync(path.join(RACINE, 'MANIFESTE.md'), 'utf8');
  const connexions = manifeste.slice(manifeste.indexOf('## Les connexions qui viennent'), manifeste.indexOf('## Ce que l’œuvre ne prétend pas'));
  const ligne = connexions.split('\n').find((l) => l.startsWith('- **Le recuit de la mémoire.**'));
  assert.ok(ligne.includes('**Le recuit**') && ligne.includes('oeuvres/hors-livres/2-le-recuit.clinamen'), ligne);
});
