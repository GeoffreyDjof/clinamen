// A chair for a live text agent. No connection to a model provider, no eval.
import { KINDS } from './table.mjs';
const base = `http://127.0.0.1:${Number(process.env.PORT || 4163)}`;
const [what, line, offset = '10', space = '8', pressure = '.65'] = process.argv.slice(2);
const r = await fetch(base + '/ecouter');
if (!r.ok) throw Error('salle fermée');
const state = await r.json();
console.log(
  `Écoute jusqu’à ${(state.at / state.hz).toFixed(2)} s · grave médium aigu ensemble attaques (0…9, par 400 ms)`,
);
console.log(state.bars.map((b) => b.join('')).join(' / '));
if (what) {
  let start = state.at + Number(offset),
    pack;
  if ((what === 'part' || what === 'revient') && ['0', '1', '2'].includes(line))
    pack = [{ id: Number(line), at: start, away: what === 'part' }];
  else if (KINDS.includes(what) && line)
    pack = line
      .split(',')
      .map((x, i) => ({
        at: start + i * Number(space),
        id: 5,
        kind: what,
        reed: Number(x),
        force: Number(pressure),
      }));
  else
    throw Error(
      'entrer.mjs [pince|halo|grain|peau|retient|vide|trait 1,5,3 délai espacement force] ou [part|revient 0..2]',
    );
  const post = await fetch(base + '/geste', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Clinamen': state.session },
    body: JSON.stringify(pack),
  });
  console.log(await post.text());
  if (!post.ok) process.exitCode = 1;
}
