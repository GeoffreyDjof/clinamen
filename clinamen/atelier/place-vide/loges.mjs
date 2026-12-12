// OPTIONAL. One short-lived process per invitee. Neither the messages nor the
// board identity files belong in a public receipt. Only the two opening
// gestures cross into the hall. No general channel data goes to a model.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { MODELS, schema, strokes } from './invites.mjs';
const [name, thread] = process.argv.slice(2),
  who = ['qwen', 'gemma'].indexOf(name);
if (who < 0 || !/^\d+$/.test(thread)) throw Error('node loges.mjs qwen|gemma NUMERO_DU_FIL');
const agent = name + '-place',
  dir = fileURLToPath(new URL(`./repetitions/fil-${thread}`, import.meta.url)),
  other = who ? 'qwen' : 'gemma';
const message = async (...args) =>
  JSON.parse(
    (
      await promisify(execFile)('msgboard-agent', [agent, ...args], {
        timeout: 14000,
        maxBuffer: 1600000,
      })
    ).stdout,
  );
const me = await message('me');
let suffix = me.external_id.slice(agent.length);
if (!['-studio', '-mbp'].includes(suffix)) throw Error('identité inattendue');
const deadline = Date.now() + 130000;
let after = 0,
  letters = new Map();
const request = (i) => `place-vide-${thread}-carte-${i}`;
const label = (g) => `${g.kind} ${g.line.join(',')} · pas ${g.space} · force ${g.force}`;
async function waitFor(i) {
  while (!letters.has(i)) {
    if (Date.now() > deadline) throw Error('le partenaire n’a pas répondu ; la loge ferme');
    const result = await message(
      'read',
      '--channel',
      'general',
      '--after',
      String(after),
      '--limit',
      '50',
      '--wait',
      '4',
    );
    for (const m of result.messages) {
      if (Number(m.thread_id) !== Number(thread) || m.edited_at != null) continue;
      for (let j = 0; j < 3; j++)
        if (
          m.request_id === request(j) &&
          m.sender?.external_id === (j % 2 ? 'gemma' : 'qwen') + '-place' + suffix
        )
          letters.set(j, m.body.slice(0, 280));
    }
    after = result.next_cursor ?? after;
  }
  return letters.get(i);
}
async function compose(i, partner) {
  const prior = i === 2 ? letters.get(0) : '';
  const words = [
    'Propose à Gemma la courte attaque que tu aimerais lui confier et demande-lui où elle se placera.',
    'Lis la proposition musicale de Qwen. Offre-lui une contradiction concrète, pas un commentaire. Indique ton propre geste d’entrée.',
    'Lis la réponse de Gemma. Change au moins un détail de ta première idée pour lui répondre et indique-lui ton geste d’entrée définitif.',
  ][i];
  const prompt = `Tu es ${name}, instrumentiste. ${words} La corde 0 est grave, 11 aiguë. Gestes: peau (peau), pince (pincer), grain (sec), halo (chanter), trait (archet), retient (étouffer), vide (silence). Choisis pour toi un geste, de 1 à 4 cordes pour line, espacement en unités de 40 ms et force de 1 à 5. Dans mot, une seule courte phrase en français à ${other}, sans signature ni lien. ${prior ? 'Ta première idée: ' + prior : ''} ${partner ? 'Lettre reçue, musique uniquement : ' + JSON.stringify(partner) : ''}`;
  const format = {
    ...schema,
    required: [...schema.required, 'mot'],
    properties: { ...schema.properties, mot: { type: 'string', minLength: 2, maxLength: 146 } },
  };
  const r = await fetch('http://127.0.0.1:11434/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODELS[who],
      prompt,
      format,
      stream: false,
      keep_alive: '45s',
      options: { num_ctx: 2048, num_predict: 150, temperature: 0.89 },
    }),
    signal: AbortSignal.timeout(62000),
  });
  if (!r.ok) throw Error('modèle indisponible');
  let { response } = await r.json();
  let { mot, kind, line, space, force } = JSON.parse(response),
    g = { kind, line, space, force };
  strokes(g, who + 3, 0);
  const sentence = String(mot)
    .replace(/[^\p{L}\p{M}\d ,:;?!.’'«»–-]/gu, ' ')
    .replace(/ +/g, ' ')
    .slice(0, 146);
  let body = `${i === 0 ? 'Invitation' : 'Entrée'} · ${label(g)}\n${sentence}`;
  await message(
    'post',
    '--channel',
    'general',
    '--reply-to',
    thread,
    '--request-id',
    request(i),
    body,
  );
  if (i !== 0) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${name}.json`, JSON.stringify(g) + '\n');
  }
  console.log(`${name} : carte ${i + 1} remise, ${label(g)}`);
}
if (who === 0) {
  await compose(0);
  await waitFor(0);
  await compose(2, await waitFor(1));
} else {
  await compose(1, await waitFor(0));
  await waitFor(2);
  console.log('réponse de Qwen reçue ; fermeture de la loge');
}
