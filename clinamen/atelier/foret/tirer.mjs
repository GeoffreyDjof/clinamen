// Huit nuits, pas huit montages : on remet la première parcelle au moteur
// et on laisse le huitième rideau déterminer le dernier échantillon.
import { Bois } from './bois.mjs';
import { origine, sansMain } from './etude.mjs';
import { SR, HZ, SAMPLES } from '../place-vide/table.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { once } from 'node:events';
const dir = fileURLToPath(new URL('.', import.meta.url)),
  dest = dir + 'tirage/';
mkdirSync(dest, { recursive: true });
const film = process.argv.includes('--film'),
  titre = 'Le-bois-dort-debout';
const son = [],
  vues = [],
  journal = [];
const pcm = (x) => Buffer.from(x.pcm.buffer, x.pcm.byteOffset, x.pcm.byteLength);
const b = new Bois(53, [origine]);
while (!b.fini && journal.length < 8) {
  const bloc = b.pas();
  son.push(pcm(bloc));
  if (film) vues.push(bloc.frame);
  if (bloc.bilan) journal.push(bloc.bilan);
}
const noter = (nom, data) => writeFileSync(dest + nom + '.json', JSON.stringify(data) + '\n');
noter('apres-le-film', b.sauver());
// Pas de normalisation entre A et B ; seule coupe de montage, rampe de
// 10 ms sur la dernière trame de chaque extrait. 15 trames vides au milieu.
function extrait(f) {
  const bois = new Bois(53, [f]);
  const x = Array.from({ length: 100 }, () => pcm(bois.pas()));
  const fin = x.at(-1);
  for (let i = 0; i < 256; i++)
    for (let canal = 0; canal < 2; canal++) {
      const pos = (SAMPLES - i - 1) * 4 + 2 * canal;
      fin.writeInt16LE(Math.round((fin.readInt16LE(pos) * i) / 255), pos);
    }
  return Buffer.concat(x);
}
const nu = extrait(sansMain()),
  sourdine = extrait(origine);
const commun = nu.findIndex((v, i) => v !== sourdine[i]);
console.log('Première différence, trame', Math.floor(commun / (SAMPLES * 4)));
function graver(nom, data) {
  const ff = [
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
  ];
  execFileSync('ffmpeg', [...ff, '-c:a', 'pcm_s16le', dest + nom + '.wav'], { input: data });
  execFileSync(
    'ffmpeg',
    [...ff, '-ar', '48000', '-c:a', 'libmp3lame', '-b:a', '224k', dest + nom + '.mp3'],
    { input: data },
  );
  return {
    nom,
    duree: data.length / (4 * SR),
    pcm: createHash('sha256').update(data).digest('hex'),
  };
}
const oeuvre = graver(titre, Buffer.concat(son));
const ecoute = graver(
  'La-main-qui-reste',
  Buffer.concat([nu, Buffer.alloc(SAMPLES * 4 * 15), sourdine]),
);
noter('tirage', { oeuvre, ecoute, journal });
console.log(JSON.stringify({ oeuvre, ecoute }));
if (film) {
  const { chromium } = await import('playwright');
  const { build } = await import('esbuild');
  const { outputFiles } = await build({
    absWorkingDir: dir,
    entryPoints: ['gravure.mjs'],
    bundle: true,
    format: 'iife',
    globalName: 'Vue',
    write: false,
  });
  const nav = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
  });
  try {
    const page = await nav.newPage();
    await page.setContent('<canvas width="1440" height="900"></canvas>');
    await page.addScriptTag({ content: outputFiles[0].text });
    await page.evaluate(() => {
      window.encre = new Vue.Gravure(document.querySelector('canvas'));
    });
    async function* bobine() {
      for (let i = 0; i < vues.length; i += 8) {
        const images = await page.evaluate(
          (liste) =>
            liste.map((v) => {
              encre.draw(v);
              return encre.c.toDataURL('image/jpeg', 0.965).split(',')[1];
            }),
          vues.slice(i, i + 8),
        );
        for (const jpg of images) yield Buffer.from(jpg, 'base64');
        if (i % 400 === 0) console.log(i, '/', vues.length);
      }
    }
    const ff = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(HZ),
        '-vcodec',
        'mjpeg',
        '-i',
        '-',
        '-i',
        dest + titre + '.wav',
        '-threads',
        '2',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '224k',
        '-ar',
        '48000',
        '-movflags',
        '+faststart',
        dest + titre + '.mp4',
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    );
    try {
      const [[code]] = await Promise.all([once(ff, 'close'), pipeline(bobine(), ff.stdin)]);
      if (code !== 0) throw Error('Échec vidéo : ' + code);
    } finally {
      if (ff.exitCode === null && !ff.signalCode) ff.kill();
    }
  } finally {
    await nav.close();
  }
  console.log('Film terminé.');
}
