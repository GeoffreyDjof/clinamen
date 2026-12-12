// A single local clock. The forest grows even with zero listeners. No code,
// files, model names or external addresses are accepted from the audience.
import { createServer } from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, unlinkSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { Bois } from './bois.mjs';
import { MS } from '../place-vide/table.mjs';

const MAX = 512 * 1024;
export function charger(file) {
  if (statSync(file).size > MAX) throw Error('Document trop volumineux.');
  return JSON.parse(readFileSync(file, 'utf8'));
}
function remplacer(file, sol) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  writeFileSync(tmp, JSON.stringify(sol) + '\n', { flag: 'wx', flush: true, mode: 0o600 });
  try {
    renameSync(tmp, file);
  } catch (e) {
    unlinkSync(tmp);
    throw e;
  }
}
export async function scene({
  bois,
  port = 4188,
  salle,
  nuits = 0,
  noter = () => {},
  journal = () => {},
}) {
  const sieges = new Set(),
    session = randomUUID();
  const limite = nuits ? bois.nuit + nuits : Infinity;
  let origine,
    terminee = false,
    timer,
    finir,
    places = 0,
    retards = 0,
    prochainDepot = 0;
  const fin = new Promise((resolve) => {
    finir = resolve;
  });
  const mesures = [];
  const server = createServer(async (req, res) => {
    const repondre = (code, data) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(data));
    };
    if (
      !origine ||
      req.headers.host !== new URL(origine).host ||
      (req.headers.origin && req.headers.origin !== origine) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return repondre(403, 'Hors salle.');
    if (req.method === 'GET') {
      if (req.url === '/') {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Frame-Options': 'DENY',
        });
        return res.end(String(salle).replace('<html lang="fr">', '<html lang="fr" data-direct>'));
      }
      if (req.url === '/ecouter')
        return repondre(200, {
          session,
          nuit: bois.nuit,
          t: bois.t,
          jeu: !!bois.chambre,
          mesures,
          veille: bois.places.length,
        });
      // A cutting, not a transfer: the original keeps its appointment.
      if (req.url === '/bouture')
        return repondre(bois.places.length ? 200 : 404, bois.places[0]?.fruit ?? null);
      if (req.url === '/plateau') {
        if (sieges.size >= 8) return repondre(503, 'Complet.');
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-store',
          'X-Accel-Buffering': 'no',
        });
        res.write(': bois\n\n');
        sieges.add(res);
        places++;
        res.on('close', () => sieges.delete(res));
        return;
      }
    }
    if (req.url !== '/toucher' && req.url !== '/planter') return repondre(404, 'Inconnu.');
    if (
      req.method !== 'POST' ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['x-clinamen'] !== session
    )
      return repondre(403, 'Relire /ecouter.');
    const taille = Number(req.headers['content-length']);
    if (!Number.isInteger(taille) || taille < 2 || taille > 16384)
      return repondre(413, 'Trop grand.');
    let action;
    try {
      const parts = [];
      for await (const chunk of req) parts.push(chunk);
      action = JSON.parse(Buffer.concat(parts).toString('utf8'));
    } catch {
      return repondre(400, 'Illisible.');
    }
    if (terminee || bois.t < prochainDepot) return repondre(429, 'Attendre.');
    if (req.url === '/planter') {
      try {
        bois.planter(action);
      } catch {
        return repondre(422, 'Fruit vide, illisible ou plus de place.');
      }
    } else {
      if (
        !bois.chambre ||
        action?.nuit !== bois.nuit ||
        !Number.isSafeInteger(action.at) ||
        !bois.toucher(action, action.at - bois.t, action.cote)
      )
        return repondre(409, 'Contact refusé.');
    }
    prochainDepot = bois.t + 3;
    repondre(201, { t: bois.t });
  });
  server.requestTimeout = 4000;
  server.headersTimeout = 4000;
  server.maxConnections = 32;
  await new Promise((ok, non) => {
    server.once('error', non);
    server.listen(port, '127.0.0.1', ok);
  });
  origine = `http://127.0.0.1:${server.address().port}`;
  function fermer(erreur) {
    if (terminee) return;
    terminee = true;
    clearTimeout(timer);
    try {
      const bilan = bois.couper();
      if (bilan) journal(bilan);
      noter(bois.sauver());
    } catch (e) {
      erreur ??= e;
    }
    for (const s of sieges) s.end('event: fin\ndata: {}\n\n');
    server.close(() => finir({ erreur, places, retards, t: bois.t }));
    server.closeAllConnections();
  }
  let prochain = performance.now();
  function avancer() {
    if (terminee) return;
    try {
      const bloc = bois.pas();
      if (!bloc) return fermer();
      const { frame, pcm, bilan, debut } = bloc;
      if (debut) mesures.length = 0;
      if (frame.t % 5 === 0) {
        mesures.push(frame.ear.map((v) => Math.round(99 * v)));
        if (mesures.length > 20) mesures.shift();
      }
      if (sieges.size) {
        const ligne = `data: ${JSON.stringify({ frame, pcm: Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).toString('base64') })}\n\n`;
        for (const s of sieges) {
          if (s.writableLength > MAX) {
            s.destroy();
            continue;
          }
          s.write(ligne);
        }
      }
      if (bilan) {
        journal(bilan);
        noter(bois.sauver());
        if (bois.nuit >= limite || bois.fini) return fermer();
      }
      prochain += MS;
      const maintenant = performance.now();
      if (prochain < maintenant - MS) {
        prochain = maintenant;
        retards++;
      }
      timer = setTimeout(avancer, Math.max(0, prochain - maintenant));
    } catch (e) {
      fermer(e);
    }
  }
  timer = setTimeout(avancer, 0);
  return { origine, fin, fermer };
}

async function lancer() {
  const { values: v } = parseArgs({
    options: {
      sol: { type: 'string' },
      source: { type: 'string' },
      nuits: { type: 'string', default: '0' },
      port: { type: 'string', default: '4188' },
    },
  });
  if (!v.sol || !/^\d+$/.test(v.nuits) || !Number.isSafeInteger(+v.nuits) || !/^\d+$/.test(v.port))
    throw Error(
      'Usage : node clairiere.mjs --sol jardin.json [--source fruit.json] [--nuits 6] [--port 4188]',
    );
  const verrou = v.sol + '.lock';
  writeFileSync(verrou, `${process.pid}\n`, { flag: 'wx', mode: 0o600 });
  try {
    let bois;
    if (v.source) {
      bois = new Bois(randomInt(2 ** 32), [charger(v.source)]);
      writeFileSync(v.sol, JSON.stringify(bois.sauver()) + '\n', { flag: 'wx', mode: 0o600 });
    } else bois = Bois.reprendre(charger(v.sol));
    if (bois.fini) {
      console.log('Forêt éteinte. Aucun réensemencement.');
      return;
    }
    const lieu = await scene({
      bois,
      port: +v.port,
      nuits: +v.nuits,
      salle: readFileSync(new URL('./salle.html', import.meta.url)),
      noter: (sol) => remplacer(v.sol, sol),
      journal: (b) => console.log(JSON.stringify(b)),
    });
    console.log(lieu.origine);
    for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => lieu.fermer());
    const { erreur, places, retards } = await lieu.fin;
    if (erreur) throw erreur;
    console.log({ places, retards, veille: bois.places.length });
  } finally {
    unlinkSync(verrou);
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await lancer();
