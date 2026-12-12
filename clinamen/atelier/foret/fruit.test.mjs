import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, fruit, suspendre, diviser } from './fruit.mjs';
const halo = { at: 17, kind: 'halo', reed: 3, force: 0.51 };
const v1 = { format: 'clinamen/spore-1', gestes: [halo] };
const courant = [0, -1, 125, -127, 0, 1];
const reste = { reste: () => [courant] };

test('la lettre de Gemma entre sans identité et sans courant inventé', () => {
  assert.deepEqual(fruit(v1), { format: FORMAT, gestes: [halo], traces: [] });
  assert.throws(() => fruit({ ...v1, id: 2 }));
});
test('première trame non jouée et deux contacts identiques : rien de plus ne passe', () => {
  const g = { ...halo, id: 7, main: 'nom', poids: [1] };
  const s = suspendre(17, [g, g], [reste]);
  const h = { ...halo, at: 0 };
  assert.deepEqual(s, { format: FORMAT, gestes: [h, h], traces: [courant] });
  assert.notEqual(s.traces[0], courant);
  assert.throws(() => suspendre(18, [g], []));
});
test('le partage conserve la multiplicité, y compris sans geste', () => {
  const s = suspendre(0, [halo, halo], [reste, reste, reste]);
  const [a, b] = diviser(s, true);
  assert.deepEqual(
    fruit({ format: FORMAT, gestes: a.gestes.concat(b.gestes), traces: a.traces.concat(b.traces) }),
    s,
  );
  assert.equal(diviser(suspendre(0, [], [reste]), true).length, 1);
  assert.deepEqual(diviser(suspendre(0, [], []), true), []);
});
test('pas de canal auxiliaire ni de vie par vecteur nul', () => {
  const s = fruit(v1);
  for (const mauvais of [
    { poids: [] },
    { traces: [[0, 0, 0, 0, 0, 0]] },
    { traces: [[0, 0, 0, 0, 0, -128]] },
    { traces: [[1]] },
    { traces: [courant, courant, courant, courant] },
    { gestes: [{ ...halo, at: 401 }] },
    { gestes: [{ ...halo, id: 5 }] },
    { gestes: Array(65).fill(halo) },
  ])
    assert.throws(() => fruit({ ...s, ...mauvais }));
});
