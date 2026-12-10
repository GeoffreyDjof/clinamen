import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { Ordonnanceur } from '../src/son/ordonnanceur.js';

// Joue une compilation d'un seul tic, la main du spectateur au plus fort et le hasard fixé : chaque événement que
// la main peut atteindre est dévié de −32 cents. Rend ce que le moteur a reçu, dans l'ordre.
function jouer(compilation, energie = 1.5) {
  const recus = [];
  const ctx = { currentTime: 0 };
  const moteur = { jouer: (evt) => recus.push(evt), couperTout() {} };
  const ordonnanceur = new Ordonnanceur(ctx, moteur, compilation);
  ordonnanceur.definirVivant(energie, 0.9, 0.5);
  const hasard = Math.random;
  Math.random = () => 0;
  try {
    ordonnanceur.demarrer();
    ctx.currentTime = 1000;
    ordonnanceur._tic();
  } finally {
    Math.random = hasard;
    ordonnanceur.arreter();
  }
  assert.equal(recus.length, compilation.evenements.length);
  return recus;
}
const parId = (liste) => new Map(liste.map((e) => [e.id, e]));
const intact = (recu, ecrit) => {
  assert.deepEqual(recu.notes, ecrit.notes, `${ecrit.organe} à ${ecrit.t} s`);
  assert.deepEqual(recu.params, ecrit.params);
  assert.deepEqual(recu.ecart, ecrit.ecart);
};
const devie = (recu, ecrit) => {
  assert.equal(recu.ecart.vivant, true, `${ecrit.organe} à ${ecrit.t} s : la main aurait dû l'atteindre`);
  recu.notes.forEach((n, i) => assert.ok(Math.abs(n.midi - (ecrit.notes[i].midi - 0.32)) < 1e-9));
};

test('concert : en langue 2, une ligne « dévie 0 » est hors de portée de la main du spectateur', () => {
  const c = compiler(`langue 2
graine 3
clinamen 0
possibles p = do4 ×9 | mi4 ×2 | sol4
à 0s corde la3
à 1s corde la3 dévie 0
à 2s orgue ré3 la3 dévie 0→0
à 3s verre tire p température 1 halo 1
à 4s cloche ré4 dévie 0→0.5
à 5s verre tire p température 1 halo 1 dévie 0`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const recus = parId(jouer(c));
  const de = (t, filtre = () => true) => c.evenements.filter((e) => e.t === t && filtre(e));
  // Chaque instant a d'abord son événement : sans lui, les boucles qui suivent passeraient à vide.
  for (const [t, organe] of [[0, 'corde'], [1, 'corde'], [2, 'orgue'], [4, 'cloche']]) assert.deepEqual(de(t).map((e) => e.organe), [organe], `l’événement de ${t} s`);
  assert.equal(de(3, (e) => e.tirage).length, 1, 'la note tirée à 3 s');
  // une ligne ordinaire reste à portée de main ; la même, écrite « dévie 0 », arrive intacte
  for (const e of de(0)) devie(recus.get(e.id), e);
  for (const e of de(1)) intact(recus.get(e.id), e);
  // une rampe de zéro à zéro est un zéro ; une rampe qui en sort ne l'est pas
  for (const e of de(2)) intact(recus.get(e.id), e);
  for (const e of de(4)) devie(recus.get(e.id), e);
  // les fantômes d'un halo sont compilés « dévie 0 » : la main ne les touche pas, mais elle atteint la note tirée
  const fantomes = de(3, (e) => e.halo);
  assert.ok(fantomes.length >= 1);
  for (const e of fantomes) intact(recus.get(e.id), e);
  for (const e of de(3, (e) => e.tirage)) devie(recus.get(e.id), e);
  // sur une ligne « dévie 0 », ni la note tirée ni ses fantômes
  for (const e of de(5)) intact(recus.get(e.id), e);
  assert.ok(de(5).length >= 2);
});

test('concert : la première langue garde sa main — « dévie 0 » n’y protège de rien, comme avant', () => {
  const c = compiler('graine 3\nclinamen 0\nà 0s corde la3\nà 1s corde la3 dévie 0');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const recus = parId(jouer(c));
  for (const e of c.evenements) devie(recus.get(e.id), e);
  // et sans énergie, la main ne touche à rien, dans aucune langue
  for (const source of ['graine 3\nclinamen 0\nà 0s corde la3', 'langue 2\ngraine 3\nclinamen 0\nà 0s corde la3']) {
    const calme = compiler(source);
    intact(jouer(calme, 0)[0], calme.evenements[0]);
  }
});
