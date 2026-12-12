import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { Bois } from '../foret/bois.mjs';
import { reserve, premierHiver } from './reserve.mjs';
import { Fil } from './fil.mjs';
import { Echo } from './echo.mjs';
import { Fauteuils } from './fauteuils.mjs';

function fichier(t) {
  const d = mkdtempSync(join(tmpdir(), 'clinamen-veille-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return join(d, 'bois.db');
}

test('la lumière reste éteinte sur un volume absent ; un autre écrivain ne peut pas prendre la main', (t) => {
  const db = fichier(t);
  assert.throws(() => reserve(db), /absent/);
  const a = reserve(db, premierHiver());
  try {
    assert.throws(() => reserve(db), /locked|busy/i);
    assert.throws(() => reserve(db, premierHiver()), /déjà/);
    const b = a.bois;
    while (!b.chambre) b.pas();
    assert.throws(() => a.sauver(), /Couper/);
    while (b.chambre) b.pas();
    a.sauver();
    assert.throws(() => reserve(db), /locked|busy/i);
    const sol = b.sauver();
    for (let i = 0; i < 30; i++) b.pas();
    a.fermer();
    const c = reserve(db);
    try {
      assert.deepEqual(c.bois.sauver(), sol);
    } finally {
      c.fermer();
    }
  } catch (e) {
    try {
      a.fermer();
    } catch {}
    throw e;
  }
});
test('une extinction survit au redémarrage', (t) => {
  const db = fichier(t);
  const r = reserve(db, new Bois(3).sauver());
  r.fermer();
  const suivant = reserve(db);
  assert.ok(suivant.bois.fini);
  suivant.fermer();
});
test('la contre-pression retire un seul visiteur et libère la place', () => {
  const places = new Fauteuils(2);
  function visiteur() {
    return Object.assign(new EventEmitter(), {
      writeHead() {},
      write() {
        return true;
      },
      destroy() {
        this.destroyed = true;
      },
      end() {
        this.writableEnded = true;
      },
    });
  }
  const a = visiteur(),
    b = visiteur(),
    c = visiteur();
  assert.ok(places.rejoindre(a));
  assert.ok(places.rejoindre(b));
  assert.equal(places.rejoindre(c), false);
  a.write = () => false;
  places.diffuser(15, '{}');
  assert.ok(a.destroyed);
  assert.equal(places.taille, 1);
  assert.ok(places.rejoindre(c));
  b.emit('error', Error('parti'));
  assert.equal(places.taille, 1);
  places.finir();
  assert.ok(c.writableEnded);
  assert.equal(places.taille, 0);
});
test('deux oreilles, dont une tardive : PCM et gestes identiques au serveur dans le même moteur', () => {
  const b = Bois.reprendre(premierHiver()),
    fil = new Fil(),
    a = new Echo();
  let tard,
    doubles = 0,
    octets = 0,
    maxi = 0;
  for (let i = 0; i < 1000; i++) {
    const x = b.pas();
    assert.ok(x);
    const paquet = JSON.stringify(fil.trame(b, x));
    octets += Buffer.byteLength(paquet) + 24;
    assert.ok(!paquet.includes('pcm') && !paquet.includes('traces'));
    const attendu = a.recevoir(JSON.parse(paquet));
    assert.deepEqual(attendu.pcm, x.pcm);
    assert.deepEqual(attendu.frame.gestes, x.frame.gestes);
    assert.deepEqual(attendu.frame.pending, x.frame.pending);
    if (x.frame.nodes.filter((n) => n.etat === 'jeu').length === 2) doubles++;
    const arrive = i % 83 === 0;
    if (arrive) tard = new Echo();
    const brut = arrive ? JSON.stringify(fil.ouvrir()) : paquet;
    maxi = Math.max(maxi, Buffer.byteLength(brut));
    const y = tard.recevoir(JSON.parse(brut));
    assert.deepEqual(y.pcm, x.pcm);
    assert.deepEqual(y.frame.gestes, x.frame.gestes);
  }
  console.log({ doubles, octets, maxi });
  assert.ok(doubles > 0);
  assert.ok(octets < 500000);
  assert.throws(() => a.recevoir({ t: b.t + 1 }), /manque/);
});
