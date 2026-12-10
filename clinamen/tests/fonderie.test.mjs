import test from 'node:test';
import assert from 'node:assert/strict';
import {
  synthetiserCorde,
  synthetiserModal,
  synthetiserPluie,
  synthetiserPorte,
  synthetiserSoupir,
  synthetiserFoule,
  transformerTampon,
} from '../src/son/fonderie.js';
import { genererRI } from '../src/son/espace.js';

function estimerFrequenceAutocorrelation(signal, sr, fCible) {
  // Analyser après la transitoire initiale (150 ms..450 ms)
  const debut = Math.floor(0.15 * sr);
  const len = Math.floor(0.12 * sr);
  const pMin = Math.max(10, Math.floor(sr / (fCible * 1.3)));
  const pMax = Math.min(len - 10, Math.ceil(sr / (fCible * 0.7)));

  let meilleurLag = pMin;
  let meilleureCorr = -Infinity;
  const corrs = new Float64Array(pMax + 2);

  for (let lag = pMin; lag <= pMax; lag++) {
    let s = 0;
    for (let i = 0; i < len - lag; i++) {
      s += signal[debut + i] * signal[debut + i + lag];
    }
    corrs[lag] = s;
    if (s > meilleureCorr) {
      meilleureCorr = s;
      meilleurLag = lag;
    }
  }

  // Interpolation parabolique autour du pic pour précision sub-échantillon
  const y0 = corrs[meilleurLag - 1] ?? meilleureCorr;
  const y1 = corrs[meilleurLag];
  const y2 = corrs[meilleurLag + 1] ?? meilleureCorr;
  const denom = 2 * (y0 - 2 * y1 + y2);
  const delta = Math.abs(denom) > 1e-12 ? (y0 - y2) / denom : 0;
  return sr / (meilleurLag + delta);
}

function verifierSansNaNEtFini(canaux, etiquette) {
  for (const ch of canaux) {
    assert.ok(ch.length > 0, `${etiquette} vide`);
    let energie = 0;
    for (let i = 0; i < ch.length; i++) {
      assert.ok(Number.isFinite(ch[i]), `${etiquette} contient NaN/Inf à ${i}`);
      energie += ch[i] * ch[i];
    }
    assert.ok(energie > 1e-6, `${etiquette} est silencieux`);
  }
}

test('fonderie : Karplus-Strong juste à ±5 cents sur plusieurs hauteurs', () => {
  const sr = 44100;
  const frequences = [110, 220, 293.6648, 440, 659.255];
  for (const fCible of frequences) {
    const { canaux } = synthetiserCorde({ hz: fCible, duree: 1.0, force: 0.7, sampleRate: sr, graine: 42 });
    verifierSansNaNEtFini(canaux, `corde ${fCible} Hz`);
    const fEst = estimerFrequenceAutocorrelation(canaux[0], sr, fCible);
    const ecartCents = 1200 * Math.log2(fEst / fCible);
    assert.ok(
      Math.abs(ecartCents) <= 5,
      `corde ${fCible} Hz : mesuré ${fEst.toFixed(2)} Hz (${ecartCents.toFixed(2)} cents, limite ±5c)`
    );
  }
});

test('fonderie : tous les générateurs produisent un signal fini sans NaN', () => {
  const sr = 22050;
  verifierSansNaNEtFini(synthetiserModal({ materiau: 'cloche', hz: 293.66, sampleRate: sr }).canaux, 'cloche');
  verifierSansNaNEtFini(synthetiserModal({ materiau: 'verre', hz: 587.33, sampleRate: sr }).canaux, 'verre');
  verifierSansNaNEtFini(synthetiserPluie({ duree: 2, densite: 0.3, sampleRate: sr }).canaux, 'pluie');
  verifierSansNaNEtFini(synthetiserPorte({ duree: 1.5, tension: 0.6, sampleRate: sr }).canaux, 'porte');
  verifierSansNaNEtFini(synthetiserSoupir({ duree: 1.5, voyelle: 'a', sampleRate: sr }).canaux, 'soupir');
  verifierSansNaNEtFini(synthetiserFoule({ duree: 2, applaudit: 0.6, sampleRate: sr }).canaux, 'foule');

  const base = synthetiserPorte({ duree: 1.2, tension: 0.5, sampleRate: sr });
  const trans = transformerTampon(base, { renverse: true, sillon: { duree: 0.3, repetitions: 4 } });
  verifierSansNaNEtFini(trans.canaux, 'porte transformée');
  assert.equal(trans.canaux[0].length, Math.floor(0.3 * sr) * 4);
});

test('espace : la réponse impulsionnelle décroît nettement et sans NaN', () => {
  const sr = 22050;
  const ri = genererRI('cathedrale', sr);
  assert.ok(ri);
  verifierSansNaNEtFini(ri.canaux, 'RI cathédrale');

  const rmsTranche = (ch, t0, t1) => {
    const i0 = Math.floor(t0 * sr);
    const i1 = Math.min(ch.length, Math.floor(t1 * sr));
    let s = 0;
    for (let i = i0; i < i1; i++) s += ch[i] * ch[i];
    return Math.sqrt(s / Math.max(1, i1 - i0));
  };

  const debut = rmsTranche(ri.canaux[0], 0.05, 0.55);
  const milieu = rmsTranche(ri.canaux[0], 2.0, 2.5);
  const fin = rmsTranche(ri.canaux[0], 5.5, 6.0);
  assert.ok(debut > milieu && milieu > fin, `décroissance attendue : ${debut} > ${milieu} > ${fin}`);
  assert.equal(genererRI('sec', sr), null);
});
