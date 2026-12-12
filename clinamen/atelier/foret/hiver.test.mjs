import { test } from 'node:test';
import { verifierTemoin } from './temoin-force.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Bois } from './bois.mjs';
import { origine, paire } from './etude.mjs';
const lire = (nom) => JSON.parse(readFileSync(new URL(`./temoins/${nom}.json`, import.meta.url)));

test('du film au fauteuil : la neuvième nuit reprend exactement les sons, pas le dessin des mortes', () => {
  const continu = new Bois(53, [origine]);
  for (let t = 0; t < 4000 && continu.nuit < 9; t++) {
    const x = continu.pas();
    assert.ok(x);
    if (x.bilan?.nuit !== 8) continue;
    const hiver = lire('apres-le-film');
    verifierTemoin(continu.sauver(), hiver);
    const reprise = Bois.reprendre(hiver);
    assert.equal(reprise.traces.length, 0);
    assert.ok(continu.traces.length);
    let fin = false;
    for (let i = 0; i < 320; i++) {
      const a = continu.pas(),
        b = reprise.pas();
      assert.deepEqual(a.pcm, b.pcm);
      assert.deepEqual(a.bilan, b.bilan);
      if (a.bilan) {
        assert.equal(a.bilan.nuit, 9);
        fin = true;
        break;
      }
    }
    assert.ok(fin);
    return;
  }
  assert.fail('Le film ne rejoint pas son sol.');
});
test('millième hiver : inventaire et remise en jeu sans génération fantôme', () => {
  const h = lire('hiver-long'),
    { mille: m } = lire('etude');
  assert.equal(h.nuit, 1000);
  assert.equal(h.t, m.t);
  assert.equal(h.places.length, 1 + m.fourches - m.greffes - m.pertes);
  const a = Bois.reprendre(h);
  let reveil = false,
    son = false;
  for (let i = 0; i < 320; i++) {
    const x = a.pas();
    if (x.debut) reveil = true;
    if (x.pcm.some(Boolean)) son = true;
    if (x.bilan) {
      assert.equal(x.bilan.nuit, 1001);
      break;
    }
  }
  assert.ok(reveil && son);
  assert.equal(a.chambre, null);
});
test('sans la première sourdine, même passé, autre signal ; le réseau sourd ne réagit pas', () => {
  const x = paire(53);
  assert.equal(x.signal, 7);
  assert.ok(x.geste?.t > 7);
  const y = paire(53, { deaf: true });
  assert.equal(y.signal, 7);
  assert.equal(y.geste, null);
});

import { comparaison, bouture } from './sans-note.mjs';
test('la bouture 1626 joue sans aucune note enregistrée et déplace la première attaque', () => {
  assert.deepEqual(bouture, lire('fruit-1626'));
  assert.equal(bouture.gestes.length, 0);
  assert.equal(bouture.traces.length, 1);
  const essais = comparaison();
  assert.deepEqual(
    essais.map(({ depart, decisions }) => ({ depart, decisions })),
    lire('sans-note'),
  );
  const attaques = essais.map(({ pcm }) => Math.floor(pcm.findIndex((x) => x !== 0) / 4));
  assert.ok(attaques[0] > 0 && attaques[1] > 0);
  assert.equal(attaques[0] - attaques[1], 10240);
});

test('témoins : tolérer les derniers bits de force, pas une substitution de geste ou de courant', () => {
  const sol = lire('apres-le-film');
  const copie = structuredClone(sol);
  const f = copie.places.find((p) => p.fruit.gestes.length && p.fruit.traces.length).fruit;
  const geste = f.gestes[0];
  geste.force += Number.EPSILON;
  const avant = geste.force;
  verifierTemoin(copie, sol);
  assert.equal(geste.force, avant);
  for (const champ of ['at', 'reed', 'force']) {
    const valeur = geste[champ];
    geste[champ] += champ === 'force' ? 1e-13 : 1;
    assert.throws(() => verifierTemoin(copie, sol), assert.AssertionError);
    geste[champ] = valeur;
  }
  f.traces[0][0]++;
  assert.throws(() => verifierTemoin(copie, sol), assert.AssertionError);
});
