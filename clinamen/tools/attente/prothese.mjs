#!/usr/bin/env node
// Ce qu'un réseau attend — la prothèse : ce que la partition écrit du réseau, relu dans le son rendu.
//
// Pour chaque partie (section qui tire), deux colonnes : le journal de la compilation, et le son.
//   - entropie de chaque loi (bits) : au journal, celle de la loi écrite ; dans le son, deux lectures —
//       · le rythme : avant chaque note, le réseau attend `base + parPossible × 2^H` ; on relit les attaques dans le
//         son, sans le journal, et chaque écart entre deux attaques redonne l'entropie de la loi de la note qu'il précède ;
//       · l'étalement des hauteurs : l'énergie relevée sur les 53 degrés, fenêtre de dix secondes par fenêtre de dix
//         secondes (noyau-ecoute.mjs, entropieDesHauteurs) ; le halo y entre, et il fait sonner la loi.
//   - surprise des tirages : pour le réseau, −log2 de la probabilité du degré tiré dans sa loi ; dans le son, la même
//     chose pour le degré relu à l'instant du tirage (relireDegre) ;
//   - surprise pour un auditeur de hauteurs (le modèle de surprise de la langue, surprise.js), avec le même historique
//     des deux côtés : un auditeur neuf à chaque partie, qui n'entend que ses tirages — au journal les degrés tirés,
//     dans le son les degrés relus ; une partie relue sans faute donne la même surprise ;
//   - tirages relus : combien de degrés relus dans le son sont ceux que le dé a tirés ;
//   - halo relu : juste après un tirage qui murmure, y a-t-il plus d'énergie sur le fantôme le plus probable que sur le
//     degré le moins probable de la même loi, loin de tout ce qui sonne ?
// Puis la différence entre les deux parties, mesure par mesure, et si le son la donne dans le même sens que le journal.
//
// Usage : node tools/attente/prothese.mjs <partition> <son.wav> [--plan tools/attente/plan.json] [--json <fichier>]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../../src/langue/compile.js';
import { creerModele, symboleDeNote } from '../../src/langue/surprise.js';
import { entropieDesHauteurs, relireDegre } from '../noyau-ecoute.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));

export function lireWav(chemin) {
  const b = fs.readFileSync(chemin);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${chemin} : pas un WAV`);
  let i = 12;
  let fmt = null;
  while (i + 8 <= b.length) {
    const id = b.toString('ascii', i, i + 4);
    const taille = b.readUInt32LE(i + 4);
    if (id === 'fmt ') fmt = { canaux: b.readUInt16LE(i + 10), sampleRate: b.readUInt32LE(i + 12), bits: b.readUInt16LE(i + 22) };
    if (id === 'data') {
      if (!fmt || fmt.bits !== 16 || fmt.canaux !== 2) throw new Error(`${chemin} : stéréo 16 bits attendu`);
      const n = taille / 4;
      const gauche = new Float64Array(n);
      const droite = new Float64Array(n);
      const mono = new Float64Array(n);
      for (let k = 0; k < n; k++) {
        gauche[k] = b.readInt16LE(i + 8 + 4 * k) / 32768;
        droite[k] = b.readInt16LE(i + 10 + 4 * k) / 32768;
        mono[k] = 0.5 * (gauche[k] + droite[k]);
      }
      return { sampleRate: fmt.sampleRate, gauche, droite, mono };
    }
    i += 8 + taille + (taille & 1);
  }
  throw new Error(`${chemin} : pas de données`);
}

// ------------------------------------------------------------------------------------------ attaques

function fftReel(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k + len / 2] = re[i + k] - ar;
        im[i + k + len / 2] = im[i + k] - ai;
        re[i + k] += ar;
        im[i + k] += ai;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

// Les attaques d'une fenêtre, relues sans le journal : flux spectral (trames de 1024 points, pas de 256) dans la bande
// donnée, puis les sommets qui dépassent la médiane locale (une seconde) de `seuil` écarts absolus médians, séparés
// d'au moins `ecartMin` secondes.
export function relireAttaques(x, sampleRate, t0, t1, [fMin, fMax], { seuil = 12, ecartMin = 0.1 } = {}) {
  const N = 1024;
  const saut = 256;
  const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const k0 = Math.max(1, Math.floor((fMin * N) / sampleRate));
  const k1 = Math.min(N / 2 - 1, Math.ceil((fMax * N) / sampleRate));
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const flux = [];
  const instants = [];
  let precedent = null;
  for (let pos = Math.max(0, Math.floor(t0 * sampleRate) - N); pos + N <= Math.min(x.length, Math.ceil(t1 * sampleRate)); pos += saut) {
    for (let i = 0; i < N; i++) { re[i] = x[pos + i] * hann[i]; im[i] = 0; }
    fftReel(re, im);
    const module = new Float64Array(k1 - k0 + 1);
    for (let k = k0; k <= k1; k++) module[k - k0] = Math.log1p(1000 * Math.sqrt(re[k] * re[k] + im[k] * im[k]));
    let somme = 0;
    if (precedent) for (let k = 0; k < module.length; k++) if (module[k] > precedent[k]) somme += module[k] - precedent[k];
    flux.push(somme);
    instants.push((pos + N / 2) / sampleRate);
    precedent = module;
  }
  const demi = Math.round((0.5 * sampleRate) / saut);
  const attaques = [];
  for (let i = 1; i + 1 < flux.length; i++) {
    if (instants[i] < t0 || instants[i] >= t1) continue;
    if (!(flux[i] > flux[i - 1] && flux[i] >= flux[i + 1])) continue;
    const voisins = flux.slice(Math.max(0, i - demi), i + demi + 1).sort((a, b) => a - b);
    const mediane = voisins[voisins.length >> 1];
    const ecarts = voisins.map((v) => Math.abs(v - mediane)).sort((a, b) => a - b);
    const mad = ecarts[ecarts.length >> 1] || 1e-9;
    if (flux[i] < mediane + seuil * mad) continue;
    const t = instants[i];
    if (attaques.length && t - attaques[attaques.length - 1].t < ecartMin) {
      if (flux[i] > attaques[attaques.length - 1].f) attaques[attaques.length - 1] = { t, f: flux[i] };
      continue;
    }
    attaques.push({ t, f: flux[i] });
  }
  return attaques.map((a) => a.t);
}

function puissanceA(x, sampleRate, i0, n, hz) {
  const w = (2 * Math.PI * hz) / sampleRate;
  let re = 0;
  let im = 0;
  for (let i = 0; i < n; i++) {
    const v = (x[i0 + i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
    re += v * Math.cos(w * i);
    im -= v * Math.sin(w * i);
  }
  return (re * re + im * im) / (n * n);
}

// Puissance à une fréquence juste après un instant (fenêtre de Hann de 0,1 à 0,3 s selon le pas).
export function presenceA(x, sampleRate, instant, pas, hz) {
  const duree = Math.max(0.1, Math.min(0.3, pas * 0.75));
  return puissanceA(x, sampleRate, Math.floor((instant + 0.005) * sampleRate), Math.floor(duree * sampleRate), hz);
}

// ------------------------------------------------------------------------------------------ la prothèse

const moyenne = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—');

function entropieDe(comptes) {
  const n = comptes.reduce((a, b) => a + b, 0);
  let h = 0;
  for (const c of comptes) if (c > 0) h -= (c / n) * Math.log2(c / n);
  return h;
}

// Un auditeur de hauteurs neuf, qui n'entend que la suite donnée : sa surprise à chaque degré, avant de l'entendre.
function ecouterDepuisRien(degres, p) {
  const auditeur = creerModele({ alphabet: p });
  return degres.map((d) => {
    const s = auditeur.surprise(d);
    auditeur.observer(d);
    return s;
  });
}

export function analyser({ source, son, plan }) {
  const c = compiler(source);
  if (!c.ok) throw new Error(JSON.stringify(c.erreurs));
  const { sampleRate, mono } = son;
  const temperament = c.meta.temperament;
  const p = temperament.n;
  const hzDuDegre = (k) => 440 * Math.pow(2, (temperament.reference.midiExact + (12 * temperament.etire * k) / p - 69) / 12);
  const grille = Array.from({ length: p }, (_, k) => hzDuDegre(k));
  const hauteurs = grille.map((hz, k) => ({ classe: k, hz }));
  const sections = c.evenements.filter((e) => e.organe === 'section').map((e) => ({ nom: e.texte, t: e.t }));
  const sectionDe = (t) => sections.reduce((s, x) => (x.t <= t + 1e-9 ? x : s), sections[0]).nom;
  const tires = c.evenements.filter((e) => e.tirage && !e.halo).sort((a, b) => a.t - b.t);
  const fantomes = new Map();
  for (const e of c.evenements) if (e.halo && e.notes?.[0]?.degre !== undefined) {
    const cle = `${e.ligne}@${e.t}`;
    if (!fantomes.has(cle)) fantomes.set(cle, []);
    fantomes.get(cle).push(e);
  }

  const parties = [];
  for (const nom of [...new Set(tires.map((e) => sectionDe(e.t)))]) {
    const evts = tires.filter((e) => sectionDe(e.t) === nom);
    const n = evts.length;
    const t0 = evts[0].t;
    const pasDe = (i) => (i + 1 < n ? evts[i + 1].t - evts[i].t : evts[i].dur ?? 0.5);
    const t1 = evts[n - 1].t + pasDe(n - 1);
    const degreDe = (e) => e.notes[0].degre;
    // Le journal
    const lois = evts.map((e) => e.tirage.loi);
    const entropies = evts.map((e) => e.tirage.entropie);
    const surprisesReseau = evts.map((e) => -Math.log2(e.tirage.loi[e.tirage.choisi]));
    // L'auditeur du journal entend ce qu'entend celui du son : la partie seule, ses seuls tirages, depuis rien.
    const surprisesAuditeur = ecouterDepuisRien(evts.map((e) => symboleDeNote(e.notes[0], temperament)), p);
    const comptesTires = new Map();
    for (const e of evts) comptesTires.set(degreDe(e), (comptesTires.get(degreDe(e)) ?? 0) + 1);
    // Le son : chaque tirage relu à son instant
    const relus = evts.map((e, i) => relireDegre(mono, sampleRate, { instant: e.t, pas: pasDe(i), mesure: pasDe(i), frequences: grille }));
    const surprisesEntendues = evts.map((e, i) => {
      if (relus[i] < 0) return NaN;
      // La probabilité, dans la loi écrite, du degré entendu ; un degré que la loi n'écrit pas est compté à part.
      const j = optionsDe(source, e.tirage.nom).indexOf(relus[i]);
      return j < 0 ? Infinity : -Math.log2(e.tirage.loi[j]);
    });
    const surprisesAuditeurSon = ecouterDepuisRien(relus.filter((d) => d >= 0), p);
    // Le son : étalement des hauteurs, fenêtre par fenêtre
    const fenetres = [];
    for (let a = t0; a < t1 - 2; a += 10) fenetres.push(entropieDesHauteurs(mono, sampleRate, a, Math.min(t1, a + 10), hauteurs));
    // Le son : les attaques, relues sans le journal ; chaque écart entre deux attaques est l'attente d'une note, qui
    // dit l'entropie de sa loi : H = log2((écart − base) / parPossible).
    const attaques = relireAttaques(mono, sampleRate, t0 - 0.05, t1 - 0.05, [grille[0] * 0.9, 4 * grille[p - 1]]);
    const ecartsDe = (instants) => instants.slice(1).map((x, i) => x - instants[i]);
    const rythme = plan?.rythme;
    const entropieDuPas = (ecarts) => (rythme
      ? moyenne(ecarts.map((e) => Math.log2(Math.max(0.005, e - rythme.base) / rythme.parPossible)))
      : NaN);
    const ecartsJournal = ecartsDe(evts.map((e) => e.t));
    const ecartsSon = ecartsDe(attaques);
    const entropiesSuivantes = entropies.slice(1);
    // Le son : le halo. Pour chaque tirage qui murmure, le fantôme le plus probable contre le degré le moins probable
    // de la loi, loin de tout ce qui sonne : l'énergie présente sur l'un et sur l'autre juste après l'attaque. (Une
    // hausse ne conviendrait pas : quand les pas sont brefs, le même fantôme revient à chaque pas et sonne déjà avant.)
    let halos = 0;
    let halosEntendus = 0;
    const rapports = [];
    for (const [i, e] of evts.entries()) {
      const f = fantomes.get(`${e.ligne}@${e.t}`);
      if (!f?.length) continue;
      const fort = f.reduce((a, b) => (b.halo.probabilite > a.halo.probabilite ? b : a));
      const opts = optionsDe(source, e.tirage.nom);
      // Le témoin est à trois degrés au moins, sur le cercle, de tout ce qui sonne : l'octave d'une note (son deuxième
      // partiel) tombe près du même degré, et déborderait sur un témoin voisin.
      const sonnent = [degreDe(e), ...f.map((x) => x.notes[0].degre)];
      const loin = (d) => sonnent.every((x) => Math.min((d - x + p) % p, (x - d + p) % p) >= 3);
      const temoin = opts.map((d, j) => [d, e.tirage.loi[j]]).filter(([d]) => loin(d)).sort((a, b) => a[1] - b[1])[0]?.[0];
      if (temoin === undefined) continue;
      const hf = presenceA(mono, sampleRate, e.t, pasDe(i), grille[fort.notes[0].degre]);
      const ht = presenceA(mono, sampleRate, e.t, pasDe(i), grille[temoin]);
      halos++;
      if (hf > ht) halosEntendus++;
      if (hf > 0 && ht > 0) rapports.push(10 * Math.log10(hf / ht));
    }
    parties.push({
      nom, t0, t1, tirages: n,
      journal: {
        entropie: moyenne(entropies),
        surpriseReseau: moyenne(surprisesReseau),
        surpriseAuditeur: moyenne(surprisesAuditeur),
        hauteursTirees: entropieDe([...comptesTires.values()]),
        distincts: comptesTires.size,
        pas: moyenne(ecartsJournal),
        // l'entropie des lois dont l'attente se mesure (toutes sauf la première, qui suit le départ)
        entropieSuivantes: moyenne(entropiesSuivantes),
        entropieDuPas: entropieDuPas(ecartsJournal),
      },
      son: {
        relusJustes: relus.filter((d, i) => d === degreDe(evts[i])).length,
        muets: relus.filter((d) => d < 0).length,
        surpriseReseau: moyenne(surprisesEntendues.filter(Number.isFinite)),
        horsLoi: surprisesEntendues.filter((x) => x === Infinity).length,
        surpriseAuditeur: moyenne(surprisesAuditeurSon),
        hauteurs: moyenne(fenetres.filter(Number.isFinite)),
        attaques: attaques.length,
        pas: moyenne(ecartsSon),
        entropieDuPas: entropieDuPas(ecartsSon),
        halos,
        halosEntendus,
        haloDb: rapports.length ? rapports.sort((a, b) => a - b)[rapports.length >> 1] : NaN,
      },
      lois: lois.length,
    });
  }
  return { parties, duree: c.duree, graine: c.meta.graine };
}

// Les degrés des possibles d'un nom, dans l'ordre où la loi les écrit (l'indice « choisi » s'y lit). Les blancs se lisent
// comme le parseur les lit : indentation, espaces ou tabulations entre les mots, `\r` en fin de ligne.
const cacheOptions = new Map();
function optionsDe(source, nom) {
  if (!cacheOptions.has(source)) {
    const m = new Map();
    for (const ligne of source.split('\n')) {
      const r = /^\s*possibles\s+(\S+)\s+=\s+(.*?)\s*$/u.exec(ligne);
      if (r) m.set(r[1], r[2].split('|').map((o) => parseInt(o.trim(), 10)));
    }
    cacheOptions.set(source, m);
  }
  return cacheOptions.get(source).get(nom) ?? [];
}

export function rapporter({ parties }) {
  const lignes = ['## Ce qu’un réseau attend — la prothèse', '',
    '| Partie | Tirages | Entropie des lois (journal) | Entropie supposée par le pas : journal → son | Pas moyen : journal → son (attaques relues) | Hauteurs dans le son (bits, fenêtres de 10 s) | Hauteurs tirées (bits) | Surprise du réseau : journal → son | Surprise d’un auditeur de hauteurs, neuf à chaque partie : journal → son | Tirages relus = tirés |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'];
  for (const x of parties) {
    lignes.push(`| ${x.nom} | ${x.tirages} | ${f2(x.journal.entropie)} | ${f2(x.journal.entropieDuPas)} → ${f2(x.son.entropieDuPas)} | ${f2(x.journal.pas)} s → ${f2(x.son.pas)} s (${x.son.attaques}) | ${f2(x.son.hauteurs)} | ${f2(x.journal.hauteursTirees)} | ${f2(x.journal.surpriseReseau)} → ${f2(x.son.surpriseReseau)} | ${f2(x.journal.surpriseAuditeur)} → ${f2(x.son.surpriseAuditeur)} | ${x.son.relusJustes}/${x.tirages}${x.son.muets ? ` (${x.son.muets} sans attaque)` : ''} |`);
  }
  lignes.push('');
  lignes.push('**Halo relu** : juste après chaque tirage qui murmure, l’énergie présente sur le fantôme le plus probable contre celle sur le degré le moins probable de la même loi, à trois degrés au moins de tout ce qui sonne.', '',
    '| Partie | Tirages qui murmurent | Le fantôme l’emporte | Écart médian |', '| --- | ---: | ---: | ---: |');
  for (const x of parties) lignes.push(`| ${x.nom} | ${x.son.halos} | ${x.son.halosEntendus} | ${f2(x.son.haloDb)} dB |`);
  lignes.push('');
  if (parties.length >= 2) {
    const [a, b] = parties;
    // Une différence non calculable (une partie que le son ne mesure pas) ne dit aucun sens.
    const sens = (j, s) => {
      if (!Number.isFinite(j) || !Number.isFinite(s)) return 'non mesurable';
      return Math.sign(j) === Math.sign(s) ? 'même sens' : 'SENS CONTRAIRE';
    };
    const mesures = [
      ['entropie : lois (journal) / rythme (son)', (x) => x.journal.entropie, (x) => x.son.entropieDuPas],
      ['entropie : hauteurs tirées (journal) / hauteurs dans le son', (x) => x.journal.hauteursTirees, (x) => x.son.hauteurs],
      ['surprise du réseau (journal / son)', (x) => x.journal.surpriseReseau, (x) => x.son.surpriseReseau],
      ['surprise d’un auditeur de hauteurs (journal / son)', (x) => x.journal.surpriseAuditeur, (x) => x.son.surpriseAuditeur],
    ];
    lignes.push(`**De « ${a.nom} » à « ${b.nom} »**`, '', '| Mesure | Journal | Son | |', '| --- | ---: | ---: | --- |');
    for (const [nom, j, s] of mesures) {
      const dj = j(b) - j(a);
      const ds = s(b) - s(a);
      lignes.push(`| ${nom} | ${dj >= 0 ? '+' : ''}${f2(dj)} | ${ds >= 0 ? '+' : ''}${f2(ds)} | ${sens(dj, ds)} |`);
    }
    lignes.push('');
  }
  return lignes;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (nom) => (args.includes(nom) ? args[args.indexOf(nom) + 1] : null);
  const [partition, wav] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
  const plan = JSON.parse(fs.readFileSync(opt('--plan') ?? path.join(ICI, 'plan.json'), 'utf8'));
  const resultat = analyser({ source: fs.readFileSync(partition, 'utf8'), son: lireWav(wav), plan });
  console.log(rapporter(resultat).join('\n'));
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(resultat, null, 1));
}
