import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Plate, Take, slot, listen, SR, MS, MIC, PIX, NACT } from '../atelier/oreille/feuille.mjs';
import { preflight, SEEDS, TRAIN, TEST } from '../atelier/oreille/appuis.mjs';
import { plan, encounter, freshB, sameWeights } from '../atelier/oreille/protocole.mjs';
import { piece } from '../atelier/oreille/piece.mjs';
const json = (name) =>
  JSON.parse(readFileSync(new URL('../atelier/oreille/' + name, import.meta.url)));

test('Une prise physique : la caméra et le premier échantillon voient le même déplacement, le réseau ne reçoit que son capteur', () => {
  const p = new Plate(TRAIN[0]),
    t = new Take(187),
    o = slot(p, 4, 187, 0.02, t);
  assert.equal(o.eye.length, PIX);
  assert.equal(o.ear.length, 7);
  assert.deepEqual(o.ear, listen(o.samples).ear);
  for (let i = 0; i < o.samples.length; i++)
    assert.ok(Math.abs(t.pcm[MS * i] - o.samples[i]) < 1e-6);
  for (let i = 0; i < t.frames.length; i++)
    assert.ok(Math.abs(t.frames[i][MIC] - o.samples[i * 40]) < 1e-10);
  const b = freshB(7),
    c = b.clone();
  b.observe(o);
  c.observe({ ear: o.ear });
  assert.deepEqual(b.h, c.h);
});

test('Avant apprentissage : même dépense de force, au moins deux meilleurs contacts, appuis neufs distincts', () => {
  const z = preflight();
  assert.equal(z.forceBudget.length, NACT);
  assert.ok(z.forceBudget.every((v) => Math.abs(1 - v) < 1e-12));
  assert.ok(new Set(z.optimalTickets).size > 1);
  assert.ok(z.pinID.right / z.pinID.total > 0.9);
  assert.ok(z.supportsSeparation > 0.06);
  assert.equal(TEST.length, 6);
});

test('Un clone conserve les poids, pas le souvenir court ; gel et bande fidèle sont de vrais témoins', () => {
  const s = 23,
    p = plan(s, 24, TRAIN),
    duo = encounter(s, p, { record: true }),
    clone = duo.b.clone();
  assert.ok(sameWeights(duo.b, clone));
  assert.ok(clone.h.every((v) => v === 0));
  assert.notStrictEqual(clone.weights[0], duo.b.weights[0]);
  const tape = encounter(s, p, { a: null, tape: duo.raw }),
    motors = encounter(s, p, { a: null, motors: duo.actions });
  assert.ok(sameWeights(tape.b, duo.b));
  assert.ok(sameWeights(motors.b, duo.b));
  assert.deepEqual(motors.responses, duo.responses);
  assert.ok(sameWeights(encounter(s, p, { adaptB: false }).b, freshB(s)));
});

test('La troisième ne reçoit aucun poids de sa partenaire ; une bande décalée n’est pas sa bande fidèle', () => {
  const p = plan(71, 44, TRAIN),
    d = encounter(19, p, { record: true });
  assert.ok(!sameWeights(d.b, encounter(19, p, { a: null, tape: d.raw, shift: 7 }).b));
  const a = d.b.clone(),
    c = freshB(981);
  const before = a.clone();
  encounter(19, p, { a, b: c, adaptA: false });
  assert.ok(sameWeights(a, before));
  assert.ok(!sameWeights(a, c));
  assert.ok(!sameWeights(c, freshB(981)));
});

test('Pas de coda cachée : onde différentielle au même gain, zéro exact pour la même prise', () => {
  const { pcm, frames, spans, stats, zero } = piece(19),
    index = (k) => Math.round((spans[k][0] * SR) / 1000);
  const a = index('empreinte'),
    b = index('temoin'),
    d = index('reste');
  let sq = 0;
  for (let i = 0; i < zero.pcm.length; i++) {
    const ref = pcm[a + i] - pcm[b + i];
    assert.ok(Math.abs(pcm[d + i] - ref) < 3e-7);
    assert.equal(zero.pcm[i], 0);
    sq += ref * ref;
  }
  assert.ok(sq > 0);
  assert.equal(pcm.length / SR, frames.length / 25);
  const field = (k) => frames[spans[k][0] / 40 + 8];
  field('reste').forEach((v, j) =>
    assert.ok(Math.abs(v - (field('empreinte')[j] - field('temoin')[j])) < 1e-12),
  );
  const fixed = json('tirage.json');
  assert.deepEqual(stats.actions, fixed.actions);
  assert.deepEqual(stats.spans, fixed.spans);
  assert.equal(stats.nullPeak, 0);
  assert.ok(stats.peak < 0.79);
  assert.equal(stats.distinct, 14);
});

test('Toutes les graines annoncées, y compris les résultats négatifs, figurent au relevé', () => {
  const r = json('mesures.json');
  assert.deepEqual(
    r.rows.map((x) => x.seed),
    SEEDS,
  );
  assert.ok(
    r.rows.every((x) => x.intervention.nullChanges === 0 && x.frozenExact && x.replayExact),
  );
  assert.ok(r.ecarts.duoMoinsSeule.negatives > 0);
  assert.equal(r.interventions.n, 1080);
});
