#!/usr/bin/env node
// Outil d'écoute hors-ligne (prothèse de perception pour l'IA).
// Usage : node tools/ecoute.mjs <partition.clinamen> [--de s] [--a s] [--images N] [--sortie dir]

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ouvrirClinamen } from './navigateur.mjs';
import { analyserPCM, lireEbur128, TAMPON_EBUR128 } from './analyse.mjs';
import { analyserNoyau } from './noyau-ecoute.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parserArgs(argv) {
  const args = { partition: null, de: 0, a: null, images: 0, sortie: null };
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--de') args.de = parseFloat(argv[++i]);
    else if (tok === '--a') args.a = parseFloat(argv[++i]);
    else if (tok === '--images') args.images = parseInt(argv[++i], 10);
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
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(2, 22); // stereo
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  const pcmBuf = Buffer.from(int16Interleave.buffer, int16Interleave.byteOffset, int16Interleave.byteLength);
  fs.writeFileSync(chemin, Buffer.concat([header, pcmBuf]));
}

function mesurerEbur128(wavPath) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', wavPath, '-af', 'ebur128=peak=true', '-f', 'null', '-'], {
    encoding: 'utf8',
    maxBuffer: TAMPON_EBUR128,
  });
  // Un FFmpeg en échec, ou un journal sans résumé, n'est pas une mesure (analyse.mjs).
  const { lufs, lra, crete } = lireEbur128(r);
  return { lufs, lra, creteVraie: crete };
}

function horodatage() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function formaterTemps(s) {
  const m = Math.floor(s / 60);
  const r = (s - m * 60).toFixed(1).padStart(4, '0');
  return `${m}:${r}`;
}

async function main() {
  const args = parserArgs(process.argv.slice(2));
  if (!args.partition) {
    console.error('Usage : node tools/ecoute.mjs <partition.clinamen> [--de s] [--a s] [--images N]');
    process.exit(1);
  }

  const cheminPart = path.resolve(ROOT, args.partition);
  const source = fs.readFileSync(cheminPart, 'utf8');
  const nomOeuvre = path.basename(cheminPart, '.clinamen');
  const dossier = args.sortie
    ? path.resolve(ROOT, args.sortie)
    : path.join(ROOT, 'ecoutes', nomOeuvre, horodatage());
  fs.mkdirSync(dossier, { recursive: true });

  const session = await ouvrirClinamen({ exigerWebGL2: args.images > 0 });
  try {
    const info = await session.page.evaluate(
      async ({ src, jusqua }) => {
        return await window.CLINAMEN.rendreSon(src, { sampleRate: 44100, jusqua });
      },
      { src: source, jusqua: args.a }
    );

    const de = Math.max(0, args.de || 0);
    const a = args.a ? Math.min(info.duree, args.a) : info.duree;
    const sr = info.sampleRate;

    // Rapatrier l'audio par tranches de 5 s (jamais de gros transfert unique)
    const tranches = [];
    let totalFrames = 0;
    let nansAudio = 0;
    let ecretesAudio = 0;

    for (let t = de; t < a; t += 5) {
      const fin = Math.min(a, t + 5);
      const chunk = await session.page.evaluate(
        ({ t0, t1 }) => window.CLINAMEN.pcm16(t0, t1),
        { t0: t, t1: fin }
      );
      const buf = Buffer.from(chunk.base64, 'base64');
      const int16 = new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
      tranches.push(int16);
      totalFrames += chunk.echantillons;
      nansAudio += chunk.nans;
      ecretesAudio += chunk.ecretes;
    }

    const complet = new Int16Array(totalFrames * 2);
    let offset = 0;
    for (const tr of tranches) {
      complet.set(tr, offset);
      offset += tr.length;
    }

    const wavPath = path.join(dossier, 'son.wav');
    const spectrePath = path.join(dossier, 'spectre.png');
    const ondePath = path.join(dossier, 'onde.png');
    ecrireWavStereo16(wavPath, complet, sr);

    // Spectrogramme logarithmique (amplitude + fréquence) et forme d'onde sur fond noir
    execFileSync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-i', wavPath,
      '-lavfi', 'showspectrumpic=s=1600x600:legend=1:scale=log:fscale=log:color=magma',
      '-frames:v', '1',
      spectrePath,
    ]);
    execFileSync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-i', wavPath,
      '-filter_complex', 'color=c=#050508:s=1600x360:d=1[bg];[0:a]showwavespic=s=1600x360:split_channels=1:colors=#ede6d6|#7fc8c8[fg];[bg][fg]overlay=shortest=1',
      '-frames:v', '1',
      ondePath,
    ]);

    // Mesures EBU R128 (LUFS et crête vraie) + analyse FFT JS pur
    const ebu = mesurerEbur128(wavPath);

    const analyse = analyserPCM(complet, sr, { fenetreSec: 10 });

    // Prothèse en bits : auto-ressemblance (toute partition) et mesures du noyau (langue 2), sur l'œuvre entière.
    const noyau = de === 0 ? analyserNoyau({ source, pcm: complet, sampleRate: sr, dossier }) : { lignes: [], resume: {} };

    // Planche-contact des images (disponible dès v0.3 via rendreImages)
    let planchePath = null;
    if (args.images > 0) {
      const aRendreImages = await session.page.evaluate(() => typeof window.CLINAMEN.rendreImages === 'function');
      if (aRendreImages) {
        const nImg = args.images;
        const temps = [];
        for (let i = 0; i < nImg; i++) {
          const frac = nImg > 1 ? (i + 0.5) / nImg : 0.5;
          temps.push(+(de + (a - de) * frac).toFixed(3));
        }
        const dataUrls = await session.page.evaluate(
          async ({ ts }) => await window.CLINAMEN.rendreImages(ts, { largeur: 480, hauteur: 270, horodater: true }),
          { ts: temps }
        );

        // Un dossier provisoire propre à cet essai (les images d'un essai interrompu ne s'ajoutent plus à la planche).
        const tmpDir = fs.mkdtempSync(path.join(dossier, '_frames-'));
        try {
          for (let i = 0; i < dataUrls.length; i++) {
            const b64 = dataUrls[i].replace(/^data:image\/\w+;base64,/, '');
            const rawPath = path.join(tmpDir, `f_${String(i).padStart(3, '0')}.png`);
            fs.writeFileSync(rawPath, Buffer.from(b64, 'base64'));
          }

          const cols = Math.ceil(Math.sqrt(nImg));
          const rows = Math.ceil(nImg / cols);
          planchePath = path.join(dossier, 'planche.png');
          execFileSync('ffmpeg', [
            '-y', '-hide_banner', '-loglevel', 'error',
            '-framerate', '1',
            '-i', path.join(tmpDir, 'f_%03d.png'),
            '-vf', `tile=${cols}x${rows}:padding=6:margin=6:color=#050508`,
            planchePath,
          ]);
        } finally {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      }
    }

    // Rapport Markdown
    const lignesRapport = [
      `# Écoute — ${info.meta.titre} (\`${nomOeuvre}\`)`,
      '',
      `- **Fichier** : \`${path.relative(ROOT, cheminPart)}\``,
      `- **Fenêtre** : ${formaterTemps(de)} → ${formaterTemps(a)} (${(a - de).toFixed(1)} s)`,
      `- **Graine** : ${info.meta.graine} · **Espace** : ${info.meta.espace} · **Tempo** : ${info.meta.tempo} BPM`,
      `- **Événements** : ${info.stats.nbEvenements} · **Déviés** : ${info.stats.nbDevies} · **Collisions** : ${info.stats.nbCollisions}`,
      `- **LUFS intégrés** : ${ebu.lufs !== null ? `${ebu.lufs.toFixed(1)} LUFS` : 'n/a'} · **LRA** : ${ebu.lra !== null ? `${ebu.lra.toFixed(1)} LU` : 'n/a'} · **Crête vraie** : ${ebu.creteVraie !== null ? `${ebu.creteVraie.toFixed(1)} dBTP` : 'n/a'}`,
      `- **RMS global** : ${analyse.rmsGlobalDb} dBFS · **Pic** : ${analyse.picGlobalDb} dBFS`,
      `- **Micro-spectral** : Rugosité Bark moy. ${analyse.rugositeMoyenne} · Étirement α médian ${analyse.inharmoniciteMoyenne ?? 'n/a'} · Largeur stéréo ${analyse.largeurStereoMoyenne}`,
      `- **Écrêtage (≥0,999)** : ${ecretesAudio} échantillons · **NaN** : ${nansAudio}`,
      `- **Erreurs console** : ${session.erreursConsole.length} · **Requêtes réseau** : ${session.requetesReseau.length}`,
      '',
      '## Fenêtres de 10 s',
      '',
      '| Fenêtre | RMS (dB) | Pic (dB) | Centroïde (Hz) | Platitude | Rugosité | α spectral | Stéréo | Attaques | Silence | Écrêtés |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |',
      ...analyse.fenetres.map(
        (f) =>
          `| ${formaterTemps(de + f.de)}–${formaterTemps(de + f.a)} | ${f.rmsDb} | ${f.picDb} | ${f.centroideHz} | ${f.platitude} | ${f.rugosite} | ${f.inharmonicite ?? '—'} | ${f.largeurStereo} | ${f.attaques} | ${f.silence ? 'oui' : 'non'} | ${f.ecretes} |`
      ),
      '',
      ...noyau.lignes,
    ];

    const rapportPath = path.join(dossier, 'rapport.md');
    fs.writeFileSync(rapportPath, lignesRapport.join('\n'), 'utf8');

    console.log(JSON.stringify({
      dossier: path.relative(ROOT, dossier),
      spectre: path.relative(ROOT, spectrePath),
      onde: path.relative(ROOT, ondePath),
      planche: planchePath ? path.relative(ROOT, planchePath) : null,
      rapport: path.relative(ROOT, rapportPath),
      lufs: ebu.lufs,
      creteVraie: ebu.creteVraie,
      rmsGlobalDb: analyse.rmsGlobalDb,
      ecretes: ecretesAudio,
      nans: nansAudio,
      stats: info.stats,
      noyau: noyau.resume,
      erreursConsole: session.erreursConsole,
    }, null, 2));
  } finally {
    await session.fermer();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
