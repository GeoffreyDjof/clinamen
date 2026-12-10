// Organe Pluie : nuage de grains de Poisson (pings harmoniques + tics d'eau).

import { synthetiserPluie, transformerTampon, versAudioBuffer } from '../fonderie.js';
import { appliquerParam, appliquerVitesse, connecterSortie, valDebut } from '../commun.js';

export function clePluie(evt) {
  const p = evt.params || {};
  const hMidi = p.hauteur?.midi ?? 62;
  const dens = typeof p.densite === 'object' ? `${p.densite.de}-${p.densite.a}` : (p.densite ?? 0.25);
  const eau = typeof p.eau === 'object' ? `${p.eau.de}-${p.eau.a}` : (p.eau ?? 0.2);
  const mode = p.mode ? `${p.mode.tonique}:${p.mode.nom}` : '2:dorien';
  const renv = p.renverse ? 'R' : '';
  const sil = p.sillon ? `S${p.sillon.duree}x${p.sillon.repetitions}` : '';
  return `pluie|${p.graine ?? 1}|${Math.round(evt.dur * 10)}|${dens}|${hMidi}|${p.etendue ?? 2}|${eau}|${mode}|${Math.round((p.clinamen ?? 0.15) * 100)}|${renv}|${sil}`;
}

export function preparerPluie(evt, sampleRate, cache) {
  const cle = clePluie(evt);
  if (cache.has(cle)) return cache.get(cle);
  const p = evt.params || {};
  let tampon = synthetiserPluie({
    duree: evt.dur || 8,
    densite: p.densite ?? 0.25,
    hauteurMidi: p.hauteur?.midi ?? 62,
    etendue: p.etendue ?? 2,
    eau: p.eau ?? 0.2,
    mode: p.mode,
    clinamen: p.clinamen ?? 0.15,
    sampleRate,
    graine: p.graine ?? 1,
  });
  if (p.renverse || p.sillon) {
    tampon = transformerTampon(tampon, p);
  }
  cache.set(cle, tampon);
  return tampon;
}

export function jouerPluie(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const tampon = preparerPluie(evt, ctx.sampleRate, moteur.cache);
  const audioBuf = versAudioBuffer(ctx, tampon);

  const src = ctx.createBufferSource();
  src.buffer = audioBuf;
  appliquerVitesse(src, p, quand, evt.dur);

  // Étagère aiguë légère pour la transparence cristalline
  const shelf = ctx.createBiquadFilter();
  shelf.type = 'highshelf';
  shelf.frequency.setValueAtTime(4200, quand);
  shelf.gain.setValueAtTime(2.5, quand);

  const gain = ctx.createGain();
  const dur = Math.max(0.1, evt.dur || audioBuf.duration);
  const echellePluie = 2.05;
  const f0 = Math.max(0.001, valDebut(p.force, 0.35) * echellePluie);
  gain.gain.setValueAtTime(0.0001, quand);
  gain.gain.linearRampToValueAtTime(f0, quand + Math.min(0.06, dur * 0.15));
  if (p.force && typeof p.force === 'object' && 'a' in p.force) {
    gain.gain.linearRampToValueAtTime(Math.max(0.0001, p.force.a * echellePluie), quand + dur);
  } else {
    gain.gain.setValueAtTime(f0, quand + Math.max(0.06, dur - 0.08));
  }
  gain.gain.linearRampToValueAtTime(0.0001, quand + dur + 0.06);

  src.connect(shelf);
  shelf.connect(gain);
  connecterSortie(ctx, gain, moteur, p, quand, dur, { reverbeDefaut: 0.45 });

  src.start(quand);
  src.stop(quand + dur + 0.15);
  return 4;
}
