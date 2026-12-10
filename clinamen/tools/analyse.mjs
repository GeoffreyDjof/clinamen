// Analyse acoustique et micro-spectrale en JS pur (FFT radix-2 Cooley-Tukey, sans numpy).
// Calcule par fenêtres de 10 s : RMS dB, pic dB, centroïde Hz, platitude spectrale, attaques,
// silence, écrêtage, NaN, rugosité sensorielle de Plomp-Levelt/Sethares (bandes de Bark),
// indice d'étirement spectral estimé (alpha) et largeur stéréo.

// Ce que rend « ffmpeg … -af ebur128=peak=true » (un résultat de spawnSync) : LUFS intégrés, LRA, crête vraie — lus
// dans le résumé seulement. Un FFmpeg en échec, absent, ou dont le journal a débordé le tampon (une ligne par trame :
// le résumé n'arrive pas) ne donne pas de mesure : sans cela, la première trame passait pour le résultat (−70 LUFS,
// LRA 0), et les portes rougissaient à tort.
export function lireEbur128(r) {
  const texte = `${r.stderr ?? ''}\n${r.stdout ?? ''}`;
  if (r.error || r.status !== 0 || !/Summary:/i.test(texte)) return { aboutie: false, lufs: null, lra: null, crete: null };
  const resume = texte.split(/Summary:/i).pop();
  const lire = (re) => {
    const m = re.exec(resume);
    return m ? parseFloat(m[1]) : null;
  };
  return { aboutie: true, lufs: lire(/I:\s*([+-]?\d+(?:\.\d+)?)\s*LUFS/i), lra: lire(/LRA:\s*([+-]?\d+(?:\.\d+)?)\s*LU/i), crete: lire(/Peak:\s*([+-]?\d+(?:\.\d+)?)\s*dBFS/i) };
}

// Le journal d'ebur128 compte ~1,75 Kio par seconde de son : un tampon de 256 Mio couvre des heures.
export const TAMPON_EBUR128 = 1 << 28;

export function fftRadix2(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
      tmp = im[i]; im[i] = im[j]; im[j] = tmp;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * curRe - im[i + j + half] * curIm;
        const vIm = re[i + j + half] * curIm + im[i + j + half] * curRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nRe;
      }
    }
  }
}

// Extraction des pics spectraux locaux dominants (avec interpolation parabolique de fréquence)
function extrairePics(mags, binHz, maxPics = 20) {
  const pics = [];
  let maxMag = 0;
  for (let k = 2; k < mags.length - 2; k++) {
    if (mags[k] > maxMag) maxMag = mags[k];
  }
  const seuil = Math.max(1e-4, maxMag * 0.04);
  for (let k = 2; k < mags.length - 2; k++) {
    const m = mags[k];
    if (m > seuil && m > mags[k - 1] && m >= mags[k + 1] && m > mags[k - 2] && m >= mags[k + 2]) {
      const a = mags[k - 1];
      const b = mags[k];
      const c = mags[k + 1];
      const den = a - 2 * b + c;
      const delta = Math.abs(den) > 1e-12 ? 0.5 * (a - c) / den : 0;
      const freq = (k + Math.max(-0.5, Math.min(0.5, delta))) * binHz;
      if (freq >= 30 && freq <= 14000) {
        pics.push({ f: freq, a: b });
      }
    }
  }
  pics.sort((x, y) => y.a - x.a);
  return pics.slice(0, maxPics);
}

// Rugosité sensorielle de Plomp-Levelt / Sethares (normalisée par l'énergie totale des pics)
function calculerRugosite(pics) {
  if (pics.length < 2) return 0;
  let energie = 0;
  for (const p of pics) energie += p.a * p.a;
  if (energie < 1e-12) return 0;

  let diss = 0;
  for (let i = 0; i < pics.length; i++) {
    for (let j = i + 1; j < pics.length; j++) {
      const fMin = Math.min(pics[i].f, pics[j].f);
      const df = Math.abs(pics[j].f - pics[i].f);
      const s = 0.24 / (0.021 * fMin + 19);
      const x = s * df;
      const d = Math.exp(-3.5 * x) - Math.exp(-5.75 * x);
      if (d > 0) diss += pics[i].a * pics[j].a * d;
    }
  }
  return Math.max(0, Math.min(1, (diss / energie) * 1.4));
}

// Estimation robuste de l'exposant d'étirement spectral alpha (f_k ≈ f_1 * k^alpha)
// Ajuste conjointement (alpha, indices entiers k_i >= 2) pour supporter les harmoniques manquantes (ex. impairs 1)
// et renvoie null si aucun modèle spectral cohérent ne rend compte des pics.
function estimerEtirementAlpha(pics) {
  if (pics.length < 3) return null;
  const parFreq = [...pics].sort((x, y) => x.f - y.f);
  const f1 = parFreq[0].f;
  if (f1 < 35) return null;

  // Fusionner les pics très proches (battements stéréo d'un même partiel) sans supprimer les partiels comprimés
  const tolHz = Math.max(18, f1 * 0.22);
  const distincts = [parFreq[0]];
  for (let i = 1; i < parFreq.length; i++) {
    const prev = distincts[distincts.length - 1];
    if (parFreq[i].f - prev.f <= tolHz) {
      if (parFreq[i].a > prev.a) distincts[distincts.length - 1] = parFreq[i];
    } else {
      distincts.push(parFreq[i]);
    }
  }
  if (distincts.length < 3) return null;

  const ratios = [];
  const lim = Math.min(9, distincts.length);
  for (let i = 1; i < lim; i++) {
    const r = distincts[i].f / f1;
    if (r > 1.25) ratios.push(r);
  }
  if (ratios.length < 2) return null;

  const evaluer = (alpha) => {
    let prevK = 1;
    let sumSq = 0;
    for (let i = 0; i < ratios.length; i++) {
      const kEst = Math.max(2, Math.round(Math.pow(ratios[i], 1 / alpha)));
      if (kEst <= prevK || kEst > 48) return null;
      const err = Math.log(ratios[i]) - alpha * Math.log(kEst);
      sumSq += err * err;
      prevK = kEst;
    }
    const rmsErr = Math.sqrt(sumSq / ratios.length);
    const penSparsite = 0.0008 * Math.max(0, prevK - (ratios.length + 1));
    return { alpha, rmsErr, score: rmsErr + penSparsite };
  };

  let best = null;
  for (let a = 0.5; a <= 2.4001; a += 0.01) {
    const ev = evaluer(a);
    if (ev && (!best || ev.score < best.score)) best = ev;
  }
  if (!best) return null;

  const aMin = Math.max(0.5, best.alpha - 0.02);
  const aMax = Math.min(2.4, best.alpha + 0.02);
  for (let a = aMin; a <= aMax + 1e-6; a += 0.002) {
    const ev = evaluer(a);
    if (ev && ev.score < best.score) best = ev;
  }

  if (best.rmsErr > 0.032) return null;
  return best.alpha;
}

export function analyserPCM(interleavedInt16, sampleRate = 44100, { fenetreSec = 10 } = {}) {
  const nbFrames = Math.floor(interleavedInt16.length / 2);
  const duree = nbFrames / sampleRate;
  const mono = new Float32Array(nbFrames);
  let picGlobal = 0;
  let sumSqGlobal = 0;
  let ecretesTotal = 0;
  let nansTotal = 0;

  for (let i = 0; i < nbFrames; i++) {
    const l = interleavedInt16[i * 2] / 32768;
    const r = interleavedInt16[i * 2 + 1] / 32768;
    if (!Number.isFinite(l) || !Number.isFinite(r)) nansTotal++;
    const aL = Math.abs(l);
    const aR = Math.abs(r);
    if (aL >= 0.999) ecretesTotal++;
    if (aR >= 0.999) ecretesTotal++;
    if (aL > picGlobal) picGlobal = aL;
    if (aR > picGlobal) picGlobal = aR;
    const m = 0.5 * (l + r);
    mono[i] = m;
    sumSqGlobal += 0.5 * (l * l + r * r);
  }

  const N = 2048;
  const hop = 1024;
  const half = N >> 1;
  const hanning = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    hanning[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
  }
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const precMag = new Float64Array(half);
  const binHz = sampleRate / N;

  // FFT haute résolution N = 4096 pour la prothèse micro-spectrale (rugosité Bark + étirement α)
  const N4 = 4096;
  const half4 = N4 >> 1;
  const hann4 = new Float64Array(N4);
  for (let i = 0; i < N4; i++) {
    hann4[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N4 - 1)));
  }
  const re4 = new Float64Array(N4);
  const im4 = new Float64Array(N4);
  const mags4 = new Float64Array(half4);
  const binHz4 = sampleRate / N4;

  const fenetres = [];
  const stepFrames = Math.max(1, Math.floor(fenetreSec * sampleRate));

  let sumRugGlobal = 0;
  let nbRugGlobal = 0;
  const alphasGlobal = [];
  let sumStereoGlobal = 0;
  let nbStereoGlobal = 0;

  for (let debut = 0; debut < nbFrames; debut += stepFrames) {
    const fin = Math.min(nbFrames, debut + stepFrames);
    const len = fin - debut;
    if (len < 128) break;

    let sumSq = 0;
    let sumL2 = 0;
    let sumR2 = 0;
    let sumLR = 0;
    let ecretes = 0;
    let pic = 0;
    for (let i = debut; i < fin; i++) {
      const l = interleavedInt16[i * 2] / 32768;
      const r = interleavedInt16[i * 2 + 1] / 32768;
      if (Math.abs(l) >= 0.999) ecretes++;
      if (Math.abs(r) >= 0.999) ecretes++;
      pic = Math.max(pic, Math.abs(l), Math.abs(r));
      sumSq += 0.5 * (l * l + r * r);
      sumL2 += l * l;
      sumR2 += r * r;
      sumLR += l * r;
    }
    const rms = Math.sqrt(sumSq / len);
    const rmsDb = rms > 1e-8 ? 20 * Math.log10(rms) : -120;
    const silence = rmsDb < -58;
    const denomLR = Math.sqrt(sumL2 * sumR2);
    const largeurStereo = !silence && denomLR > 1e-9 ? Math.max(0, Math.min(2, 1 - sumLR / denomLR)) : 0;

    let sumCentroide = 0;
    let sumPlatitude = 0;
    let nbTrames = 0;
    const fluxListe = [];
    precMag.fill(0);

    for (let pos = debut; pos + N <= fin; pos += hop) {
      for (let i = 0; i < N; i++) {
        re[i] = mono[pos + i] * hanning[i];
        im[i] = 0;
      }
      fftRadix2(re, im);

      let sumMag = 0;
      let sumFreqMag = 0;
      let sumLog = 0;
      let sumPow = 0;
      let flux = 0;
      let binsActifs = 0;

      for (let k = 1; k < half; k++) {
        const mag = Math.hypot(re[k], im[k]) / N;
        const p = mag * mag + 1e-18;
        sumMag += mag;
        sumFreqMag += k * binHz * mag;
        sumLog += Math.log(p);
        sumPow += p;
        binsActifs++;
        const d = mag - precMag[k];
        if (d > 0) flux += d;
        precMag[k] = mag;
      }

      if (sumMag > 1e-6) {
        sumCentroide += sumFreqMag / sumMag;
        const gMean = Math.exp(sumLog / binsActifs);
        const aMean = sumPow / binsActifs;
        sumPlatitude += aMean > 1e-18 ? gMean / aMean : 0;
        nbTrames++;
      }
      fluxListe.push(flux);
    }

    // Analyse micro-spectrale N = 4096 (toutes les 4096 échantillons)
    let sumRug = 0;
    let nbRug = 0;
    const alphasFen = [];
    if (!silence) {
      for (let pos = debut; pos + N4 <= fin; pos += N4) {
        for (let i = 0; i < N4; i++) {
          re4[i] = mono[pos + i] * hann4[i];
          im4[i] = 0;
        }
        fftRadix2(re4, im4);
        for (let k = 0; k < half4; k++) {
          mags4[k] = Math.hypot(re4[k], im4[k]) / N4;
        }
        const pics = extrairePics(mags4, binHz4, 20);
        if (pics.length >= 1) {
          sumRug += calculerRugosite(pics);
          nbRug++;
        }
        if (pics.length >= 3) {
          const a = estimerEtirementAlpha(pics);
          if (a !== null) alphasFen.push(a);
        }
      }
    }

    const rugosite = nbRug > 0 ? +(sumRug / nbRug).toFixed(3) : 0;
    let inharmonicite = null;
    if (alphasFen.length > 0) {
      alphasFen.sort((x, y) => x - y);
      inharmonicite = +alphasFen[Math.floor(alphasFen.length / 2)].toFixed(2);
      alphasGlobal.push(inharmonicite);
    }
    if (!silence) {
      sumRugGlobal += rugosite;
      nbRugGlobal++;
      sumStereoGlobal += largeurStereo;
      nbStereoGlobal++;
    }

    // Détection d'attaques
    let attaques = 0;
    const moyFlux = fluxListe.length > 0 ? fluxListe.reduce((a, b) => a + b, 0) / fluxListe.length : 0;
    const seuil = Math.max(0.015, moyFlux * 2.2);
    let dernierPic = -10;
    for (let i = 1; i < fluxListe.length - 1; i++) {
      if (
        fluxListe[i] > seuil &&
        fluxListe[i] > fluxListe[i - 1] &&
        fluxListe[i] >= fluxListe[i + 1] &&
        i - dernierPic >= 3
      ) {
        attaques++;
        dernierPic = i;
      }
    }

    fenetres.push({
      de: +(debut / sampleRate).toFixed(2),
      a: +(fin / sampleRate).toFixed(2),
      rmsDb: +rmsDb.toFixed(1),
      picDb: +(pic > 1e-8 ? 20 * Math.log10(pic) : -120).toFixed(1),
      centroideHz: nbTrames > 0 ? Math.round(sumCentroide / nbTrames) : 0,
      platitude: nbTrames > 0 ? +(sumPlatitude / nbTrames).toFixed(4) : 0,
      attaques,
      rugosite,
      inharmonicite,
      largeurStereo: +largeurStereo.toFixed(2),
      silence,
      ecretes,
    });
  }

  const rmsGlobal = Math.sqrt(sumSqGlobal / Math.max(1, nbFrames));
  let inharmoniciteMoyenne = null;
  if (alphasGlobal.length > 0) {
    alphasGlobal.sort((x, y) => x - y);
    inharmoniciteMoyenne = alphasGlobal[Math.floor(alphasGlobal.length / 2)];
  }
  return {
    duree: +duree.toFixed(2),
    sampleRate,
    rmsGlobalDb: +(rmsGlobal > 1e-8 ? 20 * Math.log10(rmsGlobal) : -120).toFixed(1),
    picGlobalDb: +(picGlobal > 1e-8 ? 20 * Math.log10(picGlobal) : -120).toFixed(1),
    rugositeMoyenne: nbRugGlobal > 0 ? +(sumRugGlobal / nbRugGlobal).toFixed(3) : 0,
    inharmoniciteMoyenne,
    largeurStereoMoyenne: nbStereoGlobal > 0 ? +(sumStereoGlobal / nbStereoGlobal).toFixed(2) : 0,
    ecretesTotal,
    nansTotal,
    fenetres,
  };
}
