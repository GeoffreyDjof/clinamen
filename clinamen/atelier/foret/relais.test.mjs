import { test } from 'node:test';
import { verifierTemoin } from './temoin-force.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { passage } from './relais.mjs';
const lire = (nom) => JSON.parse(readFileSync(new URL(nom, import.meta.url)));
const halo = lire('../place-vide/spore.json');
test('la reprise sans modèle refait la passation des deux mains du Studio', () => {
  let source = halo;
  for (const entree of ['a', 'b']) {
    const { seed, oreille, choix } = lire(`temoins/${entree}.txt`);
    const m = passage(source, seed);
    assert.deepEqual(m.oreille, oreille);
    source = m.repondre(choix);
    verifierTemoin(source, lire(`temoins/${entree}.json`));
    assert.throws(() => m.repondre(choix));
  }
  assert.deepEqual(
    source.gestes.filter((g) => g.kind === 'retient').map((g) => g.at),
    [7, 20, 33],
  );
});
