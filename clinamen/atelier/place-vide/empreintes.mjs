// Drop each external attack ONCE, never re-query the language models. Preserve
// past, future letters and random draws. Compare the other network outputs only.
import { Scene, partition } from './scene.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
import { HZ } from './table.mjs';
const source = JSON.parse(readFileSync(new URL('./premiere.json', import.meta.url)));
const base = partition(source.events),
  scene = new Scene(source.seed),
  truth = [],
  absent = [];
for (let i = 0; i < source.ticks; i++) {
  const { frame } = base(scene);
  truth.push(frame.gestures.filter((g) => g.id < 3));
  absent.push(frame.away.every(Boolean));
}
function describe(g) {
  return g ? [g.id, g.kind, g.reed] : null;
}
let rows = [];
for (let [n, e] of source.events.entries()) {
  if (e.id < 3 && !e.away) continue;
  const play = partition(source.events.filter((g) => g !== e));
  const altered = new Scene(source.seed);
  let first = null,
    different = 0,
    forceOnly = 0,
    until = Math.min(source.ticks, e.at + 1 + 8 * HZ);
  for (let t = 0; t < until; t++) {
    const { frame } = play(altered);
    if (t <= e.at) continue;
    for (let id = 0; id < 3; id++) {
      if (e.id === id) continue;
      const a = truth[t].find((g) => g.id === id),
        b = frame.gestures.find((g) => g.id === id);
      if (a?.kind !== b?.kind || a?.reed !== b?.reed) {
        different++;
        first ??= [t, describe(a), describe(b)];
      } else if (a?.force !== b?.force) forceOnly++;
    }
  }
  rows.push([
    n,
    e.at,
    e.id,
    e.kind || 'part',
    e.reed ?? null,
    until - e.at - 1,
    different,
    forceOnly,
    first,
  ]);
}
const voices = [0, 1, 2, 3, 4, 5].map((id) => {
  const a = rows.filter((r) => r[2] === id);
  const visible = a.filter((r) => !absent.slice(r[1] + 1, r[1] + 1 + r[5]).every(Boolean));
  return {
    id,
    observable: visible.length,
    tested: a.length,
    changed: a.filter((r) => r[6]).length,
    onlyForce: a.filter((r) => !r[6] && r[7]).length,
  };
});
writeFileSync(
  new URL('./empreintes.json', import.meta.url),
  JSON.stringify({
    columns: [
      'event',
      'at',
      'id',
      'kind',
      'reed',
      'window',
      'changed',
      'pressureOnly',
      'first [t, with, without]',
    ],
    voices,
    rows,
  }) + '\n',
);
console.log(
  voices,
  rows.filter((r) => r[2] === 5).map((r) => [r[1], r[6]]),
);
console.log(JSON.stringify(rows.filter((r) => r[6] && r[2] >= 3).slice(0, 8)));
