import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene, MAX_AHEAD } from '../atelier/place-vide/scene.mjs';
import { HZ } from '../atelier/place-vide/table.mjs';
import { readSpore, remains, GHOST } from '../atelier/place-vide/futurs.mjs';
import { fromPremiere } from '../atelier/place-vide/invites.mjs';
import { branches, grow, siblings, graftStudy } from '../atelier/place-vide/coupe.mjs';
const read = (name) =>
  JSON.parse(readFileSync(new URL('../atelier/place-vide/' + name + '.json', import.meta.url)));
const root = read('spore'),
  empty = { ...root, gestes: [] },
  halo = root.gestes[0];
test('Le seul héritage de la première : le halo à +680 ms, pas un retard de réponse', () => {
  const doc = read('premiere');
  assert.deepEqual(fromPremiere(doc), root);
  assert.deepEqual(halo, { kind: 'halo', at: 17, reed: 3, force: 0.51 });
  const last = doc.invitations.at(-1);
  for (const patch of [
    { status: 'tardif' },
    { status: 'reçu' },
    { received: doc.ticks },
    { target: last.target + 1 },
    { g: { ...last.g, kind: 'vide' } },
  ])
    assert.deepEqual(fromPremiere({ ...doc, invitations: [{ ...last, ...patch }] }), empty);
  // Truncate a phrase, never pass along its past prefix.
  const edge = { ...last, g: { ...last.g, line: [0, 1, 2], space: 13 } };
  const tail = fromPremiere({ ...doc, ticks: last.target + 13, invitations: [edge] });
  assert.deepEqual(
    tail.gestes.map((g) => [g.reed, g.at]),
    [
      [1, 0],
      [2, 13],
    ],
  );
});
test('Une spore n’est pas une lettre de concert ; pas de métadonnée, de vide ou d’horloge clandestine', () => {
  for (const invalid of [
    null,
    read('premiere'),
    { ...root, seed: 1 },
    { ...root, format: 'autre' },
    { ...root, gestes: new Array(4097).fill(halo) },
  ])
    assert.throws(() => readSpore(invalid));
  for (const patch of [
    { at: -1 },
    { at: 1.2 },
    { at: MAX_AHEAD + 1 },
    { id: 4 },
    { force: Infinity },
    { force: 0.01 },
    { reed: 12 },
    { kind: 'vide' },
    { kind: 'saut' },
  ])
    assert.throws(() => readSpore({ ...root, gestes: [{ ...halo, ...patch }] }));
  assert.equal(readSpore(root).gestes[0].at, 17);
});
test('Un geste peut traverser deux coupes ; au bord il passe une seule fois. Ni résonance, ni retrait, ni intention de silence.', () => {
  const s = new Scene(23, { spore: root });
  for (let id = 0; id < 3; id++) s.offer({ at: 0, id, away: true });
  s.offer({ at: 18, id: 0, away: false });
  s.offer({ ...halo, id: 4, kind: 'vide' });
  for (let i = 0; i < 7; i++) s.tick();
  const next = remains(s);
  assert.deepEqual(next.gestes, [{ ...halo, at: 10 }]);
  const b = new Scene(97, { spore: next });
  for (let id = 0; id < 3; id++) b.offer({ at: 0, id, away: true });
  for (let i = 0; i < 10; i++) assert.ok(b.tick().pcm.every((x) => !x));
  assert.deepEqual(remains(b).gestes, [{ ...halo, at: 0 }]);
  assert.deepEqual(b.tick().frame.gestures, [{ ...halo, id: GHOST, at: 10 }]);
  assert.deepEqual(remains(b), empty);
  assert.ok(b.tick().pcm.some(Boolean));
  assert.deepEqual(remains(b), empty);
  assert.equal(grow(empty, 31, 177), empty);
});
test('Une même file anonyme suffit malgré des passés différents. Deux contacts identiques restent deux.', () => {
  const make = (seed, id, reed) => {
    const s = new Scene(seed, { spore: empty });
    for (let i = 0; i < 3; i++) s.offer({ id: i, at: 0, away: true });
    s.offer({ ...halo, at: 0, id, reed });
    for (const i of [id, 5]) s.offer({ ...halo, id: i });
    for (let i = 0; i < 15; i++) s.tick();
    return remains(s);
  };
  const a = make(7, 3, 11),
    b = make(23, 4, 0);
  assert.deepEqual(a, b);
  assert.equal(a.gestes.length, 2);
  const x = new Scene(31, { spore: a }),
    y = new Scene(31, { spore: b });
  for (let i = 0; i < 60; i++) assert.deepEqual(x.tick(), y.tick());
});
test('Deux coupes séparées d’une trame ; une greffe ne déplace aucun autre geste', () => {
  const { earlier, later, graft } = siblings(root),
    ref = read('lignees');
  assert.deepEqual([earlier, later, graft], [ref.earlier, ref.later, ref.graft]);
  assert.deepEqual(earlier.gestes[0], { at: 0, kind: 'grain', reed: 1, force: 0.4 });
  assert.deepEqual(
    earlier.gestes.slice(1).map((g) => ({ ...g, at: g.at - 1 })),
    later.gestes,
  );
  assert.deepEqual(graft.gestes.slice(1), later.gestes);
  for (const [mode, opts] of Object.entries({
    jeu: {},
    poidsFixes: { plastic: false },
    sansCapteurs: { deaf: true },
  })) {
    const result = [earlier, later, graft].map((z) => grow(z, 31, 177, opts).gestes);
    assert.deepEqual(result, ref.controls[mode]);
    if (mode === 'jeu')
      assert.deepEqual(
        result.map((z) => z.find((g) => g.kind === 'halo').reed),
        [1, 10, 1],
      );
    if (mode === 'sansCapteurs') {
      assert.deepEqual(result[0], result[1]);
      assert.deepEqual(result[1], result[2]);
    }
  }
});
test('Deux lignées de trois nuits et les trois écoutes de la greffe ont une seule horloge chacune', () => {
  for (const [score, duration, starts] of [
    [branches, 32, [0, 62, 258, 416, 479, 675]],
    [graftStudy, 13.2, [0, 115, 230]],
  ]) {
    const nights = [];
    let n = 0;
    for (const { frame: f, pcm } of score(root)) {
      assert.equal(f.t, n++);
      if (f.night) nights.push(f.t);
      if (f.curtain) {
        assert.ok(pcm.every((x) => !x));
        continue;
      }
      assert.ok(f.gestures.every((g) => g.at === f.t));
      assert.ok(f.flight.every((g) => g.at > f.t));
      if (score === graftStudy)
        assert.ok(f.gestures.every((g) => g.id === GHOST && g.kind !== 'grain'));
    }
    assert.equal(n, duration * HZ);
    assert.deepEqual(nights, starts);
  }
});

test('Une main indépendante n’entend que les mesures de la table et ne peut pas jouer après la coupe', async () => {
  const { ouvrir } = await import('../atelier/place-vide/main.mjs');
  assert.throws(() => ouvrir(empty), /lignée/);
  const main = ouvrir(root);
  assert.throws(() => main.ecouter(401), /trames/);
  assert.throws(() => main.toucher('grain', 0, 0.7, -1), /Délai/);
  assert.throws(() => main.toucher('texte', 0), /invalide/);
  main.toucher('pince', 11, 0.83, 33);
  assert.throws(() => main.toucher('pince', 11, 0.83, 33), /doublon/);
  const { at, bars, ...rest } = main.ecouter(22);
  assert.equal(at, 22);
  assert.deepEqual(rest, {});
  assert.equal(bars.length, 3);
  assert.ok(bars.every((b) => b.length === 5));
  const suivante = main.couper();
  // The guest is the only contact due before block 36 (shortest arm).
  assert.deepEqual(suivante.gestes[0], { kind: 'pince', reed: 11, force: 0.83, at: 11 });
  assert.ok(suivante.gestes.slice(1).every((g) => g.at >= 36 - 22));
  assert.throws(() => main.ecouter(), /Rideau/);
  assert.throws(() => main.couper(), /Rideau/);
  assert.throws(() => main.toucher('halo', 1), /Rideau/);
  const autre = ouvrir(suivante);
  autre.ecouter(12);
  // Every inherited gesture except the guest still has to be in flight.
  // New decisions made in this room are allowed as well.
  const outgoing = autre.couper().gestes;
  for (const g of suivante.gestes.slice(1)) {
    const i = outgoing.findIndex(
      (h) => h.kind === g.kind && h.reed === g.reed && h.force === g.force && h.at === g.at - 12,
    );
    assert.notEqual(i, -1);
    outgoing.splice(i, 1);
  }
  assert.ok(outgoing.every((g) => g.at >= 36 - 12));
});
