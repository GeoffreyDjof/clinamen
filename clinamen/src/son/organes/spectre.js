// Organes Spectre et Chimère (Chantier α) :
// - `spectre` : génome continu de partiels f_k = f_0 * k^alpha, voyelle formantique, spirale de Shepard-Risset
// - `chimere` : hybridation inter-espèces par vocodeur à 20 bandes critiques de Bark (corps × âme)
// Supportent les transformations concrètes (renverse, sillon, vitesse, filtre) et le pré-écho causal.

import { PHI, synthetiserSpectre, synthetiserChimere } from '../spectral.js';
import { transformerTampon, versAudioBuffer } from '../fonderie.js';
import { appliquerParam, appliquerVitesse, clamp, connecterSortie, instantNote, valDebut, valFin } from '../commun.js';

function serialiserVal(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object' && 'de' in v) return `${v.de}>${v.a}`;
  return String(v);
}

function resoudreFondamentales(evt) {
  const p = evt.params || {};
  if (p.fondamentale !== undefined) {
    return [p.fondamentale];
  }
  if (evt.notes && evt.notes.length > 0) {
    return evt.notes.map((n) => n.hz);
  }
  return [110];
}

function cleSpectral(evt, hzVal, sampleRate) {
  const p = evt.params || {};
  const renv = p.renverse ? 'R' : '';
  const sil = p.sillon ? `S${p.sillon.duree}x${p.sillon.repetitions}` : '';
  const dur = Math.max(0.1, evt.dur || (evt.organe === 'chimere' ? 5.5 : 6));
  return [
    evt.organe,
    sampleRate,
    serialiserVal(hzVal),
    Math.round(dur * 100),
    p.graine ?? 1,
    serialiserVal(p.partiels),
    serialiserVal(p.etirement),
    serialiserVal(p.impairs),
    serialiserVal(p.pente),
    serialiserVal(p.voyelle),
    serialiserVal(p.spirale),
    p.corps || '',
    p.ame || '',
    serialiserVal(p.hybridation),
    serialiserVal(p.tension),
    serialiserVal(p.densite),
    serialiserVal(p.eau),
    serialiserVal(p.applaudit),
    serialiserVal(p.sature),
    serialiserVal(p.resonance),
    renv,
    sil,
    p.message ? `M${p.message.bits}:${p.message.delta}:${p.message.trame}` : '',
  ].join('|');
}

export function preparerTamponSpectral(evt, hzVal, sampleRate, cache) {
  const cle = cleSpectral(evt, hzVal, sampleRate);
  if (cache.has(cle)) return cache.get(cle);

  const p = evt.params || {};
  const dur = Math.max(0.1, evt.dur || (evt.organe === 'chimere' ? 5.5 : 6));
  let tampon;
  if (evt.organe === 'chimere') {
    tampon = synthetiserChimere({
      corps: p.corps || 'porte',
      ame: p.ame || 'spectre',
      hz: hzVal,
      duree: dur,
      hybridation: p.hybridation ?? { de: 0.2, a: 0.85 },
      etirement: p.etirement ?? PHI,
      partiels: p.partiels ?? 36,
      impairs: p.impairs ?? 0,
      pente: p.pente ?? 0.9,
      voyelle: p.voyelle ?? null,
      tension: p.tension ?? 0.65,
      densite: p.densite ?? 0.55,
      eau: p.eau ?? 0.35,
      applaudit: p.applaudit ?? 0.45,
      sature: p.sature ?? 0.65,
      resonance: p.resonance ?? 1.15,
      sampleRate,
      graine: p.graine ?? 1,
    });
  } else {
    tampon = synthetiserSpectre({
      hz: hzVal,
      duree: dur,
      partiels: p.partiels ?? 32,
      etirement: p.etirement ?? 1.0,
      impairs: p.impairs ?? 0,
      pente: p.pente ?? 1.05,
      voyelle: p.voyelle ?? null,
      spirale: p.spirale ?? 0,
      sampleRate,
      graine: p.graine ?? 1,
      message: p.message ?? null,
    });
  }

  if (p.renverse || p.sillon) {
    tampon = transformerTampon(tampon, p);
  }
  cache.set(cle, tampon);
  return tampon;
}

export function preparerSpectre(evt, sampleRate, cache) {
  const fList = resoudreFondamentales(evt);
  for (const hzVal of fList) {
    preparerTamponSpectral(evt, hzVal, sampleRate, cache);
  }
}

export function jouerSpectre(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const fList = resoudreFondamentales(evt);
  const echelleAccord = (evt.organe === 'chimere' ? 0.56 : 0.48) / Math.sqrt(fList.length);
  const revDef = evt.organe === 'chimere' ? 0.48 : 0.54;
  let noeuds = 0;

  for (let i = 0; i < fList.length; i++) {
    const hzVal = fList[i];
    const tampon = preparerTamponSpectral(evt, hzVal, ctx.sampleRate, moteur.cache);
    const audioBuf = versAudioBuffer(ctx, tampon);

    const vitDebut = clamp(valDebut(p.vitesse, 1), 0.1, 4);
    const vitMin = clamp(Math.min(valDebut(p.vitesse, 1), valFin(p.vitesse, 1)), 0.1, 4);
    const durEff = audioBuf.duration / vitDebut;
    const durMax = audioBuf.duration / vitMin;
    const noteObj = p.fondamentale === undefined ? evt.notes?.[i] : null;
    const tNote = instantNote(quand, evt, noteObj);

    // Pré-écho causal (anti-cathédrale ou paramètre `pré-écho`)
    if (moteur.programmerPreEcho && (evt.preecho || p.preecho)) {
      const durPre = evt.preecho ?? valDebut(p.preecho, 0);
      if (durPre >= 0.2) {
        noeuds += moteur.programmerPreEcho(audioBuf, evt, tNote, durPre, echelleAccord * valDebut(p.force, 0.62));
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    appliquerVitesse(src, p, tNote, durEff);

    const gain = ctx.createGain();
    appliquerParam(gain.gain, p.force, tNote, durEff, 0.62, 0.0001, 1.5, echelleAccord);

    const panDef = fList.length > 1 && p.pan === undefined ? ((i / (fList.length - 1)) * 2 - 1) * 0.45 : 0;
    src.connect(gain);
    connecterSortie(ctx, gain, moteur, p, tNote, durEff, { reverbeDefaut: revDef, panDefaut: panDef });

    src.start(tNote);
    src.stop(tNote + durMax + 0.15);
    noeuds += 3;
  }

  return noeuds;
}
