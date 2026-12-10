// Organe Corde : Karplus-Strong pré-calculé + chaîne d'ampli/baffle (sature, larsen, élargissement stéréo).

import { synthetiserCorde, transformerTampon, versAudioBuffer } from '../fonderie.js';
import { appliquerParam, appliquerVitesse, clamp, connecterSortie, instantNote, valDebut } from '../commun.js';

const CACHE_COURBES = new Map();

function obtenirCourbeSature(sature) {
  const cle = Math.round(clamp(sature, 0, 1) * 40);
  if (CACHE_COURBES.has(cle)) return CACHE_COURBES.get(cle);
  const k = 1 + 40 * (cle / 40);
  const norm = Math.tanh(k);
  const n = 2048;
  const courbe = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    courbe[i] = Math.tanh(k * x) / norm;
  }
  CACHE_COURBES.set(cle, courbe);
  return courbe;
}

export function cleCorde(note, duree, force, sourdine, params) {
  const midiCent = Math.round(note.midi * 100);
  const durD = Math.round(Math.min(12, Math.max(1, duree)) * 4);
  const sr = Math.round(clamp(sourdine, 0, 1) * 20);
  const fr = Math.round(clamp(force, 0, 1) * 10);
  const renv = params?.renverse ? 'R' : '';
  const sil = params?.sillon ? `S${params.sillon.duree}x${params.sillon.repetitions}` : '';
  return `corde|${midiCent}|${durD}|${fr}|${sr}|${renv}|${sil}`;
}

export function preparerCordeNote(note, duree, force, sourdine, params, sampleRate, cache) {
  const cle = cleCorde(note, duree, force, sourdine, params);
  if (cache.has(cle)) return cache.get(cle);
  let tampon = synthetiserCorde({
    hz: note.hz,
    duree: Math.min(12, Math.max(1.2, duree + 0.6)),
    force,
    sourdine,
    sampleRate,
    graine: Math.round(note.midi * 100) + (params?.graine ?? 1),
  });
  if (params?.renverse || params?.sillon) {
    tampon = transformerTampon(tampon, params);
  }
  cache.set(cle, tampon);
  return tampon;
}

export function preparerCorde(evt, sampleRate, cache) {
  const p = evt.params || {};
  const force = clamp(valDebut(p.force, 0.7), 0.1, 1);
  const sourdine = clamp(valDebut(p.sourdine, 0), 0, 1);
  const dur = evt.dur || 3;
  const notes = evt.notes?.length ? evt.notes : [{ midi: 52, hz: 164.8138 }];
  for (const n of notes) {
    preparerCordeNote(n, dur, force, sourdine, p, sampleRate, cache);
  }
}

export function jouerCorde(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const notes = evt.notes?.length ? evt.notes : [{ midi: 52, hz: 164.8138 }];
  const force = clamp(valDebut(p.force, 0.7), 0.05, 1.4);
  const sature = clamp(valDebut(p.sature, 0), 0, 1);
  const sourdine = clamp(valDebut(p.sourdine, 0), 0, 1);
  const larsen = clamp(valDebut(p.larsen, 0), 0, 1);
  const dur = Math.max(0.3, evt.dur || 3.2);
  let noeuds = 0;

  const somme = ctx.createGain();
  const gainNote = (sature > 0.05 ? 0.95 : 0.58) / Math.sqrt(notes.length);
  somme.gain.setValueAtTime(gainNote, quand);

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const tampon = preparerCordeNote(note, dur, Math.min(1, force), sourdine, p, ctx.sampleRate, moteur.cache);
    const audioBuf = versAudioBuffer(ctx, tampon);
    const src = ctx.createBufferSource();
    src.buffer = audioBuf;

    // Léger arpégé de médiator (12 ms entre cordes d'un accord)
    const tNote = instantNote(quand, evt, note, i * 0.012);
    if (i === 0 && moteur.programmerPreEcho && (evt.preecho || p.preecho)) {
      const durPre = evt.preecho ?? valDebut(p.preecho, 0);
      if (durPre >= 0.2) {
        noeuds += moteur.programmerPreEcho(audioBuf, evt, tNote, durPre, force * 0.45);
      }
    }
    appliquerVitesse(src, p, tNote, dur);
    src.connect(somme);
    src.start(tNote);
    src.stop(tNote + Math.min(audioBuf.duration, dur + 0.8));
    noeuds += 1;
  }

  // Larsen : sinus à l'harmonique 2 qui enfle doucement
  if (larsen > 0.02) {
    const noteHaute = notes[notes.length - 1];
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(noteHaute.hz * 2, quand);
    // Légère instabilité de fréquence
    osc.frequency.linearRampToValueAtTime(noteHaute.hz * 2 * 1.004, quand + dur);
    const gL = ctx.createGain();
    gL.gain.setValueAtTime(0.0001, quand);
    gL.gain.setValueAtTime(0.0001, quand + dur * 0.2);
    gL.gain.linearRampToValueAtTime(larsen * 0.42, quand + dur * 0.85);
    gL.gain.linearRampToValueAtTime(0.0001, quand + dur + 0.25);
    osc.connect(gL);
    gL.connect(somme);
    osc.start(quand);
    osc.stop(quand + dur + 0.3);
    noeuds += 2;
  }

  let courant = somme;

  if (sature > 0.02) {
    // Pré-gain avant écrêtage doux tanh(kx)/tanh(k)
    const drive = ctx.createGain();
    drive.gain.setValueAtTime(1 + sature * 3.5, quand);
    const shaper = ctx.createWaveShaper();
    shaper.curve = obtenirCourbeSature(sature);
    shaper.oversample = '4x';

    // Baffle guitare : HP 90 Hz → cloche +4 dB @ 1.4 kHz Q1 → deux LP 5 kHz en cascade
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(90, quand);

    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.setValueAtTime(1400, quand);
    mid.Q.setValueAtTime(1.0, quand);
    mid.gain.setValueAtTime(4.0, quand);

    const lp1 = ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.setValueAtTime(5000, quand);
    lp1.Q.setValueAtTime(0.8, quand);

    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.setValueAtTime(5000, quand);
    lp2.Q.setValueAtTime(0.7, quand);

    // Élargissement stéréo : retards 12 ms / 17 ms G/D
    const dL = ctx.createDelay(0.05);
    dL.delayTime.setValueAtTime(0.012, quand);
    const dR = ctx.createDelay(0.05);
    dR.delayTime.setValueAtTime(0.017, quand);
    const merger = ctx.createChannelMerger(2);

    courant.connect(drive);
    drive.connect(shaper);
    shaper.connect(hp);
    hp.connect(mid);
    mid.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(dL);
    lp2.connect(dR);
    dL.connect(merger, 0, 0);
    dR.connect(merger, 0, 1);

    courant = merger;
    noeuds += 9;
  }

  // Enveloppe finale propre : préserve les rampes force a→b puis relâche doucement
  const sortie = ctx.createGain();
  const echelle = sature > 0.02 ? 0.1 : 0.52;
  appliquerParam(sortie.gain, p.force, quand, dur, 0.7, 0.0005, 1.5, echelle);
  if (!(p.force && typeof p.force === 'object' && 'a' in p.force)) {
    sortie.gain.setValueAtTime(Math.max(0.0005, force * echelle), quand + Math.max(0.05, dur - 0.05));
  }
  sortie.gain.linearRampToValueAtTime(0.0001, quand + dur + 0.25);

  courant.connect(sortie);
  connecterSortie(ctx, sortie, moteur, p, quand, dur + 0.3, { reverbeDefaut: sature > 0.3 ? 0.35 : 0.42 });

  return noeuds + 3;
}
