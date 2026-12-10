// Perception audio : extrait { rms, centroide, bandes[8], flux }
// en temps réel (via AnalyserNode) ou hors-ligne (sur un AudioBuffer / Float32Array).

function fftRadix2(re, im) {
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

const BORNES_BANDES = [20, 80, 180, 400, 900, 2000, 4500, 9000, 18000];

// Version temps réel connectée au master du MoteurSon
export function creerPercepteurTempsReel(ctx, noeudSource) {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.72;
  noeudSource.connect(analyser);

  const bins = analyser.frequencyBinCount;
  const tempsBuf = new Float32Array(analyser.fftSize);
  const freqBuf = new Float32Array(bins);
  const precMag = new Float32Array(bins);
  const bandes = new Float32Array(8);
  const binHz = ctx.sampleRate / analyser.fftSize;

  return {
    analyser,
    lire() {
      analyser.getFloatTimeDomainData(tempsBuf);
      analyser.getFloatFrequencyData(freqBuf);

      let sumSq = 0;
      for (let i = 0; i < tempsBuf.length; i++) sumSq += tempsBuf[i] * tempsBuf[i];
      const rms = Math.sqrt(sumSq / tempsBuf.length);

      let sumMag = 0;
      let sumFreqMag = 0;
      let flux = 0;
      bandes.fill(0);
      const compte = new Uint16Array(8);

      for (let k = 1; k < bins; k++) {
        const db = freqBuf[k];
        const mag = Number.isFinite(db) ? Math.pow(10, Math.max(-100, db) / 20) : 0;
        const f = k * binHz;
        sumMag += mag;
        sumFreqMag += f * mag;
        const diff = mag - precMag[k];
        if (diff > 0) flux += diff;
        precMag[k] = mag;

        for (let b = 0; b < 8; b++) {
          if (f >= BORNES_BANDES[b] && f < BORNES_BANDES[b + 1]) {
            bandes[b] += mag;
            compte[b]++;
            break;
          }
        }
      }

      for (let b = 0; b < 8; b++) {
        bandes[b] = compte[b] > 0 ? Math.min(1, (bandes[b] / compte[b]) * 18) : 0;
      }

      const centroide = sumMag > 1e-6 ? sumFreqMag / sumMag : 0;
      return {
        rms: Math.min(1, rms * 2.2),
        centroide,
        bandes: Array.from(bandes),
        flux: Math.min(1, flux * 1.4),
      };
    },
  };
}

// Version hors-ligne sur un AudioBuffer : évalue la perception à un instant t donné
export function creerPercepteurTampon(audioBuffer) {
  const sr = audioBuffer.sampleRate;
  const chL = audioBuffer.getChannelData(0);
  const chR = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : chL;
  const N = 1024;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const fenetre = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    fenetre[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
  }
  const precMag = new Float64Array(N >> 1);
  const binHz = sr / N;

  return {
    evaluer(t) {
      const i0 = Math.max(0, Math.min(chL.length - N, Math.floor(t * sr) - (N >> 1)));
      let sumSq = 0;
      for (let i = 0; i < N; i++) {
        const x = 0.5 * ((chL[i0 + i] || 0) + (chR[i0 + i] || 0));
        sumSq += x * x;
        re[i] = x * fenetre[i];
        im[i] = 0;
      }
      const rms = Math.sqrt(sumSq / N);
      fftRadix2(re, im);

      const half = N >> 1;
      let sumMag = 0;
      let sumFreqMag = 0;
      let flux = 0;
      const bandes = new Float64Array(8);
      const compte = new Uint16Array(8);
      const norm = 2 / N;

      for (let k = 1; k < half; k++) {
        const mag = Math.hypot(re[k], im[k]) * norm;
        const f = k * binHz;
        sumMag += mag;
        sumFreqMag += f * mag;
        const diff = mag - precMag[k];
        if (diff > 0) flux += diff;
        precMag[k] = mag;

        for (let b = 0; b < 8; b++) {
          if (f >= BORNES_BANDES[b] && f < BORNES_BANDES[b + 1]) {
            bandes[b] += mag;
            compte[b]++;
            break;
          }
        }
      }

      for (let b = 0; b < 8; b++) {
        bandes[b] = compte[b] > 0 ? Math.min(1, (bandes[b] / compte[b]) * 18) : 0;
      }

      return {
        rms: Math.min(1, rms * 2.2),
        centroide: sumMag > 1e-6 ? sumFreqMag / sumMag : 0,
        bandes: Array.from(bandes),
        flux: Math.min(1, flux * 1.4),
      };
    },
  };
}
