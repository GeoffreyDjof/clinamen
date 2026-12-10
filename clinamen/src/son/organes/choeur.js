// Organe Chœur : synthèse formantique native Web Audio, une chaîne par voix et par événement.
// Formants automatisés syllabe par syllabe (setTargetAtTime τ≈30 ms), vibrato retardé, souffle et consonnes.

import { FORMANTS_VOYELLES, VOYELLES_NASALES } from '../fonderie.js';
import { appliquerParam, clamp, connecterSortie, obtenirTamponBruit, valDebut, valFin } from '../commun.js';

function evalRampe(v, frac, def = 0) {
  if (v === undefined || v === null) return def;
  return typeof v === 'object' && 'de' in v ? v.de + (v.a - v.de) * clamp(frac, 0, 1) : v;
}

const ECHELLE_REGISTRE = {
  basse: 0.85,
  tenor: 0.94,
  alto: 1.0,
  soprano: 1.1,
};

const FRICATIVES = {
  s: { fc: 6000, q: 2.2, g: 0.14, dur: 0.055 },
  z: { fc: 5200, q: 2.0, g: 0.11, dur: 0.05 },
  ch: { fc: 2900, q: 1.6, g: 0.15, dur: 0.06 },
  j: { fc: 2500, q: 1.6, g: 0.11, dur: 0.05 },
  f: { fc: 2300, q: 0.7, g: 0.12, dur: 0.05 },
  v: { fc: 2000, q: 0.8, g: 0.09, dur: 0.045 },
};

const OCCLUSIVES = {
  p: { fc: 900, q: 1.4, g: 0.14 },
  b: { fc: 750, q: 1.4, g: 0.11 },
  t: { fc: 2900, q: 1.8, g: 0.16 },
  d: { fc: 2400, q: 1.8, g: 0.12 },
  k: { fc: 1750, q: 1.6, g: 0.15 },
  g: { fc: 1500, q: 1.6, g: 0.12 },
};

const SONANTES = new Set(['m', 'n', 'l', 'r']);

function programmerConsonne(ctx, bruitBuf, dest, cons, tCons, force) {
  if (tCons < 0) return 0;
  if (cons in FRICATIVES) {
    const spec = FRICATIVES[cons];
    const src = ctx.createBufferSource();
    src.buffer = bruitBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(spec.fc, tCons);
    bp.Q.setValueAtTime(spec.q, tCons);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tCons);
    g.gain.linearRampToValueAtTime(spec.g * force, tCons + spec.dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, tCons + spec.dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(tCons);
    src.stop(tCons + spec.dur + 0.01);
    return 3;
  }
  if (cons in OCCLUSIVES) {
    const spec = OCCLUSIVES[cons];
    const src = ctx.createBufferSource();
    src.buffer = bruitBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(spec.fc, tCons);
    bp.Q.setValueAtTime(spec.q, tCons);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tCons);
    g.gain.linearRampToValueAtTime(spec.g * force * 0.72, tCons + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0001, tCons + 0.02);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(tCons);
    src.stop(tCons + 0.025);
    return 3;
  }
  return 0;
}

export function jouerChoeur(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const nbVoix = Math.max(1, Math.min(8, Math.round(valDebut(p.voix, 4))));
  const registre = p.registre || 'alto';
  const echelleF = ECHELLE_REGISTRE[registre] || 1.0;
  const vibrato = clamp(valDebut(p.vibrato, 0.55), 0, 1.5);
  const souffle = clamp(valDebut(p.souffle, 0.14), 0, 1);
  const contInit = clamp(valDebut(p.continu, 0), 0, 1);
  const contMax = Math.max(contInit, clamp(valFin(p.continu, 0), 0, 1));
  const nbGlottes = Math.max(1, Math.min(2, Math.round(valDebut(p.glottes, 1))));
  const ecartGlotte = p.ecart !== undefined ? p.ecart : 702; // cents (quinte par défaut)
  const forceVal = p.force ?? 0.62;
  const forceNum = clamp(valDebut(forceVal, 0.62), 0.05, 1.4);

  const syllabes =
    evt.syllabes && evt.syllabes.length > 0
      ? evt.syllabes
      : [{ texte: 'a', consonnes: [], voyelle: 'a', coda: [] }];
  const notes = evt.notes && evt.notes.length > 0 ? evt.notes : [{ midi: 62, hz: 293.6648 }];

  const dur = Math.max(0.35, evt.dur || (p.syllabe ? p.syllabe * syllabes.length : Math.max(2.5, syllabes.length * 0.65)));
  const durSyl = p.syllabe || dur / syllabes.length;
  const bruitBuf = obtenirTamponBruit(ctx);
  let noeuds = 0;

  // Bus commun du chœur (doux passe-bas 7.5 kHz pour soie vocale sans sifflantes synthétiques)
  const busChoeur = ctx.createGain();
  appliquerParam(busChoeur.gain, forceVal, quand, dur, 0.62, 0.001, 1.5, 0.68 / Math.sqrt(nbVoix));
  const soieVocale = ctx.createBiquadFilter();
  soieVocale.type = 'lowpass';
  soieVocale.frequency.setValueAtTime(7500, quand);
  soieVocale.Q.setValueAtTime(0.6, quand);
  busChoeur.connect(soieVocale);
  connecterSortie(ctx, soieVocale, moteur, p, quand, dur + 0.35, { reverbeDefaut: 0.58 });

  // Consonnes (sur un bus dédié, une seule fois — réduites lorsque `continu` glisse entre les mots)
  const busCons = ctx.createGain();
  busCons.gain.setValueAtTime(0.8 * (1 - 0.85 * contInit), quand);
  if (p.continu && typeof p.continu === 'object' && 'a' in p.continu && dur > 0.01) {
    busCons.gain.linearRampToValueAtTime(0.8 * (1 - 0.85 * clamp(p.continu.a, 0, 1)), quand + dur);
  }
  busCons.connect(busChoeur);

  for (let s = 0; s < syllabes.length; s++) {
    const syl = syllabes[s];
    const tS = quand + s * durSyl;
    if (syl.consonnes && syl.consonnes.length > 0) {
      const c = syl.consonnes[syl.consonnes.length - 1];
      noeuds += programmerConsonne(ctx, bruitBuf, busCons, c, Math.max(0, tS - 0.028), forceNum);
    }
    if (syl.coda && syl.coda.length > 0 && s === syllabes.length - 1) {
      const c = syl.coda[0];
      noeuds += programmerConsonne(ctx, bruitBuf, busCons, c, quand + dur - 0.05, forceNum * 0.7);
    }
  }

  for (let v = 0; v < nbVoix; v++) {
    const fracV = nbVoix > 1 ? v / (nbVoix - 1) : 0.5;
    // Désaccord ±8 cents et décalage 0..40 ms entre voix
    const detuneBase = (fracV * 2 - 1) * 8;
    const decalage = nbVoix > 1 ? ((v * 13) % nbVoix) * (0.04 / nbVoix) : 0;
    const tDebut = quand + decalage;
    const tFin = quand + dur + 0.18;

    // Source glottale : dent-de-scie adoucie par passe-bas 3 kHz
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(notes[0].hz, tDebut);
    osc.detune.setValueAtTime(detuneBase, tDebut);

    // Vibrato 5.2–5.8 Hz, profondeur 25–38 cents, entrée retardée 0.3 s sur 0.5 s
    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(5.2 + fracV * 0.6, tDebut);
    const vibGain = ctx.createGain();
    const profVib = (26 + fracV * 12) * vibrato;
    vibGain.gain.setValueAtTime(0, tDebut);
    vibGain.gain.setValueAtTime(0, tDebut + 0.3);
    vibGain.gain.linearRampToValueAtTime(profVib, tDebut + 0.8);
    vibOsc.connect(vibGain);
    vibGain.connect(osc.detune);

    // Dérive lente ±3 cents
    const deriveOsc = ctx.createOscillator();
    deriveOsc.type = 'sine';
    deriveOsc.frequency.setValueAtTime(0.22 + fracV * 0.19, tDebut);
    const deriveGain = ctx.createGain();
    deriveGain.gain.setValueAtTime(3.0, tDebut);
    deriveOsc.connect(deriveGain);
    deriveGain.connect(osc.detune);

    // Passe-bas glottal 3 kHz (voisement modulable en mode continu 6D)
    const glotte = ctx.createBiquadFilter();
    glotte.type = 'lowpass';
    glotte.frequency.setValueAtTime(contInit > 0.05 ? 2400 : 3000, tDebut);
    glotte.Q.setValueAtTime(0.65, tDebut);
    osc.connect(glotte);

    // Anatomie vocale non-humaine : seconde glotte couplée dans le même conduit + intermodulation en anneau
    let osc2 = null;
    if (nbGlottes >= 2) {
      osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(notes[0].hz, tDebut);
      const ecDe = typeof ecartGlotte === 'object' && 'de' in ecartGlotte ? ecartGlotte.de : ecartGlotte;
      const ecA = typeof ecartGlotte === 'object' && 'a' in ecartGlotte ? ecartGlotte.a : ecDe;
      osc2.detune.setValueAtTime(detuneBase + clamp(ecDe, -2400, 2400), tDebut);
      if (ecA !== ecDe) {
        osc2.detune.linearRampToValueAtTime(detuneBase + clamp(ecA, -2400, 2400), tDebut + dur);
      }
      vibGain.connect(osc2.detune);

      const gOsc2 = ctx.createGain();
      gOsc2.gain.setValueAtTime(0.62, tDebut);
      osc2.connect(gOsc2);
      gOsc2.connect(glotte);

      // Intermodulation gutturale (fréquences somme/différence f1 ± f2 dans le même conduit vocal)
      const anneau = ctx.createGain();
      anneau.gain.setValueAtTime(0, tDebut);
      const profMod = ctx.createGain();
      profMod.gain.setValueAtTime(0.24, tDebut);
      osc.connect(profMod);
      profMod.connect(anneau.gain);
      osc2.connect(anneau);
      anneau.connect(glotte);
    }

    // Sommateur pré-formants (glotte + souffle d'aspiration)
    const preFormants = ctx.createGain();
    preFormants.gain.setValueAtTime(1, tDebut);
    glotte.connect(preFormants);

    let souffleSrc = null;
    let gSouffle = null;
    if (souffle > 0.005 || contMax > 0.05) {
      souffleSrc = ctx.createBufferSource();
      souffleSrc.buffer = bruitBuf;
      souffleSrc.loop = true;
      const bpSouffle = ctx.createBiquadFilter();
      bpSouffle.type = 'bandpass';
      bpSouffle.frequency.setValueAtTime(1450, tDebut);
      bpSouffle.Q.setValueAtTime(0.8, tDebut);
      gSouffle = ctx.createGain();
      gSouffle.gain.setValueAtTime(Math.max(0.01, souffle) * 0.32, tDebut);
      souffleSrc.connect(bpSouffle);
      bpSouffle.connect(gSouffle);
      gSouffle.connect(preFormants);
    }

    // Banc de 5 formants parallèles + 1 résonateur nasal (250 Hz)
    const somFormants = ctx.createGain();
    somFormants.gain.setValueAtTime(1, tDebut);

    const creerFormant = (fcInit, bw, gainLin) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fcInit, tDebut);
      bp.Q.setValueAtTime(Math.max(1, fcInit / bw), tDebut);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainLin, tDebut);
      preFormants.connect(bp);
      bp.connect(g);
      g.connect(somFormants);
      return { bp, g, bw };
    };

    const fInit = FORMANTS_VOYELLES[syllabes[0].voyelle] || FORMANTS_VOYELLES.a;
    const F1 = creerFormant(fInit[0] * echelleF, 80, 1.0);
    const F2 = creerFormant(fInit[1] * echelleF, 100, 0.5);
    const F3 = creerFormant(fInit[2] * echelleF, 140, 0.25);
    creerFormant(3500 * echelleF, 220, 0.125);
    creerFormant(4500 * echelleF, 260, 0.063);
    const FNasal = creerFormant(250, 80, VOYELLES_NASALES.has(syllabes[0].voyelle) ? 0.35 : 0.001);

    // Enveloppe de la voix + creux brefs sur consonnes sonantes/occlusives
    const envVoix = ctx.createGain();
    envVoix.gain.setValueAtTime(0.0001, tDebut);
    envVoix.gain.linearRampToValueAtTime(1.0, tDebut + Math.min(0.065, dur * 0.2));

    // Automatisation syllabe par syllabe (discrète en v1, ou trajectoire vectorielle 6D continue si `continu > 0.05`)
    let tDerniereCible = tDebut;
    for (let s = 0; s < syllabes.length; s++) {
      const syl = syllabes[s];
      const tS = tDebut + s * durSyl;
      const note = notes[s % notes.length];
      const f = FORMANTS_VOYELLES[syl.voyelle] || FORMANTS_VOYELLES.a;

      const f1Hz = clamp(f[0] * echelleF, 180, 1400);
      const f2Hz = clamp(f[1] * echelleF, 500, 3200);
      const f3Hz = clamp(f[2] * echelleF, 1600, 3800);
      const estNasale = VOYELLES_NASALES.has(syl.voyelle);

      const fracSyl = s / Math.max(1, syllabes.length - 1);
      const contS = clamp(evalRampe(p.continu, fracSyl, 0), 0, 1);

      if (contS > 0.05 && s > 0) {
        // Trajectoire vectorielle 6D continue entre les mots : interpolation relative, monotonie garantie
        const relDiscret = s * durSyl;
        const relContinu = fracSyl * dur;
        const tBrut = tDebut + relContinu * contS + relDiscret * (1 - contS);
        const tCible = Math.min(tFin - 0.02, Math.max(tDerniereCible + 0.004, tBrut));
        tDerniereCible = tCible;
        osc.frequency.linearRampToValueAtTime(note.hz, tCible);
        if (osc2) osc2.frequency.linearRampToValueAtTime(note.hz, tCible);
        F1.bp.frequency.linearRampToValueAtTime(f1Hz, tCible);
        F1.bp.Q.linearRampToValueAtTime(f1Hz / F1.bw, tCible);
        F2.bp.frequency.linearRampToValueAtTime(f2Hz, tCible);
        F2.bp.Q.linearRampToValueAtTime(f2Hz / F2.bw, tCible);
        F3.bp.frequency.linearRampToValueAtTime(f3Hz, tCible);
        F3.bp.Q.linearRampToValueAtTime(f3Hz / F3.bw, tCible);
        FNasal.g.gain.linearRampToValueAtTime(estNasale ? 0.38 : 0.02, tCible);
        // 5e et 6e dimensions : voisement glottal (coupure 1400..3500 Hz) et turbulence d'air
        const voisHz = 1600 + 1800 * (0.5 + 0.5 * Math.sin(fracSyl * Math.PI * 2 + fracV * 2));
        glotte.frequency.linearRampToValueAtTime(voisHz, tCible);
        if (gSouffle) {
          const turb = clamp(souffle + 0.22 * contS * (0.5 - 0.5 * Math.cos(fracSyl * Math.PI * 3)), 0.02, 0.9);
          gSouffle.gain.linearRampToValueAtTime(turb * 0.34, tCible);
        }
      } else {
        const tDiscret = s > 0 ? Math.max(tDerniereCible + 0.004, tS) : tS;
        tDerniereCible = tDiscret;
        if (s > 0) {
          osc.frequency.setTargetAtTime(note.hz, tDiscret, 0.022);
          if (osc2) osc2.frequency.setTargetAtTime(note.hz, tDiscret, 0.022);
        }
        F1.bp.frequency.setTargetAtTime(f1Hz, tDiscret, 0.03);
        F1.bp.Q.setTargetAtTime(f1Hz / F1.bw, tDiscret, 0.03);
        F2.bp.frequency.setTargetAtTime(f2Hz, tDiscret, 0.03);
        F2.bp.Q.setTargetAtTime(f2Hz / F2.bw, tDiscret, 0.03);
        F3.bp.frequency.setTargetAtTime(f3Hz, tDiscret, 0.03);
        F3.bp.Q.setTargetAtTime(f3Hz / F3.bw, tDiscret, 0.03);
        FNasal.g.gain.setTargetAtTime(estNasale ? 0.36 : 0.001, tDiscret, 0.03);

        // Creux d'articulation pour sonantes (m, n, l, r) ou occlusives
        if (s > 0 && syl.consonnes && syl.consonnes.length > 0) {
          const c = syl.consonnes[syl.consonnes.length - 1];
          if (SONANTES.has(c) || c in OCCLUSIVES) {
            const creux = SONANTES.has(c) ? 0.45 : 0.2;
            const tCreux = Math.max(tDebut + 0.05, tDiscret - 0.025);
            envVoix.gain.setTargetAtTime(creux, tCreux, 0.012);
            envVoix.gain.setTargetAtTime(1.0, tDiscret + 0.015, 0.02);
          }
        }
      }
    }

    // Relâchement doux
    const tRel = Math.max(tDebut + 0.08, quand + dur - 0.04);
    envVoix.gain.setValueAtTime(1.0, tRel);
    envVoix.gain.linearRampToValueAtTime(0.0001, tFin);

    // Ouverture stéréo des voix
    const panVoix = ctx.createStereoPanner();
    panVoix.pan.setValueAtTime(nbVoix > 1 ? (fracV * 2 - 1) * 0.55 : 0, tDebut);

    somFormants.connect(envVoix);
    envVoix.connect(panVoix);
    panVoix.connect(busChoeur);

    osc.start(tDebut);
    osc.stop(tFin + 0.02);
    if (osc2) {
      osc2.start(tDebut);
      osc2.stop(tFin + 0.02);
    }
    vibOsc.start(tDebut);
    vibOsc.stop(tFin + 0.02);
    deriveOsc.start(tDebut);
    deriveOsc.stop(tFin + 0.02);
    if (souffleSrc) {
      souffleSrc.start(tDebut);
      souffleSrc.stop(tFin + 0.02);
    }

    noeuds += nbGlottes >= 2 ? 26 : 22;
  }

  return noeuds;
}
