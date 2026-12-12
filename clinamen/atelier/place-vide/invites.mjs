import { MAX_AHEAD, readSpore } from './futurs.mjs';
import { KINDS, HZ } from './table.mjs';
export const MODELS = ['qwen2.5:3b', 'gemma3:12b'];
export const DELAY = 90,
  PERIOD = 156;
const tone = { type: 'integer', enum: Array.from({ length: 12 }, (_, i) => i) };
export const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'line', 'space', 'force'],
  properties: {
    kind: { type: 'string', enum: KINDS },
    line: { type: 'array', items: tone, minItems: 1, maxItems: 4 },
    space: { type: 'integer', enum: [3, 5, 8, 13, 19, 24] },
    force: { type: 'integer', enum: [1, 2, 3, 4, 5] },
  },
};
// No message board and no future attacks. The models see envelopes of the
// actual shared stereo output, never the notes, attendance, or other prompts.
export function prompt(id, obs, last) {
  return `You are improvising live in a shared acoustic chamber. ${id === 3 ? 'You carve a small crack of bright sound and leave it open.' : 'You listen for what is disappearing, play the other side of it.'} No regular accompaniment. Invent a brief physical gesture OR choose vide to leave room. Respond to what changed in the room. You may repeat a fragment you just played but break a pattern if it persists. Your instrument: strings numbered 0..11 from darkest to brightest. "kind": peau = skin, pince = pluck, grain = crumbling, halo = long singing, trait = bow, retient = damp strings already sounding, vide = deliberate silence. "line": 1 to 4 string numbers. "space": 3,5,8,13,19 or 24 units of 40 ms between them. "force": 1 (barely touch) to 5 (strong). Return one JSON gesture. Your previous choice: ${JSON.stringify(last ?? null)}. What you can hear: [low,middle,high,total,new attacks] from 0 to 9, every 400 ms, oldest first: ${JSON.stringify(obs.bars)}`;
}
export function strokes(p, id, at) {
  if (
    !p ||
    !KINDS.includes(p.kind) ||
    !Array.isArray(p.line) ||
    p.line.length < 1 ||
    p.line.length > 4 ||
    !p.line.every((x) => Number.isInteger(x) && x >= 0 && x < 12) ||
    !schema.properties.space.enum.includes(p.space) ||
    !schema.properties.force.enum.includes(p.force)
  )
    throw Error('réponse hors du geste');
  return (p.kind === 'vide' ? [0] : p.line).map((reed, j) => ({
    at: at + j * p.space,
    id,
    kind: p.kind,
    reed,
    force: Math.round((0.23 + 0.14 * p.force) * (1 - 0.105 * j) * 100) / 100,
  }));
}
export async function playModel(id, obs, last, signal) {
  let model = MODELS[id - 3];
  if (!model) throw Error('siège sans modèle');
  const r = await fetch('http://127.0.0.1:11434/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: prompt(id, obs, last),
      format: schema,
      stream: false,
      keep_alive: '45s',
      options: { num_ctx: 2048, num_predict: 84, temperature: 0.89 },
    }),
    signal,
  });
  if (!r.ok) throw Error(`Ollama ${r.status}`);
  const data = await r.json();
  let g = JSON.parse(data.response);
  strokes(g, id, 0);
  return { g, ms: Math.round(data.total_duration / 1e6) };
}
export async function prepare() {
  for (let model of MODELS) {
    const r = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, stream: false, keep_alive: '45s', options: { num_ctx: 2048 } }),
      signal: AbortSignal.timeout(90000),
    });
    if (!r.ok) throw Error(`${model} indisponible : ${r.status}`);
    await r.json();
  }
}

export class Invitations {
  constructor(send, report, invoke = playModel) {
    this.send = send;
    this.report = report;
    this.invoke = invoke;
    this.last = {};
    this.active = new Map();
    this.closed = false;
  }
  tick(scene) {
    for (let id of [3, 4]) {
      if (scene.at % PERIOD !== [41, 119][id - 3] || this.active.has(id)) continue;
      const obs = scene.observation(),
        target = obs.at + DELAY,
        controller = new AbortController();
      this.active.set(id, controller);
      const timer = setTimeout(() => controller.abort(), (DELAY / HZ) * 1000);
      let t0 = performance.now();
      const finish = (status, extra = {}) => {
        if (!this.closed)
          this.report({
            model: MODELS[id - 3],
            from: obs.at,
            target,
            received: scene.at,
            latencyMs: Math.round(performance.now() - t0),
            status,
            ...extra,
          });
      };
      this.invoke(id, obs, this.last[id], controller.signal)
        .then(({ g, ms }) => {
          if (this.closed) return;
          if (controller.signal.aborted || scene.at > target) {
            finish('tardif');
            return;
          }
          const events = strokes(g, id, target);
          let state = this.send(events);
          if (state === 'reçu') this.last[id] = g;
          finish(state, { g, computeMs: ms, bars: obs.bars });
        })
        .catch((e) =>
          finish(controller.signal.aborted ? 'tardif' : 'indisponible', {
            reason: String(e.message).slice(0, 100),
          }),
        )
        .finally(() => {
          clearTimeout(timer);
          this.active.delete(id);
        });
    }
  }
  close() {
    this.closed = true;
    for (let c of this.active.values()) c.abort();
    this.active.clear();
  }
}

// The v1 server refused entire phrases crossing the curtain. Only the
// strictly future suffix of a timely, otherwise admissible phrase qualifies.
export function fromPremiere(doc) {
  if (doc.version !== 1 || doc.hz !== HZ || !Number.isSafeInteger(doc.ticks) || doc.ticks < 1)
    throw Error('Lettre v1 attendue');
  const gestes = [];
  for (const { model, from, received, target, status, g } of doc.invitations) {
    const i = MODELS.indexOf(model);
    if (
      status !== 'lointain' ||
      i < 0 ||
      ![from, received, target].every(Number.isSafeInteger) ||
      from < 0 ||
      target !== from + DELAY ||
      received < from ||
      received >= doc.ticks ||
      received > target
    )
      continue;
    const list = strokes(g, 3 + i, target);
    if (
      list.some(
        (x) =>
          x.at > received + MAX_AHEAD || doc.events.some((y) => y.at === x.at && y.id === x.id),
      )
    )
      continue;
    for (const { at, kind, reed, force } of list)
      if (at >= doc.ticks && kind !== 'vide')
        gestes.push({ at: at - doc.ticks, kind, reed, force });
  }
  return readSpore({ format: 'clinamen/spore-1', gestes });
}
