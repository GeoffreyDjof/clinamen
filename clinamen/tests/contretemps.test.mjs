import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Fleuve,
  Main,
  Oreille,
  origine,
  naissance,
  silence,
  contact,
} from '../atelier/contretemps/rives.mjs';
import { retour, centrer, comparer, conclusion } from '../atelier/contretemps/calcul.mjs';
import { bruit, demander, impulsion, ECOUTE, matrice } from '../atelier/contretemps/sondes.mjs';
import { SAMPLES } from '../atelier/place-vide/table.mjs';

const near = (x, y) => assert(Math.abs(x - y) < 1e-10, `${x} ≠ ${y}`);
const tab = (f) =>
  Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => f(i, j)));
test('la prime aux silences partagés ne survit pas à la correction', () => {
  const p = tab(() => 1 / 6),
    q = tab(() => 0.2 / 6),
    m = [
      [p, p],
      [q, q],
    ];
  near(comparer(m, true).D, 0.8 ** 2 / 12);
  near(comparer(m).D, 0);
  const s = tab(() => 0),
    d = tab((i, j) => +(i === j));
  assert.deepEqual(centrer(s), s);
  near(retour(centrer(p), centrer(d)), 0);
  near(retour(centrer(d), centrer(d)), 5 / 6);
  const biais = tab((i, j) => ((i + 1) * (j + 1)) / 126);
  near(retour(centrer(biais), centrer(d)), 0);
});
test('deux seuils, douze familles, ni arrondi ni sélection', () => {
  const families = Array.from({ length: 12 }, (_, i) => ({
    direct: { D: i < 10 ? 0.05 : 0 },
    bande: { D: i < 10 ? 0.03 : 0 },
  }));
  assert.deepEqual(
    conclusion(families).map((d) => d.franchi),
    [true, false],
  );
  assert.deepEqual(
    conclusion(families.slice(0, 10)).map((d) => d.franchi),
    [false, false],
  );
  families[9].direct.D = 1e-12;
  assert.equal(conclusion(families)[0].franchi, false);
});
test('même rive au départ, pas de partage des poids ni des tirages entre jumelles', () => {
  const a = naissance(800, 0),
    b = naissance(800, 1);
  assert.deepEqual(a[0].empreinte(), b[0].empreinte());
  assert.notEqual(a[0].bruit.next(), b[0].bruit.next());
  assert.notDeepEqual(a[0].empreinte(), a[1].empreinte());
  const copie = a[1].empreinte();
  copie[0].fill(42);
  assert.deepEqual(a[1].empreinte(), b[1].empreinte());
});
test('une frappe n’est perçue que sur la rive opposée, un bloc plus tard, par le seul PCM', () => {
  const fleuve = new Fleuve(naissance(501, 0), 1);
  // Isoler la transduction des gestes spontanés.
  fleuve.mains = [0, 1].map(() => ({ entendre: () => null }));
  const un = fleuve.jouer({ toucher: [2] });
  assert.deepEqual(un.entrees, [silence, silence]);
  assert(un.pcm[0].some((v) => v !== 0));
  assert(!un.pcm[1].some((v) => v !== 0));
  const deux = fleuve.jouer();
  assert.deepEqual(deux.entrees, [silence, new Oreille().lire(un.pcm[0])]);
  assert.notDeepEqual(deux.entrees[1], silence);
  assert.deepEqual(fleuve.jouer({ isoler: true }).entrees, [silence, silence]);
  assert.equal(contact(0, 2, 0.8).kind, 'grain');
});
test('jumelles à tirages identiques sur bande ; le gel préserve les synapses, pas l’écoute', () => {
  const f = new Fleuve(naissance(502, 0), 2),
    b = naissance(502, 0),
    gele = new Main(origine(502, 0), 5, false);
  const w = gele.empreinte();
  for (let t = 0; t < 100; t++) {
    const { gestes, entrees } = f.jouer({ toucher: t === 0 ? [0, 1] : [] });
    assert.deepEqual(
      b.map((m, i) => m.entendre(entrees[i])),
      gestes,
    );
    gele.entendre(entrees[0]);
  }
  assert.deepEqual(gele.empreinte(), w);
  assert.deepEqual(f.mains[0].empreinte(), b[0].empreinte());
  assert.notDeepEqual(w, b[0].empreinte());
});
test('à prise et bruit fixes, les mêmes échantillons donnent la même réponse ; un même appel ne divulgue pas son index', () => {
  const table = impulsion(1, 2, 3),
    o = new Oreille(),
    w = origine(501, 0);
  const pcm = Array.from({ length: ECOUTE }, () => table.render().pcm);
  assert(pcm.every((x) => x.length === SAMPLES * 2));
  const air = pcm.map((buf) => o.lire(buf));
  const ligne = Array(6).fill(air);
  const d = demander(w, bruit(0, 3), air);
  assert.equal(d, demander(w, bruit(0, 3), air));
  const p = matrice(w, 0, [[ligne]]);
  for (const row of p) assert.deepEqual(row, p[0]);
  const q = matrice(w, 0, [[ligne]], true);
  for (const row of q) assert.deepEqual(row, q[0]);
  assert.equal(demander(w, 123, []), -1);
});
