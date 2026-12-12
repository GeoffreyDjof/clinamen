import { createServer } from 'node:http';
import { randomUUID, createHash, randomInt } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, unlinkSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { remains, readSpore, MAX_BYTES } from './futurs.mjs';
import { Scene, valid, MAX_AHEAD } from './scene.mjs';
import { MS, HZ } from './table.mjs';
import { Invitations, prepare, MODELS, strokes } from './invites.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
function load(path) {
  const file = resolve(here, path);
  if (statSync(file).size > MAX_BYTES) throw Error('Spore trop volumineuse.');
  return readSpore(JSON.parse(readFileSync(file, 'utf8')));
}
function reserve(dir) {
  mkdirSync(dirname(dir), { recursive: true });
  try {
    mkdirSync(dir);
  } catch (e) {
    if (e.code === 'EEXIST') throw Error('Prise déjà enregistrée : choisir un autre dossier.');
    throw e;
  }
  const probe = join(dir, '.reservation');
  writeFileSync(probe, '', { flag: 'wx' });
  unlinkSync(probe);
}
// A single owner of time, with no route from a slow client back to the clock.
// Local rehearsal only: neither a public relay nor an Ollama proxy.
export async function openRoom({
  port = 4163,
  seed,
  spore,
  duration = 0,
  models = false,
  dir,
  log = console.log,
  invoke,
  html,
  opening,
} = {}) {
  if (spore !== undefined) {
    spore = readSpore(spore);
    if (!spore.gestes.length) throw Error('Spore vide : fin de lignée.');
    if (!dir || opening) throw Error('Une spore exige une prise et des loges fermées.');
  }
  if (dir) dir = resolve(here, dir);
  if (opening) opening = resolve(here, opening);
  if (seed === undefined) seed = spore ? randomInt(2 ** 32) : 53;
  if (
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65535 ||
    !Number.isInteger(duration) ||
    duration < 0 ||
    !Number.isSafeInteger(seed)
  )
    throw Error('port / durée / graine invalides');
  const scene = new Scene(seed, { spore }),
    session = randomUUID(),
    visitors = new Set(),
    actions = [],
    reports = [],
    pcmHash = createHash('sha256');
  const limit = duration ? duration * HZ : Infinity,
    archive = Boolean(dir),
    source = html ?? readFileSync(new URL('./salle.html', import.meta.url));
  let timer,
    origin,
    epoch,
    begin,
    closed = false,
    drift = 0,
    overruns = 0,
    peakClients = 0,
    framesSent = 0;
  let finish;
  const done = new Promise((resolve) => {
    finish = resolve;
  });
  const put = (events) => {
    if (closed) return 'fermé';
    if (!Array.isArray(events) || !events.length || events.length > 8) return 'invalide';
    const unique = new Set();
    for (let g of events) {
      if (!valid(g)) return 'invalide';
      if (g.at < scene.at) return 'tardif';
      if (
        g.at > scene.at + MAX_AHEAD ||
        (g.at >= limit && (!spore || g.id < 3 || g.kind === 'vide'))
      )
        return 'lointain';
      let key = `${g.id}:${g.at}`;
      if (unique.has(key) || scene.pending.get(g.at)?.some((h) => h.id === g.id)) return 'doublon';
      unique.add(key);
    }
    for (let g of events) {
      scene.offer(g);
      if (archive) actions.push(g);
    }
    return 'reçu';
  };
  const report = (x) => {
    if (archive) reports.push(x);
    log(
      `${x.model} @${x.from} → ${x.target}: ${x.status} ${x.latencyMs} ms ${x.g ? JSON.stringify(x.g) : ''}`,
    );
  };
  const guests = models ? new Invitations(put, report, invoke) : null;
  if (opening) {
    if (!models) throw Error('les loges demandent --modeles');
    for (const [i, name] of ['qwen', 'gemma'].entries()) {
      const g = JSON.parse(readFileSync(join(opening, name + '.json'), 'utf8'));
      const result = put(strokes(g, 3 + i, [8, 40][i]));
      if (result !== 'reçu') throw Error('ouverture ' + result);
      guests.last[3 + i] = { kind: g.kind, line: g.line, space: g.space, force: g.force };
    }
  }
  const stage = () => ({
    session,
    seed,
    hz: HZ,
    models: models ? MODELS : [],
    succession: Boolean(spore),
    ...scene.observation(),
  });
  const server = createServer(async (req, res) => {
    function answer(code, data) {
      if (res.writableEnded || res.destroyed) return;
      res.writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(data));
    }
    if (
      req.headers.host !== new URL(origin).host ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return answer(403, { status: 'hors salle' });
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    if (closed || epoch === undefined) return answer(503, { status: 'hors scène' });
    if (req.method === 'GET') {
      if (req.url === '/') {
        res.writeHead(302, { Location: '/direct' });
        res.end();
        return;
      }
      if (req.url === '/direct') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(source);
        return;
      }
      if (req.url === '/ecouter') return answer(200, stage());
      if (req.url === '/plateau') {
        if (visitors.size >= 12) return answer(503, { status: 'complet' });
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`event: salle\ndata: ${JSON.stringify(stage())}\n\n`);
        visitors.add(res);
        peakClients = Math.max(peakClients, visitors.size);
        res.on('close', () => visitors.delete(res));
        return;
      }
    }
    if (req.method !== 'POST' || req.url !== '/geste') return answer(404, {});
    if (req.headers['content-type'] !== 'application/json' || req.headers['x-clinamen'] !== session)
      return answer(403, { status: 'autre séance' });
    try {
      let text = '';
      for await (let chunk of req) {
        text += chunk;
        if (text.length > 4096) return answer(413, { status: 'trop long' });
      }
      const letters = JSON.parse(text);
      if (
        !Array.isArray(letters) ||
        !letters.length ||
        letters.length > 8 ||
        !letters.every((g) => valid(g) && [0, 1, 2, 5, 6].includes(g.id))
      )
        return answer(400, { status: 'invalide' });
      const safe = letters.map(({ at, id, away, kind, reed, force }) =>
        id < 3 ? { at, id, away } : { at, id, kind, reed, force },
      );
      let status = put(safe);
      if (status === 'reçu') log(`depuis la salle @${scene.at} : ${JSON.stringify(safe)}`);
      return answer(status === 'reçu' ? 202 : 409, { status, at: scene.at });
    } catch {
      return answer(400, { status: 'invalide' });
    }
  });
  function stop() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    guests?.close();
    for (let res of visitors) res.end('event: fin\ndata: {}\n\n');
    server.close();
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), 1000).unref();
    const receipt = {
      version: spore ? 2 : 1,
      ...(spore ? { spore } : {}),
      seed,
      ticks: scene.at,
      hz: HZ,
      models: models ? MODELS : [],
      opening: Boolean(opening),
      events: actions.filter((g) => g.at < scene.at),
      invitations: reports,
      sha256: pcmHash.digest('hex'),
      timing: {
        durationMs: Math.round(performance.now() - begin),
        lateFrames: overruns,
        maxLagMs: Math.round(drift * 100) / 100,
        peakClients,
        framesSent,
      },
    };
    if (dir) {
      const save = (name, data) =>
        writeFileSync(join(dir, name + '.json'), JSON.stringify(data, null, 2) + '\n', {
          flag: 'wx',
        });
      try {
        if (spore) {
          receipt.suite = remains(scene);
          save('spore', receipt.suite);
        }
        save('lettre', receipt);
      } catch (e) {
        // CLI prints the recoverable receipt, API still resolves `done`.
        receipt.erreur = e.message;
        log('Échec de la prise : ' + e.message);
      }
    }
    log(`Fin · ${scene.at} fenêtres · ${receipt.sha256} · ${JSON.stringify(receipt.timing)}`);
    finish(receipt);
  }
  function pump() {
    if (closed) return;
    let due = epoch + MS * scene.at,
      ms = performance.now();
    if (ms + 0.1 < due) {
      timer = setTimeout(pump, Math.max(1, due - ms));
      return;
    }
    if (scene.at >= limit) {
      stop();
      return;
    }
    const late = ms - due;
    if (late >= MS) overruns++;
    drift = Math.max(drift, late);
    // Don't turn a sleeping laptop or debugger pause into an accelerando.
    if (late > MS * 3) epoch += late;
    const { pcm, frame } = scene.tick();
    guests?.tick(scene);
    const bytes = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    pcmHash.update(bytes);
    if (visitors.size) {
      const payload = `id: ${frame.t}\ndata: ${JSON.stringify({ frame, audio: bytes.toString('base64') })}\n\n`;
      for (let res of visitors) {
        if (res.destroyed || res.writableLength > 128 * 1024) {
          visitors.delete(res);
          res.destroy();
          continue;
        }
        res.write(payload);
        framesSent++;
      }
    }
    timer = setTimeout(pump, Math.max(0, epoch + MS * scene.at - performance.now() - 1));
  }
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', ok);
  });
  try {
    if (dir) reserve(dir);
  } catch (e) {
    server.close();
    throw e;
  }
  origin = `http://127.0.0.1:${server.address().port}`;
  begin = epoch = performance.now();
  log(
    `Rideau · ${origin}/direct · graine ${seed} · ${models ? MODELS.join(' + ') : 'trois résidentes'} · Ctrl-C pour fermer`,
  );
  pump();
  return { origin, stop, done };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2),
    opt = (key, d) => {
      if (!args.includes(key)) return d;
      const v = args[args.indexOf(key) + 1];
      if (!v || v.startsWith('--')) throw Error('Argument manquant : ' + key);
      return v;
    };
  const spore = args.includes('--spore') ? load(opt('--spore')) : undefined;
  if (spore && (!spore.gestes.length || !args.includes('--prise') || args.includes('--loges')))
    throw Error('Indiquer une spore non vide et --prise, sans --loges.');
  let models = args.includes('--modeles');
  if (models) {
    console.log('Préparation des deux invitées déjà installées…');
    try {
      await prepare();
    } catch (e) {
      console.warn(
        `Préparation incomplète : ${e.message}. Pas de doublure ; les résidentes continuent.`,
      );
    }
  }
  const room = await openRoom({
    spore,
    seed: args.includes('--graine') ? Number(opt('--graine')) : undefined,
    port: Number(opt('--port', 4163)),
    duration: Number(opt('--secondes', 0)),
    dir: opt('--prise', undefined),
    opening: opt('--loges', undefined),
    models,
  });
  process.once('SIGINT', room.stop);
  process.once('SIGTERM', room.stop);
  const receipt = await room.done;
  if (receipt.erreur) {
    console.error(JSON.stringify(receipt));
    process.exitCode = 1;
  } else if (receipt.suite)
    console.log(`${receipt.suite.gestes.length} geste(s) transmis · spore.json`);
}
