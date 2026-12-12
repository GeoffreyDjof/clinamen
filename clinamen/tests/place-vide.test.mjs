import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { Scene, partition, valid, MAX_AHEAD } from '../atelier/place-vide/scene.mjs';
import { Invitations, strokes } from '../atelier/place-vide/invites.mjs';
import { openRoom } from '../atelier/place-vide/regie.mjs';
import { HZ, MS, SAMPLES, SR } from '../atelier/place-vide/table.mjs';
const click = { id: 5, at: 0, kind: 'pince', reed: 8, force: 0.95 },
  line = { kind: 'trait', line: [0, 4], space: 13, force: 4 };
const advance = (s, n) => Array.from({ length: n }, () => s.tick());

test('Place vide : temps entier, limites, un geste par siège et par fenêtre', () => {
  let s = new Scene();
  assert.equal(SR, HZ * SAMPLES);
  assert.equal(MS * HZ, 1000);
  for (let [k, v] of Object.entries({ id: 9, at: 3.5, kind: 'notes', reed: 12, force: NaN }))
    assert.equal(s.offer({ ...click, [k]: v }), 'invalide');
  assert.ok(!valid(null));
  assert.equal(s.offer({ ...click, at: MAX_AHEAD + 1 }), 'lointain');
  assert.equal(s.offer(click), 'reçu');
  assert.equal(s.offer(click), 'doublon');
  s.tick();
  assert.equal(s.offer(click), 'tardif');
  assert.throws(() => strokes({ ...line, line: [1, 3, 14] }, 3, 0));
  assert.throws(() => strokes({ ...line, force: 0 }, 3, 0));
  assert.deepEqual(
    strokes(line, 3, 100).map((g) => g.at),
    [100, 113],
  );
  assert.equal(strokes({ ...line, kind: 'vide' }, 4, 0).length, 1);
});
test('Même graine et seules les interventions extérieures suffisent ; intensité bornée', () => {
  let a = new Scene(),
    b = new Scene(),
    run = partition([click, { id: 0, at: 15, away: true }]);
  a.offer(click);
  a.offer({ id: 0, at: 15, away: true });
  for (let i = 0; i < 80; i++) {
    const x = a.tick();
    assert.deepEqual(x, run(b));
    assert.equal(x.pcm.length, 2 * SAMPLES);
    assert.ok(x.pcm.every((v) => Math.abs(v) <= 26215));
    assert.ok(x.frame.ear.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
  }
  assert.equal(a.observation().bars.length, 8);
  assert.ok(Object.keys(a.observation()).every((k) => ['at', 'bars'].includes(k)));
});
test('La main retirée apprend sans jouer, son retour ne recommence pas le morceau', () => {
  const s = new Scene(53);
  for (let id of [0, 1, 2]) s.offer({ at: 0, id, away: true });
  const quiet = advance(s, 60);
  assert.ok(quiet.every((x) => !x.frame.gestures.length && x.pcm.every((v) => v === 0)));
  assert.equal(s.residents[1].net.updates, 54);
  s.offer({ id: 1, at: 60, away: false });
  assert.ok(advance(s, 120).some((x) => x.frame.gestures.some((e) => e.id === 1)));
});
test('Le capteur ne peut changer ni le présent ni le passé ; le futur dépend de l’onde', () => {
  for (let deaf of [false, true]) {
    let a = new Scene(53, { deaf }),
      b = new Scene(53, { deaf });
    let altered = false;
    a.offer({ ...click, at: 300, reed: 7, force: 0.87 });
    for (let t = 0; t < 500; t++) {
      let x = a.tick(),
        y = b.tick();
      if (t < 300) assert.deepEqual(x.pcm, y.pcm);
      const f = (z) => JSON.stringify(z.frame.gestures.filter((g) => g.id < 3));
      if (f(x) !== f(y)) {
        assert.ok(t > 300);
        altered = true;
      }
    }
    assert.equal(altered, !deaf);
  }
});
test('Une invitée lente, absente, invalide ou renvoyée ne reçoit aucune doublure', async () => {
  for (const mode of ['late', 'error', 'invalid', 'stop', 'ok']) {
    const scene = new Scene(7),
      orders = [],
      results = [];
    let resolve, reject;
    const guests = new Invitations(
      (gs) => {
        orders.push(...gs);
        return 'reçu';
      },
      (x) => results.push(x),
      () =>
        new Promise((yes, no) => {
          resolve = yes;
          reject = no;
        }),
    );
    advance(scene, 41);
    guests.tick(scene);
    assert.equal(orders.length, 0);
    if (mode === 'late') advance(scene, 91);
    if (mode === 'stop') guests.close();
    if (mode === 'error') reject(Error('hors plateau'));
    else resolve({ g: mode === 'invalid' ? {} : line, ms: 20 });
    await flush();
    guests.close();
    assert.equal(
      results[0]?.status,
      {
        late: 'tardif',
        error: 'indisponible',
        invalid: 'indisponible',
        ok: 'reçu',
        stop: undefined,
      }[mode],
    );
    assert.equal(orders.length, mode === 'ok' ? 2 : 0);
  }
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
test('Première : lettre sans messages, exactement trois mille trames et deux fauteuils témoins', () => {
  const read = (name) =>
    JSON.parse(readFileSync(new URL('../atelier/place-vide/' + name + '.json', import.meta.url)));
  const doc = read('premiere'),
    chairs = read('temoins');
  assert.ok(doc.events.every(valid));
  assert.equal(doc.ticks, 3000);
  assert.equal(doc.events.filter((e) => e.id === 5).length, 18);
  assert.equal(doc.invitations.filter((m) => m.status === 'reçu').length, 37);
  assert.equal(doc.sha256, read('mesures').premiere.sha256);
  assert.equal(chairs.same, 2799);
  assert.equal(chairs.mismatched + chairs.gaps + chairs.backlog, 0);
  assert.equal(read('mesures').deaf.react, 0);
});

test('Une suppression fait apparaître une pince 200 ms plus tard', async () => {
  const { diptych } = await import('../atelier/place-vide/pli.mjs');
  const doc = JSON.parse(
    readFileSync(new URL('../atelier/place-vide/premiere.json', import.meta.url)),
  );
  const d = diptych(doc);
  const n = d.length / 2;
  for (let t = 0; t < 21; t++) assert.deepEqual(d[t].pcm, d[n + t].pcm);
  const hit = (x) => x.frame.gestures.some((e) => e.id === 1 && e.kind === 'pince' && e.reed === 7);
  assert.equal(hit(d[26]), false);
  assert.equal(hit(d[n + 26]), true);
  assert.ok(d[100].pcm.every((v) => v === 0));
});
