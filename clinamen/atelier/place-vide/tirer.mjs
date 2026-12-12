import { diptych } from './pli.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { Scene, partition } from './scene.mjs';
import { SR, HZ } from './table.mjs';
const doc = JSON.parse(readFileSync(process.argv[2] || 'premiere.json'));
const step = partition(doc.events),
  scene = new Scene(doc.seed),
  frames = [],
  audio = [];
const dir = 'tirage';
mkdirSync(dir, { recursive: true });
for (let i = 0; i < doc.ticks; i++) {
  let { frame, pcm } = step(scene);
  frames.push(frame);
  audio.push(Buffer.from(pcm.buffer));
}
const data = Buffer.concat(audio),
  hash = createHash('sha256').update(data).digest('hex');
if (doc.sha256 !== hash) throw Error(`PCM différent : ${hash}`);
console.log('audio identique au plateau', hash);
const ff = (args) =>
  spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'ignore', 'inherit'] });
const path = dir + '/La-place-vide';
let sound = ff([
  '-f',
  's16le',
  '-ar',
  String(SR),
  '-ac',
  '2',
  '-i',
  '-',
  '-c:a',
  'pcm_s16le',
  path + '.wav',
  '-c:a',
  'libmp3lame',
  '-ar',
  '48000',
  '-b:a',
  '224k',
  path + '.mp3',
]);
let finished = once(sound, 'close');
sound.stdin.end(data);
if ((await finished)[0] !== 0) throw Error('échec du son');
if (doc.opening && doc.events.some((g) => g.id === 3 && g.at === 21)) {
  const proof = ff([
    '-f',
    's16le',
    '-ar',
    String(SR),
    '-ac',
    '2',
    '-i',
    '-',
    '-c:a',
    'libmp3lame',
    '-ar',
    '48000',
    '-b:a',
    '224k',
    dir + '/Un-grain-de-moins.mp3',
  ]);
  let complete = once(proof, 'close');
  proof.stdin.end(Buffer.concat(diptych(doc).map((x) => Buffer.from(x.pcm.buffer))));
  if ((await complete)[0] !== 0) throw Error('échec du diptyque');
}
if (!process.argv.includes('--film')) process.exit(0);
const { chromium } = await import('playwright');
const { build } = await import('esbuild');
const { outputFiles } = await build({
  entryPoints: ['lumiere.mjs'],
  bundle: true,
  write: false,
  globalName: 'Ink',
  format: 'iife',
});
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
});
const film = ff([
  '-f',
  'image2pipe',
  '-framerate',
  String(HZ),
  '-vcodec',
  'mjpeg',
  '-i',
  '-',
  '-i',
  path + '.wav',
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-threads',
  '6',
  '-pix_fmt',
  'yuv420p',
  '-crf',
  '17',
  '-c:a',
  'aac',
  '-b:a',
  '224k',
  '-ar',
  '48000',
  '-movflags',
  '+faststart',
  path + '.mp4',
]);
finished = once(film, 'close');
try {
  const page = await browser.newPage();
  await page.setContent('<canvas width="1280" height="720"></canvas>');
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.evaluate(() => {
    window.light = new Ink.Light(document.querySelector('canvas'));
  });
  for (let start = 0; start < frames.length; start += 10) {
    const images = await page.evaluate(
      (xs) =>
        xs.map((f) => {
          light.add(f);
          light.draw();
          return light.canvas.toDataURL('image/jpeg', 0.965).split(',')[1];
        }),
      frames.slice(start, start + 10),
    );
    for (let img of images) {
      if (!film.stdin.write(Buffer.from(img, 'base64'))) await once(film.stdin, 'drain');
    }
    if (start % 500 === 0) console.log(`${start}/${frames.length} images`);
  }
} finally {
  film.stdin.end();
  await browser.close();
}
if ((await finished)[0] !== 0) throw Error('échec du film');
console.log('Film terminé');
