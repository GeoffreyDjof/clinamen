// « Décharges » (oeuvres/hors-livres) : cinq neurones qui s'inhibent, et un temps que personne n'écrit. Ces tests tiennent
// la forme que la loi donne et que la graine choisit, telle que la compilation la rend (journal « decharges »).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(RACINE, 'oeuvres', 'hors-livres', '3-decharges.clinamen'), 'utf8');
const C = compiler(SOURCE);
const D = C.decharges;
const entre = (a, b) => D.filter((x) => x.t >= a && x.t < b);
const intervalles = (liste) => liste.slice(1).map((x, k) => x.t - liste[k].t);
const variation = (liste) => {
  const ints = intervalles(liste);
  const m = ints.reduce((s, v) => s + v, 0) / ints.length;
  return Math.sqrt(ints.reduce((s, v) => s + (v - m) * (v - m), 0) / ints.length) / m;
};
const alternance = (liste) => liste.slice(1).filter((x, k) => x.neurone !== liste[k].neurone).length / (liste.length - 1);
const suites = (liste) => {
  const s = [];
  for (const x of liste) {
    if (s.length && s[s.length - 1][0] === x.neurone) s[s.length - 1][1]++;
    else s.push([x.neurone, 1]);
  }
  return s;
};
// Les degrés des cinq neurones, dans l'ordre où la déclaration les écrit.
const DEGRES = parser(SOURCE).evenements.find((e) => e.decharge).decharge.notes.map((n) => n.degre);
const PAR_HAUTEUR = [...DEGRES.keys()].sort((a, b) => DEGRES[a] - DEGRES[b]);

test('Décharges : langue 2, tempérament 53, de 3 à 4 minutes, une seule grappe, compile sans erreur ni avertissement', () => {
  assert.equal(C.ok, true, JSON.stringify(C.erreurs));
  assert.deepEqual(C.avertissements, []);
  assert.equal(C.meta.langue, 2);
  assert.equal(C.meta.temperament.n, 53);
  assert.equal(C.meta.auteur, 'Fable');
  assert.ok(C.duree >= 180 && C.duree <= 240, `${C.duree} s`);
  assert.ok(C.evenements.every((e) => e.t >= 0 && e.t <= C.duree), 'un événement sonne hors de la durée');
  assert.equal(new Set(C.evenements.map((e) => e.id)).size, C.evenements.length, 'identifiants en double');
  assert.deepEqual([...new Set(D.map((x) => x.nom))], ['grappe']);
  assert.equal(DEGRES.length, 5);
  // Rien n'y est écrit sur une grille : aucune ligne ne porte « toutes » ni « répète », et aucun tempo n'est écrit.
  assert.ok(!/(^|\s)(toutes|répète|tempo)(\s|$)/m.test(SOURCE.split('\n').filter((l) => !l.startsWith('#')).join('\n')));
});

test('Décharges, I. Naître : sous le seuil, seul le bruit fait décharger — rarement, sans pouls, chacun à son tour de hasard', () => {
  const naitre = entre(4, 58);
  assert.ok(naitre.length >= 15 && naitre.length <= 60, `${naitre.length}`);
  assert.ok(naitre.every((x) => x.courant < 1 && x.temperature > 0));
  assert.ok(variation(naitre) >= 0.25);
  const parts = [0, 1, 2, 3, 4].map((i) => naitre.filter((x) => x.neurone === i).length);
  assert.ok(parts.every((p) => p > 0) && Math.max(...parts) <= 0.4 * naitre.length, JSON.stringify(parts));
});

test('Décharges, II. S’accorder : un pouls qu’aucune ligne n’écrit, et la gamme montée, que la déclaration écrit dans le désordre', () => {
  const accord = entre(90, 120);
  assert.ok(accord.every((x) => x.temperature === 0 && x.courant > 1));
  assert.ok(variation(accord) < 0.01);
  const ordre = accord.slice(0, 5).map((x) => x.neurone);
  assert.ok(accord.every((x, k) => x.neurone === ordre[k % 5]), 'pas d’ostinato');
  // L'ostinato monte la gamme : chacun passe après la note la plus proche sous la sienne.
  const k = ordre.indexOf(PAR_HAUTEUR[0]);
  assert.deepEqual([...ordre.slice(k), ...ordre.slice(0, k)], PAR_HAUTEUR);
  // La déclaration, elle, ne les écrit pas dans cet ordre.
  assert.notDeepEqual([0, 1, 2, 3, 4], PAR_HAUTEUR);
  // Le pouls n'est la période d'aucun neurone seul (fuite·ln(I/(I−1)) + réfraction), ni sa cinquième partie, ni un nombre
  // qu'une ligne écrit.
  const pouls = intervalles(accord)[0];
  const seul = 0.4 * Math.log(1.45 / 0.45) + 0.08;
  assert.ok(Math.abs(pouls - seul) > 0.1 * seul && Math.abs(pouls - seul / 5) > 0.1 * seul, `${pouls}`);
  const lignes = SOURCE.split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
  assert.ok(!lignes.includes(pouls.toFixed(2)), `${pouls.toFixed(2)} est écrit`);
  // Ce que la partition en dit en commentaire, la compilation le donne.
  assert.ok(SOURCE.includes(`(${pouls.toFixed(3).replace('.', ',')} s, la période d’aucun neurone seul)`));
});

test('Décharges, III. Se briser : le gagnant prend tout — la note la plus grave —, puis la chaleur donne à chacun son instant', () => {
  const gagne = suites(entre(120, 150));
  const longue = gagne.find(([, n]) => n >= 8);
  assert.ok(longue, JSON.stringify(gagne));
  assert.equal(longue[0], PAR_HAUTEUR[0]);
  assert.ok(entre(120, 150).filter((x) => x.neurone === longue[0]).every((x) => x.inhibition > 0.6 || x.t < 140));
  const brise = entre(150, 175);
  assert.ok(new Set(suites(brise).filter(([, n]) => n >= 3).map(([i]) => i)).size >= 3);
  assert.ok(alternance(brise) < 0.7);
  assert.ok(brise.some((x) => x.temperature > 3));
});

test('Décharges, IV. S’éteindre : le courant retombe, et la dernière décharge vient avant la fin', () => {
  const derniere = D[D.length - 1].t;
  assert.ok(derniere >= 188 && derniere <= 205, `${derniere}`);
  assert.ok(entre(derniere - 10, derniere + 1).length <= 12);
});

test('Décharges : au répertoire, troisième hors des Livres', () => {
  const pieces = fs.readdirSync(path.join(RACINE, 'oeuvres', 'hors-livres')).filter((f) => f.endsWith('.clinamen')).sort();
  assert.deepEqual(pieces.slice(0, 3), ['1-ce-qu-un-reseau-attend.clinamen', '2-le-recuit.clinamen', '3-decharges.clinamen']);
});
