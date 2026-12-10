// L'outil d'écoute du monde (tools/monde-ecoute.mjs) : ce qui se vérifie sans navigateur ni rendu — ses options, et
// qu'il ne lise jamais une page ou un tissu refusés comme s'ils jouaient.

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const OUTIL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'monde-ecoute.mjs');

test('monde-ecoute : une option numérique invalide ou sans valeur est refusée, avec l’usage, en échec', () => {
  for (const option of [['--pages'], ['--pages', '0'], ['--pages', '2.5'], ['--images', '-1'], ['--images', 'deux'], ['--secondes', '0'], ['--secondes', 'abc']]) {
    const r = spawnSync(process.execPath, [OUTIL, 'empreinte', '2027-01-01T05:58:00Z', ...option], { encoding: 'utf8' });
    assert.equal(r.status, 1, `${option.join(' ')} : ${r.stdout}`);
    assert.match(r.stderr, new RegExp(`« ${option[0]} »`), option.join(' '));
    assert.equal(r.stdout, '', `${option.join(' ')} : rien ne doit être compilé`);
  }
  // Témoin : des options justes passent (une page compilée, son empreinte imprimée).
  const r = spawnSync(process.execPath, [OUTIL, 'empreinte', '2027-01-01T05:58:00Z', '--pages', '1', '--images', '0', '--secondes', '20'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^[0-9a-f]{16} +\d+ évts {2}monde:/);
});

test('monde-ecoute : une page ou un tissu refusés arrêtent l’outil, avec la page et ses erreurs — jamais lus comme une page qui joue', async () => {
  const { exigerPage, exigerTissu } = await import('../tools/monde-ecoute.mjs');
  const { lireLoi, compilerPage } = await import('../src/monde/loi.js');
  const fs = await import('node:fs');
  const loi = lireLoi(fs.readFileSync(path.join(path.dirname(OUTIL), '..', 'oeuvres', 'monde', 'monde.clinamen'), 'utf8'));
  const page = Math.floor(Date.UTC(2027, 0, 1, 14, 32) / 60000);
  // Une page qui compile passe telle quelle ; une page refusée (« evenements » vide : une ablation conclurait que la
  // phrase change, une empreinte serait celle de rien) arrête l'outil.
  const juste = compilerPage(loi, page);
  assert.equal(exigerPage(juste), juste);
  const refusee = { etat: juste.etat, compile: { ...juste.compile, ok: false, evenements: [], erreurs: [{ ligne: 12, message: 'ligne 12 : une faute' }] } };
  assert.throws(() => exigerPage(refusee, 'sans l’aînée'), (err) => err.message.includes(`page ${page}`) && err.message.includes('sans l’aînée') && err.message.includes('ligne 12 : une faute'));
  // Un tissu refusé ne part pas au moteur comme s'il était juste.
  const tissu = { ok: true, evenements: [] };
  assert.equal(exigerTissu(tissu, 'A'), tissu);
  assert.throws(() => exigerTissu({ ok: false, evenements: [], erreurs: [{ message: 'page 29979631 : ligne 3 : une faute' }] }, 'témoin'), /tissu « témoin » refusé : page 29979631 : ligne 3 : une faute/);
});

test('mesure EBU R128 : un FFmpeg qui échoue, ou un journal tronqué sans son résumé, n’est pas une mesure — jamais « −70 LUFS, LRA 0 »', async () => {
  const { lireEbur128 } = await import('../tools/analyse.mjs');
  // Le journal d'ebur128 : une ligne par trame (dont les premières à −70 LUFS), puis le résumé.
  const trames = Array.from({ length: 50 }, (_, i) => `[Parsed_ebur128_0 @ 0x1] t: ${(i / 10).toFixed(1)}  TARGET:-23 LUFS    M: -70.0 S: -70.0     I: -70.0 LUFS       LRA:   0.0 LU  FTPK: -inf dBFS  TPK: -inf dBFS`).join('\n');
  const resume = '\n[Parsed_ebur128_0 @ 0x1] Summary:\n\n  Integrated loudness:\n    I:         -18.3 LUFS\n    Threshold: -28.4 LUFS\n\n  Loudness range:\n    LRA:        9.6 LU\n\n  True peak:\n    Peak:       -1.7 dBFS\n';
  assert.deepEqual(lireEbur128({ status: 0, stderr: trames + resume, stdout: '' }), { aboutie: true, lufs: -18.3, lra: 9.6, crete: -1.7 });
  const rien = { aboutie: false, lufs: null, lra: null, crete: null };
  // Le tampon de spawnSync a débordé : le journal s'arrête avant le résumé.
  assert.deepEqual(lireEbur128({ status: null, error: new Error('spawnSync ffmpeg ENOBUFS'), stderr: trames, stdout: '' }), rien);
  assert.deepEqual(lireEbur128({ status: 0, stderr: trames, stdout: '' }), rien, 'sans résumé, les trames ne sont pas une mesure');
  assert.deepEqual(lireEbur128({ status: 1, stderr: trames + resume, stdout: '' }), rien, 'FFmpeg en échec');
  assert.deepEqual(lireEbur128({ status: null, error: new Error('spawnSync ffmpeg ENOENT') }), rien, 'FFmpeg absent');
});

test('monde-ecoute jour : une heure autre que minuit est refusée — les lignes comptent les heures depuis minuit UTC', () => {
  for (const quand of ['2027-01-01T05:00:00Z', '2027-01-01T00:30:00Z']) {
    const r = spawnSync(process.execPath, [OUTIL, 'jour', quand], { encoding: 'utf8' });
    assert.equal(r.status, 1, quand);
    assert.match(r.stderr, /jour : donner une date \(minuit UTC\)/, quand);
    assert.equal(r.stdout, '', `${quand} : rien ne doit être compilé`);
  }
});
