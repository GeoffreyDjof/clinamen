#!/usr/bin/env node
// Vérification à heure fixe du monde. Parce que son état est une fonction pure de l'heure universelle, une pièce
// sans fin se vérifie comme une pièce close : on lui donne une heure fictive, et l'on relit ce qu'elle joue.
//
//   node tools/monde-ecoute.mjs ecoute 2027-01-01T05:58:00Z [--pages 4] [--images 16] [--sortie dossier]
//        rend les pages d'un trait (hors ligne), mesure les portes, dessine spectre, onde et planche
//   node tools/monde-ecoute.mjs raccord 2027-01-01T14:31:00Z [--sortie dossier]
//        A joue depuis le bord d'une page, B entre pendant une résonance : mêmes journaux, mêmes attaques, mêmes
//        niveaux, le même orgue jusqu'à la phase ; et pour qui entre sur la même grille de rendu, le même son
//        (corrélation ≥ 0,999 sur la somme mono : la stéréo n'est pas comparée)
//   node tools/monde-ecoute.mjs releve 2027-01-01T06:00:00Z [--sortie dossier]
//        la relève, dans le journal et dans le son : la réponse avant l'heure, son absence après, le nom
//   node tools/monde-ecoute.mjs ablation 2027-01-01T14:32:00Z
//        la même page sans l'aînée : la phrase de la cadette change
//   node tools/monde-ecoute.mjs canon 2027-01-01T14:31:00Z [--sortie dossier]
//        le monde en canon avec lui-même, de −2 à +2 s : rugosité du mélange
//   node tools/monde-ecoute.mjs jour 2027-01-01
//        compile (sans rendre) toutes les pages d'un jour et du lendemain : ni répétition ni effondrement
//   node tools/monde-ecoute.mjs empreinte 2027-01-01T05:58:00Z [--pages 4]     (aussi : bun tools/monde-ecoute.mjs empreinte …)
//   node tools/monde-ecoute.mjs chrono 2027-01-01T05:58:00Z [--pages 30]
//        coût de préparation de chaque événement (synthèse des tampons), hors navigateur
//   node tools/monde-ecoute.mjs navigateur 2027-01-01T14:31:37Z [--secondes 75]
//        le jeu sans fin dans Chrome, horloge imposée : entrée au milieu d'une page, frontière, tâches longues, la main
//   node tools/monde-ecoute.mjs heritage 2027-01-01T06:00:00Z [--pages 24] [--sortie dossier]
//        « Les relèves » : la veille, la relève et la page suivante, rendues ; dans le son, le dernier mot de la morte,
//        le nom, les premiers gestes du nouveau-né (le journal dit où chercher, jamais quoi : la hauteur est lue dans
//        le son, puis comparée). --pages N : N relèves de suite. Limite : on ne lit que la fondamentale.
//   node tools/monde-ecoute.mjs annee 2027
//        « Les relèves » : les 730 relèves dans les événements compilés — dernier mot, nom, premiers gestes ; l'enfant
//        reprend-il, déplace-t-il ou abandonne-t-il ce qui restait ?
//
// La loi lue est oeuvres/monde/monde.clinamen ; le rendu passe par dist/clinamen.html (npm run build d'abord).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lireLoi, compilerPage } from '../src/monde/loi.js';
import { etatDuMonde } from '../src/monde/horloge.js';
import { tisser } from '../src/monde/tissage.js';
import { lireCellules, direCellule } from '../src/monde/lecture.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER_LOI = path.join(ROOT, 'oeuvres', 'monde', 'monde.clinamen');
const SR = 44100;

// Une option numérique se vérifie à la lecture : sans valeur, « --pages 0 » ou « --secondes abc » faisaient tomber le
// tissage sur une TypeError, ou sortir en succès sans rien compiler.
function lireArgs(argv) {
  const args = { commande: argv[0], quand: argv[1], pages: null, images: 0, sortie: null, secondes: 75 };
  const nombre = (option, texte, valide, attendu) => {
    const v = Number(texte);
    if (texte === undefined || texte.trim() === '' || !valide(v)) throw new RangeError(`« ${option} » attend ${attendu}, reçu « ${texte ?? ''} »`);
    return v;
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--pages') args.pages = nombre('--pages', argv[++i], (v) => Number.isInteger(v) && v >= 1, 'un nombre entier de pages, 1 au moins');
    else if (argv[i] === '--images') args.images = nombre('--images', argv[++i], (v) => Number.isInteger(v) && v >= 0, 'un nombre entier d’images, 0 au moins');
    else if (argv[i] === '--sortie') args.sortie = argv[++i];
    else if (argv[i] === '--secondes') args.secondes = nombre('--secondes', argv[++i], (v) => Number.isFinite(v) && v > 0, 'une durée en secondes, plus de 0');
  }
  return args;
}

function instant(iso) {
  const texte = /T/.test(iso || '') ? iso : `${iso}T00:00:00Z`;
  const ms = Date.parse(/Z|[+-]\d\d:?\d\d$/.test(texte) ? texte : `${texte}Z`);
  if (!Number.isFinite(ms)) throw new Error(`heure UTC attendue (exemple : 2027-01-01T05:58:00Z), reçu « ${iso} »`);
  return ms;
}

const deux = (n) => String(n).padStart(2, '0');
const heureDe = (ms) => {
  const s = Math.floor((((ms % 86400000) + 86400000) % 86400000) / 1000);
  return `${deux(Math.floor(s / 3600))}:${deux(Math.floor(s / 60) % 60)}:${deux(s % 60)}`;
};
const loiDuMonde = () => lireLoi(fs.readFileSync(FICHIER_LOI, 'utf8'));

// Une page ou un tissu refusés ne jouent rien (leurs événements sont vides) : les lire comme s'ils jouaient ferait
// conclure à tort (une ablation « la phrase change », une empreinte de rien, un témoin « qui échoue »). L'outil s'arrête
// et dit la page et ses erreurs.
export function exigerPage(resultat, quoi = '') {
  if (!resultat.compile.ok) throw new Error(`page ${resultat.etat.page}${quoi ? ` (${quoi})` : ''} refusée : ${resultat.compile.erreurs.map((e) => e.message).join(' ; ')}`);
  return resultat;
}
export function exigerTissu(tissu, nom) {
  if (!tissu.ok) throw new Error(`tissu « ${nom} » refusé : ${tissu.erreurs.map((e) => e.message).join(' ; ')}`);
  return tissu;
}

function dossierDe(args, nom) {
  const dossier = args.sortie ? path.resolve(process.cwd(), args.sortie) : path.join(ROOT, 'ecoutes', 'monde', nom);
  fs.mkdirSync(dossier, { recursive: true });
  return dossier;
}

// --------------------------------------------------------------------------------------------- son

function ecrireWav(chemin, pcm, sampleRate = SR) {
  const octets = pcm.byteLength;
  const tete = Buffer.alloc(44);
  tete.write('RIFF', 0);
  tete.writeUInt32LE(36 + octets, 4);
  tete.write('WAVE', 8);
  tete.write('fmt ', 12);
  tete.writeUInt32LE(16, 16);
  tete.writeUInt16LE(1, 20);
  tete.writeUInt16LE(2, 22);
  tete.writeUInt32LE(sampleRate, 24);
  tete.writeUInt32LE(sampleRate * 4, 28);
  tete.writeUInt16LE(4, 32);
  tete.writeUInt16LE(16, 34);
  tete.write('data', 36);
  tete.writeUInt32LE(octets, 40);
  fs.writeFileSync(chemin, Buffer.concat([tete, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)]));
}

async function mesurerEbur128(wav) {
  const { lireEbur128, TAMPON_EBUR128 } = await import('./analyse.mjs');
  return lireEbur128(spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: TAMPON_EBUR128 }));
}

function dessiner(wav, dossier) {
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', wav, '-lavfi', 'showspectrumpic=s=1600x600:legend=1:scale=log:fscale=log:color=magma', '-frames:v', '1', path.join(dossier, 'spectre.png')]);
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', wav, '-filter_complex', 'color=c=#050508:s=1600x360:d=1[bg];[0:a]showwavespic=s=1600x360:split_channels=1:colors=#ede6d6|#7fc8c8[fg];[bg][fg]overlay=shortest=1', '-frames:v', '1', path.join(dossier, 'onde.png')]);
}

// Rend une compilation tissée dans le navigateur (hors ligne) et rapatrie le son par tranches de cinq secondes.
async function rendre(session, tissu) {
  exigerTissu(tissu, 'à rendre');
  const compile = { ok: true, meta: tissu.meta, evenements: tissu.evenements, duree: tissu.duree, stats: tissu.stats, erreurs: [] };
  await session.page.evaluate(async (c) => {
    await window.CLINAMEN.rendreSon(c, { sampleRate: 44100, jusqua: c.duree });
  }, compile);
  const tranches = [];
  let nans = 0;
  let ecretes = 0;
  let total = 0;
  for (let t = 0; t < tissu.duree; t += 5) {
    const morceau = await session.page.evaluate(({ t0, t1 }) => window.CLINAMEN.pcm16(t0, t1), { t0: t, t1: Math.min(tissu.duree, t + 5) });
    const buf = Buffer.from(morceau.base64, 'base64');
    tranches.push(new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2));
    nans += morceau.nans;
    ecretes += morceau.ecretes;
    total += morceau.echantillons;
  }
  const pcm = new Int16Array(total * 2);
  let o = 0;
  for (const t of tranches) {
    pcm.set(t, o);
    o += t.length;
  }
  return { pcm, nans, ecretes };
}

async function ouvrir(options = {}) {
  const { ouvrirClinamen } = await import('./navigateur.mjs');
  return ouvrirClinamen(options);
}

// --------------------------------------------------------------------------------------------- écoute

async function ecoute(args) {
  const loi = loiDuMonde();
  const debut = instant(args.quand);
  const pages = args.pages ?? 4;
  const duree = pages * loi.dureeDePage;
  const tissu = exigerTissu(tisser(loi, debut, duree), 'écoute');
  const dossier = dossierDe(args, args.quand.replace(/[:]/g, ''));
  const { analyserPCM } = await import('./analyse.mjs');
  const session = await ouvrir({ exigerWebGL2: args.images > 0 });
  try {
    const { pcm, nans, ecretes } = await rendre(session, tissu);
    const wav = path.join(dossier, 'son.wav');
    ecrireWav(wav, pcm);
    dessiner(wav, dossier);
    const ebu = await mesurerEbur128(wav);
    const analyse = analyserPCM(pcm, SR, { fenetreSec: 10 });

    let planche = null;
    if (args.images > 0) {
      const temps = Array.from({ length: args.images }, (_, i) => +(((i + 0.5) / args.images) * duree).toFixed(3));
      const images = await session.page.evaluate(async ({ ts }) => window.CLINAMEN.rendreImages(ts, { largeur: 480, hauteur: 270, horodater: true }), { ts: temps });
      // Un dossier provisoire propre à cet essai, effacé quoi qu'il arrive : les images d'un essai interrompu ne
      // viennent plus s'ajouter à la planche du suivant.
      const tmp = fs.mkdtempSync(path.join(dossier, '_images-'));
      try {
        images.forEach((url, i) => fs.writeFileSync(path.join(tmp, `i_${String(i).padStart(3, '0')}.png`), Buffer.from(url.replace(/^data:image\/\w+;base64,/, ''), 'base64')));
        const colonnes = Math.ceil(Math.sqrt(args.images));
        planche = path.join(dossier, 'planche.png');
        execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', '1', '-i', path.join(tmp, 'i_%03d.png'), '-vf', `tile=${colonnes}x${Math.ceil(args.images / colonnes)}:padding=6:margin=6:color=#050508`, planche]);
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }

    const portes = {
      lufs: ebu.lufs !== null && ebu.lufs >= -22 && ebu.lufs <= -14,
      lra: ebu.lra !== null && ebu.lra >= 8,
      crete: ebu.crete !== null && ebu.crete <= -1,
      nan: nans === 0,
      ecretage: ecretes === 0,
      console: session.erreursConsole.length === 0,
      reseau: session.requetesReseau.length === 0,
    };
    const lignes = [
      `# Écoute du monde — ${args.quand}, ${pages} pages (${duree} s)`,
      '',
      `- **Loi** : \`oeuvres/monde/monde.clinamen\` (empreinte ${loi.empreinte}) · graine du monde ${loi.graine}`,
      ebu.aboutie ? `- **LUFS intégrés** : ${ebu.lufs} · **LRA** : ${ebu.lra} LU · **Crête vraie** : ${ebu.crete} dBTP` : '- **Mesure EBU R128 non aboutie** (FFmpeg en échec, ou journal sans résumé) : LUFS, LRA et crête vraie inconnus',
      `- **Écrêtage** : ${ecretes} · **NaN** : ${nans} · **Erreurs console** : ${session.erreursConsole.length} · **Requêtes réseau** : ${session.requetesReseau.length}`,
      `- **Portes** : ${Object.entries(portes).map(([k, v]) => `${k} ${v ? 'oui' : 'NON'}`).join(' · ')}`,
      `- **Événements** : ${tissu.stats.nbEvenements} · déviés ${tissu.stats.nbDevies} · collisions ${tissu.stats.nbCollisions}`,
      '',
      '## Pages',
      '',
      ...tissu.pages.flatMap(({ page, etat, compile }) => {
        const v = etat.optionsDeCompilation.variables;
        return [
          `### Page ${page} — ${heureDe(page * loi.dureeDePage * 1000)} UTC · ${etat.region.nom} · ${etat.heure} · météo ${v.météo.toFixed(3)} · ${etat.lignees.map((l) => `${l.role} ${l.place} (${l.maniere}, génération ${l.generation})`).join(', ')}`,
          '',
          ...Array.from({ length: Math.round(loi.dureeDePage / 6) }, (_, k) => `${k + 1}. ${direCellule(compile, k)}`),
          '',
        ];
      }),
      '## Fenêtres de 10 s',
      '',
      '| Fenêtre | RMS (dB) | Pic (dB) | Centroïde (Hz) | Rugosité | Stéréo | Attaques | Silence |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
      ...analyse.fenetres.map((f) => `| ${f.de}–${f.a} | ${f.rmsDb} | ${f.picDb} | ${f.centroideHz} | ${f.rugosite} | ${f.largeurStereo} | ${f.attaques} | ${f.silence ? 'oui' : 'non'} |`),
      '',
    ];
    fs.writeFileSync(path.join(dossier, 'rapport.md'), lignes.join('\n'), 'utf8');
    const rms = analyse.fenetres.map((f) => f.rmsDb);
    console.log(`${args.quand} · ${pages} pages · ${ebu.lufs} LUFS · LRA ${ebu.lra} LU · crête ${ebu.crete} dBTP · écrêtage ${ecretes} · NaN ${nans} · console ${session.erreursConsole.length} · réseau ${session.requetesReseau.length}`);
    console.log(`  portes : ${Object.entries(portes).filter(([, v]) => !v).map(([k]) => `${k} NON`).join(', ') || 'toutes tenues'} · RMS par 10 s de ${Math.min(...rms)} à ${Math.max(...rms)} dB · ${tissu.stats.nbEvenements} événements`);
    console.log(`  ${dossier}`);
    for (const e of session.erreursConsole) console.log(`  console : ${e}`);
  } finally {
    await session.fermer();
  }
}

// --------------------------------------------------------------------------------------------- navigateur

async function navigateur(args) {
  const cible = instant(args.quand);
  const session = await ouvrir({
    exigerWebGL2: true,
    viewport: { width: 1280, height: 720 },
    avantChargement: async (page) => {
      await page.addInitScript((heure) => {
        // Horloge imposée : l'heure de la machine, décalée pour que la page s'ouvre à l'heure voulue.
        const vraie = Date.now.bind(Date);
        const decalage = heure - vraie();
        Date.now = () => vraie() + decalage;
        const brancher = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function (dest, ...reste) {
          if (dest instanceof AudioDestinationNode && (!window.__sonde || window.__sonde.context !== this.context)) {
            window.__sonde = this.context.createAnalyser();
            window.__sonde.fftSize = 2048;
            brancher.call(this, window.__sonde);
          }
          return brancher.call(this, dest, ...reste);
        };
      }, cible);
    },
  });
  const { page } = session;
  try {
    await page.waitForSelector('.ouverture.visible', { timeout: 5000 });
    await page.mouse.click(640, 360);
    await page.waitForSelector('.repertoire.actif', { timeout: 6000 });
    await page.waitForTimeout(400);
    await page.locator('.rep-btn', { hasText: 'Le monde' }).click();
    await page.waitForSelector('.monde.actif', { timeout: 5000 });
    await page.waitForSelector('.monde .concert-accord.cache', { timeout: 30000 });
    const entree = await page.evaluate(() => {
      const e = window.CLINAMEN._monde.etat();
      return { page: e.page, phase: e.phase, heure: e.heureUTC, region: e.region.nom };
    });
    const mesure = await page.evaluate(async (ms) => {
      const longues = [];
      const obs = new PerformanceObserver((liste) => {
        for (const e of liste.getEntries()) longues.push(Math.round(e.duration));
      });
      obs.observe({ type: 'longtask', buffered: false });
      let images = 0;
      let actif = true;
      const compter = () => {
        if (!actif) return;
        images++;
        requestAnimationFrame(compter);
      };
      requestAnimationFrame(compter);
      const debut = performance.now();
      const tampon = new Float32Array(2048);
      let rmsMax = 0;
      let rmsMin = Infinity;
      // La main : à mi-parcours, le visiteur agite — puis lâche.
      let mainPosee = false;
      while (performance.now() - debut < ms) {
        const ecoule = performance.now() - debut;
        if (!mainPosee && ecoule > ms * 0.35) {
          mainPosee = true;
        }
        if (mainPosee && ecoule < ms * 0.85) window.CLINAMEN._monde.main(1.4, 0.8, 0.5);
        if (window.__sonde) {
          window.__sonde.getFloatTimeDomainData(tampon);
          let s = 0;
          for (let i = 0; i < tampon.length; i++) s += tampon[i] * tampon[i];
          const rms = Math.sqrt(s / tampon.length);
          rmsMax = Math.max(rmsMax, rms);
          if (ecoule > 4000) rmsMin = Math.min(rmsMin, rms);
        }
        await new Promise((r) => setTimeout(r, 50));
      }
      actif = false;
      obs.disconnect();
      const secondes = (performance.now() - debut) / 1000;
      const journal = window.CLINAMEN._monde.journal();
      const e = window.CLINAMEN._monde.etat();
      return {
        secondes,
        fps: +(images / secondes).toFixed(1),
        longues,
        rmsMaxDb: rmsMax > 1e-8 ? +(20 * Math.log10(rmsMax)).toFixed(1) : -120,
        compte: window.CLINAMEN._monde.compte(),
        pagesJouees: [...new Set(journal.map((j) => Number(/^p(\d+)\./.exec(j.id)[1])))],
        joues: journal.length,
        libres: journal.filter((j) => j.notes > 0 && j.devie !== 0).length,
        libresDevies: journal.filter((j) => j.notes > 0 && j.devie !== 0 && j.vivant).length,
        destin: journal.filter((j) => j.notes > 0 && j.devie === 0).length,
        destinDevies: journal.filter((j) => j.notes > 0 && j.devie === 0 && j.vivant).length,
        // Régularité : l'écart entre l'heure d'un événement et l'instant audio où il est parti doit rester constant.
        derive: (() => {
          const ecarts = journal.map((j) => j.audio * 1000 - j.utc);
          const min = Math.min(...ecarts);
          return +(Math.max(...ecarts) - min).toFixed(1);
        })(),
        sortie: { page: e.page, phase: e.phase },
        hud: [...document.querySelectorAll('.monde [data-monde]')].map((n) => n.textContent),
      };
    }, args.secondes * 1000);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });
    const resume = {
      heure: args.quand,
      entree,
      ...mesure,
      nbLongues: mesure.longues.length,
      maxLongueMs: mesure.longues.length ? Math.max(...mesure.longues) : 0,
      erreursConsole: session.erreursConsole,
      requetesReseau: session.requetesReseau.length,
      mode: session.mode,
    };
    console.log(JSON.stringify(resume, null, 1));
  } finally {
    await session.fermer();
  }
}

// --------------------------------------------------------------------------------------------- mesures dans le son

function mono(pcm) {
  const m = new Float32Array(pcm.length / 2);
  for (let i = 0; i < m.length; i++) m[i] = (pcm[2 * i] + pcm[2 * i + 1]) / 65536;
  return m;
}

// Niveau (dB) d'une raie à « hz » entre t0 et t1 : ce qu'une oreille accordée sur cette hauteur y entend.
function raie(m, hz, t0, t1) {
  const i0 = Math.max(0, Math.round(t0 * SR));
  const i1 = Math.min(m.length, Math.round(t1 * SR));
  let c = 0;
  let s = 0;
  const w = (2 * Math.PI * hz) / SR;
  for (let i = i0; i < i1; i++) {
    const fenetre = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - i0)) / Math.max(1, i1 - i0 - 1));
    c += m[i] * fenetre * Math.cos(w * i);
    s += m[i] * fenetre * Math.sin(w * i);
  }
  const amplitude = (4 * Math.hypot(c, s)) / Math.max(1, i1 - i0);
  return amplitude > 1e-9 ? 20 * Math.log10(amplitude) : -180;
}

// Une attaque à cette hauteur et à cet instant : la raie monte d'au moins « seuil » dB entre avant et après.
function attaque(m, hz, t, seuil = 6) {
  const avant = raie(m, hz, t - 0.2, t - 0.02);
  const apres = raie(m, hz, t + 0.02, t + 0.2);
  return { avant, apres, montee: apres - avant, entendue: apres - avant >= seuil && apres > -70 };
}

// Corrélation de deux extraits de même longueur, au meilleur décalage (± 30 ms, à l'échantillon près).
function correler(a, b) {
  const n = Math.min(a.length, b.length);
  const max = Math.round(0.03 * SR);
  const valeurs = [];
  for (let d = -max; d <= max; d += 1) {
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = max; i < n - max; i += 3) {
      ab += a[i] * b[i + d];
      aa += a[i] * a[i];
      bb += b[i + d] * b[i + d];
    }
    valeurs.push({ decalage: d, valeur: ab / Math.sqrt(aa * bb + 1e-30) });
  }
  // Un son tenu se superpose à lui-même à bien des décalages : parmi ceux qui valent le meilleur à un centième
  // près, on retient le plus proche de zéro.
  const sommet = Math.max(...valeurs.map((x) => x.valeur));
  const retenu = valeurs.filter((x) => x.valeur >= sommet - 0.01).sort((x, y) => Math.abs(x.decalage) - Math.abs(y.decalage))[0];
  const surPlace = valeurs.find((x) => x.decalage === 0).valeur;
  return { ms: +((retenu.decalage / SR) * 1000).toFixed(2), correlation: +retenu.valeur.toFixed(4), surPlace: +surPlace.toFixed(4) };
}

// Deux extraits comparés sans regarder la phase : leur niveau (dB), bloc par bloc. Les blocs presque muets
// (sous −60 dB dans le premier) ne comptent pas.
function niveaux(a, b, bloc = 0.25) {
  const n = Math.round(bloc * SR);
  const db = (m, i0) => {
    let s = 0;
    for (let i = i0; i < i0 + n; i++) s += m[i] * m[i];
    return 10 * Math.log10(s / n + 1e-20);
  };
  const ecarts = [];
  for (let i = 0; i + n <= Math.min(a.length, b.length); i += n) {
    const na = db(a, i);
    if (na > -60) ecarts.push(Math.abs(na - db(b, i)));
  }
  ecarts.sort((x, y) => x - y);
  return { blocs: ecarts.length, ecartMedianDb: +(ecarts[ecarts.length >> 1] ?? 0).toFixed(2), ecartMaxDb: +(ecarts.at(-1) ?? 0).toFixed(2) };
}

// Les aigus d'un extrait (différence seconde : +12 dB par octave). Une attaque franche y domine ; un son d'orgue,
// grave et sans transitoire, n'y pèse presque plus : on date l'attaque sans que la phase de l'orgue s'en mêle.
function aigus(m) {
  const a = new Float32Array(m.length);
  for (let i = 2; i < m.length; i++) a[i] = m[i] - 2 * m[i - 1] + m[i - 2];
  return a;
}

// Rapport du signal à la différence de deux extraits (dB) : ce qui reste quand on retranche l'un de l'autre.
function signalSurDifference(a, b) {
  let d = 0;
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    d += (a[i] - b[i]) ** 2;
    s += a[i] * a[i];
  }
  return d === 0 ? Infinity : +(10 * Math.log10(s / d + 1e-30)).toFixed(1);
}

const hzDe = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Le journal d'un tissu sur une fenêtre de l'heure universelle : ce qui se compare d'un auditeur à l'autre.
function journalDe(tissu, debutMs, deMs, aMs) {
  return tissu.evenements
    .filter((e) => e.organe !== 'fondu' && e.organe !== 'lumiere' && e.organe !== 'mode' && e.organe !== 'clinamen')
    .map((e) => ({ id: e.id, utc: Math.round(debutMs + e.t * 1000), organe: e.organe, notes: e.notes.map((n) => +n.midi.toFixed(2)), dur: e.dur }))
    .filter((e) => e.utc >= deMs && e.utc < aMs);
}

// --------------------------------------------------------------------------------------------- raccord

// Le rendu avance par quanta de 128 échantillons. Dans Chrome, un oscillateur dont la fréquence n'est posée que
// par setValueAtTime(hz, début) et qui démarre à q échantillons du bord d'un quantum sort ses min(q, 128 − q)
// premiers échantillons à la fréquence d'avant — 440 Hz, la valeur par défaut (mesuré : la corrélation de deux
// départs vaut cos(2π·(440 − hz)·min(q, 128 − q)/44 100), à trois décimales). Sa phase de départ dépend donc de
// la place de l'attaque dans le quantum (orgue, chœur, batterie ; les tampons — corde, verre, pluie, soupir —
// n'en dépendent pas). Deux auditeurs dont les origines de rendu sont séparées d'un nombre entier de quanta
// entendent le même son (corrélation ≥ 0,999 sur la somme mono ; la stéréo n'est pas comparée) ; les autres entendent les
// mêmes notes aux mêmes instants.
// L'orgue du monde a son remède : la compilation d'une page marque ses sons d'orgue (src/monde/loi.js), et l'organe
// qui voit la marque pose sa fréquence d'avance (src/son/organes/orgue.js) — hors grille aussi, chaque son d'orgue
// se superpose sur place. Le chœur et la batterie ne l'ont pas : hors grille, leur phase diffère encore d'un
// auditeur à l'autre.
// À 44 100 Hz, la plus petite durée en millisecondes entières qui fasse un nombre entier de quanta : 1 280 ms
// (441 × 128 échantillons).
const GRILLE_MS = 1280;
// Hors grille, deux sons de chœur ou de batterie qui se recouvrent s'ajoutent avec une phase qui n'est pas la même
// d'un auditeur à l'autre (avant le remède, c'était aussi le cas de l'orgue : jusqu'à 4 dB d'écart sur un quart de
// seconde). C'est l'écart médian qui dit si les deux auditeurs entendent les mêmes couches.
const ECART_MEDIAN_DE_NIVEAU_TOLERE_DB = 1;
// Le même orgue, jusqu'à la phase : autour de chaque attaque d'orgue, les deux sons se superposent sur place.
// (Mesuré aux quatre heures de l'épreuve : 0,9986 au pire avec le remède, sous un chœur ; de −0,08 à 0,50 sans lui.)
const ORGUE_SUPERPOSE = 0.99;

async function raccord(args) {
  const loi = loiDuMonde();
  const debutA = Math.floor(instant(args.quand) / (loi.dureeDePage * 1000)) * loi.dureeDePage * 1000;
  const tissuA = exigerTissu(tisser(loi, debutA, 75), 'A');
  // B entre pendant une résonance : 0,4 s après l'attaque d'une note qui sonne encore une seconde au moins —
  // et huit secondes au moins avant la fenêtre comparée (aucun événement de la loi ne dure davantage : tout ce
  // que A jouait déjà quand B est entré s'est tu quand la comparaison commence).
  const tenue = tissuA.evenements.find((e) => e.t >= 30 && e.t <= 36.5 && e.notes.length > 0 && e.dur >= 1.5) ?? tissuA.evenements.find((e) => e.t >= 30 && e.t <= 36.5 && e.dur >= 1.5);
  if (!tenue) throw new Error('aucune résonance où entrer entre 30 et 36,5 s de cette page : choisir une autre minute');
  const entreeB = Math.round((tenue.t + 0.4) * 1000);
  const tissuB = exigerTissu(tisser(loi, debutA + entreeB, 75 - entreeB / 1000), 'B');
  // G entre lui aussi pendant une résonance, mais sur la grille de rendu de A : au dernier multiple de GRILLE_MS
  // avant l'entrée de B où un son à hauteurs, attaqué plus tôt, tient encore une demi-seconde.
  let entreeG = Math.floor(entreeB / GRILLE_MS) * GRILLE_MS;
  const sonneA = (ms) => tissuA.evenements.find((e) => e.notes.length > 0 && e.t + 0.05 < ms / 1000 && e.t + e.dur > ms / 1000 + 0.5);
  while (entreeG > 30000 && !sonneA(entreeG)) entreeG -= GRILLE_MS;
  const tenueG = sonneA(entreeG);
  if (!tenueG) throw new Error('aucune résonance où entrer sur la grille de rendu entre 30 et 36,5 s de cette page : choisir une autre minute');
  const tissuG = exigerTissu(tisser(loi, debutA + entreeG, 75 - entreeG / 1000), 'G');
  const de = debutA + 45000;
  const a = debutA + 75000;
  const journalA = journalDe(tissuA, debutA, de, a);
  const journalB = journalDe(tissuB, debutA + entreeB, de, a);
  // A joue depuis une heure : le journal de qui est entré soixante pages plus tôt.
  const tissuHeure = exigerTissu(tisser(loi, debutA - 3600000, 3675, { fondu: 0 }), 'une heure');
  const journalHeure = journalDe(tissuHeure, debutA - 3600000, de, a);
  // Témoin : la même fenêtre, une minute plus tard dans la même heure.
  const tissuT = exigerTissu(tisser(loi, debutA + 60000 + entreeB, 75 - entreeB / 1000), 'témoin');
  const journalT = journalDe(tissuT, debutA + entreeB, de, a);
  const memes = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const sansPage = (j) => j.map((e) => ({ ...e, id: e.id.replace(/^p\d+\./, '') }));

  const dossier = dossierDe(args, `raccord-${args.quand.replace(/[:]/g, '')}`);
  const session = await ouvrir();
  try {
    const sonA = mono((await rendre(session, tissuA)).pcm);
    const sonB = mono((await rendre(session, tissuB)).pcm);
    const sonG = mono((await rendre(session, tissuG)).pcm);
    const sonT = mono((await rendre(session, tissuT)).pcm);
    // Et A rendu une seconde fois : ce que la mesure donne quand rien n'a changé (le plancher de l'épreuve).
    const sonA2 = mono((await rendre(session, tissuA)).pcm);
    // Et A entré une page plus tôt : deux auditeurs qui ont tous deux un long passé (plus de 45 s avant la fenêtre).
    const sonP = mono((await rendre(session, tisser(loi, debutA - 60000, 135))).pcm);
    const extrait = (son, depuis) => son.subarray(Math.round((45 - depuis) * SR), Math.round((75 - depuis) * SR));
    const exA = extrait(sonA, 0);
    const exB = extrait(sonB, entreeB / 1000);
    const exG = extrait(sonG, entreeG / 1000);
    const exT = extrait(sonT, entreeB / 1000);
    // Chaque attaque du journal, relue dans les deux sons : autour de son instant (de 20 ms avant à 150 ms après),
    // les deux extraits se superposent-ils, et à quel décalage ?
    const attaques = journalA.filter((e) => e.organe !== 'pensee' && e.organe !== 'section');
    // Une attaque franche (corde, verre, batterie) se date : son décalage doit rester sous 10 ms. Un son qui
    // s'installe (orgue, chœur, pluie, soupir) ne se date pas à 10 ms près : il se superpose sur place — l'orgue
    // partout (sa phase de départ est préréglée), le chœur sur la même grille de rendu seulement (voir GRILLE_MS).
    const FRANCS = new Set(['corde', 'verre', 'cloche', 'batterie']);
    const details = [];
    const aigusA = aigus(exA);
    const relire = (autre) => {
      const aigusAutre = aigus(autre);
      const lus = attaques.map((e) => {
        const i0 = Math.round(((e.utc - de) / 1000 - 0.05) * SR);
        const i1 = i0 + Math.round(0.23 * SR);
        if (i0 < 0 || i1 > exA.length) return null;
        const franc = FRANCS.has(e.organe);
        // Une attaque franche se date dans les aigus ; un son tenu se compare tel quel.
        const mesure = franc ? correler(aigusA.subarray(i0, i1), aigusAutre.subarray(i0, i1)) : correler(exA.subarray(i0, i1), autre.subarray(i0, i1));
        return { t: +((e.utc - de) / 1000).toFixed(2), organe: e.organe, franc, ...mesure };
      }).filter(Boolean);
      details.push(lus);
      const francs = lus.filter((x) => x.franc);
      const tenus = lus.filter((x) => !x.franc);
      const orgues = tenus.filter((x) => x.organe === 'orgue');
      return {
        attaquesFranches: francs.length,
        aMoinsDe10ms: francs.filter((x) => Math.abs(x.ms) <= 10 && x.correlation >= 0.8).length,
        pireDecalageMs: Math.max(0, ...francs.map((x) => Math.abs(x.ms))),
        sonsTenus: tenus.length,
        superposesSurPlace: tenus.filter((x) => x.surPlace >= 0.8).length,
        orgues: orgues.length,
        orguesSuperposes: orgues.filter((x) => x.surPlace >= ORGUE_SUPERPOSE).length,
        pireOrgue: orgues.length ? Math.min(...orgues.map((x) => x.surPlace)) : null,
        pireCorrelation: Math.min(...lus.map((x) => (x.franc ? x.correlation : x.surPlace))),
      };
    };
    const resultat = {
      fenetre: `${heureDe(de)} → ${heureDe(a)} UTC`,
      entreeDeB: `${heureDe(debutA + entreeB)} UTC (+${entreeB} ms), 0,4 s après l’attaque de ${tenue.organe} ${tenue.notes.map((n) => n.nom).join(' ')} (durée ${tenue.dur} s)`,
      journal: { evenements: journalA.length, AegalB: memes(journalA, journalB), AdepuisUneHeureEgalB: memes(journalHeure, journalB) },
      son: { extraitEntier: correler(exA, exB), signalSurDifferenceDb: signalSurDifference(exA, exB), parTranchesDe5s: [0, 5, 10, 15, 20, 25].map((t) => correler(exA.subarray(t * SR, (t + 5) * SR), exB.subarray(t * SR, (t + 5) * SR)).surPlace), niveaux: niveaux(exA, exB), ...relire(exB) },
      surLaGrille: {
        entree: `${heureDe(debutA + entreeG)} UTC (+${entreeG} ms, ${entreeG / GRILLE_MS} × ${GRILLE_MS} ms), pendant ${tenueG.organe} ${tenueG.notes.map((n) => n.nom).join(' ')} attaqué ${(entreeG / 1000 - tenueG.t).toFixed(2)} s plus tôt`,
        extraitEntier: correler(exA, exG),
        signalSurDifferenceDb: signalSurDifference(exA, exG),
        niveaux: niveaux(exA, exG),
        ...relire(exG),
      },
      temoin: { journalEgal: memes(sansPage(journalA), sansPage(journalT)), extraitEntier: correler(exA, exT), niveaux: niveaux(exA, exT), ...relire(exT) },
      memeRenduDeuxFois: { extraitEntier: correler(exA, extrait(sonA2, 0)), signalSurDifferenceDb: signalSurDifference(exA, extrait(sonA2, 0)), ...relire(extrait(sonA2, 0)) },
      entreUnePagePlusTot: { extraitEntier: correler(exA, extrait(sonP, -60)), signalSurDifferenceDb: signalSurDifference(exA, extrait(sonP, -60)), parTranchesDe5s: [0, 5, 10, 15, 20, 25].map((t) => correler(exA.subarray(t * SR, (t + 5) * SR), extrait(sonP, -60).subarray(t * SR, (t + 5) * SR)).surPlace), niveaux: niveaux(exA, extrait(sonP, -60)), ...relire(extrait(sonP, -60)) },
    };
    // L'épreuve. Pour B, entré n'importe quand : mêmes journaux, attaques franches à moins de 10 ms, les mêmes
    // couches au même niveau (écart médian, bloc par bloc : la mesure ne regarde pas la phase, qui pour un son de
    // chœur ou de batterie tient à la grille de rendu), et le même orgue jusqu'à la phase — chaque attaque d'orgue
    // superposée sur place. Pour G, entré sur la grille de A : le même son — tout se superpose sur place, sons
    // tenus compris. De ce que A jouait avant leur entrée, il ne reste quand la fenêtre commence qu'une queue de
    // réverbération (« signalSurDifferenceDb »). Le témoin échoue par son journal et par ses attaques.
    const tient = (x) => x.aMoinsDe10ms === x.attaquesFranches;
    const memesCouches = (x) => x.niveaux.ecartMedianDb <= ECART_MEDIAN_DE_NIVEAU_TOLERE_DB;
    const memeSon = (x) => x.extraitEntier.surPlace >= 0.999 && x.superposesSurPlace === x.sonsTenus && tient(x);
    const memeOrgue = (x) => x.orguesSuperposes === x.orgues;
    resultat.verdict = resultat.journal.AegalB && resultat.journal.AdepuisUneHeureEgalB && tient(resultat.son) && resultat.son.attaquesFranches >= 8
      && memesCouches(resultat.son) && memeOrgue(resultat.son) && memeOrgue(resultat.entreUnePagePlusTot) && memeSon(resultat.surLaGrille)
      && !resultat.temoin.journalEgal && !tient(resultat.temoin) ? 'tenu (et le témoin échoue)' : 'NON TENU';
    fs.writeFileSync(path.join(dossier, 'raccord.json'), JSON.stringify({ ...resultat, detailAB: details[0], detailGrille: details[1], detailTemoin: details[2] }, null, 1));
    console.log(JSON.stringify(resultat, null, 1));
  } finally {
    await session.fermer();
  }
}

// --------------------------------------------------------------------------------------------- relève

async function releve(args) {
  const loi = loiDuMonde();
  const heure = instant(args.quand);
  const etat = etatDuMonde(heure, loi);
  if (etat.heure !== 'relève' || etat.phase !== 0) throw new Error('donner l’instant d’une relève : 06:00:00Z ou 18:00:00Z');
  const D = loi.dureeDePage;
  const veille = exigerPage(compilerPage(loi, etat.page - 1), 'veille');
  const apres = exigerPage(compilerPage(loi, etat.page), 'relève');
  const suite = exigerPage(compilerPage(loi, etat.page + 1), 'suite');
  const [survivante, nee] = apres.etat.lignees;
  const cv = lireCellules(veille.compile, D);
  const ca = lireCellules(apres.compile, D);
  const cs = lireCellules(suite.compile, D);
  const journal = {
    survivante: `${survivante.place} (${survivante.maniere}), génération ${survivante.generation} avant et après`,
    nee: `${nee.place} — nom : ${nee.nom.join(', ')} demi-tons au-dessus de ré`,
    reponseAvant: cv.slice(5).map((c) => c.reponse.length),
    reponseApres: ca.slice(0, 3).map((c) => c.reponse.length),
    ecoutesApres: apres.compile.captures.filter((c) => c.nom.startsWith(`appel-${nee.place}`)).map((c) => c.notes),
    gesteIdentique: cv.slice(5).every((c) => JSON.stringify(c[survivante.place]) === JSON.stringify(cv[5][survivante.place]))
      && ca.slice(0, 3).every((c) => JSON.stringify(c[survivante.place]) === JSON.stringify(cv[5][survivante.place])) && cv[5][survivante.place].length > 0,
    nomALaQuatrieme: ca[3].nom.length === 3 && ca.every((c, i) => i === 3 || c.nom.length === 0),
    laNeeSeTait: ca.every((c) => c[nee.place].length === 0),
    puisElleRepond: cs.filter((c) => c.reponse.length > 0).length,
  };
  for (const k of [5, 9]) console.log(`  veille, cellule ${k + 1} : ${direCellule(veille.compile, k)}`);
  for (const k of [0, 1, 2, 3, 4]) console.log(`  relève, cellule ${k + 1} : ${direCellule(apres.compile, k)}`);
  for (const k of [0, 1]) console.log(`  suite, cellule ${k + 1} : ${direCellule(suite.compile, k)}`);

  // Dans le son : on entre 36 s avant l'heure, et l'on relit la minute qui l'entoure.
  const avance = 36;
  const tissu = exigerTissu(tisser(loi, heure - avance * 1000, avance + 30), 'relève');
  const dossier = dossierDe(args, `releve-${args.quand.replace(/[:]/g, '')}`);
  const session = await ouvrir();
  try {
    const { pcm } = await rendre(session, tissu);
    const wav = path.join(dossier, 'son.wav');
    ecrireWav(wav, pcm);
    dessiner(wav, dossier);
    const m = mono(pcm);
    const notesDe = (compile, filtre, k) => compile.evenements.filter((e) => e.notes?.length > 0 && filtre(e) && e.tNominal >= 6 * k && e.tNominal < 6 * k + 6);
    const estReponse = (e) => typeof e.rappel === 'string' && e.rappel.startsWith('appel-');
    const estGeste = (e) => Boolean(e.tirage) && e.organe === (survivante.place === 'matin' ? 'corde' : 'verre');
    // La réponse : mêmes instants, mêmes hauteurs, avant et après l'heure. Avant, elle attaque ; après, rien n'y monte.
    const modele = notesDe(veille.compile, estReponse, 9);
    const lire = (decalage, notes) => notes.map((e) => attaque(m, hzDe(e.notes[0].midi), decalage + e.t));
    const reponses = [];
    for (const k of [6, 7, 8, 9]) reponses.push({ ou: `veille, cellule ${k + 1}`, lu: lire(avance - D, notesDe(veille.compile, estReponse, k)) });
    for (const k of [0, 1, 2]) reponses.push({ ou: `relève, cellule ${k + 1}`, lu: lire(avance + 6 * k - 54, modele) });
    const gestes = [];
    const modeleGeste = notesDe(veille.compile, estGeste, 9);
    for (const k of [7, 8, 9]) gestes.push({ ou: `veille, cellule ${k + 1}`, lu: lire(avance - D, notesDe(veille.compile, estGeste, k)) });
    for (const k of [0, 1, 2]) gestes.push({ ou: `relève, cellule ${k + 1}`, lu: lire(avance, notesDe(apres.compile, estGeste, k)) });
    const nom = apres.compile.evenements.filter((e) => e.organe === 'orgue' && (e.rappel === 'ton' || e.rappel === 'ton-haut')).map((e) => ({ note: e.notes[0].nom, ...attaque(m, hzDe(e.notes[0].midi), avance + e.t) }));
    const dire = (liste) => liste.map((x) => `${x.ou} : ${x.lu.filter((a) => a.entendue).length}/${x.lu.length} attaques (montées ${x.lu.map((a) => a.montee.toFixed(0)).join(', ')} dB ; niveaux ${x.lu.map((a) => a.apres.toFixed(0)).join(', ')} dB)`);
    const son = {
      niveauDeLaReponse: '',
      niveauDuGeste: '',
      reponses: dire(reponses),
      gesteDeLaSurvivante: dire(gestes),
      nom: nom.map((n) => `${n.note} : montée ${n.montee.toFixed(0)} dB${n.entendue ? '' : ' (NON entendue)'}`),
    };
    // Une attaque de la réponse : la raie monte d'au moins 10 dB, à un niveau qui n'est pas celui d'un fond de
    // résonances (25 dB au plus sous la plus forte attaque relevée avant l'heure). Présente : une au moins par
    // cellule. Absente : aucune, aux mêmes instants et aux mêmes hauteurs.
    const franches = (x, plancher) => x.lu.filter((a) => a.montee >= 10 && a.apres >= plancher);
    const reference = Math.max(...reponses.slice(0, 4).flatMap((x) => x.lu.filter((a) => a.montee >= 10).map((a) => a.apres)));
    const avantLHeure = reponses.slice(0, 4).map((x) => franches(x, reference - 25).length);
    const apresLHeure = reponses.slice(4).map((x) => franches(x, reference - 25).length);
    son.niveauDeLaReponse = `plus forte attaque avant l’heure : ${reference.toFixed(0)} dB ; attaques franches par cellule : ${avantLHeure.join(', ')} avant l’heure, ${apresLHeure.join(', ')} après`;
    // Le geste de la survivante : le niveau de sa hauteur sur toute la durée du geste, cellule après cellule.
    const niveauxGeste = [
      ...[7, 8, 9].map((c) => [avance - D, notesDe(veille.compile, estGeste, c)]),
      ...[0, 1, 2].map((c) => [avance, notesDe(apres.compile, estGeste, c)]),
      // Une cellule où la survivante ne joue aucune note de geste n'est pas mesurable (le verdict ne peut pas être tenu).
    ].map(([decalage, notes]) => (notes.length ? raie(m, hzDe(notes.at(-1).notes[0].midi), decalage + notes[0].t, decalage + notes.at(-1).t + 0.4) : null));
    // D'une cellule à l'autre ce niveau bouge avec le temps qu'il fait (une flûte sur la même hauteur ; le fond, lui,
    // se tait dans ces cellules) : on compare la moyenne des trois cellules d'avant à celle des trois d'après.
    const moyenne = (liste) => liste.reduce((a, b) => a + b, 0) / liste.length;
    const mesurables = niveauxGeste.every((x) => x !== null);
    const ecartDuGeste = mesurables ? Math.abs(moyenne(niveauxGeste.slice(0, 3)) - moyenne(niveauxGeste.slice(3))) : NaN;
    son.niveauDuGeste = mesurables
      ? `${niveauxGeste.map((x) => x.toFixed(1)).join(', ')} dB (trois cellules avant l’heure, trois après) — moyennes à ${ecartDuGeste.toFixed(1)} dB l’une de l’autre`
      : `non mesurable : ${niveauxGeste.map((x, k) => (x === null ? `cellule ${k < 3 ? 8 + k : k - 2} ${k < 3 ? 'de la veille' : 'de la relève'} sans geste` : `${x.toFixed(1)} dB`)).join(', ')}`;
    const verdictSon = mesurables && avantLHeure.every((n) => n >= 1) && apresLHeure.every((n) => n === 0)
      && gestes.every((x) => x.lu.some((a) => a.montee >= 6)) && ecartDuGeste <= 3 && nom.length === 3 && nom.every((n) => n.entendue);
    const resultat = {
      releve: args.quand,
      journal,
      son,
      ecartDuGesteDb: mesurables ? +ecartDuGeste.toFixed(1) : null,
      dispersionDuGesteDb: mesurables ? +(Math.max(...niveauxGeste) - Math.min(...niveauxGeste)).toFixed(1) : null,
      verdict: journal.reponseAvant.every((n) => n > 0) && journal.reponseApres.every((n) => n === 0) && journal.ecoutesApres.every((n) => n === 0) && journal.gesteIdentique && journal.nomALaQuatrieme && journal.laNeeSeTait && verdictSon ? 'tenu' : 'NON TENU',
      modele: modeleGeste.length,
    };
    fs.writeFileSync(path.join(dossier, 'releve.json'), JSON.stringify(resultat, null, 1));
    console.log(JSON.stringify(resultat, null, 1));
    console.log(`  ${dossier}`);
  } finally {
    await session.fermer();
  }
}

// --------------------------------------------------------------------------------------------- ablation

async function ablation(args) {
  const loi = loiDuMonde();
  const etat = etatDuMonde(instant(args.quand), loi);
  const [ainee, cadette] = etat.lignees;
  const entiere = exigerPage(compilerPage(loi, etat.page), 'entière');
  const seule = exigerPage(compilerPage(loi, etat.page, { sans: ainee.place }), 'sans l’aînée');
  const a = lireCellules(entiere.compile, loi.dureeDePage);
  const b = lireCellules(seule.compile, loi.dureeDePage);
  const phrase = (c) => JSON.stringify([c[cadette.place], c.reponse]);
  const changees = a.filter((c, i) => phrase(c) !== phrase(b[i])).map((c) => c.rang + 1);
  console.log(`page ${etat.page} (${heureDe(etat.page * loi.dureeDePage * 1000)} UTC) — aînée : ${ainee.place} (${ainee.maniere}) ; cadette : ${cadette.place} (${cadette.maniere})`);
  for (let k = 0; k < a.length; k++) {
    console.log(`  ${String(k + 1).padStart(2)}. avec l’aînée : ${direCellule(entiere.compile, k)}`);
    console.log(`      sans l’aînée : ${direCellule(seule.compile, k)}`);
  }
  const gesteInchange = a.every((c, i) => JSON.stringify(c[cadette.place]) === JSON.stringify(b[i][cadette.place]));
  console.log(JSON.stringify({ cellulesOuLaPhraseDeLaCadetteChange: changees, reponsesAvec: a.filter((c) => c.reponse.length).length, reponsesSans: b.filter((c) => c.reponse.length).length, sonGesteProprePareil: gesteInchange, verdict: changees.length > 0 ? 'la phrase de la cadette change' : 'RIEN NE CHANGE' }));
}

// --------------------------------------------------------------------------------------------- canon

async function canon(args) {
  const loi = loiDuMonde();
  const debut = instant(args.quand);
  const { analyserPCM } = await import('./analyse.mjs');
  const tissu = exigerTissu(tisser(loi, debut, 130), 'canon');
  const session = await ouvrir();
  try {
    const { pcm } = await rendre(session, tissu);
    // Deux appareils dont les horloges diffèrent de d secondes jouent le même monde, décalé de d : on les mêle.
    const de = 6 * SR;
    const n = 60 * SR;
    const mesures = [];
    for (const d of [0, -2, -1, -0.5, 0.5, 1, 2]) {
      const k = Math.round(d * SR);
      const melange = new Int16Array(n * 2);
      for (let i = 0; i < n; i++) {
        const j = de + i;
        const autre = j + k >= 0 && j + k < pcm.length / 2 ? j + k : j;
        melange[2 * i] = Math.max(-32768, Math.min(32767, Math.round((pcm[2 * j] + pcm[2 * autre]) / 2)));
        melange[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round((pcm[2 * j + 1] + pcm[2 * autre + 1]) / 2)));
      }
      const x = analyserPCM(melange, SR, { fenetreSec: 10 });
      mesures.push({ decalage: d, rugosite: x.rugositeMoyenne, parFenetre: x.fenetres.map((f) => f.rugosite) });
    }
    // Deux témoins, pour l'échelle : le même extrait mêlé à la minute suivante (un autre moment du monde, non un
    // canon), et mêlé à lui-même un demi-ton plus haut (ce que serait un monde sans note commune) — lu 2^(1/12) fois plus
    // vite, ce témoin est aussi accéléré de 6 % : ses attaques glissent ; il est plus doux qu'une vraie transposition.
    const temoin = (nom, autre) => {
      const melange = new Int16Array(n * 2);
      for (let i = 0; i < n; i++) {
        for (const c of [0, 1]) melange[2 * i + c] = Math.max(-32768, Math.min(32767, Math.round((pcm[2 * (de + i) + c] + autre(i, c)) / 2)));
      }
      const x = analyserPCM(melange, SR, { fenetreSec: 10 });
      return { nom, rugosite: x.rugositeMoyenne, parFenetre: x.fenetres.map((f) => f.rugosite) };
    };
    const demiTon = 2 ** (1 / 12);
    const temoins = [
      temoin('minute suivante', (i, c) => pcm[2 * (de + n + i) + c] ?? 0),
      temoin('demi-ton plus haut, 6 % plus vite', (i, c) => {
        const x = de + i * demiTon;
        const j = Math.floor(x);
        return (pcm[2 * j + c] ?? 0) * (1 - (x - j)) + (pcm[2 * (j + 1) + c] ?? 0) * (x - j);
      }),
    ];
    const seul = mesures[0].rugosite;
    const pire = Math.max(...mesures.slice(1).map((x) => x.rugosite));
    console.log(`canon — ${args.quand} + 6 s, 60 s (${[...new Set(tissu.pages.map((p) => p.etat.region.nom))].join(' → ')})`);
    for (const x of mesures) console.log(`  ${x.decalage === 0 ? 'seul    ' : `${x.decalage > 0 ? '+' : ''}${x.decalage} s`.padEnd(8)} rugosité ${x.rugosite.toFixed(3)}  (par 10 s : ${x.parFenetre.join(' ')})`);
    for (const x of temoins) console.log(`  témoin — ${x.nom.padEnd(19)} rugosité ${x.rugosite.toFixed(3)}  (par 10 s : ${x.parFenetre.join(' ')})`);
    console.log(JSON.stringify({ seul, pireEnCanon: pire, rapport: +(pire / Math.max(1e-9, seul)).toFixed(2), temoinMinuteSuivante: temoins[0].rugosite, temoinDemiTon: temoins[1].rugosite, rapportDemiTon: +(temoins[1].rugosite / Math.max(1e-9, seul)).toFixed(2) }));
  } finally {
    await session.fermer();
  }
}

// --------------------------------------------------------------------------------------------- jour

async function jour(args) {
  // Les lignes comptent les heures depuis la première page : elles ne sont des heures UTC que depuis minuit.
  if (/T/.test(args.quand) && !/T00:00(?::00(?:\.0+)?)?Z?$/.test(args.quand)) throw new Error('jour : donner une date (minuit UTC), par exemple 2027-01-01');
  const loi = loiDuMonde();
  const { createHash } = await import('node:crypto');
  const debut = instant(args.quand);
  const parJour = Math.round(86400 / loi.dureeDePage);
  const premiere = Math.floor(debut / (loi.dureeDePage * 1000));
  const signatures = new Map();
  const heures = [];
  let nulles = 0;
  let pireSuiteNulle = 0;
  let pages = 0;
  const TIRAGES = 40; // extraits de même longueur : quarante notes de geste
  // Le silence : les trous où plus rien ne sonne (hors résonances et réverbération), d'une page à l'autre.
  const SONORES = new Set(['corde', 'verre', 'orgue', 'pluie', 'soupir', 'choeur', 'batterie']);
  let finDuDernierSon = null;
  let pireSilence = { duree: 0, page: null };
  let silenceTotal = 0;
  for (let p = premiere; p < premiere + 2 * parJour; p++) {
    const { etat, compile } = compilerPage(loi, p);
    if (!compile.ok) throw new Error(`page ${p} : ${compile.erreurs.map((e) => e.message).join(' ; ')}`);
    pages++;
    const corps = JSON.stringify(compile.evenements.map((e) => [e.t, e.organe, e.notes.map((n) => n.midi), e.dur, e.texte]));
    const signature = createHash('sha256').update(corps).digest('hex');
    if (signatures.has(signature)) console.log(`  PAGES IDENTIQUES : ${signatures.get(signature)} et ${p}`);
    signatures.set(signature, p);
    const voix = compile.tirages.filter((t) => t.nom.startsWith('loi-'));
    const bits = voix.length ? voix.reduce((a, t) => a + t.entropie, 0) / voix.length : 0;
    if (voix.length > 0 && bits === 0) nulles++;
    else nulles = 0;
    pireSuiteNulle = Math.max(pireSuiteNulle, nulles);
    for (const e of compile.evenements.filter((x) => SONORES.has(x.organe)).sort((x, y) => x.t - y.t)) {
      const debutSon = (p - premiere) * loi.dureeDePage + e.t;
      if (finDuDernierSon !== null && debutSon > finDuDernierSon) {
        silenceTotal += debutSon - finDuDernierSon;
        if (debutSon - finDuDernierSon > pireSilence.duree) pireSilence = { duree: +(debutSon - finDuDernierSon).toFixed(1), page: p, heure: heureDe(p * loi.dureeDePage * 1000) };
      }
      finDuDernierSon = Math.max(finDuDernierSon ?? 0, debutSon + (e.organe === 'verre' ? 1.5 : e.dur));
    }
    const h = Math.floor((p - premiere) / (3600 / loi.dureeDePage));
    heures[h] ??= { etat, tirages: { matin: [], soir: [] }, bits: [], evenements: 0, attaques: 0, reponses: 0, vivants: {} };
    const x = heures[h];
    x.bits.push(bits);
    x.evenements += compile.evenements.length;
    for (const e of compile.evenements) {
      if (!e.notes?.length) continue;
      if (e.tirage && e.rappel) (e.organe === 'corde' ? x.tirages.matin : x.tirages.soir).push(Math.round(e.notes[0].midi) % 12);
      if (typeof e.rappel === 'string' && e.rappel.startsWith('appel-')) x.reponses++;
    }
    for (const t of voix) {
      const ev = compile.evenements.find((e) => e.id.startsWith(`${t.cle}.`) && e.tirage);
      if (ev) x.vivants[ev.organe] = Math.max(x.vivants[ev.organe] ?? 0, ev.tirage.loi.filter((q) => q > 0).length);
    }
  }
  console.log(`jour fictif ${args.quand} et son lendemain : ${pages} pages compilées, ${signatures.size} différentes`);
  console.log('heure  région      matin : degrés entendus sur 40 notes de geste (vivants dans sa loi) · soir : idem · bits par tirage (min–moy–max de l’heure) · événements par page · réponses');
  const distincts = (liste) => (liste.length >= TIRAGES ? new Set(liste.slice(0, TIRAGES)).size : `(${liste.length} notes)`);
  const series = [];
  heures.forEach((x, h) => {
    const moy = x.bits.reduce((a, b) => a + b, 0) / x.bits.length;
    series.push(moy);
    console.log(`${String(h % 24).padStart(2)} h ${h >= 24 ? '+1' : '  '} ${x.etat.region.nom.padEnd(11)} matin ${String(distincts(x.tirages.matin)).padStart(2)} (${x.vivants.corde ?? '—'})  soir ${String(distincts(x.tirages.soir)).padStart(2)} (${x.vivants.verre ?? '—'})  bits ${Math.min(...x.bits).toFixed(2)}–${moy.toFixed(2)}–${Math.max(...x.bits).toFixed(2)}  ${Math.round(x.evenements / x.bits.length)} évts/page  ${x.reponses} notes de réponse`);
  });
  const moyenne = series.reduce((a, b) => a + b, 0) / series.length;
  const ecartType = Math.sqrt(series.reduce((a, b) => a + (b - moyenne) ** 2, 0) / series.length);
  console.log(JSON.stringify({ pages, differentes: signatures.size, plusLongSilence: pireSilence, partDeSilence: +(silenceTotal / (pages * loi.dureeDePage)).toFixed(3), plusLongueSuiteDePagesAZeroBit: pireSuiteNulle, bitsParTirage: { moyenne: +moyenne.toFixed(3), ecartTypeDesHeures: +ecartType.toFixed(3), min: +Math.min(...series).toFixed(3), max: +Math.max(...series).toFixed(3) } }));
}

// --------------------------------------------------------------------------------------------- empreinte, chrono

async function empreinte(args) {
  const loi = loiDuMonde();
  const { createHash } = await import('node:crypto');
  const stable = (v) => {
    if (v === null || typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? String(v) : v;
    if (Array.isArray(v)) return v.map(stable);
    const o = {};
    for (const k of Object.keys(v).sort()) if (typeof v[k] !== 'function') o[k] = stable(v[k]);
    return o;
  };
  const debut = instant(args.quand);
  const premiere = Math.floor(debut / (loi.dureeDePage * 1000));
  for (let p = premiere; p < premiere + (args.pages ?? 4); p++) {
    const { etat, compile } = exigerPage(compilerPage(loi, p));
    const texte = JSON.stringify(stable({ ok: compile.ok, options: etat.optionsDeCompilation, duree: compile.duree, evenements: compile.evenements, tirages: compile.tirages, captures: compile.captures }));
    console.log(`${createHash('sha256').update(texte).digest('hex').slice(0, 16)}  ${String(compile.evenements.length).padStart(4)} évts  ${etat.adresse.texte}  ${heureDe(p * loi.dureeDePage * 1000)} UTC`);
  }
}

async function chrono(args) {
  const loi = loiDuMonde();
  const { creerCacheFonderie } = await import('../src/son/fonderie.js');
  const { creerCacheBorne } = await import('../src/monde/cache.js');
  const preparateurs = {
    pluie: (await import('../src/son/organes/pluie.js')).preparerPluie,
    cloche: (await import('../src/son/organes/cloche.js')).preparerCloche,
    verre: (await import('../src/son/organes/cloche.js')).preparerCloche,
    corde: (await import('../src/son/organes/corde.js')).preparerCorde,
    soupir: (await import('../src/son/organes/concret.js')).preparerConcret,
    porte: (await import('../src/son/organes/concret.js')).preparerConcret,
    foule: (await import('../src/son/organes/concret.js')).preparerConcret,
    spectre: (await import('../src/son/organes/spectre.js')).preparerSpectre,
    chimere: (await import('../src/son/organes/spectre.js')).preparerSpectre,
  };
  const cache = creerCacheBorne(creerCacheFonderie());
  const premiere = Math.floor(instant(args.quand) / (loi.dureeDePage * 1000));
  const parOrgane = new Map();
  let compilationMax = 0;
  let octetsMax = 0;
  const n = args.pages ?? 30;
  for (let p = premiere; p < premiere + n; p++) {
    const t0 = performance.now();
    const { compile } = exigerPage(compilerPage(loi, p));
    compilationMax = Math.max(compilationMax, performance.now() - t0);
    for (const e of compile.evenements) {
      const f = preparateurs[e.organe];
      const s = parOrgane.get(e.organe) ?? { n: 0, somme: 0, max: 0, lents: 0, synthese: 0 };
      parOrgane.set(e.organe, s);
      s.n++;
      if (!f) continue;
      const t1 = performance.now();
      f(e, 44100, cache);
      const d = performance.now() - t1;
      s.somme += d;
      s.max = Math.max(s.max, d);
      if (d > 1) s.synthese++;
      if (d > 50) s.lents++;
    }
    octetsMax = Math.max(octetsMax, cache.octets);
  }
  console.log(`chrono — ${n} pages depuis ${args.quand} · compilation d’une page : ${compilationMax.toFixed(1)} ms au plus · cache : ${(octetsMax / 1048576).toFixed(0)} Mo au plus (${cache.taille} tampons)`);
  for (const [organe, s] of parOrgane) console.log(`  ${organe.padEnd(9)} ${String(s.n).padStart(5)} évts · ${String(s.synthese).padStart(4)} synthèses · somme ${s.somme.toFixed(0).padStart(6)} ms · max ${s.max.toFixed(1).padStart(5)} ms · > 50 ms : ${s.lents}`);
}

// --------------------------------------------------------------------------------------------- commande

// --------------------------------------------------------------------------------------------- les relèves

const nomEcrit = (e) => e.organe === 'orgue' && typeof e.rappel === 'string' && (e.rappel === 'ton' || e.rappel === 'ton-haut' || e.rappel.startsWith('nom-écrite-'));
const ORGANE_PLACE = { matin: 'corde', soir: 'verre' };

// Ce que le journal dit d'une relève de l'année : où sont le dernier mot de la morte (les gestes de sa place dans
// les trois dernières cellules de la veille), le nom (l'orgue à 0:18), les premiers gestes du nouveau-né (les trois
// premières cellules de la page suivante). Les instants sont comptés depuis le début de la veille.
async function journalDeLaReleve(loi, rang) {
  const { instantDeLaReleve, placeDuRang } = await import('../src/monde/releves.js');
  const releve = Math.floor(instantDeLaReleve(rang) / 60000);
  const veille = exigerPage(compilerPage(loi, releve - 1), 'veille');
  const heure = exigerPage(compilerPage(loi, releve), 'relève');
  const suite = exigerPage(compilerPage(loi, releve + 1), 'suite');
  const place = placeDuRang(rang);
  const gestes = (compile, decalage, de, a) => compile.evenements
    .filter((e) => e.organe === ORGANE_PLACE[place] && e.tirage && e.notes?.length && e.tNominal >= de && e.tNominal < a)
    .map((e) => ({ t: decalage + e.tNominal, midi: Math.round(e.notes[0].midi), nom: e.notes[0].nom }));
  const nee = heure.etat.lignees.find((l) => l.place === place);
  return {
    rang,
    place,
    ecrite: nee.ecrite ?? null,
    dernierMot: gestes(veille.compile, 0, 42, 60),
    nom: heure.compile.evenements.filter(nomEcrit).map((e) => ({ t: 60 + e.tNominal, midi: Math.round(e.notes[0].midi), nom: e.notes[0].nom })),
    premiers: gestes(suite.compile, 120, 0, 18),
  };
}

// Ce qu'une suite de notes fait de la précédente : elle la reprend (toutes ses hauteurs), la déplace (une part), ou
// l'abandonne (aucune). Rien n'entendu d'un côté : « — ».
function filiation(avant, apres) {
  const a = new Set(avant.map((x) => x.midi));
  const b = new Set(apres.map((x) => x.midi));
  if (!a.size || !b.size) return '—';
  const communes = [...b].filter((m) => a.has(m)).length;
  return communes === b.size && [...a].every((m) => b.has(m)) ? 'reprend' : communes > 0 ? 'déplace' : 'abandonne';
}

async function heritage(args) {
  const { lireLoiDesReleves } = await import('./releves/entendre.mjs');
  const { instantDeLaReleve, RELEVES } = await import('../src/monde/releves.js');
  const loi = lireLoiDesReleves();
  const t = instant(args.quand);
  const premier = Array.from({ length: RELEVES }, (_, r) => r).find((r) => instantDeLaReleve(r) === t);
  if (premier === undefined) throw new Error('heritage : donner l’instant d’une relève de 2027 (06:00:00Z ou 18:00:00Z)');
  const n = args.pages ?? 1;
  const dossier = dossierDe(args, `heritage-${args.quand.replace(/[:]/g, '')}`);
  const session = await ouvrir();
  const resultats = [];
  try {
    for (let rang = premier; rang < Math.min(RELEVES, premier + n); rang++) {
      const j = await journalDeLaReleve(loi, rang);
      const debut = (Math.floor(instantDeLaReleve(rang) / 60000) - 1) * 60000;
      const { pcm, nans } = await rendre(session, exigerTissu(tisser(loi, debut, 180, { fondu: 0 }), 'héritage'));
      if (rang === premier) ecrireWav(path.join(dossier, 'son.wav'), pcm);
      const m = mono(pcm);
      // La hauteur lue : parmi les notes de do2 à do7 dont la raie attaque à l'instant donné (elle monte de 6 dB au
      // moins, au-dessus de −70 dB), la plus grave de celles qui sonnent à 15 dB au plus de la plus forte — la
      // fondamentale, sous ses partiels. Le journal ne donne que l'instant.
      const lire = (x) => {
        const attaques = [];
        for (let midi = 36; midi <= 96; midi++) {
          const a = attaque(m, hzDe(midi), x.t);
          if (a.entendue) attaques.push({ midi, montee: a.montee, niveau: a.apres });
        }
        if (!attaques.length) return null;
        const fort = Math.max(...attaques.map((a) => a.niveau));
        return attaques.find((a) => a.niveau >= fort - 15);
      };
      // Une note rejouée moins de 0,6 s après la même ne fait pas monter sa raie : on ne relit que les attaques séparables.
      const separables = (liste) => liste.filter((x) => !liste.some((y) => y.midi === x.midi && y.t < x.t && y.t > x.t - 0.6));
      const relire = (liste) => separables(liste).map((x) => ({ ...x, lu: lire(x) }));
      const parts = { dernierMot: relire(j.dernierMot), nom: relire(j.nom), premiers: relire(j.premiers) };
      const juste = (liste) => liste.filter((x) => x.lu && x.lu.midi % 12 === x.midi % 12).length;
      const r = {
        rang,
        releve: new Date(instantDeLaReleve(rang)).toISOString().slice(0, 13),
        place: j.place,
        lignee: j.ecrite ? (j.ecrite.nee ? `${j.ecrite.id} (${j.ecrite.famille})` : `${j.ecrite.id} mort-née`) : 'du monde',
        nans,
        dernierMot: `${juste(parts.dernierMot)}/${parts.dernierMot.length} hauteurs lues (classe juste)`,
        nom: `${parts.nom.map((x) => `${x.nom}→${x.lu ? x.lu.midi : '∅'}`).join(' ') || 'tu'} · ${juste(parts.nom)}/${parts.nom.length}`,
        premiers: `${juste(parts.premiers)}/${parts.premiers.length} hauteurs lues`,
        filiationLue: filiation(parts.dernierMot.filter((x) => x.lu).map((x) => x.lu), parts.premiers.filter((x) => x.lu).map((x) => x.lu)),
        filiationEcrite: filiation(j.dernierMot, j.premiers),
        lues: juste(parts.dernierMot) + juste(parts.nom) + juste(parts.premiers),
        attendues: parts.dernierMot.length + parts.nom.length + parts.premiers.length,
      };
      resultats.push(r);
      console.log(JSON.stringify(r));
    }
  } finally {
    await session.fermer();
  }
  const lues = resultats.reduce((s, r) => s + r.lues, 0);
  const attendues = resultats.reduce((s, r) => s + r.attendues, 0);
  const memes = resultats.filter((r) => r.filiationLue === r.filiationEcrite).length;
  const bilanSon = { releves: resultats.length, hauteursLues: lues, hauteursAttendues: attendues, part: +(lues / Math.max(1, attendues)).toFixed(3), filiationsAccordees: memes, nans: resultats.reduce((s, r) => s + r.nans, 0) };
  fs.writeFileSync(path.join(dossier, 'heritage.json'), JSON.stringify({ resultats, bilan: bilanSon }, null, 1));
  console.log(JSON.stringify(bilanSon));
  console.log(`  ${dossier}`);
}

async function annee() {
  const { lireLoiDesReleves } = await import('./releves/entendre.mjs');
  const { RELEVES } = await import('../src/monde/releves.js');
  const loi = lireLoiDesReleves();
  const comptes = { reprend: 0, déplace: 0, abandonne: 0, '—': 0 };
  const noms = { 0: 0, 1: 0, 2: 0, 3: 0 };
  let vides = 0;
  for (let rang = 0; rang < loi.releves; rang++) {
    const j = await journalDeLaReleve(loi, rang);
    const f = filiation(j.dernierMot, j.premiers);
    comptes[f]++;
    noms[j.nom.length]++;
    if (j.ecrite && !j.ecrite.nee) vides++;
    console.log(`${String(rang).padStart(3)} ${j.place.padEnd(5)} ${j.ecrite ? j.ecrite.id : '—'} · dernier mot ${[...new Set(j.dernierMot.map((x) => x.nom))].join(' ') || '—'} · nom ${j.nom.map((x) => x.nom).join(' ') || 'tu'} · premiers ${[...new Set(j.premiers.map((x) => x.nom))].join(' ') || '—'} · ${f}`);
  }
  console.log(JSON.stringify({ releves: loi.releves, sur: RELEVES, filiation: comptes, notesDuNom: noms, mortNees: vides }));
}

const COMMANDES = { ecoute, raccord, releve, ablation, canon, jour, empreinte, chrono, navigateur, heritage, annee };

// Lancé comme commande (et non importé par les tests) :
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const USAGE = 'Usage : node tools/monde-ecoute.mjs <ecoute|raccord|releve|ablation|canon|jour|empreinte|chrono|navigateur|heritage|annee> <heure UTC> [options] — voir l’en-tête du fichier';
  let args;
  try {
    args = lireArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n${USAGE}`);
    process.exit(1);
  }
  if (!COMMANDES[args.commande] || !args.quand) {
    console.error(USAGE);
    process.exit(1);
  }
  COMMANDES[args.commande](args).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
