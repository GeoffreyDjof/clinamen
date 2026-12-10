import test from 'node:test';
import assert from 'node:assert/strict';
import { ln, exp, exp2, log2, puissance, midiVersHzExact, hzVersMidiExact, boltzmann, entropie } from '../src/langue/exact.js';

const proche = (a, b, tol = 4e-15) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test('exact : ln, exp, exp2, log2 et puissance suivent Math.* à quelques 1e-15 près', () => {
  let etat = 12345;
  const alea = () => {
    etat = (Math.imul(etat, 1664525) + 1013904223) >>> 0;
    return etat / 4294967296;
  };
  for (let i = 0; i < 4000; i++) {
    const x = Math.exp((alea() - 0.5) * 60);
    assert.ok(proche(ln(x), Math.log(x)), `ln(${x})`);
    assert.ok(proche(log2(x), Math.log2(x)), `log2(${x})`);
    const y = (alea() - 0.5) * 80;
    assert.ok(proche(exp(y), Math.exp(y)), `exp(${y})`);
    assert.ok(proche(exp2(y), Math.pow(2, y)), `exp2(${y})`);
    const b = 0.05 + alea() * 40;
    const e = (alea() - 0.5) * 12;
    assert.ok(proche(puissance(b, e), Math.pow(b, e), 2e-14), `puissance(${b}, ${e})`);
  }
  assert.equal(exp(0), 1);
  assert.equal(ln(1), 0);
  assert.equal(puissance(7, 0), 1);
  assert.equal(puissance(0, 2), 0);
  assert.equal(ln(0), -Infinity);
  assert.ok(Number.isNaN(ln(-1)));
});

test('exact : hauteurs — la4 = 440 Hz, octave = ×2, aller-retour au centième de cent', () => {
  assert.equal(midiVersHzExact(69), 440);
  assert.ok(proche(midiVersHzExact(81), 880));
  assert.ok(proche(midiVersHzExact(57), 220));
  for (let m = 24; m <= 108; m += 0.37) {
    assert.ok(Math.abs(hzVersMidiExact(midiVersHzExact(m)) - m) < 1e-10);
    assert.ok(proche(midiVersHzExact(m), 440 * Math.pow(2, (m - 69) / 12)));
  }
});

test('exact : tirage de Boltzmann — T=0 destin, T=1 tel qu’écrit, T grand uniforme', () => {
  const poids = [5, 3, 1, 1];
  assert.deepEqual(boltzmann(poids, 0), [1, 0, 0, 0]);
  const p1 = boltzmann(poids, 1);
  assert.ok(proche(p1[0], 0.5) && proche(p1[1], 0.3) && proche(p1[2], 0.1) && proche(p1[3], 0.1));
  const pDemi = boltzmann(poids, 0.5);
  assert.ok(proche(pDemi[0], 25 / 36) && proche(pDemi[1], 9 / 36));
  const p2 = boltzmann(poids, 2);
  assert.ok(Math.abs(p2[0] - 0.375) < 0.001 && Math.abs(p2[1] - 0.290) < 0.001);
  const pChaud = boltzmann(poids, 1e6);
  assert.ok(pChaud.every((v) => Math.abs(v - 0.25) < 1e-5));
  assert.ok(Math.abs(entropie(p1) - 1.685) < 0.001);
  assert.equal(entropie([1, 0, 0]), 0);
  // Égalité de poids à T=0 : le premier écrit l'emporte (ordre de la partition, jamais l'ordre d'un objet)
  assert.deepEqual(boltzmann([2, 2, 1], 0), [1, 0, 0]);
  // Température minuscule : pas de dépassement, toujours normalisé
  const pFroid = boltzmann([1000, 999, 1], 0.001);
  assert.ok(proche(pFroid.reduce((a, b) => a + b, 0), 1));
});

test('exact : Boltzmann — seule la température nulle est le destin ; une température minuscule départage encore à égalité', () => {
  assert.deepEqual(boltzmann([2, 2, 1], 0), [1, 0, 0]);
  for (const T of [1e-8, 1e-9, 1e-12, 1e-300]) assert.deepEqual(boltzmann([2, 2, 1], T), [0.5, 0.5, 0], `T = ${T}`);
  assert.deepEqual(boltzmann([3, 2, 1], 1e-12), [1, 0, 0]);
});
