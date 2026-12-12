// Épreuve destructrice limitée à un nouveau fichier temporaire et à ses deux
// processus enfants, n'ouvre aucun port sur le réseau.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { setTimeout as attendre } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { reserve, premierHiver } from './reserve.mjs';
const d = mkdtempSync(join(tmpdir(), 'clinamen-coupure-')),
  fichier = join(d, 'epreuve.sqlite');
const script = fileURLToPath(new URL('./serveur.mjs', import.meta.url));
let enfant;
async function entrer() {
  enfant = spawn(process.execPath, [script], {
    env: { SOL: fichier, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const l = createInterface({ input: enfant.stdout });
  const [ligne] = await Promise.race([
    once(l, 'line'),
    once(enfant, 'exit').then(() => {
      throw Error('Échec au démarrage.');
    }),
  ]);
  const { port } = JSON.parse(ligne);
  return async () =>
    (await fetch(`http://127.0.0.1:${port}/etat`, { signal: AbortSignal.timeout(2500) })).json();
}
async function sortir(signal) {
  if (!enfant || enfant.exitCode !== null || enfant.signalCode !== null) return;
  const fini = once(enfant, 'exit');
  enfant.kill(signal);
  await fini;
  enfant = null;
}
try {
  const depart = premierHiver();
  reserve(fichier, depart).fermer();
  const premiere = await entrer();
  await attendre(13100); // la première nuit a fini, aucun client n’a ouvert /flux
  let avant = await premiere();
  for (let i = 0; i < 200 && (!avant.jeu || avant.t - avant.hiver < 10); i++) {
    await attendre(80);
    avant = await premiere();
  }
  assert.ok(avant.jeu && avant.hiver > depart.t);
  await sortir('SIGKILL');
  const temoin = reserve(fichier);
  const t = temoin.bois.t;
  temoin.fermer();
  const seconde = await entrer(),
    apres = await seconde();
  console.log({ avant, t, apres });
  assert.equal(t, avant.hiver);
  assert.equal(apres.hiver, t);
  assert.ok(apres.t >= t && apres.t < t + 25);
  await sortir('SIGTERM');
} finally {
  await sortir('SIGKILL');
  rmSync(d, { recursive: true, force: true });
}
