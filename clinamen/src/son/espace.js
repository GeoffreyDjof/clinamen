// Générateur de réponses impulsionnelles (stéréo décorrélée) pour les espaces acoustiques :
// - 5 espaces classiques : cathédrale, chambre, abîme, stade, sec
// - 3 espaces non-euclidiens (Chantier α) : anti-cathédrale (entropie négative), alchimie (résonateurs φ + formants), möbius (binaural torsadé)
// Aucun fichier audio enregistré : tout est calculé par équations déterministes.

import { creerPRNG, hashChaine } from '../hasard.js';

const PHI = (1 + Math.sqrt(5)) / 2;

export const CONFIGS_ESPACE = {
  cathedrale: { rt60: 6.5, predelai: 0.04, coupureDebut: 11000, coupureFin: 1800, gain: 0.55, echos: [] },
  chambre: { rt60: 1.1, predelai: 0.012, coupureDebut: 12000, coupureFin: 2600, gain: 0.4, echos: [] },
  abime: { rt60: 15.0, predelai: 0.065, coupureDebut: 7000, coupureFin: 950, gain: 0.65, echos: [] },
  stade: {
    rt60: 3.5,
    predelai: 0.032,
    coupureDebut: 10000,
    coupureFin: 1900,
    gain: 0.5,
    echos: [
      { t: 0.12, g: 0.24 },
      { t: 0.24, g: 0.15 },
    ],
  },
  sec: { rt60: 0, predelai: 0, coupureDebut: 12000, coupureFin: 2000, gain: 0, echos: [] },
  // Espaces non-euclidiens (Chantier α)
  'anti-cathedrale': { rt60: 2.4, predelai: 0.02, coupureDebut: 1800, coupureFin: 9800, gain: 0.56, echos: [], nonEuclidien: 'anti' },
  alchimie: { rt60: 7.5, predelai: 0.03, coupureDebut: 10500, coupureFin: 2400, gain: 0.54, echos: [], nonEuclidien: 'alchimie' },
  mobius: { rt60: 4.8, predelai: 0.018, coupureDebut: 9600, coupureFin: 2200, gain: 0.52, echos: [], nonEuclidien: 'mobius' },
};

function biquadResonateur(sr, fc, bw) {
  const filtre = {
    b0: 0,
    b2: 0,
    a1: 0,
    a2: 0,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
    majCoeffs(sr2, fc2, bw2) {
      const f = Math.max(40, Math.min(sr2 * 0.45, fc2));
      const Q = Math.max(1.2, f / Math.max(12, bw2));
      const w0 = (2 * Math.PI * f) / sr2;
      const alpha = Math.sin(w0) / (2 * Q);
      const cosw = Math.cos(w0);
      const a0 = 1 + alpha;
      this.b0 = alpha / a0;
      this.b2 = -alpha / a0;
      this.a1 = (-2 * cosw) / a0;
      this.a2 = (1 - alpha) / a0;
    },
    tick(x) {
      const y = this.b0 * x + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1;
      this.x1 = x;
      this.y2 = this.y1;
      this.y1 = y;
      return y;
    },
  };
  filtre.majCoeffs(sr, fc, bw);
  return filtre;
}

function normaliserRI(gauche, droite, sampleRate, cible = 0.45) {
  const n = gauche.length;
  for (const out of [gauche, droite]) {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += out[i];
    mean /= n;
    const fIn = Math.min(Math.floor(0.008 * sampleRate), Math.floor(n / 8));
    const fOut = Math.min(Math.floor(0.04 * sampleRate), Math.floor(n / 6));
    for (let i = 0; i < n; i++) {
      let v = out[i] - mean;
      if (i < fIn) v *= i / fIn;
      if (i >= n - fOut) v *= (n - i) / fOut;
      out[i] = Number.isFinite(v) ? v : 0;
    }
  }
  let e = 0;
  for (let i = 0; i < n; i++) e += gauche[i] * gauche[i] + droite[i] * droite[i];
  const norm = Math.sqrt(e / (2 * sampleRate));
  const echelle = norm > 1e-6 ? cible / norm : 1;
  for (let i = 0; i < n; i++) {
    gauche[i] *= echelle;
    droite[i] *= echelle;
  }
}

function genererRIAntiCathedrale(cfg, sampleRate) {
  const duree = cfg.rt60;
  const n = Math.ceil(duree * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const canaux = [gauche, droite];
  const picIdx = Math.max(1, n - Math.floor(0.035 * sampleRate));

  for (let c = 0; c < 2; c++) {
    const out = canaux[c];
    const rng = creerPRNG(hashChaine('ri-anti', c));
    let lp = 0;

    // Enveloppe exponentiellement croissante (entropie négative) culminant à T - 35 ms puis coupure nette
    for (let i = 0; i < n; i++) {
      const frac = i / picIdx;
      const env = i <= picIdx ? Math.exp(4.8 * (frac - 1)) : Math.max(0, 1 - (i - picIdx) / Math.max(1, n - picIdx));
      const fc = cfg.coupureDebut * Math.pow(cfg.coupureFin / cfg.coupureDebut, Math.min(1, frac));
      const alpha = Math.min(0.98, (2 * Math.PI * fc) / (2 * Math.PI * fc + sampleRate));
      const b = rng.next() * 2 - 1;
      lp += alpha * (b - lp);
      out[i] = lp * env * 0.45;
    }

    // Réflexions tardives inversées convergeant vers la falaise finale
    for (let r = 0; r < 10; r++) {
      const idx = Math.max(0, Math.min(n - 1, picIdx - Math.floor((0.008 + (r / 10) * 0.14) * sampleRate)));
      out[idx] += (0.35 / (1 + r * 0.35)) * (rng.next() < 0.5 ? 1 : -1);
    }
  }

  normaliserRI(gauche, droite, sampleRate, 0.44);
  return { canaux, sampleRate, gain: cfg.gain, duree };
}

function genererRIAlchimie(cfg, sampleRate) {
  const duree = cfg.rt60;
  const n = Math.ceil(duree * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const canaux = [gauche, droite];
  const preN = Math.floor(cfg.predelai * sampleRate);
  const invRT = 6.907755 / cfg.rt60;

  // 12 résonateurs en puissances de PHI (220 * PHI^(m/2) Hz, DC-08) + 3 formants vocaux tardifs (ou, a, i)
  const freqsPhi = [];
  for (let m = 0; m < 12; m++) {
    const f = 220 * Math.pow(PHI, m * 0.5);
    if (f < sampleRate * 0.44) freqsPhi.push(f);
  }
  const formantsTardifs = [360, 820, 2150];

  for (let c = 0; c < 2; c++) {
    const out = canaux[c];
    const rng = creerPRNG(hashChaine('ri-alchimie', c));
    const filtresPhi = freqsPhi.map((f, idx) =>
      biquadResonateur(sampleRate, f * (c === 1 ? 1.003 + idx * 0.0004 : 1), Math.max(14, f * 0.018))
    );
    const filtresForm = formantsTardifs.map((f) => biquadResonateur(sampleRate, f * (c === 1 ? 1.02 : 0.98), 85));

    let lp = 0;
    for (let i = preN; i < n; i++) {
      const t = (i - preN) / sampleRate;
      const frac = Math.min(1, t / cfg.rt60);
      const b = rng.next() * 2 - 1;
      const fc = cfg.coupureDebut * Math.pow(cfg.coupureFin / cfg.coupureDebut, frac);
      const alpha = Math.min(0.98, (2 * Math.PI * fc) / (2 * Math.PI * fc + sampleRate));
      lp += alpha * (b - lp);

      // Émergence alchimique : le début est neutre, puis les résonateurs φ et formants fleurissent après 0.5 s
      const eclosion = Math.min(1, Math.max(0, (t - 0.18) / 1.4));
      let sommePhi = 0;
      for (let m = 0; m < filtresPhi.length; m++) {
        sommePhi += filtresPhi[m].tick(b) * (1 / (1 + m * 0.28));
      }
      let sommeForm = 0;
      for (let m = 0; m < filtresForm.length; m++) {
        sommeForm += filtresForm[m].tick(b) * (m === 0 ? 1.0 : m === 1 ? 0.65 : 0.35);
      }

      const env = Math.min(1, t / 0.02) * Math.exp(-invRT * t);
      out[i] = (lp * (0.36 - 0.14 * eclosion) + sommePhi * 0.24 * eclosion + sommeForm * 0.28 * eclosion) * env;
    }
  }

  normaliserRI(gauche, droite, sampleRate, 0.45);
  return { canaux, sampleRate, gain: cfg.gain, duree };
}

function genererRIMobius(cfg, sampleRate) {
  const duree = cfg.rt60;
  const n = Math.ceil(duree * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const preN = Math.floor(cfg.predelai * sampleRate);
  const invRT = 6.907755 / cfg.rt60;
  const rng = creerPRNG(hashChaine('ri-mobius', 42));

  // Source mono riche filtrée, puis projetée sur un ruban de Möbius binaural (ITD + pinna + phase twist cos(θ/2))
  const mono = new Float32Array(n);
  let lp = 0;
  for (let i = preN; i < n; i++) {
    const t = (i - preN) / sampleRate;
    const frac = Math.min(1, t / cfg.rt60);
    const b = rng.next() * 2 - 1;
    const fc = cfg.coupureDebut * Math.pow(cfg.coupureFin / cfg.coupureDebut, frac);
    const alpha = Math.min(0.98, (2 * Math.PI * fc) / (2 * Math.PI * fc + sampleRate));
    lp += alpha * (b - lp);
    const env = Math.min(1, t / 0.015) * Math.exp(-invRT * t);
    mono[i] = lp * env;
  }

  // Encoche de pavillon d'oreille (pinna notch mobile entre 4.2 et 8.8 kHz) à état préservé
  const pinnaL = biquadResonateur(sampleRate, 6200, 900);
  const pinnaR = biquadResonateur(sampleRate, 6800, 900);
  const maxItdSamples = Math.round(0.00062 * sampleRate);

  // Paire de Hilbert large bande (8 cellules passe-tout du 2e ordre — déphasage 90° ± 0,7° de 20 Hz à 20 kHz, Olli Niemitalo)
  // Garantit l'orthogonalité large bande (y compris dans le grave) pour une torsion de Möbius à énergie constante (cos²+sin²=1).
  const COEFFS_I = [0.4794008656, 0.8762184935, 0.9765975895, 0.9974992559].map((c) => c * c);
  const COEFFS_Q = [0.1617584983, 0.7330289323, 0.9453497003, 0.9905991567].map((c) => c * c);
  const creerBrancheHilbert = (coeffs) =>
    coeffs.map((a2) => ({
      a2,
      x1: 0,
      x2: 0,
      y1: 0,
      y2: 0,
      tick(x) {
        const y = this.a2 * (x + this.y2) - this.x2;
        this.x2 = this.x1;
        this.x1 = x;
        this.y2 = this.y1;
        this.y1 = y;
        return y;
      },
    }));
  const hilbI = creerBrancheHilbert(COEFFS_I);
  const hilbQ = creerBrancheHilbert(COEFFS_Q);
  let retardI = 0;

  for (let i = preN; i < n; i++) {
    const frac = (i - preN) / Math.max(1, n - preN);
    // Deux tours complets (4π) pour refermer le ruban de Möbius (+1 → -1 à 2π → +1 à 4π)
    const theta = frac * 4 * Math.PI;
    const itd = Math.round(Math.sin(theta) * maxItdSamples);
    const idxL = Math.max(0, Math.min(n - 1, i - Math.max(0, itd)));
    const idxR = Math.max(0, Math.min(n - 1, i - Math.max(0, -itd)));

    // Ombre de tête (ILD) et rotation de phase large bande de Möbius à norme unitaire
    const ildL = 0.72 + 0.28 * Math.cos(theta - Math.PI * 0.5);
    const ildR = 0.72 + 0.28 * Math.cos(theta + Math.PI * 0.5);
    const cosT = Math.cos(theta * 0.5);
    const sinT = Math.sin(theta * 0.5);

    if ((i & 255) === 0) {
      const fPinL = 6200 + 2200 * Math.sin(theta);
      const fPinR = 6200 - 2200 * Math.sin(theta);
      pinnaL.majCoeffs(sampleRate, fPinL, 850);
      pinnaR.majCoeffs(sampleRate, fPinR, 850);
    }

    const sL = mono[idxL];
    const sR = mono[idxR];
    const baseR = sR - 0.42 * pinnaR.tick(sR);

    let sigI = baseR;
    for (let s = 0; s < hilbI.length; s++) sigI = hilbI[s].tick(sigI);
    const inPhaseR = retardI;
    retardI = sigI;

    let quadR = baseR;
    for (let s = 0; s < hilbQ.length; s++) quadR = hilbQ[s].tick(quadR);

    gauche[i] = (sL - 0.42 * pinnaL.tick(sL)) * ildL;
    droite[i] = (inPhaseR * cosT + quadR * sinT) * ildR;
  }

  normaliserRI(gauche, droite, sampleRate, 0.45);
  return { canaux: [gauche, droite], sampleRate, gain: cfg.gain, duree };
}

export function genererRI(nomEspace = 'cathedrale', sampleRate = 44100) {
  const cfg = CONFIGS_ESPACE[nomEspace] || CONFIGS_ESPACE.cathedrale;
  if (!cfg.rt60 || cfg.rt60 <= 0) {
    return null;
  }

  if (cfg.nonEuclidien === 'anti') return genererRIAntiCathedrale(cfg, sampleRate);
  if (cfg.nonEuclidien === 'alchimie') return genererRIAlchimie(cfg, sampleRate);
  if (cfg.nonEuclidien === 'mobius') return genererRIMobius(cfg, sampleRate);

  // Durée utile jusqu'à -60 dB (plafonnée pour éviter les buffers démesurés hors-ligne)
  const duree = Math.min(cfg.rt60, 14) + cfg.predelai + 0.1;
  const n = Math.ceil(duree * sampleRate);
  const gauche = new Float32Array(n);
  const droite = new Float32Array(n);
  const canaux = [gauche, droite];
  const preN = Math.floor(cfg.predelai * sampleRate);

  for (let c = 0; c < 2; c++) {
    const out = canaux[c];
    const rng = creerPRNG(hashChaine('ri', nomEspace, c));

    // 8 réflexions précoces dans les 80 premières ms (après pré-délai)
    for (let r = 0; r < 8; r++) {
      const tRef = cfg.predelai + 0.008 + (r / 8) * 0.072 + rng.entre(-0.003, 0.003);
      const idx = Math.floor(tRef * sampleRate);
      if (idx >= 0 && idx < n) {
        const amp = (0.42 / (1 + r * 0.45)) * (rng.next() < 0.5 ? 1 : -1);
        out[idx] += amp;
      }
    }

    // Échos discrets du stade (120 ms, 240 ms) légèrement décalés G/D
    for (const echo of cfg.echos) {
      const tE = echo.t + (c === 1 ? 0.007 : 0);
      const idx = Math.floor(tE * sampleRate);
      if (idx >= 0 && idx < n) {
        out[idx] += echo.g * (c === 0 ? 1 : -0.92);
      }
    }

    // Queue diffuse : bruit × exp(-6.9 t / RT60), passe-bas un pôle dont la coupure descend
    let lp = 0;
    const invRT = 6.907755 / cfg.rt60;
    for (let i = preN; i < n; i++) {
      const t = (i - preN) / sampleRate;
      const frac = Math.min(1, t / cfg.rt60);
      const fc = cfg.coupureDebut * Math.pow(cfg.coupureFin / cfg.coupureDebut, frac);
      const alpha = Math.min(0.99, (2 * Math.PI * fc) / (2 * Math.PI * fc + sampleRate));
      const bruit = rng.next() * 2 - 1;
      lp += alpha * (bruit - lp);
      const env = Math.min(1, t / 0.015) * Math.exp(-invRT * t);
      out[i] += lp * env * 0.28;
    }

    // Fondu de sortie propre sur les 80 dernières ms + suppression DC
    const finFade = Math.min(Math.floor(0.08 * sampleRate), n);
    let mean = 0;
    for (let i = 0; i < n; i++) mean += out[i];
    mean /= n;
    for (let i = 0; i < n; i++) {
      out[i] -= mean;
      if (i >= n - finFade) {
        out[i] *= (n - i) / finFade;
      }
    }
  }

  // Normalisation RMS douce pour que cathédrale et chambre aient un niveau de retour cohérent
  let e = 0;
  for (let i = 0; i < n; i++) e += gauche[i] * gauche[i] + droite[i] * droite[i];
  const norm = Math.sqrt(e / (2 * sampleRate));
  const echelle = norm > 1e-6 ? 0.45 / norm : 1;
  for (let i = 0; i < n; i++) {
    gauche[i] *= echelle;
    droite[i] *= echelle;
  }

  return { canaux, sampleRate, gain: cfg.gain, duree };
}
