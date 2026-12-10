import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { valeursAttendues } from '../tools/double-ecoute.mjs';

const v2 = (source) => {
  const c = compiler('langue 2\n' + source);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  return c;
};
const jouees = (c, organe) => c.evenements.filter((e) => e.organe === organe).map((e) => [e.t, e.notes[0].midi]);
// Ce qu'une partition donne à entendre et à lire, sans les numéros de ligne (deux écritures de la même pièce en diffèrent)
const sansLigne = (liste) => liste.map(({ ligne, ...reste }) => reste);
const parId = (c) => sansLigne([...c.evenements].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));

test('ordre du temps : une mémoire captée déclarée en en-tête écoute ce qui sonnera, puis se rappelle', () => {
  const c = v2(`clinamen 0
mémoire thème = ré4 fa4 la4 sol4
mémoire trace = écoute corde de 0s à 2s toutes 0.5s
à 0s corde motif ré4 fa4 _ la4 toutes 0.5s
à 0s verre motif do6 do6 do6 do6 toutes 0.5s
à 4s cloche rappelle trace toutes 0.5s
à 8s cloche rappelle trace rétrograde transpose 12 toutes 0.5s
à 12s orgue rappelle ~ ré4 fa4 netteté 40 toutes 0.5s`);
  assert.deepEqual(c.captures, [{ nom: 'trace', t: 2, notes: 3, pas: 4 }]);
  assert.deepEqual(jouees(c, 'cloche'), [[4, 62], [4.5, 65], [5.5, 69], [8, 81], [9, 77], [9.5, 74]]);
  // Le rappel par ressemblance voit les deux mémoires, l'écrite et la captée
  assert.deepEqual(c.rappels[0].poids.map((p) => p.memoire), ['thème', 'trace']);
  assert.deepEqual(c.avertissements, []);
});

test('ordre du temps : une ligne écrite plus bas mais plus tôt dans le temps est entendue par celles qui la suivent', () => {
  // Le rappel est écrit en premier ; ce qu'il rappelle sonne et se capte avant lui
  const c = v2(`clinamen 0
à 4s verre rappelle ~ do5 mi5 netteté 30 toutes 1s
à 0s corde motif do5 mi5 sol5 toutes 1s
mémoire écho = écoute de 0s à 3s toutes 1s`);
  assert.deepEqual(jouees(c, 'verre'), [[4, 72], [5, 76], [6, 79]]);
  assert.equal(c.rappels[0].dominant, 'écho');

  // Un tirage à cible de surprise se fait un modèle de tout ce qui a sonné avant lui, où que ce soit écrit
  const loi = 'possibles pas = do4 | ré4 | mi4 | fa4 | sol4 | la4';
  const tirage = 'à 12s verre tire pas toutes 0.5s répète 24 température 1 surprise 0';
  const passe = 'à 0s corde motif do4 do4 do4 do4 do4 do4 do4 do4 do4 do4 do4 do4 toutes 1s';
  let do4Avant = 0;
  let do4Apres = 0;
  for (let graine = 1; graine <= 20; graine++) {
    const tete = `graine ${graine}\nclinamen 0\n${loi}\n`;
    const dessus = v2(tete + passe + '\n' + tirage);
    const dessous = v2(tete + tirage + '\n' + passe);
    assert.deepEqual(sansLigne(dessous.tirages), sansLigne(dessus.tirages));
    do4Apres += dessous.tirages.filter((x) => x.valeur === 'do4').length;
    do4Avant += v2(tete + tirage).tirages.filter((x) => x.valeur === 'do4').length;
  }
  assert.ok(do4Apres > 2 * do4Avant, `do4 tiré ${do4Apres} fois après douze do4, ${do4Avant} fois sans passé`);
});

test('ordre du temps : deux écritures de la même pièce — lignes dans l’ordre du temps ou non — donnent la même pièce', () => {
  const tete = `graine 7
clinamen 0.4
tempérament 53 sur la3
possibles ciel = 0° ×4 | 17° ×3 | 31° ×2 | 43° | _
mémoire trace = écoute corde de 2s à 6s toutes 0.5s
`;
  const lignes = [
    'à 0.3s orgue 0° 31° durée 20s',
    'à 2s corde tire ciel toutes 0.5s répète 8 halo 0.4',
    'à 7.13s verre rappelle trace toutes 0.5s',
    'à 9.27s cloche tire ciel toutes 0.7s répète 6 surprise 1→3',
    'à 12.41s corde rappelle ~ 0° 17° netteté 3 oubli 20s toutes 0.5s',
    'de 13.6s à 25.6s spectre fondamentale 97Hz partiels 16 chiffre trace',
    'à 16.59s verre rappelle trace rétrograde toutes 0.5s résumé 0.5',
  ];
  const droit = v2(tete + lignes.join('\n'));
  const envers = v2(tete + [...lignes].reverse().join('\n'));
  const mele = v2(tete + [3, 6, 0, 5, 1, 4, 2].map((i) => lignes[i]).join('\n'));
  assert.ok(droit.captures[0].notes >= 4 && droit.messages.length === 1 && droit.rappels.length === 1);
  for (const autre of [envers, mele]) {
    assert.deepEqual(parId(autre), parId(droit));
    assert.deepEqual(autre.evenements.map((e) => e.t), droit.evenements.map((e) => e.t));
    assert.deepEqual(sansLigne(autre.tirages), sansLigne(droit.tirages));
    assert.deepEqual(sansLigne(autre.rappels), sansLigne(droit.rappels));
    assert.deepEqual(autre.captures, droit.captures);
    assert.deepEqual(sansLigne(autre.messages), sansLigne(droit.messages));
    assert.deepEqual(autre.surprises, droit.surprises);
    assert.deepEqual(autre.stats, droit.stats);
  }
});

test('ordre du temps : à instant égal, l’ordre du texte départage', () => {
  const corde = 'à 0s corde motif do5 mi5 sol5 toutes 1s';
  const capture = 'mémoire écho = écoute de 0s à 3s toutes 1s';
  const rappel = 'à 3s verre rappelle ~ do5 mi5 netteté 30 toutes 1s';
  // La capture se referme à 3 s, le rappel sonne à 3 s : celui des deux qui est écrit le premier passe le premier
  assert.deepEqual(jouees(v2(['clinamen 0', corde, capture, rappel].join('\n')), 'verre'), [[3, 72], [4, 76], [5, 79]]);
  const avant = v2(['clinamen 0', corde, rappel, capture].join('\n'));
  assert.deepEqual(jouees(avant, 'verre'), []);
  assert.match(avant.avertissements[0].message, /^ligne 4 : aucune mémoire/);

  // Dans la liste des événements, deux événements simultanés restent dans l'ordre où leurs lignes sont écrites
  const c = v2('clinamen 0\nà 1s cloche la4\nà 0s verre motif do5 ré5 mi5 toutes 1s\nà 1s orgue la2');
  assert.deepEqual(c.evenements.map((e) => [e.t, e.organe]), [[0, 'verre'], [1, 'cloche'], [1, 'verre'], [1, 'orgue'], [2, 'verre']]);

  // Une écoute sans organe, deux notes sur le même pas : celle de la ligne écrite la première est retenue
  const d = v2('clinamen 0\nà 1s verre do5\nà 0s corde motif mi4 sol4 toutes 1s\nmémoire tout = écoute de 0s à 2s toutes 1s\nà 4s cloche rappelle tout toutes 1s');
  assert.deepEqual(jouees(d, 'cloche'), [[4, 64], [5, 72]]);
});

test('ordre du temps : avant la fin de son écoute, une mémoire captée n’existe pas — la ligne se tait, le spectre reste nu, et c’est dit', () => {
  const c = v2(`clinamen 0
mémoire trace = écoute corde de 0s à 4s toutes 1s
à 0s corde motif ré4 fa4 la4 sol4 toutes 1s
à 2s cloche rappelle trace toutes 1s
de 3s à 9s spectre fondamentale 97Hz chiffre trace
à 5s verre rappelle trace toutes 1s
de 6s à 12s spectre fondamentale 131Hz chiffre trace`);
  assert.deepEqual(jouees(c, 'cloche'), []);
  assert.deepEqual(jouees(c, 'verre'), [[5, 62], [6, 65], [7, 69], [8, 67]]);
  const [tot, tard] = c.evenements.filter((e) => e.organe === 'spectre');
  assert.equal(tot.params.message, undefined);
  assert.deepEqual(valeursAttendues(tard.params.message.bits), [62, 65, 69, 67]);
  assert.deepEqual(c.messages.map((m) => [m.t, m.memoire]), [[6, 'trace']]);
  assert.deepEqual(c.avertissements.map((a) => [a.ligne, /pas encore captée/.test(a.message)]), [[5, true], [6, true]]);
  // Le même AST compilé deux fois ne cumule pas les avertissements
  assert.equal(compiler('langue 2\nmondes 2\nclinamen 0\nmémoire x = écoute de 0s à 4s\nà 0s corde ré4\nà 2s cloche rappelle x').avertissements.length, 1);
});
