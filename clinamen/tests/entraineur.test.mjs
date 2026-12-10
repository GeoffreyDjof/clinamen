import test from 'node:test';
import assert from 'node:assert/strict';
import { exp } from '../src/langue/exact.js';
import { avancer, cible, decrire, demander, poidsDeLecture, viderReseaux, HYPER } from '../src/langue/reseau.js';

// Les équations de l'entraîneur, défendues une à une. Les trois voies d'apprentissage (synchrone, tranches,
// worker) partagent la même fabrique : les comparer entre elles ne dirait rien d'une erreur commune.

function appris(graine, nom, reglages, p, epoques) {
  viderReseaux();
  const entree = demander(decrire(graine, nom, reglages, p), epoques);
  assert.equal(avancer(entree), true);
  return entree;
}

// Calcul témoin, écrit à part : f_q = Σ_k W[k, q] · (U[k, a] + V[k, b])², et la perte quadratique moyenne
// sur les paires vues, L = 1/(2n) · Σ_paires Σ_q (f_q − [q = cible])².
function perte(entree, poids, cible) {
  const { p, N, taille, nVues, ordre } = entree;
  let somme = 0;
  for (let i = 0; i < nVues; i++) {
    const b = ordre[i] % p;
    const a = (ordre[i] - b) / p;
    const but = cible(a, b, p);
    for (let q = 0; q < p; q++) {
      let f = 0;
      for (let k = 0; k < N; k++) {
        const z = poids[k * p + a] + poids[taille + k * p + b];
        f += poids[2 * taille + k * p + q] * z * z;
      }
      somme += (f - (q === but ? 1 : 0)) ** 2;
    }
  }
  return somme / (2 * nVues);
}

// Les deux leçons, écrites à part : « transpose » additionne, « prolonge » continue le geste (b − a, une fois de plus).
const somme = (a, b, p) => (a + b) % p;
const suite = (a, b, p) => (((2 * b - a) % p) + p) % p;

test('entraîneur : empreinte d’or — les paires, la coupe et les poids d’un petit réseau ne changent pas d’un bit', () => {
  // Valeurs relevées sur l'entraîneur porté de la référence (identique au bit à `preuves/2-reseau`, relu par R1).
  const a = appris(5, 'élève', { neurones: 8, vues: 0.5 }, 11, [0, 3, 7]);
  // 121 paires, la moitié vues : 60,5 s'arrondit à 61.
  assert.equal(a.nVues, 61);
  assert.deepEqual(Array.from(a.ordre.slice(0, 6)), [1, 2, 72, 7, 97, 15]);
  assert.deepEqual([...a.ordre].sort((x, y) => x - y), Array.from({ length: 121 }, (_, i) => i), 'toutes les paires, chacune une fois');
  assert.deepEqual([0, 3, 7].map((k) => a.instantanes.get(k).empreinte), ['38a271d0f746d191', '63ae7556a1b8df9e', '88171a678c90f5f6']);
  assert.deepEqual(a.instantanes.get(7).justesse, { vues: 17 / 61, inedites: 2 / 60 });

  const b = appris(20261210, 'or', { neurones: 12, vues: 0.3 }, 13, [0, 1, 25]);
  assert.equal(b.nVues, 51);
  assert.deepEqual(Array.from(b.ordre.slice(0, 6)), [9, 129, 160, 122, 143, 80]);
  assert.deepEqual([0, 1, 25].map((k) => b.instantanes.get(k).empreinte), ['906cfc92c7007ea4', '86fe56b8b799e351', '7759809494a95c00']);
  assert.deepEqual(b.instantanes.get(25).justesse, { vues: 47 / 51, inedites: 4 / 118 });
});

test('entraîneur : le gradient d’une époque égale les différences finies de la perte, pour les deux leçons', () => {
  for (const [tache, cible] of [['transpose', somme], ['prolonge', suite]]) {
    const e = appris(3, 'élève', { tache, neurones: 8, vues: 0.5 }, 5, [0, 1]);
    const depart = e.instantanes.get(0).poids;
    // Après la première époque, le front garde le gradient calculé aux poids de départ.
    const gradient = e.front.gradient;
    assert.equal(gradient.length, 3 * 8 * 5);
    const h = 1e-5;
    let plusGrand = 0;
    for (let j = 0; j < depart.length; j++) {
      const plus = depart.slice();
      const moins = depart.slice();
      plus[j] += h;
      moins[j] -= h;
      const attendu = (perte(e, plus, cible) - perte(e, moins, cible)) / (2 * h);
      assert.ok(Math.abs(gradient[j] - attendu) < 1e-8, `${tache}, poids ${j} : ${gradient[j]} pour ${attendu}`);
      plusGrand = Math.max(plusGrand, Math.abs(attendu));
    }
    assert.ok(plusGrand > 1e-3, 'le gradient n’est pas nul');
  }
});

test('entraîneur : « prolonge » est une autre leçon donnée au même élève — mêmes paires, mêmes poids de départ, autre cible', () => {
  const t = appris(5, 'élève', { tache: 'transpose', neurones: 8, vues: 0.5 }, 11, [0, 3, 7, 60]);
  const empreintes = (e) => [0, 3, 7, 60].map((k) => e.instantanes.get(k).empreinte);
  const deT = empreintes(t);
  const ordreT = Array.from(t.ordre);
  const p = appris(5, 'élève', { tache: 'prolonge', neurones: 8, vues: 0.5 }, 11, [0, 3, 7, 60]);
  assert.deepEqual(Array.from(p.ordre), ordreT);
  assert.deepEqual(deT, ['38a271d0f746d191', '63ae7556a1b8df9e', '88171a678c90f5f6', 'c61a54362635320c']);
  // Empreinte d'or de « prolonge » (son gradient est contrôlé par les différences finies ci-dessus).
  assert.deepEqual(empreintes(p), ['38a271d0f746d191', '2968a95f4ecae1b6', '70361aac0abe7c9e', '662935876dbc9ee1']);
  // La justesse se mesure contre la cible de la leçon : (2b − a) mod 11, entre 0 et 10 même quand 2b − a est négatif.
  assert.deepEqual(p.instantanes.get(60).justesse, { vues: 51 / 61, inedites: 2 / 60 });
  for (const [a, b, attendu] of [[0, 0, 0], [3, 5, 7], [10, 0, 1], [0, 10, 9], [7, 2, 8], [10, 10, 10]]) {
    assert.equal(cible(p, a, b), attendu);
    assert.equal(cible(p, a, b), suite(a, b, 11));
    assert.equal(cible(t, a, b), somme(a, b, 11));
  }
});

test('entraîneur : le premier pas d’AdamW suit sa formule', () => {
  const e = appris(3, 'élève', { neurones: 8, vues: 0.5 }, 5, [0, 1]);
  const avant = e.instantanes.get(0).poids;
  const apres = e.instantanes.get(1).poids;
  const g = e.front.gradient;
  // Au premier pas, les moments corrigés valent g et g² : le pas est g / (|g| + ε), plus la décroissance des poids.
  for (let j = 0; j < avant.length; j++) {
    const attendu = avant[j] - HYPER.pas * (g[j] / (Math.abs(g[j]) + HYPER.epsilon) + HYPER.decroissance * avant[j]);
    assert.ok(Math.abs(apres[j] - attendu) < 1e-15, `poids ${j} : ${apres[j]} pour ${attendu}`);
  }
  assert.ok(Array.from(g).some((v) => Math.abs(v) < 1e-4 && v !== 0), 'de petits gradients, où ε pèse, sont du nombre');
});

test('échelle de lecture : l’exponentielle est celle de exact.js, au bit', () => {
  // À 0,33 et 0,033 sous la plus grande sortie, l'exponentielle native de V8 et celle de exact.js diffèrent du
  // dernier bit : c'est celle de exact.js qui fait foi, dans tous les moteurs.
  const sorties = [0, -0.33, -0.033, 0.0127, -0.11];
  const max = Math.max(...sorties);
  assert.deepEqual(poidsDeLecture(sorties), sorties.map((v) => exp((v - max) / 0.1)));
  assert.equal(poidsDeLecture([0, -0.33])[1], 0.03688316740124001);
  assert.equal(poidsDeLecture([0, -0.033])[1], 0.7189237334319261);
});
