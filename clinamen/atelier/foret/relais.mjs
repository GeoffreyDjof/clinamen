// A one-night instrument for a travelling player. The player gets ten
// windows of sound (not ancestors, graph, forecast, or the other player's
// words). Only its escaped fruit is written to standard output.
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { Chambre } from './chambre.mjs';
import { fruit, vivant } from './fruit.mjs';
import { MODELS, schema, strokes } from '../place-vide/invites.mjs';

const delais = [8, 17, 29, 43, 71],
  coupes = [10, 20, 35, 55, 80];
const forme = {
  ...schema,
  required: [...schema.required, 'depart', 'coupe'],
  properties: {
    ...schema.properties,
    depart: { type: 'integer', enum: delais },
    coupe: { type: 'integer', enum: coupes },
  },
};
function lettre(obs) {
  return `Improvise a last breath with three small learning machines, then stop the room. One clock unit is 40 ms. You decide the first attack 'depart' and the closing instant 'coupe', both counted from NOW. Any attack at or beyond this cut will be passed to another player, only the unplayed ones. You may instead fall silent. Your contacts: pince (pluck), peau (drum), grain (dust), halo (sing), trait (bow), retient (damp), vide (abstain). Line: one to four strings, 0 low to 11 high, space in clock units, force 1 to 5. Here are the only sounds you have received: [low,mid,high,energy,change,brightness] every 400 ms from oldest to newest, 0..99: ${JSON.stringify(obs)}. Return one JSON gesture.`;
}
async function local(model, obs) {
  if (!MODELS.includes(model)) throw Error('Modèle non prévu.');
  const res = await fetch('http://127.0.0.1:11434/api/generate', {
    method: 'POST',
    redirect: 'error',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: lettre(obs),
      format: forme,
      stream: false,
      keep_alive: 0,
      options: { num_ctx: 1536, num_predict: 122, temperature: 0.89 },
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw Error(`Ollama ${res.status}`);
  return JSON.parse((await res.json()).response);
}
export function passage(source, seed) {
  const f = fruit(source);
  if (!vivant(f)) throw Error('Éteint : personne à consulter.');
  const c = new Chambre(seed, [f], { souche: true });
  const oreille = [];
  for (let i = 0; i < 10; i++) {
    const fenetre = Array(6).fill(0);
    for (let j = 0; j < 10; j++) c.pas().sensory.forEach((v, k) => (fenetre[k] += 9.9 * v));
    oreille.push(fenetre.map(Math.round));
  }
  return {
    oreille,
    repondre(choix) {
      if (c.at !== 100 || !delais.includes(choix?.depart) || !coupes.includes(choix?.coupe))
        throw Error('Décision illisible ou déjà jouée.');
      for (const g of strokes(choix, 6, choix.depart))
        if (g.kind !== 'vide' && !c.proposer(g, g.at)) throw Error('Pas de place.');
      for (let i = 0; i < choix.coupe; i++) c.pas();
      return c.couper();
    },
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = process.argv[2],
    seed = randomInt(2 ** 32);
  const f = fruit(JSON.parse(readFileSync(0, 'utf8')));
  if (!vivant(f)) console.log(JSON.stringify(f));
  else {
    const main = passage(f, seed),
      choix = await local(model, main.oreille);
    const suite = main.repondre(choix);
    console.error(JSON.stringify({ model, seed, oreille: main.oreille, choix }));
    console.log(JSON.stringify(suite));
  }
}
