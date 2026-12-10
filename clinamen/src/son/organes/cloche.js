// Organes Cloche et Verre : synthèse modale pré-calculée et mise en cache par (matériau, midi au cent, résonance).

import { synthetiserModal, transformerTampon, versAudioBuffer } from '../fonderie.js';
import { appliquerVitesse, connecterSortie, instantNote, valDebut } from '../commun.js';

export function cleModal(materiau, midi, resonance, params, durRenv = null) {
  const midiCent = Math.round(midi * 100);
  const res = Math.round((resonance ?? 1) * 100);
  const renv = params?.renverse ? `R${Math.round((durRenv || 3.5) * 10)}` : '';
  const sil = params?.sillon ? `S${params.sillon.duree}x${params.sillon.repetitions}` : '';
  return `modal|${materiau}|${midiCent}|${res}|${renv}|${sil}`;
}

export function preparerModalNote(materiau, note, resonance, params, sampleRate, cache, durEvt = null) {
  const durRenv = params?.renverse ? Math.min(4.5, Math.max(1.2, durEvt || 3.5)) : null;
  const cle = cleModal(materiau, note.midi, resonance, params, durRenv);
  if (cache.has(cle)) return cache.get(cle);
  let tampon = synthetiserModal({
    materiau,
    hz: note.hz,
    resonance: resonance ?? 1,
    duree: durRenv,
    sampleRate,
    graine: Math.round(note.midi * 100),
  });
  if (params?.renverse || params?.sillon) {
    tampon = transformerTampon(tampon, params);
  }
  cache.set(cle, tampon);
  return tampon;
}

export function preparerCloche(evt, sampleRate, cache) {
  const p = evt.params || {};
  const res = valDebut(p.resonance, 1);
  const notes = evt.notes?.length ? evt.notes : [{ midi: 62, hz: 293.6648 }];
  for (const note of notes) {
    preparerModalNote(evt.organe, note, res, p, sampleRate, cache, evt.dur);
  }
}

export function jouerCloche(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const res = valDebut(p.resonance, 1);
  const notes = evt.notes?.length ? evt.notes : [{ midi: 62, hz: 293.6648 }];
  const force = valDebut(p.force, 0.65);
  const echelleAccord = (evt.organe === 'verre' ? 0.42 : 0.48) / Math.sqrt(notes.length);
  const revDef = evt.organe === 'verre' ? 0.62 : 0.55;
  let noeuds = 0;

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const tampon = preparerModalNote(evt.organe, note, res, p, ctx.sampleRate, moteur.cache, evt.dur);
    const audioBuf = versAudioBuffer(ctx, tampon);

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    const tNote = instantNote(quand, evt, note);
    const dur = evt.dur ? Math.min(audioBuf.duration, evt.dur + 2) : audioBuf.duration;
    appliquerVitesse(src, p, tNote, dur);

    if (moteur.programmerPreEcho && (evt.preecho || p.preecho)) {
      const durPre = evt.preecho ?? valDebut(p.preecho, 0);
      if (durPre >= 0.2) {
        noeuds += moteur.programmerPreEcho(audioBuf, evt, tNote, durPre, force * echelleAccord);
      }
    }

    const gain = ctx.createGain();
    const gAmp = Math.max(0.001, force * echelleAccord);
    gain.gain.setValueAtTime(gAmp, tNote);
    if (p.force && typeof p.force === 'object' && 'a' in p.force) {
      gain.gain.linearRampToValueAtTime(Math.max(0.0005, p.force.a * echelleAccord), tNote + dur);
    }

    // Légère ouverture stéréo des notes d'un accord si pan non fixé
    const panDef =
      notes.length > 1 && p.pan === undefined ? ((i / (notes.length - 1)) * 2 - 1) * 0.42 : 0;

    src.connect(gain);
    connecterSortie(ctx, gain, moteur, p, tNote, dur, { reverbeDefaut: revDef, panDefaut: panDef });

    src.start(tNote);
    src.stop(tNote + audioBuf.duration / Math.max(0.25, valDebut(p.vitesse, 1)) + 0.1);
    noeuds += 3;
  }

  return noeuds;
}
