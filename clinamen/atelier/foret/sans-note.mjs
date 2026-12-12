// A cutting from winter 1000, not night 1001. We hold the three learning
// rules fixed as well as their initial weights. A blank is a lab control:
// the forest itself cannot germinate an empty fruit.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hashChaine } from '../../src/hasard.js';
import { SR, SAMPLES } from '../place-vide/table.mjs';
import { Chambre } from './chambre.mjs';
import { Bois } from './bois.mjs';

const sol = JSON.parse(readFileSync(new URL('./temoins/hiver-long.json', import.meta.url)));
export const bouture = Bois.reprendre(sol).places.find((p) => p.id === 1626).fruit;
export function comparaison() {
  const graine = hashChaine(53, 1, 'pluie');
  const prises = [{ ...bouture, traces: [] }, bouture].map((f) => {
    const main = new Chambre(graine, [f], { souche: true });
    const blocs = [],
      decisions = [];
    let depart = null;
    for (let t = 0; t < 125; t++) {
      const x = main.pas();
      for (const g of x.decisions)
        decisions.push({ decision: t, contact: g.at, kind: g.kind, reed: g.reed });
      if (depart === null && x.pcm.some(Boolean)) depart = t;
      if (t === 124)
        for (let k = 0; k < 256; k++)
          for (let d = 0; d < 2; d++) {
            const i = (SAMPLES - 1 - k) * 2 + d;
            x.pcm[i] = Math.round((x.pcm[i] * k) / 255);
          }
      blocs.push(Buffer.from(x.pcm.buffer));
    }
    return { pcm: Buffer.concat(blocs), depart, decisions };
  });
  return prises;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [a, b] = comparaison(),
    dest = fileURLToPath(new URL('./tirage/', import.meta.url));
  mkdirSync(dest, { recursive: true });
  const data = Buffer.concat([a.pcm, Buffer.alloc(SAMPLES * 4 * 15), b.pcm]);
  const gestes = [a, b].map(({ depart, decisions }) => ({ depart, decisions }));
  writeFileSync(dest + 'sans-note.json', JSON.stringify(gestes) + '\n');
  writeFileSync(dest + 'fruit-1626.json', JSON.stringify(bouture) + '\n');
  for (const ext of ['wav', 'mp3']) {
    const codec =
      ext === 'wav'
        ? ['-c:a', 'pcm_s16le']
        : ['-c:a', 'libmp3lame', '-ar', '48000', '-b:a', '224k'];
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-f',
        's16le',
        '-ar',
        String(SR),
        '-ac',
        '2',
        '-i',
        'pipe:0',
        '-threads',
        '1',
        ...codec,
        dest + 'Sans-note.' + ext,
      ],
      { input: data },
    );
  }
  console.log(
    JSON.stringify(gestes.map((x) => [x.depart, x.decisions.length, x.decisions.slice(0, 3)])),
  );
}
