// « Un rien » : la main pèse une loi, et la page n'en garde qu'un texte. Ce texte est celui d'une partition en
// langue 2 : il compile tel quel, il refroidit en quarante secondes jusqu'au possible le plus lourd, et son nom lui
// donne sa graine.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { creerPRNG, hashChaine } from '../src/hasard.js';
import { gammeMode, parserNote, parserTonique } from '../src/solfege.js';
import { HAUTEURS, creerEtat, toucher, toucherVide, chauffer, refroidir, taper, colonneDeLettre, colonneLaPlusLourde, temperatureDe, ecrireLoi, viser } from '../src/un-rien/loi.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifeste = fs.readFileSync(path.join(RACINE, 'MANIFESTE.md'), 'utf8');
const livreI = fs.readFileSync(path.join(RACINE, 'oeuvres', 'livres', '1-les-atomes-et-le-vide.clinamen'), 'utf8');
const ligne = (texte, debut) => texte.split('\n').find((l) => l.startsWith(debut));
const colonne = (nom) => HAUTEURS.indexOf(nom);

test('Un rien : les colonnes sont le mode de la pluie de fond du Livre I, du grave à l’aigu', () => {
  const [, tonique, mode] = livreI.match(/^mode (\S+) (\S+)$/m);
  const [, hauteur, etendue] = livreI.match(/^de 0:00 à 0:24 pluie .* hauteur (\S+) étendue (\S+) /m);
  const centre = parserNote(hauteur).midi;
  const demi = Number(etendue) * 6; // l'étendue de la pluie, comme la compte src/son/fonderie.js
  const attendues = gammeMode(parserTonique(tonique), mode, centre - demi, centre + demi);
  assert.deepEqual(HAUTEURS.map((h) => parserNote(h).midi), attendues);
  assert.equal(HAUTEURS.length, 15, 'de la3 à la5');
});

test('Un rien : la page s’ouvre sur la cloche du manifeste — trois possibles, aux mêmes poids', () => {
  const cloche = manifeste.match(/```clinamen\n([\s\S]*?)```/)[1];
  const [, possibles] = cloche.match(/^possibles sort = (.*)$/m);
  const etat = creerEtat();
  assert.equal(ligne(ecrireLoi(etat), 'possibles'), `possibles pluie = ${possibles}`);
  assert.equal(etat.poids.filter((p) => p > 0).length, 2, 'deux colonnes pèsent, les autres attendent');
  assert.equal(etat.silence, 1);
});

test('Un rien : toucher une colonne alourdit ce possible ; toucher le vide alourdit le silence', () => {
  const etat = creerEtat();
  toucher(etat, colonne('la4'));
  toucher(etat, colonne('mi4'));
  assert.equal(ligne(ecrireLoi(etat), 'possibles'), 'possibles pluie = la4 ×2 | ré5 ×2 | mi4 | _');
  toucherVide(etat);
  toucherVide(etat);
  assert.equal(ligne(ecrireLoi(etat), 'possibles'), 'possibles pluie = la4 ×2 | ré5 ×2 | mi4 | _ ×3');
  // Une colonne hors de la pluie ne pèse rien
  toucher(etat, -1);
  toucher(etat, HAUTEURS.length);
  assert.equal(etat.poids.length, HAUTEURS.length);
  assert.equal(ligne(ecrireLoi(etat), 'possibles'), 'possibles pluie = la4 ×2 | ré5 ×2 | mi4 | _ ×3');
});

test('Un rien : la loi tient en cinq lignes, et sa dernière écrit quarante secondes de refroidissement', () => {
  const lignes = ecrireLoi(creerEtat()).split('\n');
  assert.equal(lignes.length, 5);
  assert.equal(lignes[0], 'langue 2');
  assert.equal(lignes[4], 'à 0s verre tire pluie toutes 0.4s répète 100 température 1→0 halo 0.4');
});

test('Un rien : sans mot tapé, la loi s’appelle « un rien », et sa graine est le hachage de ce nom', () => {
  const texte = ecrireLoi(creerEtat());
  assert.equal(ligne(texte, 'titre'), 'titre « un rien »');
  assert.equal(ligne(texte, 'graine'), `graine ${hashChaine('un rien')}`);
});

test('Un rien : le mot tapé devient le titre, son hachage la graine ; chaque lettre dévie sa colonne, une lettre répétée pèse double', () => {
  const etat = creerEtat();
  const avant = [...etat.poids];
  const deviees = [...'lucrèce'].map((lettre) => taper(etat, lettre));
  const texte = ecrireLoi(etat);
  assert.equal(ligne(texte, 'titre'), 'titre « lucrèce »');
  assert.equal(ligne(texte, 'graine'), 'graine 2720761993', 'la graine que donne la conception pour « lucrèce »');
  assert.equal(hashChaine('lucrèce'), 2720761993);
  // Vingt-six lettres sur quinze colonnes : la lettre fait le tour. « è » dévie la colonne de « e ».
  assert.deepEqual(deviees, [11, 20, 2, 17, 4, 2, 4].map((rang) => rang % HAUTEURS.length), 'l, u, c, r, e, c, e');
  assert.equal(colonneDeLettre('è'), colonneDeLettre('e'));
  assert.equal(colonneDeLettre('Z'), 25 % HAUTEURS.length);
  const gagne = etat.poids.map((p, i) => p - avant[i]);
  const frappes = (lettre) => [...'lucrece'].filter((l) => colonneDeLettre(l) === colonneDeLettre(lettre)).length;
  assert.ok(frappes('c') >= 2 && frappes('e') >= 2);
  assert.equal(gagne[colonneDeLettre('c')], frappes('c'), 'c deux fois (et toute lettre qui tombe sur la même colonne)');
  assert.equal(gagne[colonneDeLettre('e')], frappes('e'), 'è et e');
  assert.equal(gagne.reduce((a, b) => a + b, 0), 7, 'sept lettres, sept écarts');
});

test('Un rien : ce qui n’est pas une lettre ne dévie rien ; une espace clôt le mot, la lettre suivante en ouvre un autre', () => {
  const etat = creerEtat();
  const poids = [...etat.poids];
  for (const touche of ['1', '?', 'Enter', 'Shift', 'é2', '']) assert.equal(taper(etat, touche), -1, touche);
  assert.deepEqual(etat.poids, poids);
  assert.equal(etat.mot, '');
  taper(etat, 'o');
  taper(etat, 'r');
  assert.equal(taper(etat, ' '), -1);
  assert.equal(etat.mot, 'or', 'le mot reste le titre tant qu’un autre ne commence pas');
  taper(etat, 'N');
  taper(etat, 'u');
  assert.equal(etat.mot, 'nu');
  assert.equal(ligne(ecrireLoi(etat), 'titre'), 'titre « nu »');
});

test('Un rien : agiter chauffe, le repos refroidit ; la chaleur est la température d’où part la suite', () => {
  const etat = creerEtat();
  assert.equal(temperatureDe(etat), 1, 'au repos, la loi telle qu’elle est écrite');
  chauffer(etat, 0.35);
  assert.equal(temperatureDe(etat), 2.4);
  assert.match(ecrireLoi(etat), /température 2\.4→0 halo/);
  chauffer(etat, 5);
  assert.equal(etat.chaleur, 1, 'la chaleur est bornée');
  assert.equal(temperatureDe(etat), 5);
  refroidir(etat, 3);
  assert.ok(etat.chaleur < 1 && etat.chaleur > 0);
  refroidir(etat, 120);
  assert.equal(temperatureDe(etat), 1);
  chauffer(etat, -3);
  assert.equal(etat.chaleur >= 0, true);
});

test('Un rien : la loi de tout état que la main peut atteindre compile telle quelle, dure quarante secondes et gèle sur le possible le plus lourd', () => {
  const rng = creerPRNG(2026);
  for (let essai = 0; essai < 60; essai++) {
    const etat = creerEtat();
    const gestes = rng.entier(0, 40);
    for (let g = 0; g < gestes; g++) {
      const quoi = rng.next();
      if (quoi < 0.5) toucher(etat, rng.entier(0, HAUTEURS.length - 1));
      else if (quoi < 0.65) toucherVide(etat);
      else if (quoi < 0.8) chauffer(etat, rng.next());
      else if (quoi < 0.85) refroidir(etat, rng.entre(0, 10));
      else taper(etat, rng.choix([...'abcdefghijklmnopqrstuvwxyzéèàçùœ ']));
    }
    const texte = ecrireLoi(etat);
    const c = compiler(texte);
    assert.equal(c.ok, true, `${texte}\n${JSON.stringify(c.erreurs)}`);
    assert.deepEqual(c.avertissements, [], texte);
    assert.equal(c.meta.langue, 2);
    assert.equal(c.meta.titre, etat.mot || 'un rien');
    assert.equal(c.meta.graine, hashChaine(etat.mot || 'un rien'));
    assert.equal(c.tirages.length, 100, texte);
    assert.ok(Math.abs(c.tirages.at(-1).t - 39.6) < 1e-6, 'le dernier tirage tombe à 39,6 s');
    assert.equal(c.tirages[0].temperature, temperatureDe(etat));
    assert.equal(c.tirages.at(-1).temperature, 0, 'la suite finit à température zéro');
    // Le plus lourd : la colonne la plus épaisse à l'écran (la plus grave à poids égal), ou le silence s'il pèse plus.
    const lourde = colonneLaPlusLourde(etat);
    const attendu = etat.silence > etat.poids[lourde] ? '_' : HAUTEURS[lourde];
    assert.equal(c.tirages.at(-1).valeur, attendu, texte);
    assert.ok(c.evenements.every((e) => e.organe === 'verre'), 'la suite sonne au verre, comme la main');
  }
});

test('Un rien : viser — le doigt sur une colonne la touche, le doigt entre deux colonnes touche le vide', () => {
  for (const largeur of [390, 1440]) {
    const pas = largeur / HAUTEURS.length;
    for (let i = 0; i < HAUTEURS.length; i++) {
      assert.equal(viser((i + 0.5) * pas, largeur), i, `le milieu de la colonne ${i}`);
      assert.equal(viser((i + 0.5) * pas + 0.25 * pas, largeur), i, 'un doigt un peu à côté la touche encore');
      assert.equal(viser((i + 1) * pas, largeur), -1, `le vide après la colonne ${i}`);
    }
    assert.equal(viser(0, largeur), -1, 'le bord est du vide');
    assert.equal(viser(-5, largeur), -1);
    assert.equal(viser(largeur + 5, largeur), -1);
    // La part du vide : assez large pour un doigt, même sur un téléphone
    const vide = [...Array(Math.floor(pas))].filter((_, k) => viser(pas + k - Math.floor(pas / 2), largeur) === -1).length;
    assert.ok(vide >= 8, `le vide fait ${vide} px sur ${largeur}`);
  }
});

test('Un rien : dix minutes de jeu — une colonne touchée des milliers de fois écrit encore une loi qui compile et gèle sur elle', () => {
  for (const [touchers, silences] of [[5000, 0], [200000, 0], [3, 80000], [40000, 40000]]) {
    const etat = creerEtat();
    etat.poids[4] += touchers;
    etat.silence += silences;
    chauffer(etat, 1);
    const texte = ecrireLoi(etat);
    const c = compiler(texte);
    assert.equal(c.ok, true, `${texte}\n${JSON.stringify(c.erreurs)}`);
    assert.deepEqual(c.avertissements, []);
    assert.equal(c.tirages.length, 100);
    for (const t of c.tirages) assert.ok(Number.isFinite(t.entropie) && t.entropie >= 0, `entropie ${t.entropie} à ${t.t} s`);
    for (const e of c.evenements.filter((evt) => evt.tirage)) {
      assert.ok(e.tirage.loi.every((p) => Number.isFinite(p) && p >= 0 && p <= 1), `loi à ${e.t} s : ${e.tirage.loi}`);
      assert.ok(Math.abs(e.tirage.loi.reduce((a, b) => a + b, 0) - 1) < 1e-9, `la loi fait un à ${e.t} s`);
    }
    const lourde = colonneLaPlusLourde(etat);
    assert.equal(c.tirages.at(-1).valeur, etat.silence > etat.poids[lourde] ? '_' : HAUTEURS[lourde], texte);
  }
});
