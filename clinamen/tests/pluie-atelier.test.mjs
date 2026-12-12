// Contrôle léger des témoins publiés : ne pas lancer d’apprentissage en CI du site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lire = (nom) =>
  JSON.parse(
    readFileSync(new URL('../atelier/langue-des-tables/' + nom + '.json', import.meta.url)),
  );
const { duos, bilan } = lire('resultats');
const proche = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ≠ ${b}`);
const moyenne = (d, k) => d.reduce((s, v) => s + v[k], 0) / d.length;

test('la pluie : les douze émettrices publiées redonnent les grilles, échecs compris', () => {
  const poids = lire('duos');
  assert.equal(poids.length, 12);
  assert.equal(duos.length, 12);
  for (const [k, d] of duos.entries()) {
    assert.equal(d.graine, 1701 + k);
    assert.equal(d.reserve, k % 9);
    const [a, b] = poids[k];
    assert.equal(a.length, 6);
    assert.equal(b.length, 48);
    for (const w of [...a, ...b]) {
      assert.equal(w.length, 6);
      assert.ok(w.every(Number.isFinite));
    }
    for (let q = 0; q < 9; q++) {
      const logits = a[Math.floor(q / 3)].map((v, i) => v + a[(q % 3) + 3][i]);
      const choix = (x) => x.indexOf(Math.max(...x));
      assert.deepEqual([choix(logits.slice(0, 3)), choix(logits.slice(3))], d.code[q]);
    }
    proche(d.matrice[k], d.naturel);
    proche(d.substitutions, (1 - d.naturel) / 8);
  }
  assert.equal(duos.filter((d) => d.neuve >= 24).length, bilan.seuil_neuf);
  assert.equal(bilan.seuil_neuf, 6);
  for (const k of ['naturel', 'croises', 'substitutions', 'silence'])
    proche(moyenne(duos, k), bilan[k]);
});
test('la voisine : distinguer l’erreur reprise de la réponse à une intention inédite', () => {
  const b = lire('transmission');
  assert.equal(b.duos.length, 12);
  for (const [i, d] of b.duos.entries()) {
    const a = duos[i];
    assert.equal(d.graine, a.graine);
    const doublon = a.code.some(
      (c, j) => j !== a.reserve && String(c) === String(a.code[a.reserve]),
    );
    assert.equal(d.inedite, doublon ? 32 : 0);
    assert.equal(d.erreurs_imitees, d.erreurs);
    proche((d.accord - d.justesse) * 288, d.erreurs_imitees);
  }
  for (const k of ['accord', 'decale', 'autre', 'justesse']) proche(moyenne(b.duos, k), b.bilan[k]);
});
