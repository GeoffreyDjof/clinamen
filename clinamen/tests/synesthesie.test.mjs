import test from 'node:test';
import assert from 'node:assert/strict';
import { indiceQuintes, teinteMidi, couleurNote } from '../src/lumiere/synesthesie.js';

test('synesthésie : cercle des quintes (Do=45°, Sol=75°, triton complémentaire)', () => {
  assert.equal(indiceQuintes(0), 0); // Do
  assert.equal(indiceQuintes(7), 1); // Sol
  assert.equal(indiceQuintes(2), 2); // Ré
  assert.equal(indiceQuintes(5), 11); // Fa

  assert.equal(teinteMidi(60), 45); // Do4
  assert.equal(teinteMidi(67), 75); // Sol4 (voisine à +30°)
  assert.equal(teinteMidi(66), 225); // Fa#4 (triton = complémentaire exacte à +180°)
});

test('synesthésie : le registre module taille et vitesse (grave grand/lent, aigu fin/vif)', () => {
  const grave = couleurNote(40, 0.7);
  const aigu = couleurNote(80, 0.7);
  assert.ok(grave.echelleTaille > aigu.echelleTaille);
  assert.ok(grave.echelleVitesse < aigu.echelleVitesse);
});
