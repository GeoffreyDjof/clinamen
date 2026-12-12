import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';
import { ouvrir } from './serveur.mjs';
import { reserve, premierHiver } from './reserve.mjs';
import { Bois } from '../foret/bois.mjs';
import { Echo } from './echo.mjs';

function base(t) {
  const d = mkdtempSync(join(tmpdir(), 'clinamen-serveur-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return join(d, 'bois.db');
}
async function lancer(t, sol = premierHiver()) {
  const fichier = base(t);
  reserve(fichier, sol).fermer();
  const s = await ouvrir({ fichier, limite: 1 });
  t.after(async () => {
    s.fermer();
    assert.equal((await s.fin).erreur, undefined);
  });
  return (chemin, params) => fetch(`http://127.0.0.1:${s.port}${chemin}`, params);
}
test('la salle reste ouverte sur une extinction, même sans modèle ou signal', async (t) => {
  const requete = await lancer(t, new Bois(53).sauver());
  assert.equal((await requete('/')).status, 200);
  assert.equal((await requete('/sante')).status, 200);
  assert.equal((await (await requete('/etat')).json()).fin, true);
  assert.equal((await requete('/flux')).status, 410);
  assert.equal((await requete('/fruit')).status, 404);
});
test('une base cassée ne peut ni être lue ni être écrasée au démarrage', async (t) => {
  const db = base(t);
  writeFileSync(db, 'invalide');
  await assert.rejects(ouvrir({ fichier: db }));
  assert.throws(() => reserve(db, premierHiver()));
});
test('pas de route de jeu, de fichier de travail ni de lecture du sol ; une copie possible', async (t) => {
  const requete = await lancer(t);
  for (const path of [
    '/toucher',
    '/planter',
    '/ecouter',
    '/veille.sqlite',
    '/atelier/veille/serveur.mjs',
    '/SOL',
    '/atelier/foret/temoins/hiver-long.json',
  ]) {
    const r = await requete(path);
    assert.equal(r.status, 404);
    await r.text();
  }
  assert.equal((await requete('/planter', { method: 'POST', body: '{}' })).status, 405);
  const a = await requete('/fruit');
  assert.equal((await a.json()).format, 'clinamen/spore-2');
  const b = await requete('/');
  assert.match(b.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(await b.text(), /Le bois dort debout/);
});
test('horloge sans écoute, vrai flux SSE, une place, abandon puis nouvelle entrée', async (t) => {
  const requete = await lancer(t);
  const date = async () => (await (await requete('/etat')).json()).t;
  const t0 = await date();
  await attendre(260);
  assert.ok((await date()) > t0 + 2);
  const prendre = async () => {
    const r = await requete('/flux', { signal: AbortSignal.timeout(3500) });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /event-stream/);
    const flux = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let attente = '';
    const lire = async () => {
      while (!attente.includes('\n\n')) {
        const { value, done } = await flux.read();
        assert.ok(!done);
        attente += value;
      }
      const p = attente.indexOf('\n\n'),
        brut = attente.slice(0, p);
      attente = attente.slice(p + 2);
      return JSON.parse(brut.match(/^data: (.*)$/m)[1]);
    };
    const x = await lire();
    assert.ok(x.plan);
    const echo = new Echo();
    echo.recevoir(x);
    const y = await lire();
    echo.recevoir(y);
    assert.equal(x.t + 1, y.t);
    return { t: y.t, partir: () => flux.cancel() };
  };
  const a = await prendre();
  assert.equal((await requete('/flux')).status, 503);
  await a.partir();
  await attendre(180);
  const b = await prendre();
  assert.ok(b.t > a.t);
  await b.partir();
});
