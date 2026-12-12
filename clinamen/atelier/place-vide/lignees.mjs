// A small garden, not a population estimate. All pairs get fresh tables,
// identical on both sides of each generation, never a seed from a parent.
import { readFileSync, writeFileSync } from 'node:fs';
import { grow as play, siblings } from './coupe.mjs';
import { fromPremiere } from './invites.mjs';
import { hashChaine } from '../../src/hasard.js';

const root = fromPremiere(JSON.parse(readFileSync(new URL('./premiere.json', import.meta.url))));
const { earlier, later, graft } = siblings(root);
const options = { jeu: {}, poidsFixes: { plastic: false }, sansCapteurs: { deaf: true } };
const controls = {};
for (const [mode, opt] of Object.entries(options)) {
  controls[mode] = [earlier, later, graft].map((z) => play(z, 31, 177, opt).gestes);
}
// After > 96 ticks all inputs from a previous resident-only room have
// expired. We compare NEW outgoing decisions, not the original grain.
const shape = (z) => JSON.stringify(z.gestes.map((g) => [g.at, g.reed, g.kind]));
const pairs = [7, 11, 19, 23, 31, 43, 53, 71, 83, 97, 109, 127];
const trial = {};
for (const [mode, opt] of Object.entries(options)) {
  trial[mode] = pairs.map((id) => {
    let a = earlier,
      b = later,
      row = '';
    for (let i = 0; i < 6; i++) {
      const seed = hashChaine('nuit', id, i);
      a = play(a, seed, 177, opt);
      b = play(b, seed, 177, opt);
      row +=
        !a.gestes.length || !b.gestes.length
          ? 'x'
          : shape(a) !== shape(b)
            ? '+'
            : JSON.stringify(a) !== JSON.stringify(b)
              ? 'f'
              : '=';
    }
    return row;
  });
  console.log(mode, trial[mode].join(' '));
}
writeFileSync(
  new URL('./lignees.json', import.meta.url),
  JSON.stringify({ earlier, later, graft, controls, pairs, trial }, null, 2) + '\n',
);
