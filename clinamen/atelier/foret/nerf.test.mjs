import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contact } from '../place-vide/futurs.mjs';
import { Pousse } from './nerf.mjs';
const rien = Array(6).fill(0);
const essai = (t) => (t % 20 < 5 ? [0.2, 0.1, 0.76, 0.5, 0.5, 0.74] : rien);
const charge = [123, -124, -120, 127, 7, -90];
function ecrit(opts) {
  const p = new Pousse(43, opts),
    l = [];
  for (let i = 0; i < 200; i++) {
    const { geste, tension, erreur } = p.pas(essai(i));
    assert.ok(tension >= 0 && tension <= 1 && Number.isFinite(erreur));
    if (geste) {
      assert.ok(contact(geste));
      l.push([i, geste.kind, geste.reed]);
      assert.deepEqual(p.reste(), []);
    }
  }
  return l;
}
test('la décharge vide le courant et ne laisse pas un enregistrement du geste', () => {
  const a = ecrit({ voix: 1 });
  assert.ok(a.length);
  assert.deepEqual(a, ecrit({ voix: 1 }));
});
test('une trace sous le seuil peut changer une décision, avec les mêmes tirages et la même oreille', () => {
  const traces = Object.freeze([Object.freeze(charge)]);
  assert.notDeepEqual(ecrit({ voix: 1, traces }), ecrit({ voix: 1 }));
});
test('couper les capteurs est distinct de figer les poids', () => {
  const a = new Pousse(3, { deaf: true }),
    b = new Pousse(3);
  for (let i = 0; i < 100; i++) assert.deepEqual(a.pas(essai(i)), b.pas(rien));
  const c = new Pousse(3, { plastic: false });
  for (let i = 0; i < 100; i++) c.pas(essai(i));
  assert.ok(b.net.updates > 0);
  assert.equal(c.net.updates, 0);
  assert.deepEqual(c.reste(), c.reste());
});
