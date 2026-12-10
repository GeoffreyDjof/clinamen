// Fonderie spectrale et chimères (Chantier α) en JS pur déterministe :
// - Génomes de partiels continus f_k(t) = f_0(t) * k^alpha(t) (jusqu'à 96 partiels, anti-repliement Nyquist)
// - Consonance dorée sans octave (alpha = PHI = 1.6180339887...), sous-harmoniques (alpha < 1), spirale de Shepard-Risset
// - Enveloppes formantiques vocaliques continues (voyelle ou→i)
// - Chimères inter-espèces par synthèse croisée sur 20 bandes critiques de Bark (corps modulateur × âme porteuse)
// Aucun Math.random() : PRNG déterministe par graine.

import { bornerEtirement } from '../solfege.js';
import { creerPRNG, hashChaine } from '../hasard.js';
import {
  FORMANTS_VOYELLES,
  synthetiserPorte,
  synthetiserSoupir,
  synthetiserPluie,
  synthetiserFoule,
  synthetiserModal,
  synthetiserCorde,
} from './fonderie.js';

export const PHI = (1 + Math.sqrt(5)) / 2; // 1.618033988749895

function evalRampe(v, frac, def = 0) {
  if (v === undefined || v === null) return def;
  if (typeof v === 'object' && 'de' in v) {
    return v.de + (v.a - v.de) * Math.max(0, Math.min(1, frac));
  }
  return v;
}

function clamp(x, min, max) {
  return Math.max(min, Math.min(max, x));
}

function nombreOuDefaut(x, def) {
  if (x === undefined || x === null || x === '') return def;
  const n = Number(x);
  return Number.isFinite(n) ? n : def;
}

function supprimerDCetFondu(buf, sr, fadeInMs = 8, fadeOutMs = 45) {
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

function normaliserPic(canaux, cible = 0.82) {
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
  const f = clamp(fc, 40, sr * 0.45);
  const Q = Math.max(0.6, f / Math.max(18, bw));
  const w0 = (2 * Math.PI * f) / sr;
  const alpha = Math.sin(w0) / (2 * Q);
  const cosw = Math.cos(w0);
  const a0 = 1 + alpha;
  return {
    b0: alpha / a0,
    b2: -alpha / a0,
    a1: (-2 * cosw) / a0,
    a2: (1 - alpha) / a0,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
    tick(x) {
      const y = this.b0 * x + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1;
      this.x1 = x;
      this.y2 = this.y1;
      this.y1 = y;
      return y;
    },
  };
}

function enveloppeFormantique(freqHz, voyelleSpec, frac) {
  if (!voyelleSpec) return 1.0;
  let f1, f2, f3;
  if (typeof voyelleSpec === 'object' && 'de' in voyelleSpec) {
    const vA = FORMANTS_VOYELLES[voyelleSpec.de] || FORMANTS_VOYELLES.a;
    const vB = FORMANTS_VOYELLES[voyelleSpec.a] || FORMANTS_VOYELLES.a;
    f1 = vA[0] + (vB[0] - vA[0]) * frac;
    f2 = vA[1] + (vB[1] - vA[1]) * frac;
    f3 = vA[2] + (vB[2] - vA[2]) * frac;
  } else {
    const v = FORMANTS_VOYELLES[voyelleSpec] || FORMANTS_VOYELLES.a;
    [f1, f2, f3] = v;
  }
  const lf = Math.log(Math.max(20, freqHz));
  const d1 = (lf - Math.log(f1)) / 0.24;
  const d2 = (lf - Math.log(f2)) / 0.22;
  const d3 = (lf - Math.log(f3)) / 0.26;
  const e = 1.0 * Math.exp(-0.5 * d1 * d1) + 0.62 * Math.exp(-0.5 * d2 * d2) + 0.34 * Math.exp(-0.5 * d3 * d3);
  return 0.08 + 0.92 * Math.min(1.25, e);
}

// Atténuation douce anti-repliement aux bornes grave (16..24 Hz) et Nyquist (0.43..0.47 × sr)
function gardeNyquist(f, sr) {
  const fLow = sr * 0.43;
  const fHigh = sr * 0.47;
  if (f <= 16 || f >= fHigh) return 0;
  let g = 1;
  if (f < 24) {
    const u = (f - 16) / 8;
    g = u * u * (3 - 2 * u);
  }
  if (f > fLow) {
    g *= (fHigh - f) / (fHigh - fLow);
  }
  return g;
}

// --- 1. Génome Spectral Continu (f_k = f_0 * k^alpha) + Spirale de Shepard-Risset ---

export function synthetiserSpectre({
  hz = 110,
  duree = 6,
  partiels = 32,
  etirement = 1.0,
  impairs = 0,
  pente = 1.05,
  voyelle = null,
  spirale = 0,
  souffleLargeBande = 0,
  sampleRate = 44100,
  graine = 1,
  message = null,
} = {}) {
  const dur = clamp(duree, 0.1, 180);
  const n = Math.ceil(dur * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);

  // Double écoute (langue 2, « chiffre ») : chaque partiel au-dessus du premier est désaccordé de ±delta cents
  // pendant une trame, un bit par partiel ; le premier partiel sert de diapason. Sans message, rien ne change.
  const chiffre = message && typeof message.bits === 'string' && message.bits.length > 0
    ? {
        bits: message.bits,
        trame: Math.max(0.1, message.trame || 1),
        haut: Math.pow(2, (message.delta || 0.5) / 1200),
        bas: Math.pow(2, -(message.delta || 0.5) / 1200),
      }
    : null;

  const pDe = typeof partiels === 'object' && partiels !== null && 'de' in partiels ? partiels.de : (partiels ?? 32);
  const pA = typeof partiels === 'object' && partiels !== null && 'a' in partiels ? partiels.a : pDe;
  const nbPartiels = clamp(Math.ceil(Math.max(pDe, pA)), 1, 96);
  const rng = creerPRNG(hashChaine('spectre', graine, Math.round(dur * 100)));
  const spiraleAbs = Math.max(Math.abs(evalRampe(spirale, 0, 0)), Math.abs(evalRampe(spirale, 1, 0)));

  const BLOC = 64;
  const attSec = Math.min(0.22, dur * 0.12);
  const relSec = Math.min(0.55, dur * 0.22);
  const attN = Math.max(1, Math.floor(attSec * sampleRate));
  const relN = Math.max(1, Math.floor(relSec * sampleRate));

  if (spiraleAbs > 0.001) {
    // --- Mode Paradoxe de Shepard-Risset spectral (10 couches glissantes sous cloche log-gaussienne) ---
    const nbCouches = 10;
    const phasesL = new Float64Array(nbCouches);
    const phasesR = new Float64Array(nbCouches);
    const battements = new Float64Array(nbCouches);
    const pans = new Float64Array(nbCouches);
    for (let c = 0; c < nbCouches; c++) {
      phasesL[c] = rng.next() * Math.PI * 2;
      phasesR[c] = phasesL[c] + rng.entre(-0.4, 0.4);
      battements[c] = rng.entre(0.08, 0.32) * (c % 2 === 0 ? 1 : -1);
      pans[c] = 0.5 + (c % 2 === 0 ? 1 : -1) * rng.entre(0.08, 0.26);
    }

    const sigmaOct = 1.85;
    let decalOct = 0;

    for (let b0 = 0; b0 < n; b0 += BLOC) {
      const b1 = Math.min(n, b0 + BLOC);
      const frac = b0 / n;
      const logF0 = Math.log2(clamp(evalRampe(hz, frac, 220), 40, 1800));
      const alpha = bornerEtirement(evalRampe(etirement, frac, 1.0));
      const vit = clamp(evalRampe(spirale, frac, 0.25), -2, 2);
      decalOct += (vit * (b1 - b0)) / sampleRate;

      for (let c = 0; c < nbCouches; c++) {
        // Position cyclique sur [-nbCouches/2 .. +nbCouches/2] octaves étirées
        const u = ((((c + decalOct) % nbCouches) + nbCouches) % nbCouches) - nbCouches * 0.5;
        const logF = logF0 + u * alpha;
        const f = Math.pow(2, logF);
        const nyq = gardeNyquist(f, sampleRate);
        if (nyq <= 0) continue;

        const dist = (logF - logF0) / sigmaOct;
        const cloche = Math.exp(-0.5 * dist * dist);
        // Fenêtre cosinus relevé : annule strictement l'amplitude aux bords de repliement u = ±nbCouches/2 quel que soit α
        const fenetreBord = 0.5 + 0.5 * Math.cos((u / (nbCouches * 0.5)) * Math.PI);
        const form = enveloppeFormantique(f, voyelle, frac);
        const amp = cloche * fenetreBord * form * nyq * 0.26;
        if (amp < 1e-5) continue;

        const wL = (2 * Math.PI * f) / sampleRate;
        const wR = (2 * Math.PI * Math.max(20, f + battements[c])) / sampleRate;
        const pL = pans[c];
        const pR = 1 - pL;
        let phL = phasesL[c];
        let phR = phasesR[c];

        for (let i = b0; i < b1; i++) {
          const sL = Math.sin(phL) * amp;
          const sR = Math.sin(phR) * amp;
          gauche[i] += sL * pL + sR * pR * 0.5;
          droite[i] += sR * pL + sL * pR * 0.5;
          phL += wL;
          phR += wR;
        }
        phasesL[c] = phL % (Math.PI * 2);
        phasesR[c] = phR % (Math.PI * 2);
      }
    }
  } else {
    // --- Mode Génome de partiels f_k(t) = f_0(t) * k^alpha(t) ---
    const phasesL = new Float64Array(nbPartiels);
    const phasesR = new Float64Array(nbPartiels);
    const battements = new Float64Array(nbPartiels);
    const pansL = new Float64Array(nbPartiels);
    const pansR = new Float64Array(nbPartiels);
    const ampPrec = new Float64Array(nbPartiels);
    const logK = new Float64Array(nbPartiels);

    for (let idx = 0; idx < nbPartiels; idx++) {
      const k = idx + 1;
      logK[idx] = Math.log(k);
      phasesL[idx] = rng.next() * Math.PI * 2;
      phasesR[idx] = phasesL[idx] + rng.entre(-0.25, 0.25);
      // Battement plus fin dans le grave, légèrement plus vivant dans le haut du spectre
      battements[idx] = rng.entre(0.06, 0.34) * (idx % 2 === 0 ? 1 : -1);
      const pan = idx === 0 ? 0 : (idx % 2 === 0 ? 1 : -1) * Math.min(0.62, 0.1 + idx * 0.018);
      pansL[idx] = Math.cos(((pan + 1) * Math.PI) / 4);
      pansR[idx] = Math.sin(((pan + 1) * Math.PI) / 4);
    }

    const invSr2Pi = (2 * Math.PI) / sampleRate;

    for (let b0 = 0; b0 < n; b0 += BLOC) {
      const b1 = Math.min(n, b0 + BLOC);
      const len = b1 - b0;
      const invLen = 1 / len;
      const frac = b0 / n;

      const f0 = clamp(evalRampe(hz, frac, 110), 24, sampleRate * 0.2);
      const alpha = bornerEtirement(evalRampe(etirement, frac, 1.0));
      const imp = clamp(evalRampe(impairs, frac, 0), 0, 1);
      const pnt = clamp(evalRampe(pente, frac, 1.05), 0.25, 2.6);
      const partielsCourant = clamp(evalRampe(partiels, frac, 32), 1, 96);

      for (let idx = 0; idx < nbPartiels; idx++) {
        const k = idx + 1;
        // f_k = f_0 * exp(alpha * ln(k)) = f_0 * k^alpha
        let fk = f0 * Math.exp(alpha * logK[idx]);
        if (chiffre && idx > 0) {
          const trame = Math.floor(b0 / sampleRate / chiffre.trame);
          const rang = (trame * (nbPartiels - 1) + (idx - 1)) % chiffre.bits.length;
          fk *= chiffre.bits.charCodeAt(rang) === 49 ? chiffre.haut : chiffre.bas;
        }
        const nyq = gardeNyquist(fk, sampleRate);
        const poidsPartiel = clamp(partielsCourant + 1 - k, 0, 1);
        let aCible = 0;
        if (nyq > 0 && poidsPartiel > 0) {
          const parite = k % 2 === 0 ? 1 - 0.92 * imp : 1;
          const base = Math.exp(-pnt * logK[idx]);
          const form = enveloppeFormantique(fk, voyelle, frac);
          aCible = base * parite * form * nyq * poidsPartiel;
        }

        const a0 = ampPrec[idx];
        const da = (aCible - a0) * invLen;
        ampPrec[idx] = aCible;
        if (a0 < 1e-6 && aCible < 1e-6) continue;

        const wL = fk * invSr2Pi;
        const wR = Math.max(18, fk + battements[idx]) * invSr2Pi;
        const gL = pansL[idx];
        const gR = pansR[idx];
        let phL = phasesL[idx];
        let phR = phasesR[idx];
        let a = a0;

        for (let i = b0; i < b1; i++) {
          const vL = Math.sin(phL) * a;
          const vR = Math.sin(phR) * a;
          gauche[i] += vL * gL;
          droite[i] += vR * gR;
          phL += wL;
          phR += wR;
          a += da;
        }
        phasesL[idx] = phL % (Math.PI * 2);
        phasesR[idx] = phR % (Math.PI * 2);
      }
    }
  }

  // Souffle d'excitation large bande optionnel (pour exciter les bandes aiguës en vocodeur de Bark)
  if (souffleLargeBande > 0.001) {
    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < n; i++) {
      lpL += 0.35 * ((rng.next() * 2 - 1) - lpL);
      lpR += 0.35 * ((rng.next() * 2 - 1) - lpR);
      gauche[i] += lpL * souffleLargeBande;
      droite[i] += lpR * souffleLargeBande;
    }
  }

  // Enveloppe globale organique (sinus doux en attaque et extinction)
  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < attN) env = Math.sin((i / attN) * (Math.PI * 0.5));
    else if (i >= n - relN) env = Math.sin(((n - i) / relN) * (Math.PI * 0.5));
    gauche[i] *= env;
    droite[i] *= env;
  }

  supprimerDCetFondu(gauche, sampleRate, 4, 30);
  supprimerDCetFondu(droite, sampleRate, 4, 30);
  normaliserPic([gauche, droite], 0.82);
  return { canaux: [gauche, droite], sampleRate };
}

// --- 2. Chimère Inter-Espèces (Vocodeur à 20 bandes critiques de Bark) ---

// 20 centres de bandes critiques de Bark (85 Hz → 9800 Hz) et leurs largeurs psychoacoustiques (Hz)
const BANDES_BARK = [
  [85, 90],
  [165, 100],
  [255, 105],
  [355, 110],
  [465, 120],
  [585, 130],
  [720, 145],
  [870, 160],
  [1040, 180],
  [1240, 210],
  [1480, 240],
  [1760, 280],
  [2100, 330],
  [2500, 400],
  [3000, 480],
  [3600, 580],
  [4400, 720],
  [5400, 920],
  [6800, 1250],
  [8800, 1800],
];

function monoDepuisTampon(tampon, nCible) {
  const out = new Float32Array(nCible);
  const c0 = tampon.canaux[0];
  const c1 = tampon.canaux[1];
  const len = Math.min(nCible, c0.length);
  if (c1) {
    for (let i = 0; i < len; i++) out[i] = 0.5 * (c0[i] + c1[i]);
  } else {
    for (let i = 0; i < len; i++) out[i] = c0[i];
  }
  return out;
}

function normaliserRms(arr, cibleRms = 0.2) {
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i] * arr[i];
  const rms = Math.sqrt(s / Math.max(1, arr.length));
  if (rms > 1e-6) {
    const g = cibleRms / rms;
    for (let i = 0; i < arr.length; i++) arr[i] *= g;
  }
  return arr;
}

export function synthetiserChimere({
  corps = 'porte',
  ame = 'spectre',
  hz = 110,
  duree = 5.5,
  hybridation = { de: 0.2, a: 0.85 },
  etirement = PHI,
  partiels = 36,
  impairs = 0,
  pente = 0.9,
  voyelle = null,
  tension = 0.65,
  densite = 0.55,
  eau = 0.35,
  applaudit = 0.45,
  sature = 0.65,
  resonance = 1.15,
  sampleRate = 44100,
  graine = 1,
} = {}) {
  const dur = clamp(duree, 0.1, 180);
  const n = Math.ceil(dur * sampleRate);

  // A. Synthèse du Corps (modulateur d'enveloppe par bande de Bark — durée complète jusqu'à 180 s)
  let bufCorps;
  if (corps === 'soupir') {
    bufCorps = synthetiserSoupir({
      duree: dur,
      voyelle: voyelle || 'ou',
      dureeMax: 180,
      sampleRate,
      graine: hashChaine('chim-corps', graine),
    });
  } else if (corps === 'pluie') {
    bufCorps = synthetiserPluie({
      duree: dur,
      densite,
      eau,
      dureeMax: 180,
      sampleRate,
      graine: hashChaine('chim-corps', graine),
    });
  } else if (corps === 'foule') {
    bufCorps = synthetiserFoule({
      duree: dur,
      applaudit,
      dureeMax: 180,
      sampleRate,
      graine: hashChaine('chim-corps', graine),
    });
  } else {
    bufCorps = synthetiserPorte({
      duree: dur,
      tension,
      dureeMax: 180,
      sampleRate,
      graine: hashChaine('chim-corps', graine),
    });
  }

  // B. Synthèse de l'Âme (porteuse harmonique/spectrale riche — durée complète jusqu'à 180 s)
  let bufAme;
  const hzAme =
    typeof hz === 'object' && hz !== null && 'de' in hz
      ? {
          de: clamp(nombreOuDefaut(hz.de, 110), 32, 2400),
          a: clamp(nombreOuDefaut(hz.a, nombreOuDefaut(hz.de, 110)), 32, 2400),
        }
      : clamp(nombreOuDefaut(hz, 110), 32, 2400);
  if (ame === 'verre' || ame === 'cloche') {
    const resSafe =
      typeof resonance === 'object' && resonance !== null && 'de' in resonance
        ? {
            de: clamp(nombreOuDefaut(resonance.de, 1.15), 0.2, 3),
            a: clamp(nombreOuDefaut(resonance.a, nombreOuDefaut(resonance.de, 1.15)), 0.2, 3),
          }
        : clamp(nombreOuDefaut(resonance, 1.15), 0.2, 3);
    bufAme = synthetiserModal({
      materiau: ame,
      hz: hzAme,
      resonance: resSafe,
      duree: dur,
      soutien: true,
      sampleRate,
      graine: hashChaine('chim-ame', graine),
    });
  } else if (ame === 'corde') {
    bufAme = synthetiserCorde({
      hz: hzAme,
      duree: dur,
      force: 0.85,
      sourdine: 0.05,
      dureeMax: 180,
      soutien: true,
      sampleRate,
      graine: hashChaine('chim-ame', graine),
    });
    // Saturation douce (accepte une rampe sature a→b) pour enrichir les harmoniques hautes du vocodeur
    for (const ch of bufAme.canaux) {
      const len = Math.max(1, ch.length);
      for (let i = 0; i < ch.length; i++) {
        const sat = clamp(evalRampe(sature, i / len, 0.65), 0, 1);
        const kSat = 1 + sat * 14;
        ch[i] = Math.tanh(ch[i] * kSat) / Math.tanh(kSat);
      }
    }
  } else {
    bufAme = synthetiserSpectre({
      hz,
      duree: dur,
      partiels,
      etirement,
      impairs,
      pente,
      voyelle,
      souffleLargeBande: 0.035,
      sampleRate,
      graine: hashChaine('chim-ame', graine),
    });
  }

  const sigCorps = normaliserRms(monoDepuisTampon(bufCorps, n), 0.22);
  const ameL = new Float32Array(n);
  const ameR = new Float32Array(n);
  const a0 = bufAme.canaux[0];
  const a1 = bufAme.canaux[1] || a0;
  const lenA = Math.min(n, a0.length);
  for (let i = 0; i < lenA; i++) {
    ameL[i] = a0[i];
    ameR[i] = a1[i];
  }
  normaliserRms(ameL, 0.22);
  normaliserRms(ameR, 0.22);

  // C. Analyse-Synthèse croisée sur les 20 bandes critiques de Bark
  const croiseL = new Float32Array(n);
  const croiseR = new Float32Array(n);
  const cAtt = 1 - Math.exp(-1 / (0.003 * sampleRate));
  const cRel = 1 - Math.exp(-1 / (0.022 * sampleRate));

  for (let b = 0; b < BANDES_BARK.length; b++) {
    const [fc, bw] = BANDES_BARK[b];
    if (fc >= sampleRate * 0.44) continue;
    const fCorps = biquadPasseBande(sampleRate, fc, bw);
    const fAmeL = biquadPasseBande(sampleRate, fc, bw);
    const fAmeR = biquadPasseBande(sampleRate, fc, bw);
    let env = 0;
    // Légère ouverture stéréo par bande de Bark
    const panB = (b % 2 === 0 ? 1 : -1) * 0.14;
    const wL = 1 - panB;
    const wR = 1 + panB;

    for (let i = 0; i < n; i++) {
      const m = Math.abs(fCorps.tick(sigCorps[i]));
      env += (m > env ? cAtt : cRel) * (m - env);
      const gainB = env * 6.5;
      croiseL[i] += fAmeL.tick(ameL[i]) * gainB * wL;
      croiseR[i] += fAmeR.tick(ameR[i]) * gainB * wR;
    }
  }
  normaliserRms(croiseL, 0.22);
  normaliserRms(croiseR, 0.22);

  // D. Morphing continu Corps (0) → Chimère croisée (0.7) → Âme transfigurée (1.0)
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const frac = i / n;
    const h = clamp(evalRampe(hybridation, frac, 0.65), 0, 1);
    if (h <= 0.7) {
      const u = h / 0.7;
      gauche[i] = sigCorps[i] * (1 - u) + croiseL[i] * u;
      droite[i] = sigCorps[i] * (1 - u) + croiseR[i] * u;
    } else {
      const u = (h - 0.7) / 0.3;
      gauche[i] = croiseL[i] * (1 - u) + ameL[i] * u;
      droite[i] = croiseR[i] * (1 - u) + ameR[i] * u;
    }
  }

  supprimerDCetFondu(gauche, sampleRate, 8, 50);
  supprimerDCetFondu(droite, sampleRate, 8, 50);
  normaliserPic([gauche, droite], 0.82);
  return { canaux: [gauche, droite], sampleRate };
}
