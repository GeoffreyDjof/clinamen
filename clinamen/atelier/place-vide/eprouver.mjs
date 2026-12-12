import { Scene, partition } from './scene.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { HZ } from './table.mjs';
import assert from 'node:assert/strict';
const path = process.argv[2] ?? new URL('./premiere.json', import.meta.url);
const doc = JSON.parse(readFileSync(path));
const seeds = [7, 11, 19, 23, 31, 43, 53, 71, 83, 97, 109, 127];
const at = 300;
const click = { id: 5, at, kind: 'pince', reed: 7, force: 0.87 };
const signature = (events) =>
  events
    .filter((g) => g.id < 3)
    .map((g) => `${g.id}:${g.kind}:${g.reed}`)
    .join(',');
function probe(seed, options) {
  // Keep pressure and timing out of the categorical count. A change in level
  // alone or a lingering reverberation is never scored as a new contact.
  const a = new Scene(seed, options),
    b = new Scene(seed, options);
  let first = null,
    changed = 0,
    total = 0,
    step = partition([click]);
  for (let t = 0; t < at + HZ * 8; t++) {
    const x = step(a),
      y = b.tick();
    const sa = signature(x.frame.gestures),
      sb = signature(y.frame.gestures);
    if (t <= at) assert.equal(sa, sb);
    if (t < at) assert.deepEqual(x.pcm, y.pcm);
    if (sa !== sb) {
      first ??= t - at;
      changed++;
    }
    if (t > at && (sa || sb)) total++;
  }
  return { seed, first, changed, total };
}
function ablation(options) {
  const rows = seeds.map((seed) => probe(seed, options));
  return {
    react: rows.filter((r) => r.first !== null).length,
    changed: rows.reduce((s, r) => s + r.changed, 0),
    rows,
  };
}
function receipt(doc) {
  const hash = createHash('sha256');
  let a = new Scene(doc.seed, { spore: doc.spore }),
    b = new Scene(doc.seed, { spore: doc.spore }),
    same = partition(doc.events);
  let missed =
    doc.events.find((g) => g.id === 5 && g.kind !== 'vide') ?? doc.events.find((g) => g.id === 3);
  const less = partition(doc.events.filter((g) => g !== missed));
  let first = null,
    changed = 0,
    counts = Array(doc.spore ? 8 : 7).fill(0),
    silences = 0,
    peak = 0,
    power = 0,
    accepted = 0;
  let awayFrames = 0,
    loss = 0,
    nullLoss = 0,
    n = 0,
    aPrevious;
  for (let t = 0; t < doc.ticks; t++) {
    const { pcm, frame } = same(a),
      z = less(b).frame;
    hash.update(pcm);
    for (let x of pcm) {
      peak = Math.max(peak, Math.abs(x));
      power += x * x;
    }
    for (const e of frame.gestures) {
      if (e.kind === 'vide') silences++;
      else counts[e.id]++;
    }
    if (frame.away.some(Boolean)) awayFrames++;
    if (t >= 100)
      for (let [i, [pred]] of frame.traces.entries()) {
        loss += (pred - aPrevious[i]) ** 2;
        nullLoss += aPrevious[i] ** 2;
        n++;
      }
    aPrevious = frame.ear;
    if (signature(frame.gestures) !== signature(z.gestures)) {
      first ??= { at: t, before: signature(frame.gestures), after: signature(z.gestures) };
      changed++;
    }
  }
  const digest = hash.digest('hex');
  assert.equal(digest, doc.sha256);
  for (let inv of doc.invitations)
    if (inv.status === 'reçu') {
      accepted++;
      assert.ok(inv.received <= inv.target);
      if (inv.target < doc.ticks)
        assert.ok(
          doc.events.some((e) => e.at === inv.target && doc.models[e.id - 3] === inv.model),
        );
    }
  return {
    counts,
    silences,
    sha256: digest,
    peak: peak / 32768,
    rms: Math.sqrt(power / (doc.ticks * 2048)) / 32768,
    accepted,
    missed,
    first,
    changed,
    awayFrames,
    loss: loss / n,
    zeroBaseline: nullLoss / n,
  };
}
const result = {
  tickMs: 40,
  intervention: click,
  window: '8 s',
  hearing: ablation({}),
  deaf: ablation({ deaf: true }),
  frozen: ablation({ plastic: false }),
};
assert.equal(result.deaf.react, 0);
result.premiere = receipt(doc);
if (!process.argv[2])
  writeFileSync(new URL('./mesures.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(
  'Modifications des mains rapides (hauteur / geste / frappe) après une pince :',
  Object.entries(result)
    .filter(([, v]) => v?.rows)
    .map(([k, r]) => `${k} ${r.react}/12, ${r.changed} trames`),
);
if (result.premiere) console.log(JSON.stringify(result.premiere));
