// Organes concrets : porte (grincement), soupir (voix soufflée), foule (clameur & applaudissements).
// Supportent les transformations concrètes : renverse, vitesse, sillon fermé, filtre.

import {
  synthetiserPorte,
  synthetiserSoupir,
  synthetiserFoule,
  transformerTampon,
  versAudioBuffer,
} from '../fonderie.js';
import { appliquerParam, appliquerVitesse, clamp, connecterSortie, valDebut, valFin } from '../commun.js';

function cleConcret(evt, sampleRate) {
  const p = evt.params || {};
  const renv = p.renverse ? 'R' : '';
  const sil = p.sillon ? `S${p.sillon.duree}x${p.sillon.repetitions}` : '';
  const spec =
    evt.organe === 'porte'
      ? JSON.stringify(p.tension ?? 0.5)
      : evt.organe === 'soupir'
      ? JSON.stringify(p.voyelle || 'a')
      : JSON.stringify(p.applaudit ?? 0.5);
  return `concret|${evt.organe}|${sampleRate}|${p.graine ?? 1}|${Math.round((evt.dur || 2.5) * 100)}|${spec}|${renv}|${sil}`;
}

export function preparerConcret(evt, sampleRate, cache) {
  const cle = cleConcret(evt, sampleRate);
  if (cache.has(cle)) return cache.get(cle);
  const p = evt.params || {};
  let tampon;
  if (evt.organe === 'porte') {
    tampon = synthetiserPorte({
      duree: evt.dur || 2.5,
      tension: p.tension ?? 0.5,
      sampleRate,
      graine: p.graine ?? 1,
    });
  } else if (evt.organe === 'soupir') {
    tampon = synthetiserSoupir({
      duree: evt.dur || 2.5,
      voyelle: p.voyelle || 'a',
      sampleRate,
      graine: p.graine ?? 1,
    });
  } else {
    tampon = synthetiserFoule({
      duree: evt.dur || 8,
      applaudit: p.applaudit ?? 0.5,
      sampleRate,
      graine: p.graine ?? 1,
    });
  }
  if (p.renverse || p.sillon) {
    tampon = transformerTampon(tampon, p);
  }
  cache.set(cle, tampon);
  return tampon;
}

export function jouerConcret(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const tampon = preparerConcret(evt, ctx.sampleRate, moteur.cache);
  const audioBuf = versAudioBuffer(ctx, tampon);

  const src = ctx.createBufferSource();
  src.buffer = audioBuf;
  const vit = clamp(valDebut(p.vitesse, 1), 0.1, 4);
  const vitMin = clamp(Math.min(valDebut(p.vitesse, 1), valFin(p.vitesse, 1)), 0.1, 4);
  const durEff = audioBuf.duration / vit;
  const durMax = audioBuf.duration / vitMin;
  appliquerVitesse(src, p, quand, durEff);

  const echelle = evt.organe === 'foule' ? 0.55 : evt.organe === 'soupir' ? 0.58 : 0.52;
  let preNoeuds = 0;
  if (moteur.programmerPreEcho && (evt.preecho || p.preecho)) {
    const durPre = evt.preecho ?? valDebut(p.preecho, 0);
    if (durPre >= 0.2) {
      preNoeuds = moteur.programmerPreEcho(audioBuf, evt, quand, durPre, valDebut(p.force, 0.65) * echelle);
    }
  }
  const gain = ctx.createGain();
  appliquerParam(gain.gain, p.force, quand, durEff, 0.65, 0.0001, 1.5, echelle);

  const revDef = evt.organe === 'foule' ? 0.55 : evt.organe === 'soupir' ? 0.48 : 0.32;
  src.connect(gain);
  connecterSortie(ctx, gain, moteur, p, quand, durEff, { reverbeDefaut: revDef });

  src.start(quand);
  src.stop(quand + durMax + 0.12);
  return 3 + preNoeuds;
}
