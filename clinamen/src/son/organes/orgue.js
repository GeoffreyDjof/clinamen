// Organe Orgue : PeriodicWave (flûte, principal, pleinjeu, céleste, roue Hammond),
// attaque 60 ms + chuintement 40 ms à 2f, vent instable ±1 cent, trémolo / cabine rotative.

import { appliquerParam, clamp, connecterSortie, instantNote, obtenirTamponBruit, valDebut } from '../commun.js';

const HARMONIQUES_JEUX = {
  flute: [0, 1, 0.15, 0.05, 0.02],
  principal: [0, 1, 0.5, 0.35, 0.25, 0.15, 0.1, 0.08, 0.05],
  pleinjeu: [0, 1, 0.85, 0.72, 0.68, 0.28, 0.55, 0.18, 0.48, 0.14, 0.12, 0.2],
  celeste: [0, 1, 0.42, 0.22, 0.14, 0.07, 0.04],
  roue: [0, 1, 0.92, 0.86, 0.16, 0.1, 0.08, 0.04, 0.06],
};

const CACHE_ONDES = new WeakMap();

function obtenirOnde(ctx, jeu) {
  let map = CACHE_ONDES.get(ctx);
  if (!map) {
    map = new Map();
    CACHE_ONDES.set(ctx, map);
  }
  if (map.has(jeu)) return map.get(jeu);
  const amps = HARMONIQUES_JEUX[jeu] || HARMONIQUES_JEUX.principal;
  const real = new Float32Array(amps.length);
  const imag = new Float32Array(amps);
  const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  map.set(jeu, wave);
  return wave;
}

export function jouerOrgue(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const jeu = p.jeu || 'principal';
  const notes = evt.notes?.length ? evt.notes : [{ midi: 50, hz: 146.8324 }];
  const dur = Math.max(0.25, evt.dur || 4);
  const forceVal = p.force ?? 0.5;
  const forceNum = clamp(valDebut(forceVal, 0.5), 0.02, 1.4);
  const tremolo = clamp(valDebut(p.tremolo, jeu === 'roue' ? 0.55 : 0), 0, 1);

  // Le remède du raccord, réservé au monde (src/monde/loi.js pose ce drapeau, et lui seul). Un oscillateur dont la
  // fréquence n'est que planifiée (setValueAtTime) sort ses tout premiers échantillons à sa fréquence par défaut,
  // 440 Hz — combien, cela tient à la place de l'attaque dans le quantum de rendu (mesuré dans Chrome) : sa phase
  // de départ en dépend. Posée d'avance, la fréquence est la bonne dès le premier échantillon, et qui entre au
  // milieu d'une page entend le même orgue que qui la joue depuis son bord. Sans le drapeau, pas une instruction
  // ne change : les œuvres et les Livres gardent leur orgue.
  const prereglee = evt.phasePrereglee === true;

  const wave = obtenirOnde(ctx, jeu);
  const bruitBuf = obtenirTamponBruit(ctx);
  let noeuds = 0;

  // Bus d'orgue avec enveloppe globale, trémolo éventuel et filtrage anti-stridence
  const somme = ctx.createGain();
  somme.gain.setValueAtTime(1 / Math.sqrt(notes.length), quand);

  const filtreDoux = ctx.createBiquadFilter();
  filtreDoux.type = 'lowpass';
  filtreDoux.frequency.setValueAtTime(jeu === 'pleinjeu' ? 7500 : jeu === 'roue' ? 4200 : 5200, quand);
  somme.connect(filtreDoux);

  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(1, quand);
  filtreDoux.connect(modGain);

  if (tremolo > 0.01) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    if (prereglee) lfo.frequency.value = jeu === 'roue' ? 6.5 : 5.4;
    lfo.frequency.setValueAtTime(jeu === 'roue' ? 6.5 : 5.4, quand);
    const lfoG = ctx.createGain();
    lfoG.gain.setValueAtTime(tremolo * 0.24, quand);
    lfo.connect(lfoG);
    lfoG.connect(modGain.gain);
    lfo.start(quand);
    lfo.stop(quand + dur + 0.3);
    noeuds += 2;
  }

  // Enveloppe globale d'intensité (supporte les rampes de force)
  const sortie = ctx.createGain();
  const echelle = jeu === 'pleinjeu' ? 0.25 : jeu === 'roue' ? 0.31 : 0.3;
  appliquerParam(sortie.gain, forceVal, quand, dur, 0.5, 0.0005, 1.5, echelle);

  modGain.connect(sortie);
  connecterSortie(ctx, sortie, moteur, p, quand, dur + 0.3, {
    reverbeDefaut: jeu === 'roue' ? 0.38 : 0.62,
  });

  // LFO de vent instable (±1.2 cent) partagé pour l'accord
  const ventOsc = ctx.createOscillator();
  ventOsc.type = 'sine';
  if (prereglee) ventOsc.frequency.value = 0.38;
  ventOsc.frequency.setValueAtTime(0.38, quand);
  const ventGain = ctx.createGain();
  ventGain.gain.setValueAtTime(jeu === 'roue' ? 6.0 * tremolo : 1.2, quand);
  ventOsc.connect(ventGain);
  ventOsc.start(quand);
  ventOsc.stop(quand + dur + 0.3);
  noeuds += 2;

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const tNote = instantNote(quand, evt, note);
    const tFin = tNote + dur + 0.16;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, tNote);
    env.gain.linearRampToValueAtTime(1.0, tNote + 0.06);
    env.gain.setValueAtTime(1.0, tNote + Math.max(0.07, dur - 0.02));
    env.gain.linearRampToValueAtTime(0.0001, tFin);
    env.connect(somme);

    const osc1 = ctx.createOscillator();
    osc1.setPeriodicWave(wave);
    if (prereglee) osc1.frequency.value = note.hz;
    osc1.frequency.setValueAtTime(note.hz, tNote);
    ventGain.connect(osc1.detune);
    osc1.connect(env);
    osc1.start(tNote);
    osc1.stop(tFin + 0.02);
    noeuds += 2;

    // Céleste : second rang désaccordé de +6 cents
    if (jeu === 'celeste') {
      const osc2 = ctx.createOscillator();
      osc2.setPeriodicWave(wave);
      if (prereglee) osc2.frequency.value = note.hz;
      osc2.frequency.setValueAtTime(note.hz, tNote);
      osc2.detune.setValueAtTime(6.0, tNote);
      ventGain.connect(osc2.detune);
      osc2.connect(env);
      osc2.start(tNote);
      osc2.stop(tFin + 0.02);
      noeuds += 1;
    }

    // Roue (tonewheel) : percussion à la 2e harmonique
    if (jeu === 'roue') {
      const perc = ctx.createOscillator();
      perc.type = 'sine';
      if (prereglee) perc.frequency.value = note.hz * 2;
      perc.frequency.setValueAtTime(note.hz * 2, tNote);
      const gp = ctx.createGain();
      gp.gain.setValueAtTime(0.35, tNote);
      gp.gain.exponentialRampToValueAtTime(0.0005, tNote + 0.19);
      perc.connect(gp);
      gp.connect(somme);
      perc.start(tNote);
      perc.stop(tNote + 0.21);
      noeuds += 2;
    }

    // Chuintement (chiff) de bouche de tuyau : 40 ms de bruit passe-bande à 2f
    if (jeu !== 'roue' && note.hz * 2 < ctx.sampleRate * 0.42) {
      const chiff = ctx.createBufferSource();
      chiff.buffer = bruitBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.max(120, note.hz * 2), tNote);
      bp.Q.setValueAtTime(6.0, tNote);
      const gc = ctx.createGain();
      gc.gain.setValueAtTime(0.0001, tNote);
      gc.gain.linearRampToValueAtTime(0.11 * Math.min(1, forceNum), tNote + 0.012);
      gc.gain.exponentialRampToValueAtTime(0.0001, tNote + 0.045);
      chiff.connect(bp);
      bp.connect(gc);
      gc.connect(somme);
      chiff.start(tNote);
      chiff.stop(tNote + 0.055);
      noeuds += 3;
    }
  }

  return noeuds + 4;
}
