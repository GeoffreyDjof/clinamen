// Prothèse en bits : ce que la langue 2 permet de vérifier dans une écoute.
//
//   - tirages       : combien, à quelle température, combien de bits par tirage, section par section ; puis fenêtre
//                     par fenêtre, avec l'entropie des hauteurs relue dans le son (le froid s'entend-il ?)
//   - mondes        : l'instant de la bifurcation (lu sur les tirages), confirmé par la corrélation des deux oreilles
//   - rappels       : qui a répondu à l'indice, avec quel poids, ce qu'il reste du souvenir dominant, ce que l'oubli
//                     a effacé — et les rappels restés sans réponse ; puis chaque rappel relu dans le son, note à note,
//                     et comparé pas pour pas à chaque mémoire présente, écrite ou captée (à laquelle ressemble-t-il ?)
//   - surprise      : bits par événement pour qui a entendu la pièce jusque-là
//   Sous « mondes 2 », les journaux lus ici portent les deux mondes, chaque entrée marquée du sien ; un spectre
//   chiffré n'est annoncé (et relu) que s'il est commun aux deux mondes, donc au centre.
//   - double écoute : la mémoire chiffrée, relue dans le son par le décodeur publié
//   - réseau        : chaque réponse du réseau relue dans le son (quel degré a sonné ?), par ensemble et par section
//   - tours         : chaque pas d'un tour sans maître relu dans le son — combien de pas justes on entend, et si
//                     l'on entend le cercle se fermer
//   - écoutes       : chaque valeur liée par « soit … = écoute » (pouls, hauteur) re-mesurée dans le son
//   - décharges     : chaque ligne « décharge » relue dans le son sans le journal — ses attaques, le neurone de chacune —,
//                     et ce qu'elles disent du temps (intervalles, variation) et de la compétition (alternance, gagnant)
//   - auto-ressemblance : la matrice des instants qui se ressemblent (image), valable pour toute partition
//
// Usage en module : analyserNoyau({ source, pcm, sampleRate, dossier }) → { lignes (Markdown), resume }

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { compiler } from '../src/langue/compile.js';
import { LECONS } from '../src/langue/reseau.js';
import { parser } from '../src/langue/parse.js';
import { symboleDeNote } from '../src/langue/surprise.js';
import { capturer } from '../src/langue/souvenir.js';
import { decoderMessage, valeursAttendues } from './double-ecoute.mjs';

const mmss = (s) => `${Math.floor(s / 60)}:${(s - 60 * Math.floor(s / 60)).toFixed(1).padStart(4, '0')}`;
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—');

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cRe = 1;
      let cIm = 0;
      for (let j = 0; j < len >> 1; j++) {
        const a = i + j;
        const b = a + (len >> 1);
        const vRe = re[b] * cRe - im[b] * cIm;
        const vIm = re[b] * cIm + im[b] * cRe;
        re[b] = re[a] - vRe; im[b] = im[a] - vIm;
        re[a] += vRe; im[a] += vIm;
        const nRe = cRe * wRe - cIm * wIm;
        cIm = cRe * wIm + cIm * wRe;
        cRe = nRe;
      }
    }
  }
}

// Matrice d'auto-ressemblance : toutes les deux secondes, la forme du spectre sur 72 bandes logarithmiques
// (60 Hz – 6 kHz, en décibels, plancher à −50 dB sous la crête, moyenne retirée), puis la corrélation entre tous
// les couples d'instants. Les retours, les reprises et l'usure d'un thème s'y voient.
function autoRessemblance(mono, sampleRate, dossier) {
  const N = 4096;
  const pas = 2 * sampleRate;
  const nbFen = Math.floor(mono.length / pas);
  if (nbFen < 4) return null;
  const BANDES = 72;
  const bornes = Array.from({ length: BANDES + 1 }, (_, i) => 60 * Math.pow(100, i / BANDES));
  const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const vecteurs = [];
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let w = 0; w < nbFen; w++) {
    const v = new Float64Array(BANDES);
    for (let pos = w * pas; pos + N <= (w + 1) * pas; pos += N) {
      for (let i = 0; i < N; i++) { re[i] = mono[pos + i] * hann[i]; im[i] = 0; }
      fft(re, im);
      for (let k = 1; k < N / 2; k++) {
        const f = (k * sampleRate) / N;
        if (f < bornes[0] || f >= bornes[BANDES]) continue;
        const b = Math.min(BANDES - 1, Math.floor((BANDES * Math.log(f / 60)) / Math.log(100)));
        v[b] += re[k] * re[k] + im[k] * im[k];
      }
    }
    let crete = -Infinity;
    for (let b = 0; b < BANDES; b++) { v[b] = 10 * Math.log10(v[b] + 1e-12); if (v[b] > crete) crete = v[b]; }
    let moyenne = 0;
    for (let b = 0; b < BANDES; b++) { v[b] = Math.max(v[b], crete - 50); moyenne += v[b] / BANDES; }
    let norme = 0;
    for (let b = 0; b < BANDES; b++) { v[b] -= moyenne; norme += v[b] * v[b]; }
    norme = Math.sqrt(norme) || 1;
    for (let b = 0; b < BANDES; b++) v[b] /= norme;
    vecteurs.push(v);
  }
  const echelle = Math.max(2, Math.floor(720 / nbFen));
  const cote = nbFen * echelle;
  const rgb = Buffer.alloc(cote * cote * 3);
  let somme = 0;
  let paires = 0;
  for (let i = 0; i < nbFen; i++) {
    for (let j = 0; j < nbFen; j++) {
      let c = 0;
      for (let b = 0; b < BANDES; b++) c += vecteurs[i][b] * vecteurs[j][b];
      if (j > i) { somme += c; paires++; }
      // corrélation de −1 à 1 ; l'image montre de 0,2 (noir) à 1 (clair)
      const x = Math.max(0, Math.min(1, (c - 0.2) / 0.8));
      const r = Math.round(255 * Math.min(1, 1.6 * x));
      const g = Math.round(255 * x * x);
      const bl = Math.round(255 * Math.max(0, 0.35 * Math.sin(Math.PI * x) + x * x * x));
      // le temps descend et va vers la droite : (0,0) en haut à gauche
      for (let dy = 0; dy < echelle; dy++) for (let dx = 0; dx < echelle; dx++) {
        const o = ((i * echelle + dy) * cote + (j * echelle + dx)) * 3;
        rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = bl;
      }
    }
  }
  const ppm = path.join(dossier, '_auto.ppm');
  const png = path.join(dossier, 'auto-ressemblance.png');
  fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${cote} ${cote}\n255\n`, 'ascii'), rgb]));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', ppm, png]);
  fs.rmSync(ppm, { force: true });
  return { png, fenetres: nbFen, moyenne: paires ? somme / paires : 0, vecteurs };
}

// Corrélation de deux canaux sur [i0, i1) ; NaN (imprimé « — ») si elle n'est pas définie : fenêtre vide, ou un canal muet.
export function correlation(g, d, i0, i1) {
  let sg = 0, sd = 0, sgg = 0, sdd = 0, sgd = 0;
  const n = i1 - i0;
  for (let i = i0; i < i1; i++) { sg += g[i]; sd += d[i]; sgg += g[i] * g[i]; sdd += d[i] * d[i]; sgd += g[i] * d[i]; }
  const cov = sgd - (sg * sd) / n;
  const vg = sgg - (sg * sg) / n;
  const vd = sdd - (sd * sd) / n;
  return n > 0 && vg > 1e-12 && vd > 1e-12 ? cov / Math.sqrt(vg * vd) : NaN;
}

// Entropie (bits) d'une liste de poids positifs ou nuls, ramenés à 1 ; NaN si tout est nul.
function entropieDe(poids) {
  const somme = poids.reduce((a, b) => a + b, 0);
  if (!(somme > 0)) return NaN;
  let h = 0;
  for (const p of poids) if (p > 0) h -= (p / somme) * Math.log2(p / somme);
  return h;
}

// Entropie des hauteurs relue dans le son, en bits, sur [t0, t1) : l'énergie du spectre est relevée autour de chaque
// hauteur possible (« hauteurs » : [{ classe, hz }], la fondamentale de chaque possible de la loi), à moins d'un
// demi-écart de la hauteur voisine ; les énergies sont réunies par classe (une note et ses octaves), ramenées à 1,
// et l'on rend l'entropie de cette répartition. Tout se vaut : log2(nombre de classes) ; une seule hauteur sonne : 0.
// C'est une mesure du son, non du journal : tout ce qui sonne sur ces hauteurs y entre (un autre organe, le second
// harmonique d'une note plus grave de la même loi, le bruit du fond), et une note qui résonne encore compte encore.
// Une note plus brève que l'inverse de l'écart entre deux hauteurs voisines déborde sur elles (53 degrés par octave
// autour de 220 Hz : 2,9 Hz d'écart, donc une note d'une demi-seconde) : la mesure se lit d'une fenêtre à l'autre,
// comme une pente, plus que comme une valeur.
export function entropieDesHauteurs(mono, sampleRate, t0, t1, hauteurs) {
  const hz = [...new Set(hauteurs.map((h) => h.hz))].filter((f) => f > 0 && f < 0.45 * sampleRate).sort((a, b) => a - b);
  const i0 = Math.max(0, Math.floor(t0 * sampleRate));
  const i1 = Math.min(mono.length, Math.floor(t1 * sampleRate));
  if (hz.length < 2 || i1 - i0 < 0.05 * sampleRate) return NaN;
  const classeDe = new Map(hauteurs.map((h) => [h.hz, h.classe]));
  // Demi-écart entre deux hauteurs voisines (en rapport de fréquences), un quart de ton au plus
  let ecart = Infinity;
  for (let i = 1; i < hz.length; i++) ecart = Math.min(ecart, hz[i] / hz[i - 1]);
  const demi = Math.min(Math.sqrt(ecart), Math.pow(2, 1 / 24));
  // Une raie (fenêtre de Hann : deux cases de chaque côté) doit tenir dans le demi-écart de la hauteur la plus grave
  let N = 8192;
  while (N < 131072 && (2 * sampleRate) / N > hz[0] * (demi - 1)) N *= 2;
  const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const kMin = Math.max(1, Math.floor(((hz[0] / demi) * N) / sampleRate));
  const kMax = Math.min(N / 2 - 1, Math.ceil((hz[hz.length - 1] * demi * N) / sampleRate));
  const puissance = new Float64Array(kMax + 1);
  for (let pos = i0; pos === i0 || pos + N <= i1; pos += N >> 1) {
    for (let i = 0; i < N; i++) { re[i] = pos + i < i1 ? mono[pos + i] * hann[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let k = kMin; k <= kMax; k++) puissance[k] += re[k] * re[k] + im[k] * im[k];
  }
  const energie = new Map([...new Set(classeDe.values())].map((c) => [c, 0]));
  let j = 0;
  for (let k = kMin; k <= kMax; k++) {
    const f = (k * sampleRate) / N;
    while (j + 1 < hz.length && Math.abs(Math.log(hz[j + 1] / f)) <= Math.abs(Math.log(hz[j] / f))) j++;
    if (Math.abs(Math.log(hz[j] / f)) <= Math.log(demi)) energie.set(classeDe.get(hz[j]), energie.get(classeDe.get(hz[j])) + puissance[k]);
  }
  return entropieDe([...energie.values()]);
}

// Puissance d'un signal à une fréquence donnée, sur [i0, i0 + n) : corrélation avec une exponentielle complexe,
// fenêtre de Hann.
function puissanceA(x, sampleRate, i0, n, hz) {
  const w = (2 * Math.PI * hz) / sampleRate;
  const dc = Math.cos(w);
  const ds = Math.sin(w);
  let c = 1;
  let s = 0;
  let re = 0;
  let im = 0;
  for (let i = 0; i < n; i++) {
    const v = (x[i0 + i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
    re += v * c;
    im -= v * s;
    const nc = c * dc - s * ds;
    s = c * ds + s * dc;
    c = nc;
  }
  return (re * re + im * im) / (n * n);
}

// Plus petite hausse de puissance tenue pour une attaque : celle d'une note à −80 dB environ. En dessous — le
// silence, ou une résonance qui ne fait que décroître — rien n'a attaqué, et aucun degré n'est relu.
const HAUSSE_MIN = 1e-10;

// Relit une réponse du réseau dans le son : parmi les p degrés de l'octave de la ligne, celui dont l'énergie
// augmente le plus à l'instant de l'attaque (énergie juste après, moins énergie juste avant). Ce qui résonne
// encore des notes précédentes décroît et ne compte donc pas. Rend −1 si rien n'attaque à cet instant.
// « mesure » est la durée dont dispose la note (un tiers du pas pour une mesure à trois temps).
export function relireDegre(canal, sampleRate, { instant, pas, frequences, mesure = pas / 3 }) {
  const duree = Math.max(0.1, Math.min(0.3, mesure * 0.75));
  const n = Math.floor(duree * sampleRate);
  const apres = Math.floor((instant + 0.005) * sampleRate);
  // Avant le début du son, la fenêtre lit le silence (puissanceA lit des zéros hors du tampon) : ramenée au début, elle
  // contiendrait la note elle-même, et une attaque au tout début ne se lirait pas.
  const avant = Math.floor((instant - 0.005) * sampleRate) - n;
  let meilleur = -1;
  let gain = HAUSSE_MIN;
  for (let q = 0; q < frequences.length; q++) {
    const g = puissanceA(canal, sampleRate, apres, n, frequences[q]) - puissanceA(canal, sampleRate, avant, n, frequences[q]);
    if (g > gain) {
      gain = g;
      meilleur = q;
    }
  }
  return meilleur;
}

// Relit un rappel dans le son. Chaque note que la ligne a jouée est relue à son attaque (relireDegre), parmi les
// hauteurs de toutes les mémoires présentes ; puis, pas pour pas, on compte les notes entendues qui sont celles de
// chaque mémoire au même pas. « memoires » : [{ nom, motif }], un motif étant une suite de notes (avec « hz ») ou de
// silences (null) ; « evenements » : les notes de la ligne, avec leur instant joué « t » et leur instant écrit
// « tNominal » (qui donne le pas) ; « longueur » : celle du souvenir rendu (une ligne qui répète repart au pas 0).
// Deux hauteurs à moins de 5 cents sont la même. Une note sans attaque lisible n'est celle d'aucune mémoire.
export function relireRappel(canal, sampleRate, { evenements, t, pas, longueur, memoires }) {
  const hauteurs = [];
  const rang = (hz) => {
    let k = 0;
    for (let i = 1; i < hauteurs.length; i++) if (Math.abs(Math.log(hauteurs[i] / hz)) < Math.abs(Math.log(hauteurs[k] / hz))) k = i;
    return k;
  };
  for (const { motif } of memoires) {
    for (const n of motif) if (n && (hauteurs.length === 0 || Math.abs(1200 * Math.log2(hauteurs[rang(n.hz)] / n.hz)) >= 5)) hauteurs.push(n.hz);
  }
  const notes = evenements.map((e) => {
    const entendue = hauteurs.length ? relireDegre(canal, sampleRate, { instant: e.t, pas, mesure: pas, frequences: hauteurs }) : -1;
    const j = Math.round(((e.tNominal ?? e.t) - t) / pas);
    return { pas: longueur > 0 ? ((j % longueur) + longueur) % longueur : j, jouee: rang(e.notes[0].hz), entendue };
  });
  const parts = Object.fromEntries(memoires.map(({ nom, motif }) => [
    nom,
    notes.filter((x) => x.entendue >= 0 && motif[x.pas] && rang(motif[x.pas].hz) === x.entendue).length,
  ]));
  const plus = Math.max(0, ...Object.values(parts));
  return {
    notes: notes.length,
    reluesJouees: notes.filter((x) => x.entendue >= 0 && x.entendue === x.jouee).length,
    muettes: notes.filter((x) => x.entendue < 0).length,
    parts,
    plusProches: plus > 0 ? Object.keys(parts).filter((nom) => parts[nom] === plus) : [],
    entendues: notes.map((x) => (x.entendue >= 0 ? hauteurs[x.entendue] : null)),
  };
}

// Relit un tour sans maître dans le son : le degré de chaque pas (une note par pas, « toutes » secondes), puis ce
// qu'un auditeur qui connaît la leçon peut compter sans le journal — les pas justes d'affilée depuis le départ
// (chaque note entendue est-elle la suite des deux précédentes ENTENDUES ?) et le retour sur la première note.
// « grille(k) » donne les fréquences des p degrés où chercher le pas k. Un pas sans attaque lisible vaut −1 :
// il n'est jamais juste, et se compte à part.
export function relireTour(canal, sampleRate, { t, toutes, pas, tour, depart, lecon, grille }) {
  const [alpha, beta] = lecon;
  const degres = [];
  for (let k = 0; k < pas; k++) {
    degres.push(relireDegre(canal, sampleRate, { instant: t + k * toutes, pas: toutes, mesure: toutes, frequences: grille(k) }));
  }
  const p = grille(0).length;
  let [a, b] = depart;
  let justes = 0;
  while (justes < pas && degres[justes] === (((alpha * a + beta * b) % p) + p) % p) {
    a = b;
    b = degres[justes];
    justes++;
  }
  return {
    degres,
    justes,
    ferme: justes >= tour && degres[tour - 1] === depart[0],
    muets: degres.filter((d) => d < 0).length,
    visites: new Set([...depart, ...degres.filter((d) => d >= 0)]).size,
  };
}

// Flux spectral d'une fenêtre : à chaque trame (1024 points, pas de 256), la somme des hausses de module dans la
// bande donnée. C'est une enveloppe d'attaques.
function enveloppeAttaques(x, sampleRate, t0, t1, [fMin, fMax]) {
  const N = 1024;
  const saut = 256;
  const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const k0 = Math.max(1, Math.floor((fMin * N) / sampleRate));
  const k1 = Math.min(N / 2 - 1, Math.ceil((fMax * N) / sampleRate));
  // Bande vide (des notes au-dessus de ce que l'on écoute) : rien à relire, plutôt qu'une exception.
  if (k1 < k0) return { flux: [], cadence: sampleRate / saut };
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let precedent = null;
  const flux = [];
  for (let pos = Math.max(0, Math.floor(t0 * sampleRate) - N); pos + N <= Math.min(x.length, Math.ceil(t1 * sampleRate)); pos += saut) {
    for (let i = 0; i < N; i++) { re[i] = x[pos + i] * hann[i]; im[i] = 0; }
    fft(re, im);
    const module = new Float64Array(k1 - k0 + 1);
    for (let k = k0; k <= k1; k++) module[k - k0] = Math.log1p(1000 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
    let somme = 0;
    if (precedent) for (let k = 0; k < module.length; k++) if (module[k] > precedent[k]) somme += module[k] - precedent[k];
    flux.push(somme);
    precedent = module;
  }
  return { flux, cadence: sampleRate / saut };
}

// Enveloppe d'attaques qui ne confond pas une attaque avec un battement : à chaque trame (1024 points, pas de 256,
// fenêtre de Hann), la somme des hausses du module compressé, ln(1 + 1000·module), dans la bande, comptées non contre
// la trame précédente mais contre le plus fort des trois canaux voisins deux trames plus tôt (le « super-flux » de
// S. Böck et G. Widmer, 2013) : une note qui résonne et dont les partiels battent ne monte jamais au-dessus de ce
// qu'elle était un peu avant, à une case près ; une attaque, si. Une case ne compte que si elle monte d'au moins 0,1 :
// un son tenu fait trembler ses cases lointaines (les deux images d'une sinusoïde y interfèrent), de bien moins.
const HAUSSE_DE_CASE = 0.1;
function fluxSansBattements(x, sampleRate, t0, t1, [fMin, fMax]) {
  const N = 1024;
  const saut = 256;
  const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const k0 = Math.max(1, Math.floor((fMin * N) / sampleRate));
  const k1 = Math.min(N / 2 - 2, Math.ceil((fMax * N) / sampleRate));
  const debut = Math.max(0, Math.floor(t0 * sampleRate) - N);
  if (k1 < k0) return { flux: [], cadence: sampleRate / saut, debut };
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const modules = [];
  const flux = [];
  for (let pos = debut; pos + N <= Math.min(x.length, Math.ceil(t1 * sampleRate)); pos += saut) {
    for (let i = 0; i < N; i++) { re[i] = x[pos + i] * hann[i]; im[i] = 0; }
    fft(re, im);
    const m = new Float64Array(k1 - k0 + 3);
    for (let k = k0 - 1; k <= k1 + 1; k++) m[k - k0 + 1] = Math.log1p(1000 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
    const ref = modules.length >= 2 ? modules[modules.length - 2] : null;
    let somme = 0;
    if (ref) {
      for (let k = 1; k < m.length - 1; k++) {
        const plafond = Math.max(ref[k - 1], ref[k], ref[k + 1]);
        if (m[k] > plafond + HAUSSE_DE_CASE) somme += m[k] - plafond;
      }
    }
    flux.push(somme);
    modules.push(m);
  }
  return { flux, cadence: sampleRate / saut, debut };
}

// Des décharges relues dans le son, sans le journal : leurs instants, puis le neurone de chacune.
//   1. Attaques : les sommets de l'enveloppe d'attaques (fluxSansBattements) dans la bande des notes de la grappe, de
//      6 % sous la plus grave jusqu'à huit fois la plus aiguë (10 kHz au plus) — une attaque s'entend surtout dans les
//      aigus —, maxima sur ±25 ms, d'au moins un dixième du plus fort sommet de la fenêtre (et de FLUX_MIN). Sur un vrai
//      rendu, une attaque y monte de deux à cinq cents, un son tenu (le bourdon d'orgue, dont les harmoniques tombent
//      sur les notes de la grappe) n'y tremble que de cinq au plus. L'instant d'un sommet est celui de sa trame, plus le
//      décalage mesuré sur des notes pincées entre le plus fort accroissement du spectre et l'attaque.
//   2. Deux attaques à moins de 40 ms n'en font qu'une, la plus forte : deux décharges aussi proches ne se séparent pas
//      à cette oreille.
//   3. Le neurone : celui dont la note monte le plus à l'attaque, si elle monte d'au moins un facteur 2, sur le temps
//      qui la sépare de l'attaque suivante (de 0,1 à 0,3 s, comme relireDegre) ; sinon — une note qui se répète sur
//      elle-même pendant qu'elle résonne encore peut ne pas monter : les deux ondes s'ajoutent selon leur phase —, celui
//      dont la note perd le moins, ou gagne le plus, en proportion, parmi celles qui sonnent au quart au moins de la plus
//      forte : les autres ne font que décroître. Cela ne suffit pas
//      toujours : une note qui se répète se lit encore de travers une fois sur quatre ou cinq, en particulier sous un
//      timbre dont les partiels tombent sur les autres notes de la grappe (la cloche : 1,2 et 1,5 fois la fondamentale,
//      une tierce et une quinte).
// Rend [{ t, neurone }], dans l'ordre du temps, entre t1 et t2.
const DECALAGE_ATTAQUE = 0.6;
// Plus petit sommet tenu pour une attaque : sous lui, rien ne commence (un son tenu ne fait que trembler, de bien moins).
const FLUX_MIN = 1;
export function relireDecharges(x, sampleRate, { t1, t2, frequences }) {
  const N = 1024;
  const SAUT = 256;
  const t0 = Math.max(0, t1 - 0.05);
  const bande = [Math.min(...frequences) * 0.94, Math.min(10000, 8 * Math.max(...frequences))];
  const { flux, cadence, debut } = fluxSansBattements(x, sampleRate, t0, t2 + 0.1, bande);
  const instantDe = (j) => (debut + j * SAUT + DECALAGE_ATTAQUE * N) / sampleRate;
  // Le plancher : un dixième du plus fort sommet de la fenêtre (et FLUX_MIN au moins). Une attaque y monte de quelques
  // centaines, un son tenu n'y tremble que de quelques unités : le compte, compressé, dépend peu de la force.
  const plancher = Math.max(FLUX_MIN, 0.1 * Math.max(0, ...flux));
  const r = Math.max(1, Math.round(0.025 * cadence));
  const attaques = [];
  for (let j = 1; j < flux.length; j++) {
    let sommet = flux[j] > 0;
    for (let d = -r; d <= r && sommet; d++) {
      const k = j + d;
      if (d !== 0 && k >= 0 && k < flux.length && (flux[k] > flux[j] || (d < 0 && flux[k] === flux[j]))) sommet = false;
    }
    if (!sommet || flux[j] < plancher) continue;
    const t = instantDe(j);
    if (t < t1 - 0.02 || t > t2 + 0.02) continue;
    const voisine = attaques.length ? attaques[attaques.length - 1] : null;
    if (voisine && t - voisine.t < 0.04) {
      if (flux[j] > voisine.force) attaques[attaques.length - 1] = { t, force: flux[j] };
    } else attaques.push({ t, force: flux[j] });
  }
  return attaques.map((a, k) => {
    const mesure = Math.min(0.4, (attaques[k + 1]?.t ?? a.t + 0.4) - a.t);
    const n = Math.floor(Math.max(0.1, Math.min(0.3, mesure * 0.75)) * sampleRate);
    const apres = Math.floor((a.t + 0.005) * sampleRate);
    const avant = Math.max(0, Math.floor((a.t - 0.005) * sampleRate) - n);
    const p = frequences.map((hz) => [puissanceA(x, sampleRate, avant, n, hz), puissanceA(x, sampleRate, apres, n, hz)]);
    let neurone = -1;
    let hausse = HAUSSE_MIN;
    p.forEach(([b, ap], q) => {
      if (ap - b > hausse && ap >= 2 * b) {
        hausse = ap - b;
        neurone = q;
      }
    });
    if (neurone < 0) {
      // Aucune note ne double : celle qui perd le moins, ou gagne le plus, en proportion — les autres ne font que décroître.
      // (Parmi les notes qui sonnent vraiment après l'attaque : au quart au moins de la plus forte — une note muette que
      // la fuite spectrale effleure aurait un rapport immense et sans objet.)
      const plusForte = Math.max(...p.map(([, ap]) => ap));
      let rapport = 0;
      p.forEach(([b, ap], q) => {
        if (ap > HAUSSE_MIN && ap >= 0.25 * plusForte && ap / Math.max(b, HAUSSE_MIN) > rapport) {
          rapport = ap / Math.max(b, HAUSSE_MIN);
          neurone = q;
        }
      });
    }
    return { t: a.t, neurone };
  });
}

// Ce qu'une suite de décharges dit de son temps et de sa compétition : leur nombre, l'intervalle médian, la variation
// des intervalles (écart type / moyenne : 0, un pouls parfait), l'alternance (part des décharges consécutives faites
// par deux neurones différents), la part de chaque neurone et celui qui gagne (le plus fréquent).
export function statistiqueDecharges(liste, n) {
  const ints = liste.slice(1).map((x, k) => x.t - liste[k].t);
  const moyenne = ints.length ? ints.reduce((s, v) => s + v, 0) / ints.length : NaN;
  const variation = ints.length ? Math.sqrt(ints.reduce((s, v) => s + (v - moyenne) * (v - moyenne), 0) / ints.length) / moyenne : NaN;
  const parts = new Array(n).fill(0);
  for (const x of liste) if (x.neurone >= 0) parts[x.neurone]++;
  const gagnant = parts.indexOf(Math.max(...parts));
  const suites = liste.slice(1).map((x, k) => [liste[k].neurone, x.neurone]).filter(([a, b]) => a >= 0 && b >= 0);
  return {
    nombre: liste.length,
    intervalleMedian: ints.length ? [...ints].sort((a, b) => a - b)[ints.length >> 1] : NaN,
    variation,
    alternance: suites.length ? suites.filter(([a, b]) => a !== b).length / suites.length : NaN,
    parts,
    gagnant,
    partDuGagnant: liste.length ? parts[gagnant] / liste.length : NaN,
  };
}

// Apparie les décharges écrites (journal) et relues (son) : chaque écrite prend la relue la plus proche, à 30 ms au
// plus, qui n'a pas déjà servi.
export function apparierDecharges(ecrites, relues, tolerance = 0.03) {
  const prises = new Set();
  const paires = [];
  for (const e of ecrites) {
    let meilleure = -1;
    for (let k = 0; k < relues.length; k++) {
      if (prises.has(k) || Math.abs(relues[k].t - e.t) > tolerance) continue;
      if (meilleure < 0 || Math.abs(relues[k].t - e.t) < Math.abs(relues[meilleure].t - e.t)) meilleure = k;
    }
    if (meilleure >= 0) {
      prises.add(meilleure);
      paires.push([e, relues[meilleure]]);
    }
  }
  return paires;
}

// Le pouls d'une fenêtre, relu dans le son : la plus courte période à laquelle l'enveloppe d'attaques se ressemble
// (premier sommet de son autocorrélation qui atteigne la moitié du plus haut). L'autocorrélation n'est pas
// renormalisée par le nombre de trames qui se recouvrent : les longues périodes n'y sont pas favorisées.
export function relirePouls(x, sampleRate, t0, t1, bande) {
  const { flux, cadence } = enveloppeAttaques(x, sampleRate, t0, t1, bande);
  const n = flux.length;
  if (n < 16) return null;
  const moyenne = flux.reduce((s, v) => s + v, 0) / n;
  const e = flux.map((v) => v - moyenne);
  const min = Math.max(2, Math.round(0.06 * cadence));
  const max = Math.min(n - 4, Math.round(Math.min(3, (t1 - t0) / 2) * cadence));
  const r = new Float64Array(max + 2);
  for (let d = min - 1; d <= max + 1; d++) {
    let somme = 0;
    for (let i = 0; i + d < n; i++) somme += e[i] * e[i + d];
    r[d] = somme / n;
  }
  const sommets = [];
  for (let d = min; d <= max; d++) if (r[d] > 0 && r[d] > r[d - 1] && r[d] >= r[d + 1]) sommets.push(d);
  if (sommets.length === 0) return null;
  const plusHaut = Math.max(...sommets.map((d) => r[d]));
  const d = sommets.find((x2) => r[x2] >= 0.5 * plusHaut);
  const courbure = r[d - 1] - 2 * r[d] + r[d + 1];
  return (d + (courbure !== 0 ? (0.5 * (r[d - 1] - r[d + 1])) / courbure : 0)) / cadence;
}

// La hauteur d'une fenêtre, relue dans le son : la crête du spectre moyen dans la bande donnée (trames de 16384
// points : 2,7 Hz par case, interpolation parabolique).
export function relireHauteur(x, sampleRate, t0, t1, [fMin, fMax]) {
  const N = 16384;
  const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const spectre = new Float64Array(N / 2);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let trames = 0;
  const fin = Math.min(x.length, Math.ceil(t1 * sampleRate));
  for (let pos = Math.max(0, Math.floor(t0 * sampleRate)); pos + N <= fin || trames === 0; pos += N / 4) {
    if (pos >= x.length) break;
    // Une fenêtre plus courte qu'une trame : rien au-delà de sa fin (des zéros), pas le son qui suit.
    for (let i = 0; i < N; i++) { re[i] = (pos + i < fin ? x[pos + i] : 0) * hann[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < N / 2; k++) spectre[k] += re[k] * re[k] + im[k] * im[k];
    trames++;
  }
  const k0 = Math.max(2, Math.floor((fMin * N) / sampleRate));
  const k1 = Math.min(N / 2 - 2, Math.ceil((fMax * N) / sampleRate));
  let k = k0;
  for (let i = k0; i <= k1; i++) if (spectre[i] > spectre[k]) k = i;
  if (!(spectre[k] > 0)) return null;
  const [a, b, c2] = [Math.log(spectre[k - 1] + 1e-30), Math.log(spectre[k]), Math.log(spectre[k + 1] + 1e-30)];
  const courbure = a - 2 * b + c2;
  return ((k + (courbure !== 0 ? (0.5 * (a - c2)) / courbure : 0)) * sampleRate) / N;
}

export function analyserNoyau({ source, pcm, sampleRate, dossier }) {
  const nb = pcm.length >> 1;
  // Le mono sert à toute partition (auto-ressemblance) ; les deux oreilles, à la langue 2 seule : elles ne sont
  // allouées qu'après la compilation (dix minutes à 44,1 kHz : 400 Mio de moins pour une partition de première langue).
  const mono = new Float64Array(nb);
  for (let i = 0; i < nb; i++) mono[i] = 0.5 * (pcm[i * 2] / 32768 + pcm[i * 2 + 1] / 32768);
  const lignes = [];
  const resume = {};

  const auto = autoRessemblance(mono, sampleRate, dossier);
  if (auto) {
    lignes.push('## Auto-ressemblance', '', `![Matrice d’auto-ressemblance](auto-ressemblance.png)`, '',
      `${auto.fenetres} fenêtres de 2 s · corrélation moyenne de la forme spectrale entre instants distincts : ${f2(auto.moyenne)} (1 = tout se ressemble ; le temps va de gauche à droite et de haut en bas).`, '');
    resume.autoRessemblance = +auto.moyenne.toFixed(3);
  }

  const c = compiler(source);
  if (!c.ok || c.meta.langue !== 2) return { lignes, resume };
  const gauche = new Float64Array(nb);
  const droite = new Float64Array(nb);
  for (let i = 0; i < nb; i++) {
    gauche[i] = pcm[i * 2] / 32768;
    droite[i] = pcm[i * 2 + 1] / 32768;
  }

  const sections = c.evenements.filter((e) => e.organe === 'section').map((e) => ({ nom: e.texte, t: e.t }));
  if (sections.length === 0 || sections[0].t > 0.01) sections.unshift({ nom: '(début)', t: 0 });
  const sectionDe = (t) => {
    let s = sections[0];
    for (const x of sections) if (x.t <= t + 1e-9) s = x;
    return s.nom;
  };
  const parSection = (liste, cle) => {
    const m = new Map(sections.map((s) => [s.nom, []]));
    for (const x of liste) m.get(sectionDe(x.t))?.push(cle(x));
    return m;
  };
  const moyenne = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

  lignes.push('## Noyau (langue 2)', '');

  // Sur un extrait (« ecoute.mjs --a »), la partition va plus loin que le son : ce qui tombe après sa fin n'est ni
  // compté ni relu (une réponse hors du son passerait pour muette), et le rapport dit combien en est laissé.
  // Une attaque se relit sur ce qui la suit (relireDegre : 0,3 s au plus) : il faut ce son-là avant la fin.
  const finSon = nb / sampleRate;
  const RELECTURE = 0.31;
  const horsExtrait = {};
  const garder = (cle, liste, dedans) => {
    const gardes = liste.filter(dedans);
    if (gardes.length < liste.length) horsExtrait[cle] = liste.length - gardes.length;
    return gardes;
  };
  c.tirages = garder('tirages', c.tirages, (x) => x.t < finSon);
  c.rappels = garder('rappels', c.rappels, (x) => x.t < finSon);
  c.surprises = garder('surprises', c.surprises, (x) => x.t < finSon);
  c.captures = garder('captures', c.captures, (x) => x.t <= finSon);
  if (c.interrogations) c.interrogations = garder('reponses', c.interrogations, (x) => x.role !== 'réponse' || x.instant + RELECTURE <= finSon);
  if (c.ecoutes) c.ecoutes = garder('ecoutes', c.ecoutes, (x) => x.t2 <= finSon);
  // Une décharge se relit comme une attaque (son neurone : sur ce qui la suit, 0,3 s au plus).
  if (c.decharges) c.decharges = garder('decharges', c.decharges, (x) => x.t + RELECTURE <= finSon);
  if (c.tours) {
    // Un tour coupé par la fin du son se relit jusqu'à elle ; son cercle n'est pas conclu.
    let pasHors = 0;
    c.tours = garder('tours', c.tours, (x) => x.t + RELECTURE <= finSon).map((x) => {
      const pas = Math.min(x.pas, Math.floor((finSon - RELECTURE - x.t) / x.toutes + 1e-9) + 1);
      pasHors += x.pas - pas;
      return pas < x.pas ? { ...x, pasEcrits: x.pas, pas } : x;
    });
    if (pasHors > 0) horsExtrait.pasDeTours = pasHors;
  }
  if (Object.keys(horsExtrait).length > 0) {
    const noms = { tirages: 'tirages', rappels: 'rappels', surprises: 'mesures de surprise', captures: 'captures', reponses: 'réponses', ecoutes: 'écoutes', tours: 'tours', pasDeTours: 'pas de tours', decharges: 'décharges' };
    lignes.push(`**Extrait** : le son s’arrête à ${mmss(finSon)} ; hors de l’extrait, ni comptés ni relus : ${Object.entries(horsExtrait).map(([cle, n]) => `${n} ${noms[cle]}`).join(', ')}.`, '');
    resume.horsExtrait = horsExtrait;
  }

  if (c.tirages.length > 0) {
    const tir = parSection(c.tirages, (x) => x);
    lignes.push(`**Tirages** : ${c.tirages.length} · entropie tirée ${c.tirages.reduce((s, x) => s + x.entropie, 0).toFixed(0)} bits au total.`, '',
      '| Section | Tirages | Température moyenne | Bits par tirage | Valeurs distinctes |', '| --- | ---: | ---: | ---: | ---: |');
    for (const [nom, liste] of tir) {
      if (liste.length === 0) continue;
      lignes.push(`| ${nom} | ${liste.length} | ${f2(moyenne(liste.map((x) => x.temperature)))} | ${f2(moyenne(liste.map((x) => x.entropie)))} | ${new Set(liste.map((x) => x.valeur)).size} |`);
    }
    lignes.push('');

    // Fenêtre par fenêtre : ce que dit la loi (journal), ce qui a été tiré, et ce qui s'en retrouve dans le son.
    // Les hauteurs sont celles des possibles d'une seule note ; une loi qui compte un accord ou une mémoire n'a pas
    // de répartition de hauteurs à relire, et les deux dernières colonnes restent vides.
    const possibles = new Map(parser(source).possibles ?? []);
    const classe = (note) => symboleDeNote(note, c.meta.temperament);
    const FENETRE = 10;
    const fenetres = [];
    for (const [nom, liste] of tir) {
      if (liste.length === 0) continue;
      const debut = Math.min(...liste.map((x) => x.t));
      const nb = Math.max(1, Math.ceil((Math.max(...liste.map((x) => x.t)) - debut + 1e-6) / FENETRE));
      for (let w = 0; w < nb; w++) {
        const t0 = debut + w * FENETRE;
        const dans = liste.filter((x) => x.t >= t0 && x.t < t0 + FENETRE);
        if (dans.length === 0) continue;
        const lois = [...new Set(dans.map((x) => x.nom))].map((n) => possibles.get(n) ?? []);
        const hauteurs = [];
        // Sous huit tirages, une répartition de hauteurs ne dit rien (une fin de section, deux notes) : la colonne reste vide
        let lisible = lois.length > 0 && dans.length >= 8;
        for (const options of lois) for (const o of options) {
          if (o.silence) continue;
          if (o.memoire || o.notes.length !== 1) { lisible = false; continue; }
          hauteurs.push({ classe: classe(o.notes[0]), hz: o.notes[0].hz });
        }
        const comptes = new Map();
        for (const x of dans) {
          const o = possibles.get(x.nom)?.[x.choisi];
          if (!o || o.silence || o.memoire || o.notes.length !== 1) continue;
          comptes.set(classe(o.notes[0]), (comptes.get(classe(o.notes[0])) ?? 0) + 1);
        }
        const fin = Math.min(t0 + FENETRE, nb === w + 1 ? Math.max(...dans.map((x) => x.t)) + 0.5 : Infinity);
        fenetres.push({
          section: nom, t0, t1: fin, tirages: dans.length,
          temperature: moyenne(dans.map((x) => x.temperature)),
          bits: moyenne(dans.map((x) => x.entropie)),
          distinctes: comptes.size,
          tirees: lisible ? entropieDe([...comptes.values()]) : NaN,
          son: lisible ? entropieDesHauteurs(mono, sampleRate, t0, fin, hauteurs) : NaN,
        });
      }
    }
    if (fenetres.length > 1) {
      lignes.push('**Tirages, fenêtre par fenêtre** (dix secondes à partir du premier tirage de chaque section). « Bits par tirage » : l’entropie de la loi, lue au journal. ' +
        '« Hauteurs tirées » : l’entropie de ce qui est sorti dans la fenêtre. « Hauteurs dans le son » : la même, relue dans le rendu — l’énergie relevée sur chaque hauteur possible de la loi, octaves réunies ; ' +
        'tout ce qui sonne sur ces hauteurs y entre, et une note qui résonne encore compte encore. Ces deux colonnes restent vides (« — ») pour une loi qui compte un accord ou une mémoire, et sous huit tirages.', '',
        '| Fenêtre | Section | Tirages | Température moyenne | Bits par tirage | Hauteurs distinctes | Hauteurs tirées (bits) | Hauteurs dans le son (bits) |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
      for (const f of fenetres) {
        lignes.push(`| ${mmss(f.t0)}–${mmss(f.t1)} | ${f.section} | ${f.tirages} | ${f2(f.temperature)} | ${f2(f.bits)} | ${f.distinctes || '—'} | ${f2(f.tirees)} | ${f2(f.son)} |`);
      }
      lignes.push('');
      const arrondi = (x) => (Number.isFinite(x) ? +x.toFixed(2) : null);
      resume.fenetresDeTirage = fenetres.map((f) => ({ t0: +f.t0.toFixed(2), tirages: f.tirages, temperature: arrondi(f.temperature), bits: arrondi(f.bits), tirees: arrondi(f.tirees), son: arrondi(f.son) }));
    }
    resume.tirages = c.tirages.length;
    resume.entropieTiree = +c.tirages.reduce((s, x) => s + x.entropie, 0).toFixed(1);
  }

  if (c.meta.mondes === 2) {
    if (c.bifurcation && c.bifurcation.t >= finSon) {
      lignes.push(`**Mondes** : bifurcation à ${mmss(c.bifurcation.t)} sur « ${c.bifurcation.nom} », hors de l’extrait écouté : la corrélation des deux oreilles n’y est pas mesurée.`, '');
    } else if (c.bifurcation) {
      const tb = c.bifurcation.t;
      // Douze secondes de chaque côté, bornées par le début et la fin du son : le rapport dit ce qui a été mesuré.
      const i0 = (t) => Math.max(0, Math.floor(t * sampleRate));
      const i1 = (t) => Math.min(nb, Math.floor(t * sampleRate));
      const fenetre = (t0, t1) => correlation(gauche, droite, i0(t0), i1(t1));
      const mesuree = (t0, t1) => `${Math.round((10 * Math.max(0, i1(t1) - i0(t0))) / sampleRate) / 10} s`;
      const avant = fenetre(tb - 12, tb);
      const apres = fenetre(tb + 1, tb + 13);
      lignes.push(`**Mondes** : bifurcation à ${mmss(tb)} sur « ${c.bifurcation.nom} » (monde A : ${c.bifurcation.mondeA} ; monde B : ${c.bifurcation.mondeB}). ` +
        `Événements communs ${c.stats.nbCommuns}, divergents ${c.stats.nbDivergents}. ` +
        `Dans le son, la corrélation des deux oreilles passe de ${f2(avant)} (${mesuree(tb - 12, tb)} avant) à ${f2(apres)} (${mesuree(tb + 1, tb + 13)} après).`, '');
      const arrondi = (x) => (Number.isFinite(x) ? +x.toFixed(3) : null);
      resume.bifurcation = { t: tb, correlationAvant: arrondi(avant), correlationApres: arrondi(apres) };
    } else {
      lignes.push('**Mondes** : aucune bifurcation — les deux mondes ont tiré la même chose du début à la fin.', '');
    }
  }

  if (c.rappels.length > 0) {
    // « Effacées par l'oubli » et « rendues » : ce que dit le journal d'une ligne qui écrit « oubli ». « Jouées » : les
    // événements que la ligne a réellement donnés à la compilation (collisions écartées) — zéro quand rien ne répond.
    const avecOubli = c.rappels.some((r) => r.oubliees !== undefined);
    lignes.push('**Rappels par ressemblance**', '',
      `| Instant | Netteté | Souvenir dominant | Son poids | Part du rappel qui en vient | Entropie des poids |${avecOubli ? ' Notes effacées par l’oubli | Notes rendues | Notes jouées |' : ''}`,
      `| --- | ---: | --- | ---: | ---: | ---: |${avecOubli ? ' ---: | ---: | ---: |' : ''}`);
    let sansReponse = 0;
    for (const r of c.rappels) {
      const dominant = r.poids.find((p) => p.memoire === r.dominant);
      const jouees = c.evenements.filter((e) => e.ligne === r.ligne && e.notes?.length > 0 && !e.halo && !e.ecart?.collision && (e.monde ?? r.monde) === r.monde && e.t >= r.t - 1).length;
      if (r.notes === 0) sansReponse++;
      const oubli = !avecOubli ? '' : r.oubliees === undefined ? ' — | — | ' + jouees + ' |' : ` ${r.oubliees} | ${r.notes === 0 ? '0 : rien ne répond' : r.notes} | ${jouees} |`;
      lignes.push(`| ${mmss(r.t)}${r.monde ? ` (monde ${r.monde})` : ''} | ${r.nettete} | ${r.dominant} | ${f2(dominant.poids)} | ${Math.round(100 * r.fidelite)} % | ${f2(r.entropie)} bit |${oubli}`);
    }
    lignes.push('');
    resume.rappels = c.rappels.length;
    if (avecOubli) resume.rappelsSansReponse = sansReponse;
  }
  if (c.captures.length > 0) {
    lignes.push(`**Mémoires captées** : ${c.captures.map((x) => `${x.nom}${x.monde ? `, monde ${x.monde}` : ''} (${x.notes} notes sur ${x.pas} pas, à ${mmss(x.t)})`).join(' · ')}.`, '');
  }

  // Canal où sonne un événement : l'oreille de son panoramique, ou les deux s'il est au centre.
  const canalDe = (pan) => (pan < -0.2 ? gauche : pan > 0.2 ? droite : mono);
  const debut = (v, defaut) => (v === undefined || v === null ? defaut : typeof v === 'object' && 'de' in v ? v.de : v);

  // Ce que chaque rappel par ressemblance fait entendre : à quelle mémoire ressemble-t-il, à l'oreille ? Les mémoires
  // sont celles qui ont répondu (journal « rappels ») : les écrites telles que la partition les écrit, les captées
  // refaites par la règle même de la compilation (capturer), sur les événements compilés de leur monde.
  const aRelire = c.rappels.filter((r) => r.notes !== 0);
  if (aRelire.length > 0) {
    const ast = parser(source);
    const lignesEcrites = new Map(ast.evenements.map((e) => [e.ligne, e]));
    const parMonde = new Map();
    const memoiresDu = (monde) => {
      if (!parMonde.has(monde ?? '')) {
        const ctx = { joues: c.evenements.filter((e) => !monde || !e.monde || e.monde === monde), memoires: new Map(ast.memoires), ravive: { set() {} }, captures: [] };
        for (const e of ast.evenements) if (e.organe === 'capture') capturer(e.capture, ctx);
        parMonde.set(monde ?? '', ctx.memoires);
      }
      return parMonde.get(monde ?? '');
    };
    const releves = aRelire.map((r) => {
      const ecrite = lignesEcrites.get(r.ligne);
      const memoires = memoiresDu(r.monde);
      const evenements = c.evenements.filter((e) => e.ligne === r.ligne && e.notes?.length > 0 && !e.halo && !e.ecart?.collision && (e.monde ?? r.monde) === r.monde);
      const lu = relireRappel(canalDe(debut(evenements[0]?.params.pan, 0)), sampleRate, {
        evenements, t: r.t, pas: debut(ecrite?.params.toutes, 60 / (ecrite?.tempo || 72)), longueur: memoires.get(r.dominant)?.length ?? 0,
        memoires: r.poids.map((p) => ({ nom: p.memoire, motif: memoires.get(p.memoire) ?? [] })),
      });
      return { r, lu };
    }).filter((x) => x.lu.notes > 0);
    const noms = [...new Set(releves.flatMap((x) => Object.keys(x.lu.parts)))];
    lignes.push('**Rappels relus dans le son** : chaque note d’un rappel par ressemblance, relue à son attaque parmi les hauteurs de toutes les mémoires présentes ; ' +
      'puis, pas pour pas, combien des notes entendues sont celles de chaque mémoire au même pas (« — » : la mémoire n’existe pas encore). Le plus proche, à l’oreille : la mémoire qui en partage le plus.', '',
      `| Instant | Netteté | Dominant (journal) | Notes jouées | Relues = jouées | ${noms.join(' | ')} | Le plus proche, à l’oreille |`,
      `| --- | ---: | --- | ---: | ---: | ${noms.map(() => '---:').join(' | ')} | --- |`);
    resume.rappelsRelus = [];
    for (const { r, lu } of releves) {
      lignes.push(`| ${mmss(r.t)}${r.monde ? ` (monde ${r.monde})` : ''} | ${r.nettete} | ${r.dominant} | ${lu.notes} | ${lu.reluesJouees}${lu.muettes ? ` (${lu.muettes} sans attaque)` : ''} | ${noms.map((nom) => (nom in lu.parts ? lu.parts[nom] : '—')).join(' | ')} | ${lu.plusProches.join(' = ') || '—'} |`);
      resume.rappelsRelus.push({ t: r.t, ...(r.monde && { monde: r.monde }), nettete: r.nettete, dominant: r.dominant, notes: lu.notes, reluesJouees: lu.reluesJouees, muettes: lu.muettes, parts: lu.parts, plusProches: lu.plusProches });
    }
    lignes.push('');
  }

  if (c.surprises.length > 0) {
    const plafond = Math.log2(c.meta.temperament ? c.meta.temperament.n : 12);
    const sur = parSection(c.surprises, (x) => x.bits);
    // Sous « mondes 2 », le journal porte les deux mondes : un événement commun y est mesuré une fois par monde.
    const deuxMondes = c.meta.mondes === 2;
    lignes.push(`**Surprise** : ${f2(moyenne(c.surprises.map((x) => x.bits)))} bits par ${deuxMondes ? 'mesure (un événement commun aux deux mondes est mesuré dans chacun)' : 'événement'} en moyenne (sans mémoire : ${f2(plafond)}).`, '',
      `| Section | ${deuxMondes ? 'Mesures, les deux mondes' : 'Événements à hauteurs'} | Bits par ${deuxMondes ? 'mesure' : 'événement'} |`, '| --- | ---: | ---: |');
    for (const [nom, liste] of sur) if (liste.length) lignes.push(`| ${nom} | ${liste.length} | ${f2(moyenne(liste))} |`);
    lignes.push('');
    resume.surpriseMoyenne = +moyenne(c.surprises.map((x) => x.bits)).toFixed(3);
  }

  if (c.messages.length > 0) {
    lignes.push('**Double écoute** (canal gauche, décodeur `tools/double-ecoute.mjs`)', '',
      '| Spectre | Mémoire chiffrée | ±cents | Bits lus | Erreur brute | Après vote | Mélodie retrouvée |', '| --- | --- | ---: | ---: | ---: | ---: | --- |');
    resume.messages = [];
    for (const m of c.messages) {
      // Sur un extrait, un spectre qui dépasse la fin du son ne se relit pas : le dire, plutôt qu'afficher 100 % d'erreur.
      if (m.t + m.dur > nb / sampleRate + 0.05) {
        lignes.push(`| ${mmss(m.t)}, ${m.fondamentale.toFixed(2)} Hz | ${m.memoire} | ${m.delta} | — | — | — | hors de l’extrait écouté |`);
        continue;
      }
      const r = decoderMessage(gauche, sampleRate, m);
      const attendu = valeursAttendues(m.bits);
      const notes = r.valeurs.filter((v, i) => v === attendu[i]).length;
      lignes.push(`| ${mmss(m.t)}, ${m.fondamentale.toFixed(2)} Hz | ${m.memoire} | ${m.delta} | ${r.total} | ${(100 * r.tauxErreur).toFixed(1)} % | ${r.bitsJustesApresVote}/${r.longueur} bits | ${notes}/${attendu.length} |`);
      resume.messages.push({ memoire: m.memoire, t: m.t, erreurBrute: +r.tauxErreur.toFixed(4), bitsApresVote: `${r.bitsJustesApresVote}/${r.longueur}`, notes: `${notes}/${attendu.length}` });
    }
    lignes.push('');
  }

  const temperament = c.meta.temperament;
  const hzDuDegre = (k, etire = temperament.etire) => 440 * Math.pow(2, (temperament.reference.midiExact + (12 * etire * k) / temperament.n - 69) / 12);
  // Sous « gamme selon spectre », un spectre ou une chimère lit ses degrés avec son propre étirement (compile.js).
  const etirementDe = (evt) => (c.meta.gammeSelonSpectre && evt && (evt.organe === 'spectre' || evt.organe === 'chimere') && evt.params.etirement !== undefined
    ? debut(evt.params.etirement, 1) : temperament.etire);
  // Les fréquences des p degrés de l'octave d'une ligne, telles que l'événement les joue.
  const grilleDe = (evt, octave, p) => Array.from({ length: p }, (_, q) => hzDuDegre(q + octave * p, etirementDe(evt)));

  if (c.reseaux?.length > 0) {
    const parId = new Map(c.evenements.map((e) => [e.id, e]));
    resume.reseaux = [];
    for (const r of c.reseaux) {
      const reponses = c.interrogations.filter((x) => x.reseau === r.nom && x.role === 'réponse');
      const date = (epoque, t) => (epoque === null ? 'jamais (dans les époques interrogées)' : `à l’époque ${epoque} (${mmss(t)})`);
      lignes.push(`**Réseau** « ${r.nom} » (${r.p} degrés, ${r.neurones} neurones, ${Math.round(100 * r.vues)} % de paires vues, époques interrogées jusqu’à ${r.epoqueMax}) : ` +
        `il sait par cœur ${date(r.parCoeur, r.tParCoeur)}, il comprend ${date(r.comprend, r.tComprend)}. Poids à la dernière époque : \`${r.empreinte}\`.`, '');
      if (reponses.length === 0) continue;
      // Chaque réponse est relue sur le canal où elle sonne, parmi les degrés de son octave.
      for (const x of reponses) {
        const evt = parId.get(x.id);
        x.relu = relireDegre(canalDe(debut(evt?.params.pan, 0)), sampleRate, { instant: x.instant, pas: x.pas, frequences: grilleDe(evt, x.octave, r.p) });
      }
      lignes.push('| Section | Ensemble | Réponses | Justes (réseau) | Relues dans le son = données par le réseau | Relues justes | Sans attaque lisible | p(juste) moyenne |',
        '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
      const bilan = { nom: r.nom, parCoeur: r.parCoeur, comprend: r.comprend, tParCoeur: r.tParCoeur, tComprend: r.tComprend };
      for (const ensemble of ['vues', 'inédites']) {
        const liste = reponses.filter((x) => x.ensemble === ensemble);
        if (liste.length === 0) continue;
        for (const [nom, groupe] of parSection(liste, (x) => x)) {
          if (groupe.length === 0) continue;
          lignes.push(`| ${nom} | ${ensemble} | ${groupe.length} | ${groupe.filter((x) => x.juste).length} | ${groupe.filter((x) => x.relu === x.repondu).length} | ${groupe.filter((x) => x.relu === x.attendu).length} | ${groupe.filter((x) => x.relu < 0).length} | ${f2(moyenne(groupe.map((x) => x.probabiliteJuste)))} |`);
        }
        // Depuis quand cette oreille ne se trompe plus : début de la dernière suite de réponses toutes justes.
        const sansFaute = (cle) => {
          let i = liste.length;
          while (i > 0 && liste[i - 1][cle] === liste[i - 1].attendu) i--;
          return i < liste.length ? liste[i].instant : null;
        };
        bilan[ensemble === 'vues' ? 'vues' : 'inedites'] = {
          reponses: liste.length,
          justes: liste.filter((x) => x.juste).length,
          reluesDonnees: liste.filter((x) => x.relu === x.repondu).length,
          reluesJustes: liste.filter((x) => x.relu === x.attendu).length,
          // Réponses à l'instant desquelles rien n'attaque dans le son : comptées à part, jamais comme un degré.
          muettes: liste.filter((x) => x.relu < 0).length,
          sansFauteDepuis: sansFaute('repondu'),
          sansFauteReluDepuis: sansFaute('relu'),
        };
      }
      lignes.push('');
      const dit = (t) => (t === null ? 'jamais' : mmss(t));
      for (const [cle, nom] of [['vues', 'paires vues'], ['inedites', 'paires inédites']]) {
        const b = bilan[cle];
        if (b) lignes.push(`- ${nom} : ${b.reluesDonnees}/${b.reponses} réponses relues sont celles du réseau${b.muettes ? ` (${b.muettes} sans attaque lisible)` : ''} ; justes sans faute jusqu’à la fin depuis ${dit(b.sansFauteDepuis)} (réseau), ${dit(b.sansFauteReluDepuis)} (son).`);
      }
      lignes.push('');
      resume.reseaux.push(bilan);
    }
  }

  if (c.tours?.length > 0) {
    const parId = new Map(c.evenements.map((e) => [e.id, e]));
    const p = temperament.n;
    lignes.push('**Tours sans maître** (« interroge … seul » : chaque pas relu dans le son ; un pas est juste s’il continue, selon la leçon, les deux notes qui le précèdent)', '',
      '| Départ | Instant | Réseau, époque | Température | Pas | Justes d’affilée (réseau) | Justes d’affilée (entendus) | Pas relus = donnés par le réseau | Sans attaque lisible | Degrés visités (entendus) | Cercle fermé (réseau) | Cercle fermé (entendu) |',
      '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |');
    resume.tours = [];
    const oui = (v) => (v ? 'oui' : 'non');
    for (const x of c.tours) {
      // Chaque pas est relu sur le canal où il sonne, parmi les degrés de l'octave de la ligne.
      const evts = x.ids.map((id) => parId.get(id));
      const relu = relireTour(canalDe(debut(evts[0]?.params.pan, 0)), sampleRate, {
        t: x.t, toutes: x.toutes, pas: x.pas, tour: x.tour, depart: x.depart, lecon: LECONS[x.tache], grille: (k) => grilleDe(evts[k], x.octave, p),
      });
      const donnes = relu.degres.filter((d, k) => d === x.degres[k]).length;
      // Coupé par la fin de l'extrait avant le pas qui ferme le cercle : on n'en conclut rien.
      const fermeEntendu = x.pasEcrits !== undefined && x.pas < x.tour ? null : relu.ferme;
      const pas = x.pasEcrits === undefined ? `${x.pas}` : `${x.pas} relus sur ${x.pasEcrits}`;
      lignes.push(`| ${x.depart[0]}° ${x.depart[1]}° | ${mmss(x.t)} | ${x.reseau} (${x.tache}), ${x.epoque} | ${f2(x.temperature)} | ${pas} (tour : ${x.tour}) | ${x.justes} | ${relu.justes} | ${donnes}/${x.pas} | ${relu.muets} | ${relu.visites}/${p} | ${oui(x.ferme)} | ${fermeEntendu === null ? '— (hors de l’extrait)' : oui(fermeEntendu)} |`);
      resume.tours.push({
        t: x.t, reseau: x.reseau, epoque: x.epoque, depart: x.depart, pas: x.pasEcrits ?? x.pas, pasRelus: x.pas, tour: x.tour, justes: x.justes, ferme: x.ferme,
        justesEntendus: relu.justes, fermeEntendu, reluesDonnees: donnes, muets: relu.muets, visitesEntendues: relu.visites, degresEntendus: relu.degres,
      });
    }
    lignes.push('');
  }

  if (c.decharges?.length > 0 && c.meta.mondes !== 2) {
    // Chaque ligne « décharge » relue dans le son sans le journal (relireDecharges), sur le canal où elle sonne et dans
    // la bande de ses notes ; puis ce que les attaques entendues disent du temps et de la compétition, à côté de ce que
    // dit le journal. (Sous « mondes 2 », les décharges ne sont pas relues.) Le canal : l'oreille où sonnent toutes ses
    // décharges, ou les deux quand son « pan » les fait passer d'un côté à l'autre. Sur un extrait, la ligne se relit
    // jusqu'où le son laisse relire une attaque ; celle qui commence après n'a pas de ligne dans la table.
    const parId = new Map(c.evenements.map((e) => [e.id, e]));
    const lignesDecharge = parser(source).evenements.filter((e) => e.decharge).sort((a, b) => a.t - b.t);
    const pct = (x) => (Number.isFinite(x) ? `${Math.round(100 * x)} %` : '—');
    const ms = (x) => (Number.isFinite(x) ? `${Math.round(1000 * x)} ms` : '—');
    lignes.push('**Décharges** (chaque ligne « décharge » relue dans le son sans le journal : les attaques dans la bande de ses notes, puis le neurone de chacune ; « retrouvées » : décharges du journal dont une attaque relue tombe à 30 ms au plus. « Variation » : écart type des intervalles sur leur moyenne — 0, un pouls parfait. « Alternance » : part des décharges consécutives faites par deux neurones différents. « Gagnant » : le neurone le plus fréquent et sa part.)', '',
      '| Ligne | Neurones, fenêtre | Écrites | Relues | Retrouvées | Neurone relu = écrit | Intervalle médian (écrit / relu) | Variation (écrite / relue) | Alternance (écrite / relue) | Gagnant (écrit / relu) |',
      '| --- | --- | ---: | ---: | ---: | ---: | --- | --- | --- | --- |');
    resume.decharges = [];
    for (const L of lignesDecharge) {
      const ecrites = c.decharges.filter((x) => x.ligne === L.ligne);
      if (ecrites.length === 0) continue;
      const n = L.decharge.notes.length;
      const frequences = L.decharge.notes.map((note, i) => {
        const x = ecrites.find((y) => y.neurone === i);
        return (x && parId.get(x.id)?.notes[0]?.hz) ?? note.hz;
      });
      const canaux = new Set(ecrites.map((x) => canalDe(debut(parId.get(x.id)?.params.pan, 0))));
      const canal = canaux.size === 1 ? [...canaux][0] : mono;
      const t2 = L.t + L.decharge.fenetre;
      const relueJusqua = Math.min(t2, finSon - RELECTURE);
      const relues = relireDecharges(canal, sampleRate, { t1: L.t, t2: relueJusqua, frequences });
      const paires = apparierDecharges(ecrites, relues);
      const justes = paires.filter(([e, r]) => e.neurone === r.neurone).length;
      const sE = statistiqueDecharges(ecrites, n);
      const sR = statistiqueDecharges(relues, n);
      const gagnant = (s) => (Number.isFinite(s.partDuGagnant) ? `${s.gagnant} (${pct(s.partDuGagnant)})` : '—');
      const coupee = relueJusqua < t2 ? ` (relue jusqu’à ${mmss(relueJusqua)}, fin de l’extrait)` : '';
      lignes.push(`| ${L.ligne} | ${L.decharge.nom} (${n}), ${mmss(L.t)} → ${mmss(t2)}${coupee} | ${ecrites.length} | ${relues.length} | ${paires.length} | ${justes}/${paires.length} | ${ms(sE.intervalleMedian)} / ${ms(sR.intervalleMedian)} | ${f2(sE.variation)} / ${f2(sR.variation)} | ${pct(sE.alternance)} / ${pct(sR.alternance)} | ${gagnant(sE)} / ${gagnant(sR)} |`);
      const arrondi = (s) => ({ nombre: s.nombre, intervalleMedian: Number.isFinite(s.intervalleMedian) ? +s.intervalleMedian.toFixed(4) : null, variation: Number.isFinite(s.variation) ? +s.variation.toFixed(3) : null, alternance: Number.isFinite(s.alternance) ? +s.alternance.toFixed(3) : null, parts: s.parts, gagnant: s.gagnant });
      resume.decharges.push({
        ligne: L.ligne, nom: L.decharge.nom, t1: L.t, t2, ...(relueJusqua < t2 && { relueJusqua: +relueJusqua.toFixed(3) }), ecrites: ecrites.length, relues: relues.length, retrouvees: paires.length, neuronesJustes: justes,
        ecartMoyenMs: paires.length ? +(1000 * paires.reduce((s, [e, r]) => s + Math.abs(e.t - r.t), 0) / paires.length).toFixed(1) : null,
        ecrit: arrondi(sE), relu: arrondi(sR),
      });
    }
    lignes.push('');
  }

  if (c.ecoutes?.length > 0) {
    lignes.push('**Écoutes** (valeurs liées par « soit … = écoute », re-mesurées dans le son)', '',
      '| Valeur | Mesure | Fenêtre | Liée par la partition | Relue dans le son | Écart |', '| --- | --- | --- | ---: | ---: | ---: |');
    resume.ecoutes = [];
    for (const x of c.ecoutes) {
      // Bande où chercher : celle des notes que l'organe écouté joue dans la fenêtre (à défaut, toute la bande utile).
      // Pour le pouls, la bande monte jusqu'au huitième partiel : une attaque s'entend surtout dans les aigus.
      const notes = c.evenements
        .filter((e) => !e.halo && !e.ecart?.collision && e.t >= x.t1 && e.t < x.t2 && (!x.organe || e.organe === x.organe) && (!x.monde || !e.monde || e.monde === x.monde))
        .flatMap((e) => (e.notes || []).map((n) => n.hz));
      const bande = notes.length > 0 ? [Math.min(...notes) * 0.94, Math.max(...notes) * 1.06] : [80, 6000];
      const canal = c.meta.mondes === 2 ? (x.monde === 'B' ? droite : gauche) : mono;
      const fenetre = `${x.organe ?? 'tout'}, ${mmss(x.t1)} → ${mmss(x.t2)}${x.monde ? ` (monde ${x.monde})` : ''}`;
      const releve = { nom: x.nom, mesure: x.mesure, liee: x.valeur, unite: x.unite };
      if (x.mesure === 'pouls') {
        const relu = relirePouls(canal, sampleRate, x.t1, x.t2 + 0.03, [bande[0], Math.min(10000, Math.max(bande[1], 8 * bande[1]))]);
        releve.relue = relu === null ? null : +relu.toFixed(4);
        releve.ecartMs = relu === null ? null : +(1000 * (relu - x.valeur)).toFixed(1);
        lignes.push(`| ${x.nom} | pouls${x.repli ? ' (repli)' : ''} | ${fenetre} | ${x.valeur.toFixed(3)} s | ${relu === null ? '—' : `${relu.toFixed(3)} s`} | ${relu === null ? '—' : `${releve.ecartMs} ms`} |`);
      } else {
        const hz = notes.length > 0 ? relireHauteur(canal, sampleRate, x.t1, x.t2 + 0.25, bande) : null;
        let relu = null;
        if (hz !== null) {
          const midi = 69 + 12 * Math.log2(hz / 440);
          relu = temperament ? Math.round(((midi - temperament.reference.midiExact) * temperament.n) / (12 * temperament.etire)) : Math.round(midi);
          releve.cents = +(1200 * Math.log2(hz / x.hz)).toFixed(1);
        }
        releve.relue = relu;
        releve.ecart = relu === null ? null : relu - x.valeur;
        const unite = x.unite === '°' ? '°' : ' (midi)';
        lignes.push(`| ${x.nom} | hauteur${x.repli ? ' (repli)' : ''} | ${fenetre} | ${x.note} = ${x.valeur}${unite}, ${x.hz.toFixed(2)} Hz | ${relu === null ? '—' : `${relu}${unite}, ${hz.toFixed(2)} Hz`} | ${relu === null ? '—' : `${releve.ecart}${unite} (${releve.cents} cents)`} |`);
      }
      resume.ecoutes.push(releve);
    }
    lignes.push('');
  }

  return { lignes, resume };
}
