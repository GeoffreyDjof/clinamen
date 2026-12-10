// Fonderie DSP en JavaScript pur : synthétise des tampons Float32 (mono ou stéréo)
// pour les organes physiques et concrets : cloche, verre, corde (Karplus-Strong),
// pluie, porte, soupir, foule, ainsi que les transformations concrètes (renverse, sillon).
// Aucun Math.random() : PRNG déterministe à graine.

import { creerPRNG, hashChaine } from '../hasard.js';
import { gammeMode, midiVersHz } from '../solfege.js';

// Table de formants partagée (Hz) : [F1, F2, F3]
export const FORMANTS_VOYELLES = {
  a: [800, 1200, 2500],
  é: [360, 2200, 2800],
  è: [550, 1800, 2500],
  i: [280, 2250, 2900],
  o: [400, 750, 2400],
  ɔ: [550, 900, 2450],
  ou: [320, 800, 2300],
  u: [280, 1800, 2200],
  eu: [380, 1500, 2300],
  e: [500, 1400, 2400],
  an: [700, 1100, 2500],
  on: [500, 850, 2400],
  in: [600, 1600, 2500],
};

export const VOYELLES_NASALES = new Set(['an', 'on', 'in']);

// --- Utilitaires DSP ---

function supprimerDCetFondu(buf, sr, fadeInMs = 3, fadeOutMs = 30) {
  const n = buf.length;
  if (n === 0) return buf;
  let somme = 0;
  for (let i = 0; i < n; i++) somme += buf[i];
  const dc = somme / n;
  const fIn = Math.min(Math.floor((fadeInMs / 1000) * sr), Math.floor(n / 4));
  const fOut = Math.min(Math.floor((fadeOutMs / 1000) * sr), Math.floor(n / 2));
  for (let i = 0; i < n; i++) {
    let v = buf[i] - dc;
    if (i < fIn) v *= i / fIn;
    if (i >= n - fOut) v *= (n - i) / fOut;
    buf[i] = Number.isFinite(v) ? v : 0;
  }
  return buf;
}

function normaliserPic(canaux, cible = 0.85) {
  let pic = 0;
  for (const ch of canaux) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > pic) pic = a;
    }
  }
  if (pic > 1e-6) {
    const g = cible / pic;
    for (const ch of canaux) {
      for (let i = 0; i < ch.length; i++) ch[i] *= g;
    }
  }
  return canaux;
}

function biquadPasseBande(sr, fc, bw) {
  const f = Math.max(40, Math.min(sr * 0.45, fc));
  const Q = Math.max(0.5, f / Math.max(15, bw));
  const w0 = (2 * Math.PI * f) / sr;
  const alpha = Math.sin(w0) / (2 * Q);
  const cosw = Math.cos(w0);
  const a0 = 1 + alpha;
  return {
    b0: alpha / a0,
    b1: 0,
    b2: -alpha / a0,
    a1: (-2 * cosw) / a0,
    a2: (1 - alpha) / a0,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
    tick(x) {
      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1;
      this.x1 = x;
      this.y2 = this.y1;
      this.y1 = y;
      return y;
    },
  };
}

// --- 1. Cloche et Verre (synthèse modale) ---

const MODES_CLOCHE = {
  rapports: [0.5, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5.33],
  amps: [0.6, 1.0, 0.8, 0.5, 0.9, 0.4, 0.3, 0.2, 0.1],
  t60: [12, 8, 6, 4, 3, 2, 1.5, 1.0, 0.6],
};

const MODES_VERRE = {
  rapports: [1, 2.32, 4.25, 6.63, 9.38],
  amps: [1.0, 0.55, 0.32, 0.18, 0.09],
  t60: [6, 3, 1.8, 1.0, 0.6],
};

function nombreOuDefaut(x, def) {
  if (x === undefined || x === null || x === '') return def;
  const n = Number(x);
  return Number.isFinite(n) ? n : def;
}

function gainBandeModal(fHz, nyquist) {
  if (fHz <= 16 || fHz >= nyquist) return 0;
  let g = 1;
  if (fHz < 28) {
    const u = (fHz - 16) / 12;
    g *= u * u * (3 - 2 * u);
  }
  const fHaut = nyquist * 0.9;
  if (fHz > fHaut) {
    const u = (nyquist - fHz) / (nyquist - fHaut);
    g *= u * u * (3 - 2 * u);
  }
  return g;
}

export function synthetiserModal({
  materiau = 'cloche',
  hz = 440,
  resonance = 1,
  duree = null,
  soutien = false,
  sampleRate = 44100,
  graine = 1,
}) {
  const spec = materiau === 'verre' ? MODES_VERRE : MODES_CLOCHE;
  const hzDeRaw =
    typeof hz === 'object' && hz !== null && 'de' in hz
      ? nombreOuDefaut(hz.de, 440)
      : nombreOuDefaut(hz, 440);
  const hzARaw =
    typeof hz === 'object' && hz !== null && 'a' in hz
      ? nombreOuDefaut(hz.a, hzDeRaw)
      : hzDeRaw;
  const hauteurFixe = hzDeRaw === hzARaw;
  const hzDe = hauteurFixe ? hzDeRaw : Math.max(20, hzDeRaw);
  const hzA = hauteurFixe ? hzDe : Math.max(20, hzARaw);
  const rampeHz = hzA !== hzDe;
  const resDeRaw =
    typeof resonance === 'object' && resonance !== null && 'de' in resonance
      ? nombreOuDefaut(resonance.de, 1)
      : nombreOuDefaut(resonance, 1);
  const resARaw =
    typeof resonance === 'object' && resonance !== null && 'a' in resonance
      ? nombreOuDefaut(resonance.a, resDeRaw)
      : resDeRaw;
  const resDe = Math.max(0.2, Math.min(3, resDeRaw));
  const resA = Math.max(0.2, Math.min(3, resARaw));
  const resMax = Math.max(resDe, resA);
  const durAuto = materiau === 'verre' ? Math.min(9, 5.5 * resMax) : Math.min(13, 9.5 * resMax);
  const dur = Math.min(duree != null ? 180 : 14, Math.max(duree != null ? 0.1 : 0.8, duree ?? durAuto));
  const echelleSoutien = soutien && dur > 8 ? Math.max(1, dur / (materiau === 'verre' ? 5.5 : 9.5)) : 1;
  const n = Math.ceil(dur * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const graineModal =
    resA !== resDe
      ? hashChaine('modal', materiau, Math.round(hzDe * 10), Math.round(resDe * 100), Math.round(resA * 100), graine)
      : hashChaine('modal', materiau, Math.round(hzDe * 10), Math.round(resDe * 100), graine);
  const rng = creerPRNG(graineModal);
  const nyquist = sampleRate * 0.46;

  for (let m = 0; m < spec.rapports.length; m++) {
    const rapport = spec.rapports[m];
    const fBase = hzDe * rapport;
    if (!rampeHz) {
      if (fBase >= nyquist || fBase < 20) continue;
    } else if (Math.min(hzDe, hzA) * rapport >= nyquist || Math.max(hzDe, hzA) * rapport <= 16) {
      continue;
    }

    // Chaque partiel est doublé avec un battement ±0.1..0.5 Hz
    const battement = rng.entre(0.12, 0.48) * (m % 2 === 0 ? 1 : -1);
    const fMinOsc = rampeHz ? 14 : 20;
    const fInitA = Math.min(nyquist * 0.99, Math.max(fMinOsc, fBase));
    const fInitB = Math.min(nyquist, Math.max(fMinOsc, fInitA + battement));
    const t60 = spec.t60[m] * resDe * echelleSoutien;
    let decay = Math.exp(-6.907755 / (t60 * sampleRate));
    const ampBase = spec.amps[m] * 0.55;

    // Répartition stéréo subtile des deux composantes du partiel
    const panA = 0.5 + rng.entre(-0.22, 0.22);
    const panB = 1 - panA;

    // Oscillateur par récurrence trigonométrique (très rapide, pas de Math.sin par échantillon)
    const wA = (2 * Math.PI * fInitA) / sampleRate;
    const wB = (2 * Math.PI * fInitB) / sampleRate;
    let cosA = Math.cos(wA);
    let sinA = Math.sin(wA);
    let cosB = Math.cos(wB);
    let sinB = Math.sin(wB);
    let gainCur = rampeHz ? gainBandeModal(fBase, nyquist) : 1;
    let dGain = 0;

    let reA = 1;
    let imA = 0;
    let reB = Math.cos(rng.entre(0, 0.3));
    let imB = Math.sin(rng.entre(0, 0.3));
    let env = ampBase;

    const attaqueN = Math.max(1, Math.floor((materiau === 'verre' ? 0.0025 : 0.004) * sampleRate));

    for (let i = 0; i < n; i++) {
      if (rampeHz && (i & 15) === 0) {
        const pasBloc = Math.min(16, n - i);
        const hzMid = hzDe + (hzA - hzDe) * ((i + pasBloc * 0.5) / n);
        const fMid = hzMid * rapport;
        if (fMid > 12 && fMid < nyquist) {
          const fOscA = Math.max(14, fMid);
          const fOscB = Math.min(nyquist, Math.max(14, fOscA + battement));
          const wAi = (2 * Math.PI * fOscA) / sampleRate;
          const wBi = (2 * Math.PI * fOscB) / sampleRate;
          cosA = Math.cos(wAi);
          sinA = Math.sin(wAi);
          cosB = Math.cos(wBi);
          sinB = Math.sin(wBi);
        }
        const hzFinBloc = hzDe + (hzA - hzDe) * ((i + pasBloc) / n);
        const gainCible = gainBandeModal(hzFinBloc * rapport, nyquist);
        dGain = (gainCible - gainCur) / pasBloc;

        const gNormA = 1.5 - 0.5 * (reA * reA + imA * imA);
        reA *= gNormA;
        imA *= gNormA;
        const gNormB = 1.5 - 0.5 * (reB * reB + imB * imB);
        reB *= gNormB;
        imB *= gNormB;
      }
      if (resA !== resDe && (i & 63) === 0) {
        const resI = resDe + (resA - resDe) * (i / n);
        decay = Math.exp(-6.907755 / (spec.t60[m] * resI * echelleSoutien * sampleRate));
      }
      const a = (i < attaqueN ? i / attaqueN : 1) * gainCur;
      const vA = imA * env * a;
      const vB = imB * env * a * 0.82;
      gauche[i] += vA * panA + vB * panB;
      droite[i] += vA * (1 - panA) + vB * (1 - panB);
      gainCur += dGain;

      const nReA = reA * cosA - imA * sinA;
      const nImA = reA * sinA + imA * cosA;
      reA = nReA;
      imA = nImA;

      const nReB = reB * cosB - imB * sinB;
      const nImB = reB * sinB + imB * cosB;
      reB = nReB;
      imB = nImB;

      env *= decay;
      if (env < 1e-6) break;
    }
  }

  // Petit clic cristallin à l'attaque du verre (ou maillet doux sur la cloche)
  const clicN = Math.min(n, Math.floor((materiau === 'verre' ? 0.004 : 0.007) * sampleRate));
  let lpClic = 0;
  const alphaClic = materiau === 'verre' ? 0.65 : 0.22;
  for (let i = 0; i < clicN; i++) {
    const x = (rng.next() * 2 - 1) * Math.exp((-i / clicN) * 6);
    lpClic += alphaClic * (x - lpClic);
    const g = materiau === 'verre' ? 0.16 : 0.12;
    gauche[i] += lpClic * g;
    droite[i] += lpClic * g;
  }

  supprimerDCetFondu(gauche, sampleRate, 1, 60);
  supprimerDCetFondu(droite, sampleRate, 1, 60);
  normaliserPic([gauche, droite], 0.85);
  return { canaux: [gauche, droite], sampleRate };
}

// --- 2. Corde (Karplus-Strong avec retard fractionnaire passe-tout) ---

export function synthetiserCorde({
  hz = 220,
  duree = 3.5,
  force = 0.7,
  sourdine = 0,
  dureeMax = 14,
  soutien = false,
  sampleRate = 44100,
  graine = 1,
}) {
  const hzDeRaw =
    typeof hz === 'object' && hz !== null && 'de' in hz
      ? nombreOuDefaut(hz.de, 220)
      : nombreOuDefaut(hz, 220);
  const hzARaw =
    typeof hz === 'object' && hz !== null && 'a' in hz
      ? nombreOuDefaut(hz.a, hzDeRaw)
      : hzDeRaw;
  const fDe = Math.max(40, Math.min(sampleRate * 0.25, hzDeRaw));
  const fA = Math.max(40, Math.min(sampleRate * 0.25, hzARaw));
  const rampeHz = fA !== fDe;
  const f = fDe;
  const durCible = Math.max(0.1, Math.min(dureeMax, duree));
  const n = Math.max(256, Math.ceil(durCible * sampleRate));
  const out = new Float32Array(n);
  const rng = creerPRNG(hashChaine('corde', Math.round(f * 100), Math.round(sourdine * 100), graine));

  if (rampeHz) {
    // Guide d'onde Karplus-Strong à retard fractionnaire variable (Lagrange cubique centré 4 points, strictement passif)
    const modeSoutien = Boolean(soutien);
    const gLp = modeSoutien ? 0.96 : 0.5;
    const durSoutien = Math.max(4.01, durCible);
    const fMin = Math.min(fDe, fA);
    const maxDelay = Math.ceil(sampleRate / fMin) + 8;
    let cap = 32;
    while (cap < maxDelay + 16) cap <<= 1;
    const mask = cap - 1;
    const buf = new Float32Array(cap);

    const P0 = sampleRate / fDe;
    const L0 = Math.max(4, Math.round(P0));
    const init = new Float32Array(L0);
    const brillance = Math.max(0.08, Math.min(0.95, 0.25 + 0.65 * force - 0.55 * sourdine));
    let lp = 0;
    let somme = 0;
    for (let k = 0; k < L0; k++) {
      const b = rng.next() * 2 - 1;
      lp += brillance * (b - lp);
      init[k] = lp;
      somme += lp;
    }
    const moy = somme / L0;
    for (let k = 0; k < L0; k++) init[k] -= moy;
    for (let k = -L0 - 6; k < 0; k++) {
      buf[k & mask] = init[((k % L0) + L0) % L0];
    }

    let prev = buf[(-1) & mask];
    let lpDelay = modeSoutien ? 1 - gLp : 0.5;
    let rho = 0.996;

    for (let i = 0; i < n; i++) {
      const fCur = fDe + (fA - fDe) * (i / n);
      if ((i & 15) === 0) {
        const w0i = (2 * Math.PI * fCur) / sampleRate;
        lpDelay = modeSoutien
          ? Math.atan2((1 - gLp) * Math.sin(w0i), gLp + (1 - gLp) * Math.cos(w0i)) / w0i
          : 0.5;
        if (modeSoutien) {
          const lpMag = Math.hypot(gLp + (1 - gLp) * Math.cos(w0i), -(1 - gLp) * Math.sin(w0i));
          const gainTotalParPeriode = Math.exp(-2.7631 / (fCur * durSoutien));
          rho = Math.min(0.99985, Math.max(0.95, gainTotalParPeriode / Math.max(0.5, lpMag)));
        } else {
          const baseRho = 0.9965 - 0.026 * Math.max(0, Math.min(1, sourdine));
          rho = Math.min(0.9985, Math.max(0.95, Math.pow(baseRho, Math.sqrt(220 / fCur))));
        }
      }

      const D = Math.max(2.5, sampleRate / fCur - lpDelay);
      const fl = Math.floor(D);
      const dInt = fl - 1;
      const u = D - fl;

      const x0 = buf[(i - dInt) & mask];
      const x1 = buf[(i - dInt - 1) & mask];
      const x2 = buf[(i - dInt - 2) & mask];
      const x3 = buf[(i - dInt - 3) & mask];

      const um1 = u - 1;
      const um2 = u - 2;
      const up1 = u + 1;
      const cur =
        (-u * um1 * um2 * x0) / 6 +
        up1 * um1 * um2 * x1 * 0.5 -
        up1 * u * um2 * x2 * 0.5 +
        (up1 * u * um1 * x3) / 6;

      out[i] = cur;
      const filtre = (gLp * cur + (1 - gLp) * prev) * rho;
      prev = cur;
      buf[i & mask] = filtre;
    }

    supprimerDCetFondu(out, sampleRate, 2, 45);
    normaliserPic([out], 0.85);
    return { canaux: [out], sampleRate };
  }

  const modeSoutien = Boolean(soutien && durCible > 4);
  // En mode standard : passe-bas 2 points symétrique (0.5*(x[n] + x[n-1])) de retard exactement 0.5 échantillon.
  // En mode porteuse chimérique longue : passe-bas passif plus brillant (0.96*x[n] + 0.04*x[n-1]) qui préserve
  // l'oscillation de corde jusqu'à la durée écrite même à basse fréquence d'échantillonnage (ex. 16 kHz).
  const gLp = modeSoutien ? 0.96 : 0.5;
  const w0 = (2 * Math.PI * f) / sampleRate;
  const lpDelay = modeSoutien
    ? Math.atan2((1 - gLp) * Math.sin(w0), gLp + (1 - gLp) * Math.cos(w0)) / w0
    : 0.5;
  // Retard total voulu : P = sr / f = L + lpDelay + retardPasseTout.
  const P = sampleRate / f;
  let L = Math.floor(P - lpDelay);
  let frac = P - lpDelay - L;
  // Maintenir frac dans [0.15, 1.15] pour un passe-tout stable et précis
  if (frac < 0.15 && L > 2) {
    L -= 1;
    frac += 1;
  }
  // Coefficient du filtre passe-tout premier ordre : H(z) = (C + z^-1) / (1 + C z^-1), retard ≈ (1-C)/(1+C)
  const C = (1 - frac) / (1 + frac);

  // Excitation : bruit filtré passe-bas selon force et sourdine, à moyenne nulle
  const ligne = new Float32Array(L);
  const brillance = Math.max(0.08, Math.min(0.95, 0.25 + 0.65 * force - 0.55 * sourdine));
  let lp = 0;
  let somme = 0;
  for (let i = 0; i < L; i++) {
    const b = rng.next() * 2 - 1;
    lp += brillance * (b - lp);
    // Position de pincement simulée (comb léger à ~1/5 de la corde)
    ligne[i] = lp;
    somme += lp;
  }
  const moy = somme / L;
  for (let i = 0; i < L; i++) ligne[i] -= moy;

  // Facteur d'amortissement rho : sourdine réduit la tenue, les aigus amortissent légèrement moins vite par période
  const baseRho = 0.9965 - 0.026 * Math.max(0, Math.min(1, sourdine));
  // Ajustement doux selon la fréquence pour que les graves ne durent pas 40 s ni les aigus 0.2 s
  let rho = Math.min(0.9985, Math.max(0.95, Math.pow(baseRho, Math.sqrt(220 / f))));
  if (modeSoutien) {
    // En mode porteuse chimérique longue, le déclin total (filtre × rho) vise ~ -24 dB sur durCible
    // tout en gardant strictement rho < 1 (boucle passivement stable à DC et à toute fréquence).
    const lpMag = Math.hypot(gLp + (1 - gLp) * Math.cos(w0), -(1 - gLp) * Math.sin(w0));
    const gainTotalParPeriode = Math.exp(-2.7631 / (f * durCible));
    const rhoSoutien = gainTotalParPeriode / Math.max(0.5, lpMag);
    rho = Math.min(0.99985, Math.max(rho, rhoSoutien));
  }

  let ptr = 0;
  let prev = ligne[L - 1];
  let apX1 = 0;
  let apY1 = 0;

  for (let i = 0; i < n; i++) {
    const cur = ligne[ptr];
    out[i] = cur;

    // Passe-bas 2 points passif de Karplus-Strong
    const filtre = (gLp * cur + (1 - gLp) * prev) * rho;
    prev = cur;

    // Filtre passe-tout fractionnaire pour la justesse exacte
    const apOut = C * filtre + apX1 - C * apY1;
    apX1 = filtre;
    apY1 = apOut;

    ligne[ptr] = apOut;
    ptr = (ptr + 1) % L;
  }

  supprimerDCetFondu(out, sampleRate, 2, 45);
  normaliserPic([out], 0.85);
  return { canaux: [out], sampleRate };
}

// --- 3. Pluie d'atomes (grains de Poisson pré-calculés) ---

export function synthetiserPluie({
  duree = 8,
  densite = 0.25,
  hauteurMidi = 62,
  etendue = 2,
  eau = 0.2,
  mode = { tonique: 2, nom: 'dorien' },
  clinamen = 0.15,
  dureeMax = 60,
  sampleRate = 44100,
  graine = 1,
}) {
  const dur = Math.max(0.2, Math.min(dureeMax, duree));
  const n = Math.ceil(dur * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const rng = creerPRNG(hashChaine('pluie', graine, Math.round(hauteurMidi), Math.round(dur * 10)));

  const demi = Math.max(0.5, etendue) * 6;
  const notes = gammeMode(mode?.tonique ?? 2, mode?.nom ?? 'dorien', hauteurMidi - demi, hauteurMidi + demi);
  const palette = notes.length > 0 ? notes : [hauteurMidi];

  const evalParam = (p, frac, def) => {
    if (p === undefined || p === null) return def;
    return typeof p === 'object' && 'de' in p ? p.de + (p.a - p.de) * frac : p;
  };

  let t = 0;
  while (t < dur) {
    const frac = t / dur;
    const dens = Math.max(0.01, Math.min(1.5, evalParam(densite, frac, 0.25)));
    const eauVal = Math.max(0, Math.min(1, evalParam(eau, frac, 0.2)));
    const taux = Math.max(1.5, dens * 300);

    // Processus de Poisson : intervalle exponentiel
    const dt = -Math.log(Math.max(1e-6, rng.next())) / taux;
    t += dt;
    if (t >= dur) break;

    const i0 = Math.floor(t * sampleRate);
    const amp = (2.1 / Math.sqrt(taux)) * rng.entre(0.45, 1.15);
    const pan = rng.entre(-0.9, 0.9);
    const gL = Math.cos(((pan + 1) * Math.PI) / 4) * amp;
    const gR = Math.sin(((pan + 1) * Math.PI) / 4) * amp;

    // Mélange ping sinus ↔ tic de bruit selon `eau`
    const estTic = rng.next() < eauVal;
    if (estTic) {
      const grainN = Math.min(n - i0, Math.floor(rng.entre(0.002, 0.01) * sampleRate));
      let hpPrev = 0;
      for (let k = 0; k < grainN; k++) {
        const b = rng.next() * 2 - 1;
        // Léger passe-haut / étagère aiguë
        const x = b - 0.65 * hpPrev;
        hpPrev = b;
        const env = Math.exp((-k / grainN) * 6);
        const v = x * env * 0.7;
        gauche[i0 + k] += v * gL;
        droite[i0 + k] += v * gR;
      }
    } else {
      let midi = rng.choix(palette);
      if (clinamen > 0 && rng.next() < clinamen) {
        midi += rng.entre(-0.4, 0.4) * clinamen;
      }
      const hz = Math.min(sampleRate * 0.42, midiVersHz(midi));
      const grainDur = rng.entre(0.005, 0.032);
      const grainN = Math.min(n - i0, Math.floor(grainDur * sampleRate));
      const w = (2 * Math.PI * hz) / sampleRate;
      const cosW = Math.cos(w);
      const sinW = Math.sin(w);
      let re = 1;
      let im = 0;
      const decay = Math.exp(-5.5 / Math.max(1, grainN));
      let env = 1;
      const att = Math.max(1, Math.floor(0.0015 * sampleRate));

      for (let k = 0; k < grainN; k++) {
        const a = k < att ? k / att : 1;
        const v = im * env * a;
        gauche[i0 + k] += v * gL;
        droite[i0 + k] += v * gR;
        const nRe = re * cosW - im * sinW;
        const nIm = re * sinW + im * cosW;
        re = nRe;
        im = nIm;
        env *= decay;
      }
    }
  }

  supprimerDCetFondu(gauche, sampleRate, 20, 80);
  supprimerDCetFondu(droite, sampleRate, 20, 80);
  // Ne pas sur-normaliser une pluie très clairsemée
  let pic = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(gauche[i]), Math.abs(droite[i]));
    if (a > pic) pic = a;
  }
  if (pic > 0.85) {
    const g = 0.85 / pic;
    for (let i = 0; i < n; i++) {
      gauche[i] *= g;
      droite[i] *= g;
    }
  }
  return { canaux: [gauche, droite], sampleRate };
}

// --- 4. Porte (grincement collant-glissant + résonances bois) ---

export function synthetiserPorte({
  duree = 2.5,
  tension = 0.5,
  dureeMax = 20,
  sampleRate = 44100,
  graine = 1,
}) {
  const dur = Math.max(0.2, Math.min(dureeMax, duree));
  const n = Math.ceil(dur * sampleRate);
  const out = new Float32Array(n);
  const rng = creerPRNG(hashChaine('porte', graine, Math.round(dur * 100)));

  const evalTension = (frac) => {
    const raw = typeof tension === 'object' && 'de' in tension ? tension.de + (tension.a - tension.de) * frac : tension;
    return Math.max(0, Math.min(1, raw ?? 0.5));
  };

  // Trois résonateurs bois (300, 800, 1800 Hz) + un résonateur aigu de gond (3100 Hz)
  const f1 = biquadPasseBande(sampleRate, 310, 55);
  const f2 = biquadPasseBande(sampleRate, 820, 95);
  const f3 = biquadPasseBande(sampleRate, 1820, 170);
  const f4 = biquadPasseBande(sampleRate, 3150, 260);

  let phase = 0;
  let derive = 0;
  let imp = 0;

  for (let i = 0; i < n; i++) {
    const frac = i / n;
    const tens = evalTension(frac);
    // Marche aléatoire lente pour l'irrégularité organique du gond
    derive = derive * 0.9992 + (rng.next() * 2 - 1) * 0.015;
    const modLente = Math.sin(frac * Math.PI * (2.5 + tens * 4)) * 0.35 + derive * 14;
    const freq = Math.max(14, Math.min(260, 20 + tens * 175 * (0.65 + 0.55 * Math.sin(frac * Math.PI)) + modLente * 30));

    phase += freq / sampleRate;
    let exc = 0;
    if (phase >= 1) {
      phase -= 1;
      // Impulsion collant-glissant asymétrique avec légère gigue d'amplitude
      imp = rng.entre(0.6, 1.2) * (0.5 + 0.5 * tens);
    }
    exc = imp + (rng.next() * 2 - 1) * 0.035 * (0.3 + tens);
    imp *= 0.84;

    // Enveloppe globale organique
    const env = Math.sin(Math.min(1, frac) * Math.PI) ** 0.45;
    const bois = f1.tick(exc) * 1.1 + f2.tick(exc) * 0.95 + f3.tick(exc) * 0.65 + f4.tick(exc) * 0.25;
    out[i] = Math.tanh(bois * 1.8) * env;
  }

  supprimerDCetFondu(out, sampleRate, 10, 45);
  normaliserPic([out], 0.85);
  return { canaux: [out], sampleRate };
}

// --- 5. Soupir (bruit rose dans formants de voyelle qui glissent) ---

export function synthetiserSoupir({
  duree = 2.5,
  voyelle = 'a',
  dureeMax = 20,
  sampleRate = 44100,
  graine = 1,
}) {
  const dur = Math.max(0.2, Math.min(dureeMax, duree));
  const n = Math.ceil(dur * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const rng = creerPRNG(hashChaine('soupir', typeof voyelle === 'object' ? `${voyelle.de}-${voyelle.a}` : voyelle, graine, Math.round(dur * 100)));

  const fDebut = typeof voyelle === 'object' && 'de' in voyelle
    ? (FORMANTS_VOYELLES[voyelle.de] || FORMANTS_VOYELLES.a)
    : (FORMANTS_VOYELLES[voyelle] || FORMANTS_VOYELLES.a);
  const fFin = typeof voyelle === 'object' && 'a' in voyelle
    ? (FORMANTS_VOYELLES[voyelle.a] || fDebut)
    : [fDebut[0] * 0.84, fDebut[1] * 0.84, fDebut[2] * 0.9];

  // Bruit rose (filtre de Paul Kellet) + adoucissement d'air
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let lpAirL = 0, lpAirR = 0;

  // 3 bancs de formants mis à jour toutes les 128 échantillons pour le glissement doux
  let f1 = biquadPasseBande(sampleRate, fDebut[0], 110);
  let f2 = biquadPasseBande(sampleRate, fDebut[1], 140);
  let f3 = biquadPasseBande(sampleRate, fDebut[2], 210);

  const majCoeff = (filt, fc, bw) => {
    const tmp = biquadPasseBande(sampleRate, fc, bw);
    filt.b0 = tmp.b0;
    filt.b1 = tmp.b1;
    filt.b2 = tmp.b2;
    filt.a1 = tmp.a1;
    filt.a2 = tmp.a2;
  };

  for (let i = 0; i < n; i++) {
    const frac = i / n;
    if ((i & 127) === 0) {
      // Interpolation continue entre voyelle de départ et voyelle d'arrivée (ou relâchement respiratoire)
      majCoeff(f1, fDebut[0] + (fFin[0] - fDebut[0]) * frac, 110 + 40 * frac);
      majCoeff(f2, fDebut[1] + (fFin[1] - fDebut[1]) * frac, 150 + 60 * frac);
      majCoeff(f3, fDebut[2] + (fFin[2] - fDebut[2]) * frac, 220);
    }

    const white = rng.next() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.12;
    b6 = white * 0.115926;

    // Enveloppe montée rapide (28%) → expiration prolongée (72%)
    const env = frac < 0.28 ? Math.sin((frac / 0.28) * (Math.PI / 2)) : Math.cos(((frac - 0.28) / 0.72) * (Math.PI / 2)) ** 1.3;
    const voix = f1.tick(pink) * 1.15 + f2.tick(pink) * 0.75 + f3.tick(pink) * 0.35 + pink * 0.045;
    // Doux passe-bas d'air (~4.2 kHz) pour un souffle humain sans sifflement électronique
    lpAirL += 0.42 * (voix * env - lpAirL);
    gauche[i] = lpAirL;
    const brutR = voix * env * 0.94 + pink * env * 0.025 * (rng.next() * 2 - 1);
    lpAirR += 0.42 * (brutR - lpAirR);
    droite[i] = lpAirR;
  }

  supprimerDCetFondu(gauche, sampleRate, 15, 80);
  supprimerDCetFondu(droite, sampleRate, 15, 80);
  normaliserPic([gauche, droite], 0.82);
  return { canaux: [gauche, droite], sampleRate };
}

// --- 6. Foule (rumeur + « oh » de stade à 16 voix + applaudissements) ---

export function synthetiserFoule({
  duree = 8,
  applaudit = 0.5,
  dureeMax = 45,
  sampleRate = 44100,
  graine = 1,
}) {
  const dur = Math.max(0.2, Math.min(dureeMax, duree));
  const n = Math.ceil(dur * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const rng = creerPRNG(hashChaine('foule', graine, Math.round(dur * 10)));

  const evalApp = (frac) => {
    const raw = typeof applaudit === 'object' && 'de' in applaudit ? applaudit.de + (applaudit.a - applaudit.de) * frac : applaudit;
    return Math.max(0, Math.min(1, raw ?? 0.5));
  };

  // Couche 1 : rumeur stéréo large filtrée et modulée lentement
  const rumL1 = biquadPasseBande(sampleRate, 450, 380);
  const rumL2 = biquadPasseBande(sampleRate, 1300, 900);
  const rumR1 = biquadPasseBande(sampleRate, 470, 400);
  const rumR2 = biquadPasseBande(sampleRate, 1250, 920);

  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const modL = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.17 * t + 0.4);
    const modR = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.21 * t + 1.9);
    const bL = rng.next() * 2 - 1;
    const bR = rng.next() * 2 - 1;
    gauche[i] += (rumL1.tick(bL) * 0.65 + rumL2.tick(bL) * 0.4) * modL * 0.45;
    droite[i] += (rumR1.tick(bR) * 0.65 + rumR2.tick(bR) * 0.4) * modR * 0.45;
  }

  // Couche 2 : clameur « oh » à 16 voix très désaccordées (autour de 145..260 Hz)
  for (let v = 0; v < 16; v++) {
    const fBase = rng.entre(135, 290);
    const pan = rng.entre(0.1, 0.9);
    const f1 = biquadPasseBande(sampleRate, rng.entre(380, 540), 110);
    const f2 = biquadPasseBande(sampleRate, rng.entre(720, 960), 130);
    let phase = rng.next();
    const vibF = rng.entre(3.5, 6.2);
    const vibP = rng.entre(0, Math.PI * 2);
    const amp = rng.entre(0.03, 0.06);

    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      const freq = fBase * (1 + 0.015 * Math.sin(2 * Math.PI * vibF * t + vibP));
      phase += freq / sampleRate;
      if (phase >= 1) phase -= 1;
      const saw = phase * 2 - 1;
      const sig = (f1.tick(saw) + f2.tick(saw) * 0.65) * amp;
      gauche[i] += sig * pan;
      droite[i] += sig * (1 - pan);
    }
  }

  // Couche 3 : applaudissements (rafales d'impulsions filtrées entre 1 et 3.4 kHz)
  const clapsL = new Float32Array(n);
  const clapsR = new Float32Array(n);
  let t = 0;
  while (t < dur) {
    const frac = t / dur;
    const app = evalApp(frac);
    const taux = 15 + app * 280;
    t += -Math.log(Math.max(1e-6, rng.next())) / taux;
    if (t >= dur) break;
    if (app < 0.02) continue;

    const i0 = Math.floor(t * sampleRate);
    const len = Math.min(n - i0, Math.floor(rng.entre(0.004, 0.014) * sampleRate));
    const pan = rng.next();
    const amp = rng.entre(0.18, 0.55) * app;
    for (let k = 0; k < len; k++) {
      const env = Math.exp((-k / len) * 5);
      const b = (rng.next() * 2 - 1) * env * amp;
      clapsL[i0 + k] += b * pan;
      clapsR[i0 + k] += b * (1 - pan);
    }
  }
  const bpCL = biquadPasseBande(sampleRate, 1750, 1100);
  const bpCR = biquadPasseBande(sampleRate, 1850, 1100);
  let lpFL = 0, lpFR = 0;
  for (let i = 0; i < n; i++) {
    const rawL = gauche[i] + bpCL.tick(clapsL[i]) * 0.6;
    const rawR = droite[i] + bpCR.tick(clapsR[i]) * 0.6;
    // Absorption d'air d'un stade (passe-bas doux vers 6.5 kHz)
    lpFL += 0.52 * (rawL - lpFL);
    lpFR += 0.52 * (rawR - lpFR);
    gauche[i] = lpFL;
    droite[i] = lpFR;
  }

  supprimerDCetFondu(gauche, sampleRate, 80, 180);
  supprimerDCetFondu(droite, sampleRate, 80, 180);
  normaliserPic([gauche, droite], 0.8);
  return { canaux: [gauche, droite], sampleRate };
}

// --- Transformations concrètes sur tampon (renverse, sillon fermé) ---

export function transformerTampon(tampon, params = {}) {
  let canaux = tampon.canaux.map((ch) => new Float32Array(ch));
  const sr = tampon.sampleRate;

  // Sillon fermé : boucle un segment actif de D secondes N fois (borné à 60 s pour éviter tout OOM)
  if (params.sillon && params.sillon.duree > 0 && params.sillon.repetitions >= 1) {
    const duree = Math.max(0.02, Math.min(12, params.sillon.duree));
    const repetitions = Math.max(1, Math.min(200, Math.round(params.sillon.repetitions)));
    const segN = Math.max(64, Math.min(canaux[0].length, Math.floor(duree * sr)));
    const maxTotalN = Math.floor(60 * sr);
    const repBornees = Math.max(1, Math.min(repetitions, Math.floor(maxTotalN / segN)));
    const fadeN = Math.min(Math.floor(0.004 * sr), Math.floor(segN / 4));
    // Si le tout début du tampon est en montée douce, décaler légèrement pour capter la matière sonore
    const startOff = canaux[0].length > segN * 3 ? Math.floor(segN * 0.5) : 0;
    const totalN = segN * repBornees;
    canaux = canaux.map((ch) => {
      const out = new Float32Array(totalN);
      for (let r = 0; r < repBornees; r++) {
        const off = r * segN;
        for (let i = 0; i < segN; i++) {
          let v = ch[startOff + i];
          if (i < fadeN) v *= i / fadeN;
          if (i >= segN - fadeN) v *= (segN - i) / fadeN;
          out[off + i] = v;
        }
      }
      return out;
    });
    normaliserPic(canaux, 0.85);
  }

  // Renversement (lecture à l'envers)
  if (params.renverse) {
    canaux = canaux.map((ch) => {
      const out = new Float32Array(ch.length);
      for (let i = 0; i < ch.length; i++) out[i] = ch[ch.length - 1 - i];
      return out;
    });
  }

  return { canaux, sampleRate: sr };
}

// --- Conversion vers AudioBuffer Web Audio ---

export function versAudioBuffer(ctx, tampon) {
  const n = tampon.canaux[0].length;
  const buf = ctx.createBuffer(tampon.canaux.length, n, tampon.sampleRate);
  for (let c = 0; c < tampon.canaux.length; c++) {
    buf.copyToChannel(tampon.canaux[c], c);
  }
  return buf;
}

// --- Cache de fonderie (clé déterministe par timbre et hauteur) ---

export function creerCacheFonderie() {
  const map = new Map();
  return {
    get(cle) {
      return map.get(cle);
    },
    set(cle, val) {
      if (map.size > 400) {
        const premier = map.keys().next().value;
        map.delete(premier);
      }
      map.set(cle, val);
    },
    has(cle) {
      return map.has(cle);
    },
    clear() {
      map.clear();
    },
    get taille() {
      return map.size;
    },
  };
}
