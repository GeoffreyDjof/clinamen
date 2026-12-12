import { diptych } from './pli.mjs';
import { branches, graftStudy } from './coupe.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { replay } from './scene.mjs';
import { SR, HZ } from './table.mjs';
const args = process.argv.slice(2),
  graft = args.includes('--greffe'),
  nights = graft || args.includes('--nuits');
const here = fileURLToPath(new URL('.', import.meta.url));
const input =
  args.find((arg) => !arg.startsWith('--')) ?? (nights ? 'spore.json' : 'premiere.json');
const doc = JSON.parse(readFileSync(resolve(here, input)));
const dir = here + 'tirage';
const path =
  dir +
  (graft ? '/La-greffe' : nights ? '/A-une-nuit-pres' : doc.spore ? '/Reprise' : '/La-place-vide');
const frames = [],
  audio = [];
function* take() {
  if (nights) {
    yield* graft ? graftStudy(doc) : branches(doc);
    return;
  }
  const step = replay(doc);
  for (let i = 0; i < doc.ticks; i++) yield step();
}
for (const { frame, pcm } of take()) {
  if (args.includes('--film')) frames.push(frame);
  audio.push(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
}
const data = Buffer.concat(audio),
  hash = createHash('sha256').update(data).digest('hex');
if (!nights && doc.sha256 !== hash) throw Error(`PCM différent : ${hash}`);
console.log(nights ? 'PCM du tirage' : 'Audio identique au plateau', hash);
mkdirSync(dir, { recursive: true });
// WAV alone is accessible to another listener with only Node, not Chrome,
// the model server, an encoder, or an account on the original Studio.
const head = Buffer.alloc(44);
head.write('RIFF');
head.writeUInt32LE(36 + data.length, 4);
head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(2, 22);
head.writeUInt32LE(SR, 24);
head.writeUInt32LE(4 * SR, 28);
head.writeUInt16LE(4, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(data.length, 40);
writeFileSync(path + '.wav', Buffer.concat([head, data]));
if (args.includes('--wav')) process.exit(0);
function ff(args) {
  const child = spawn('ffmpeg', ['-v', 'error', '-y', ...args], {
    stdio: ['pipe', 'ignore', 'inherit'],
  });
  // Observe both channels even if Chrome is still preparing the next ten frames.
  child.stdin.on('error', (e) => (child.failure = e));
  child.on('error', (e) => (child.failure = e));
  child.complete = new Promise((resolve) => child.once('close', resolve));
  return child;
}
async function finish(child, content) {
  child.stdin.end(content);
  const code = await child.complete;
  if (child.failure) throw child.failure;
  if (code !== 0) throw Error('Échec FFmpeg : ' + code);
}
async function mp3(bytes, file) {
  await finish(
    ff([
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
      file,
    ]),
    bytes,
  );
}
await mp3(data, path + '.mp3');
if (!nights && doc.opening && doc.events.some((g) => g.id === 3 && g.at === 21)) {
  await mp3(
    Buffer.concat(diptych(doc).map((x) => Buffer.from(x.pcm.buffer))),
    dir + '/Un-grain-de-moins.mp3',
  );
}
if (!process.argv.includes('--film')) process.exit(0);
const { chromium } = await import('playwright');
const { build } = await import('esbuild');
const { outputFiles } = await build({
  absWorkingDir: here,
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
  '2',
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
      if (film.failure || film.stdin.destroyed) throw film.failure ?? Error('Encodage interrompu');
      if (!film.stdin.write(Buffer.from(img, 'base64'))) {
        const controller = new AbortController();
        const event = (name) => once(film.stdin, name, { signal: controller.signal });
        try {
          await Promise.race([event('drain'), event('close')]);
        } finally {
          controller.abort();
        }
      }
    }
    if (start % 500 === 0) console.log(`${start}/${frames.length} images`);
  }
} finally {
  try {
    await finish(film);
  } finally {
    await browser.close();
  }
}
console.log('Film terminé');
