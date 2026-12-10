#!/usr/bin/env node
// Rendu vidéo MP4 (H.264 + AAC) d'une partition .clinamen en envoyant les images JPEG en flux vers ffmpeg.
// Usage : node tools/film.mjs <partition.clinamen> [--de s] [--a s] [--largeur 960] [--hauteur 540] [--fps 30] [--sortie films/extrait.mp4]
// Par défaut, le film s'écrit dans films/<nom>.mp4 : un dossier local, hors git (.gitignore), créé s'il manque.

import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ouvrirClinamen } from './navigateur.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parserArgs(argv) {
  const args = { partition: null, de: 0, a: null, largeur: 960, hauteur: 540, fps: 30, sortie: null };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--de') args.de = parseFloat(argv[++i]);
    else if (tok === '--a') args.a = parseFloat(argv[++i]);
    else if (tok === '--largeur') args.largeur = parseInt(argv[++i], 10);
    else if (tok === '--hauteur') args.hauteur = parseInt(argv[++i], 10);
    else if (tok === '--fps') args.fps = parseInt(argv[++i], 10);
    else if (tok === '--sortie') args.sortie = argv[++i];
    else if (!tok.startsWith('--') && !args.partition) args.partition = tok;
  }
  return args;
}

function ecrireWavStereo16(chemin, int16Interleave, sampleRate) {
  const dataBytes = int16Interleave.byteLength;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  const pcmBuf = Buffer.from(int16Interleave.buffer, int16Interleave.byteOffset, int16Interleave.byteLength);
  fs.writeFileSync(chemin, Buffer.concat([header, pcmBuf]));
}

async function ecrireDansFlux(stream, buffer) {
  if (!stream.write(buffer)) {
    await new Promise((resolve) => stream.once('drain', resolve));
  }
}

async function main() {
  const args = parserArgs(process.argv.slice(2));
  if (!args.partition) {
    console.error('Usage : node tools/film.mjs <partition.clinamen> [--de s] [--a s] [--largeur 960] [--hauteur 540] [--fps 30] [--sortie chemin.mp4]');
    process.exit(1);
  }

  const cheminPart = path.resolve(ROOT, args.partition);
  const source = fs.readFileSync(cheminPart, 'utf8');
  const nom = path.basename(cheminPart, '.clinamen');
  const filmsDir = path.join(ROOT, 'films');
  fs.mkdirSync(filmsDir, { recursive: true });
  const sortiePath = args.sortie ? path.resolve(ROOT, args.sortie) : path.join(filmsDir, `${nom}.mp4`);
  fs.mkdirSync(path.dirname(sortiePath), { recursive: true });
  const wavTemp = path.join(filmsDir, `_temp_${Date.now()}.wav`);

  const session = await ouvrirClinamen({ exigerWebGL2: true });
  try {
    // 1. Rendre le son hors-ligne jusqu'à `a`
    const info = await session.page.evaluate(
      async ({ src, jusqua }) => await window.CLINAMEN.rendreSon(src, { sampleRate: 44100, jusqua }),
      { src: source, jusqua: args.a }
    );

    const de = Math.max(0, args.de || 0);
    const a = args.a ? Math.min(info.duree, args.a) : info.duree;
    const duree = Math.max(1, a - de);
    const sr = info.sampleRate;

    // 2. Rapatrier l'audio par tranches de 5 s et écrire le WAV temporaire
    const tranches = [];
    let totalFramesAudio = 0;
    for (let t = de; t < a; t += 5) {
      const fin = Math.min(a, t + 5);
      const chunk = await session.page.evaluate(({ t0, t1 }) => window.CLINAMEN.pcm16(t0, t1), { t0: t, t1: fin });
      const buf = Buffer.from(chunk.base64, 'base64');
      tranches.push(new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2));
      totalFramesAudio += chunk.echantillons;
    }
    const complet = new Int16Array(totalFramesAudio * 2);
    let offset = 0;
    for (const tr of tranches) {
      complet.set(tr, offset);
      offset += tr.length;
    }
    ecrireWavStereo16(wavTemp, complet, sr);

    // 3. Ouvrir l'itérateur de film WebGL2 (préchauffe jusqu'à `de`)
    await session.page.evaluate(
      async (opts) => await window.CLINAMEN.ouvrirFilm(opts),
      { largeur: args.largeur, hauteur: args.hauteur, fps: args.fps, de, surtitres: true }
    );

    // 4. Lancer ffmpeg en flux MJPEG → H.264 + AAC
    const ff = spawn(
      'ffmpeg',
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(args.fps), '-i', 'pipe:0',
        '-i', wavTemp,
        '-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k',
        '-shortest', '-movflags', '+faststart',
        sortiePath,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );

    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });

    const totalImages = Math.ceil(duree * args.fps);
    const tailleLot = args.fps; // 1 seconde par lot
    for (let fait = 0; fait < totalImages; fait += tailleLot) {
      const nLot = Math.min(tailleLot, totalImages - fait);
      const urls = await session.page.evaluate(
        ({ n }) => window.CLINAMEN.lotFilm(n, { qualite: 0.88 }),
        { n: nLot }
      );
      for (const u of urls) {
        const b64 = u.replace(/^data:image\/\w+;base64,/, '');
        await ecrireDansFlux(ff.stdin, Buffer.from(b64, 'base64'));
      }
    }
    ff.stdin.end();

    const code = await new Promise((resolve) => ff.on('close', resolve));
    if (code !== 0) {
      throw new Error(`ffmpeg a échoué (code ${code}) : ${ffErr}`);
    }

    // 5. Contrôle ffprobe
    const probe = JSON.parse(
      execFileSync(
        'ffprobe',
        ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', sortiePath],
        { encoding: 'utf8' }
      )
    );

    console.log(
      JSON.stringify(
        {
          ok: true,
          sortie: path.relative(ROOT, sortiePath),
          dureeSec: +parseFloat(probe.format.duration).toFixed(2),
          tailleMo: +(parseInt(probe.format.size, 10) / (1024 * 1024)).toFixed(2),
          flux: probe.streams.map((s) => ({
            type: s.codec_type,
            codec: s.codec_name,
            largeur: s.width,
            hauteur: s.height,
            fps: s.r_frame_rate,
            sampleRate: s.sample_rate,
            canaux: s.channels,
          })),
        },
        null,
        2
      )
    );
  } finally {
    if (fs.existsSync(wavTemp)) fs.unlinkSync(wavTemp);
    await session.fermer();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
