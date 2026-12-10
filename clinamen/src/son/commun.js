// Utilitaires communs aux organes Web Audio : rampes, filtres, panoramique, envois réverbe, bruit partagé.

import { creerPRNG } from '../hasard.js';

export function valDebut(v, def = 0) {
  if (v === undefined || v === null) return def;
  return typeof v === 'object' && 'de' in v ? v.de : v;
}

export function valFin(v, def = 0) {
  if (v === undefined || v === null) return def;
  return typeof v === 'object' && 'a' in v ? v.a : v;
}

export function clamp(x, min, max) {
  return Math.max(min, Math.min(max, x));
}

export function instantNote(quand, evt, noteObj, extraSec = 0) {
  if (!noteObj) return Math.max(0, quand + extraSec);
  const tEvt = evt.t ?? 0;
  const tNominal = evt.tNominal ?? Math.max(0, tEvt - (evt.ecart?.dt ?? 0));
  const tNotePartition = Math.max(0, tNominal + (noteObj.dt ?? 0));
  return Math.max(0, quand + (tNotePartition - tEvt) + extraSec);
}

export function appliquerParam(audioParam, valeur, t0, dur, def = 0, min = -Infinity, max = Infinity, echelle = 1) {
  const d = clamp(valDebut(valeur, def) * echelle, min, max);
  audioParam.setValueAtTime(d, t0);
  if (valeur && typeof valeur === 'object' && 'a' in valeur && dur > 0.002) {
    const f = clamp(valeur.a * echelle, min, max);
    audioParam.linearRampToValueAtTime(f, t0 + dur);
  }
}

export function appliquerVitesse(sourceNode, params, t0, dur) {
  if (!params || params.vitesse === undefined) return;
  appliquerParam(sourceNode.playbackRate, params.vitesse, t0, dur, 1, 0.1, 4);
}

export function creerFiltreOptionnel(ctx, params, t0, dur) {
  if (!params || !params.filtre) return null;
  const f = ctx.createBiquadFilter();
  const typeMap = { grave: 'lowpass', aigu: 'highpass', bande: 'bandpass' };
  f.type = typeMap[params.filtre.type] || 'lowpass';
  f.Q.setValueAtTime(params.filtre.type === 'bande' ? 2.6 : 1.1, t0);
  const nyq = ctx.sampleRate * 0.45;
  appliquerParam(f.frequency, params.filtre.freq, t0, dur, 1200, 35, nyq);
  return f;
}

export function connecterSortie(ctx, noeud, moteur, params, t0, dur, { reverbeDefaut = 0.35, panDefaut = 0 } = {}) {
  let courant = noeud;
  const filtre = creerFiltreOptionnel(ctx, params, t0, dur);
  if (filtre) {
    courant.connect(filtre);
    courant = filtre;
  }

  const pan = ctx.createStereoPanner();
  appliquerParam(pan.pan, params?.pan, t0, dur, panDefaut, -1, 1);
  courant.connect(pan);

  pan.connect(moteur.busSec);

  const busRev = moteur._busReverbeCourantEvt ?? moteur.busReverbe;
  if (busRev) {
    const revVal = params?.reverbe !== undefined ? params.reverbe : reverbeDefaut;
    const revDebut = valDebut(revVal, reverbeDefaut);
    const revFin = valFin(revVal, reverbeDefaut);
    if (revDebut > 0.001 || revFin > 0.001) {
      const envoi = ctx.createGain();
      appliquerParam(envoi.gain, revVal, t0, dur, reverbeDefaut, 0, 1.5);
      pan.connect(envoi);
      envoi.connect(busRev);
    }
  }

  return pan;
}

const CACHE_BRUIT = new WeakMap();

export function obtenirTamponBruit(ctx) {
  let buf = CACHE_BRUIT.get(ctx);
  if (buf) return buf;
  const n = Math.floor(ctx.sampleRate * 2);
  buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  const rng = creerPRNG(0x51a7f3);
  for (let i = 0; i < n; i++) ch[i] = rng.next() * 2 - 1;
  CACHE_BRUIT.set(ctx, buf);
  return buf;
}
