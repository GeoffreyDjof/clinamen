// Optional real clock, loopback and PCM fingerprint. Never a website release gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openRoom } from './regie.mjs';
import { replay } from './scene.mjs';
import { readSpore } from './futurs.mjs';
const read = (name) => JSON.parse(readFileSync(name, 'utf8'));
const root = read(new URL('./spore.json', import.meta.url));
const click = { id: 5, at: 0, kind: 'pince', reed: 8, force: 0.95 };
function verify(doc) {
  const step = replay(doc),
    digest = createHash('sha256');
  for (let i = 0; i < doc.ticks; i++) digest.update(step().pcm);
  assert.equal(digest.digest('hex'), doc.sha256);
}
test('Première : SHA-256 recalculé sur les 3 000 blocs stéréo', () => {
  verify(read(new URL('./premiere.json', import.meta.url)));
});
test('Régie : origine locale, session, temps, lots atomiques, places réservées et arrêt', async () => {
  const room = await openRoom({ port: 0, html: 'salle', log: () => {} });
  try {
    const url = room.origin;
    const state = await (await fetch(url + '/ecouter')).json(),
      at = state.at + 40;
    const send = async (batch, key = state.session, origin = url) =>
      fetch(url + '/geste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Clinamen': key, Origin: origin },
        body: JSON.stringify(batch),
      });
    assert.equal((await send([click], 'périmé')).status, 403);
    assert.equal((await send([click], state.session, 'http://autre.test')).status, 403);
    assert.equal((await send([click])).status, 409);
    assert.equal((await send([{ ...click, id: 3, at }])).status, 400);
    assert.equal(
      (
        await send([
          { ...click, at },
          { ...click, at },
        ])
      ).status,
      409,
    );
    assert.equal((await send([{ ...click, at }])).status, 202);
    assert.equal((await send([{ ...click, at }])).status, 409);
    assert.equal((await fetch(url + '/fichier')).status, 404);
  } finally {
    room.stop();
    room.stop();
    await room.done;
  }
});
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'clinamen-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'nuit');
}
const options = { seed: 17, port: 0, log: () => {}, html: 'salle' };
test('La prise réserve un dossier neuf ; une panne d’écriture conserve le reçu', async (t) => {
  const dir = temp(t);
  writeFileSync(dir, 'occupé');
  await assert.rejects(openRoom({ ...options, dir }), /déjà/);
  assert.equal(readFileSync(dir, 'utf8'), 'occupé');
  rmSync(dir);
  const room = await openRoom({ ...options, dir, spore: root });
  try {
    await assert.rejects(openRoom({ ...options, dir }), /déjà/);
    writeFileSync(join(dir, 'lettre.json'), 'ne pas remplacer');
  } finally {
    room.stop();
  }
  const receipt = await room.done;
  assert.match(receipt.erreur, /EEXIST/);
  assert.equal(readFileSync(join(dir, 'lettre.json'), 'utf8'), 'ne pas remplacer');
  assert.deepEqual(read(join(dir, 'spore.json')), receipt.suite);
  verify(receipt);
});
test('Entre deux régies, seule la file après le rideau traverse, y compris le suffixe d’une phrase', async (t) => {
  const dir = temp(t);
  await assert.rejects(openRoom({ ...options, dir, spore: { ...root, gestes: [] } }), /vide/);
  await assert.rejects(openRoom({ ...options, spore: root }), /prise/);
  await assert.rejects(openRoom({ ...options, dir, spore: root, opening: 'non' }), /loges/);
  const room = await openRoom({ ...options, spore: root, dir, duration: 1 });
  try {
    const state = await (await fetch(room.origin + '/ecouter')).json();
    const batch = [
      { ...click, at: 20 },
      { ...click, at: 25 },
      { ...click, at: 26, kind: 'vide' },
    ];
    const send = (letters) =>
      fetch(room.origin + '/geste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Clinamen': state.session },
        body: JSON.stringify(letters),
      });
    const refused = await send(batch);
    assert.equal(refused.status, 409);
    assert.equal((await refused.json()).status, 'lointain');
    // The failed lot cannot have registered its prefix or the retry would collide.
    assert.equal((await send(batch.slice(0, 2))).status, 202);
    await room.done;
  } finally {
    room.stop();
  }
  const doc = read(join(dir, 'lettre.json')),
    spore = readSpore(read(join(dir, 'spore.json')));
  assert.equal(doc.version, 2);
  assert.equal(doc.ticks, 25);
  assert.deepEqual(doc.events, [{ ...click, at: 20 }]);
  verify(doc);
  assert.deepEqual(spore, doc.suite);
  assert.deepEqual(
    spore.gestes.filter((g) => g.kind === 'pince' && g.force === click.force),
    [{ kind: 'pince', at: 0, reed: 8, force: 0.95 }],
  );
  const next = await openRoom({ ...options, dir: temp(t), spore });
  next.stop();
  const child = await next.done;
  assert.equal(child.events.length, 0);
  assert.deepEqual(replay(child)().frame.gestures, [
    { id: 7, at: 0, kind: 'pince', reed: 8, force: 0.95 },
  ]);
  verify(child);
});
