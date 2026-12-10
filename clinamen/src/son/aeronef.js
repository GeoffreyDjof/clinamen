// Mode Aéronef — organisme sonore continu « zéro fausse note » et 4 canaux souverains :
//   1. doigt (1 doigt / tremblement → clinamen doré)
//   2. souffle (microphone auto-calibré jamais routé aux enceintes + injecterSouffle déterministe)
//   3. contacteur (1 bouton unique : lissajous doré + pression courte/longue)
//   4. manette (Gamepad API avec zone morte 0,08)
//
// Synthèse : banc spectral 16 partiels f_k = f_0 * k^α sculpté par les formants vocaliques
// et le profil Turing Gray-Scott, souffle turbulent filtré, bourdon gravitationnel sous-octave,
// voix jumelle de mitose en miroir stéréo et carillons modaux de tremblement.

import { gammeMode, midiVersHz, midiVersNom } from '../solfege.js';
import { FORMANTS_VOYELLES } from './fonderie.js';
import { creerPRNG } from '../hasard.js';
import { PHI } from '../lumiere/tactile.js';

const VOYELLES = ['ou', 'o', 'a', 'è', 'é', 'i'];
export const CANAUX_AERONEF = ['doigt', 'souffle', 'contacteur', 'manette'];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Projection modale « zéro fausse note » : tout ny ∈ [0, 1] retourne une hauteur
 * appartenant strictement à la gamme du mode actif (y = 0 aigu, y = 1 grave).
 */
export function hauteurModalePourY(ny, tonique = 2, nomMode = 'dorien', midiMin = 45, midiMax = 76) {
  const gamme = gammeMode(tonique, nomMode, midiMin, midiMax);
  if (!gamme.length) {
    const midi = 62;
    return { midi, hz: midiVersHz(midi), nom: midiVersNom(midi), index: 0, gamme: [midi] };
  }
  const u = 1 - clamp(Number.isFinite(ny) ? ny : 0.5, 0, 1);
  const index = clamp(Math.floor(u * gamme.length), 0, gamme.length - 1);
  const midi = gamme[index];
  return { midi, hz: midiVersHz(midi), nom: midiVersNom(midi), index, gamme };
}

/**
 * Contrepoint miroir pour la Mitose : réfléchit une hauteur autour du pivot central
 * du mode actif tout en garantissant qu'elle reste strictement dans la gamme.
 */
export function hauteurMitoseMiroir(midiBase, tonique = 2, nomMode = 'dorien', midiMin = 45, midiMax = 76) {
  const gamme = gammeMode(tonique, nomMode, midiMin, midiMax);
  if (gamme.length <= 1) {
    const m = gamme[0] ?? midiBase;
    return { midi: m, hz: midiVersHz(m), nom: midiVersNom(m), index: 0 };
  }
  let idxBase = 0;
  let bestDist = Infinity;
  for (let i = 0; i < gamme.length; i++) {
    const d = Math.abs(gamme[i] - midiBase);
    if (d < bestDist) {
      bestDist = d;
      idxBase = i;
    }
  }
  let idxMiroir = gamme.length - 1 - idxBase;
  if (idxMiroir === idxBase) {
    // Si la note tombe exactement sur le pivot, choisir une quinte/tierce modale (+4 ou -3 degrés)
    idxMiroir = idxBase + 4 < gamme.length ? idxBase + 4 : Math.max(0, idxBase - 3);
  }
  const midi = gamme[idxMiroir];
  return { midi, hz: midiVersHz(midi), nom: midiVersNom(midi), index: idxMiroir };
}

function interpolerFormants(nx) {
  const pos = clamp(nx, 0, 1) * (VOYELLES.length - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(VOYELLES.length - 1, i0 + 1);
  const frac = pos - i0;
  const a = FORMANTS_VOYELLES[VOYELLES[i0]];
  const b = FORMANTS_VOYELLES[VOYELLES[i1]];
  return [
    a[0] + (b[0] - a[0]) * frac,
    a[1] + (b[1] - a[1]) * frac,
    a[2] + (b[2] - a[2]) * frac,
  ];
}

function creerTamponSouffle(ctx) {
  const sr = ctx.sampleRate || 44100;
  const n = Math.floor(sr * 2.0);
  const buf = ctx.createBuffer(1, n, sr);
  const data = buf.getChannelData(0);
  const rng = creerPRNG(424219);
  // Bruit rose doux (filtre Paul Kellet) pour un souffle organique sans stridence
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = rng.entre(-1, 1);
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    const rose = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.065;
    b6 = w * 0.115926;
    data[i] = clamp(rose, -0.9, 0.9);
  }
  return buf;
}

export class MoteurAeronef {
  constructor(ctx, moteur, { tonique = 2, nomMode = 'dorien', canal = 'doigt' } = {}) {
    this.ctx = ctx;
    this.moteur = moteur;
    this.tonique = tonique;
    this.nomMode = nomMode;
    this.canal = CANAUX_AERONEF.includes(canal) ? canal : 'doigt';
    this.detruit = false;
    this.pressionCourante = 0;
    this.midiCourant = 62;
    this.alphaCourant = 1.0;

    // État microphone (canal souffle)
    this.etatMicro = 'inactif'; // 'inactif' | 'demande' | 'actif' | 'indisponible'
    this._demandeMicro = null;
    this._microStream = null;
    this._microSource = null;
    this._microAnalyser = null;
    this._microBufTemps = null;
    this._microBufFreq = null;
    this._plancherBruit = 0.014;
    this._tempsCalibration = 0;
    this._souffleInjecte = { pression: 0, turbulence: 0, finMs: 0 };

    // État contacteur 1-bouton
    this._contacteurBas = false;
    this._contacteurDebutMs = 0;
    this._contacteurImpulsionFinMs = 0;
    this._contacteurDegre = 0;
    this._contacteurT = 0;
    this._contacteurPose = { nx: 0.5, ny: 0.5 };
    this._contacteurMasse = 0;

    // État manette
    this.manetteConnectee = false;
    this.nomManette = '';
    this._manettePose = { nx: 0.5, ny: 0.5, alpha: 1.0, pression: 0 };
    this._manetteBoutonPrec = false;

    // Anti-spam des carillons de tremblement
    this._dernierCarillonT = -10;
    this._rngCarillon = creerPRNG(161803);

    this._construireGrapheAudio();
  }

  _construireGrapheAudio() {
    const ctx = this.ctx;
    const t = ctx.currentTime || 0;

    // Enveloppe maîtresse de pression (0.0001..0.42)
    this.gainPression = ctx.createGain();
    this.gainPression.gain.setValueAtTime(0.0001, t);

    this.pan = ctx.createStereoPanner();
    this.pan.pan.setValueAtTime(0, t);

    this.envoiRev = ctx.createGain();
    this.envoiRev.gain.setValueAtTime(0.62, t);

    this.gainPression.connect(this.pan);
    this.pan.connect(this.moteur.busSec);
    this.pan.connect(this.envoiRev);
    this._busRevActuel = this.moteur.busReverbe;
    if (this._busRevActuel) {
      this.envoiRev.connect(this._busRevActuel);
    }

    // 1. Banc spectral 16 partiels f_k = f_0 * k^alpha
    this.sommePartiels = ctx.createGain();
    this.sommePartiels.gain.setValueAtTime(0.75, t);
    this.sommePartiels.connect(this.gainPression);

    // LFO vibrato doré 5,4 Hz piloté par le tremblement
    this.lfoVib = ctx.createOscillator();
    this.lfoVib.type = 'sine';
    this.lfoVib.frequency.setValueAtTime(5.4, t);
    this.gainVib = ctx.createGain();
    this.gainVib.gain.setValueAtTime(2.5, t);
    this.lfoVib.connect(this.gainVib);

    const f0Init = hauteurModalePourY(0.5, this.tonique, this.nomMode).hz;
    this.partiels = [];
    for (let k = 1; k <= 16; k++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0Init * k, t);
      this.gainVib.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45 / Math.pow(k, 1.05), t);
      osc.connect(g);
      g.connect(this.sommePartiels);
      osc.start(t);
      this.partiels.push({ k, osc, g });
    }
    this.lfoVib.start(t);

    // 2. Souffle turbulent filtré (rebrousse-poil / Kolmogorov & souffle micro)
    this.srcBruit = ctx.createBufferSource();
    this.srcBruit.buffer = creerTamponSouffle(ctx);
    this.srcBruit.loop = true;
    this.filtreSouffle = ctx.createBiquadFilter();
    this.filtreSouffle.type = 'bandpass';
    this.filtreSouffle.frequency.setValueAtTime(900, t);
    this.filtreSouffle.Q.setValueAtTime(2.6, t);
    this.gainSouffle = ctx.createGain();
    this.gainSouffle.gain.setValueAtTime(0.0001, t);
    this.srcBruit.connect(this.filtreSouffle);
    this.filtreSouffle.connect(this.gainSouffle);
    this.gainSouffle.connect(this.gainPression);
    this.srcBruit.start(t);

    // 3. Bourdon gravitationnel sous-octave + ondulation Doppler
    this.oscBourdon = ctx.createOscillator();
    this.oscBourdon.type = 'triangle';
    this.oscBourdon.frequency.setValueAtTime(f0Init * 0.5, t);
    this.filtreBourdon = ctx.createBiquadFilter();
    this.filtreBourdon.type = 'lowpass';
    this.filtreBourdon.frequency.setValueAtTime(340, t);
    this.lfoDoppler = ctx.createOscillator();
    this.lfoDoppler.type = 'sine';
    this.lfoDoppler.frequency.setValueAtTime(1.6, t);
    this.gainDoppler = ctx.createGain();
    this.gainDoppler.gain.setValueAtTime(0, t);
    this.lfoDoppler.connect(this.gainDoppler);
    this.gainDoppler.connect(this.oscBourdon.detune);
    this.gainBourdon = ctx.createGain();
    this.gainBourdon.gain.setValueAtTime(0.0001, t);
    this.oscBourdon.connect(this.filtreBourdon);
    this.filtreBourdon.connect(this.gainBourdon);
    this.gainBourdon.connect(this.gainPression);
    this.oscBourdon.start(t);
    this.lfoDoppler.start(t);

    // 4. Voix jumelle contrapuntique (Mitose, panoramique opposé)
    this.panJumelle = ctx.createStereoPanner();
    this.panJumelle.pan.setValueAtTime(0, t);
    this.gainJumelle = ctx.createGain();
    this.gainJumelle.gain.setValueAtTime(0.0001, t);
    this.envoiRevJumelle = ctx.createGain();
    this.envoiRevJumelle.gain.setValueAtTime(0.68, t);
    this.gainJumelle.connect(this.panJumelle);
    this.panJumelle.connect(this.moteur.busSec);
    this.panJumelle.connect(this.envoiRevJumelle);
    if (this._busRevActuel) {
      this.envoiRevJumelle.connect(this._busRevActuel);
    }

    this.partielsJumelle = [];
    for (let k = 1; k <= 4; k++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0Init * k, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32 / k, t);
      osc.connect(g);
      g.connect(this.gainJumelle);
      osc.start(t);
      this.partielsJumelle.push({ k, osc, g });
    }
  }

  rafraichirBus() {
    if (this.detruit || !this.moteur) return;
    if (this.moteur.busReverbe && this.moteur.busReverbe !== this._busRevActuel) {
      try {
        if (this._busRevActuel) {
          this.envoiRev.disconnect(this._busRevActuel);
          this.envoiRevJumelle.disconnect(this._busRevActuel);
        }
      } catch {
        // Ancien bus déjà déconnecté
      }
      this._busRevActuel = this.moteur.busReverbe;
      this.envoiRev.connect(this._busRevActuel);
      this.envoiRevJumelle.connect(this._busRevActuel);
    }
  }

  definirMode(tonique, nomMode) {
    this.tonique = tonique;
    this.nomMode = nomMode;
  }

  async definirCanal(nouveauCanal, avecMicro = true) {
    const cible = CANAUX_AERONEF.includes(nouveauCanal) ? nouveauCanal : 'doigt';
    if (this.canal === 'souffle' && cible !== 'souffle') {
      this._arreterMicro();
    }
    this.canal = cible;
    if (avecMicro && cible === 'souffle') {
      await this.activerMicro();
    }
    return this.canal;
  }

  async activerMicro() {
    if (this.detruit) return false;
    if (this._microStream) {
      this.etatMicro = 'actif';
      return true;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.etatMicro = 'indisponible';
      return false;
    }
    if (this._demandeMicro) return this._demandeMicro.promesse;
    const demande = {};
    this._demandeMicro = demande;
    this.etatMicro = 'demande';
    demande.promesse = this._ouvrirMicro(demande);
    return demande.promesse;
  }

  async _ouvrirMicro(demande) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      if (this._demandeMicro !== demande || this.detruit || this.canal !== 'souffle') {
        for (const tr of stream.getTracks()) tr.stop();
        return false;
      }
      this._microStream = stream;
      this._microSource = this.ctx.createMediaStreamSource(stream);
      this._microAnalyser = this.ctx.createAnalyser();
      this._microAnalyser.fftSize = 1024;
      this._microAnalyser.smoothingTimeConstant = 0.65;
      // IMPORTANT : jamais connecté à ctx.destination (aucun larsen possible)
      this._microSource.connect(this._microAnalyser);
      this._microBufTemps = new Float32Array(this._microAnalyser.fftSize);
      this._microBufFreq = new Uint8Array(this._microAnalyser.frequencyBinCount);
      this._plancherBruit = 0.014;
      this._tempsCalibration = 0;
      this.etatMicro = 'actif';
      return true;
    } catch {
      if (this._demandeMicro === demande) {
        this._arreterMicro();
        this.etatMicro = 'indisponible';
      }
      return false;
    } finally {
      if (this._demandeMicro === demande) this._demandeMicro = null;
    }
  }

  _arreterMicro() {
    this._demandeMicro = null;
    if (this._microSource) {
      try { this._microSource.disconnect(); } catch { /* noop */ }
      this._microSource = null;
    }
    this._microAnalyser = null;
    if (this._microStream) {
      for (const tr of this._microStream.getTracks()) {
        try { tr.stop(); } catch { /* noop */ }
      }
      this._microStream = null;
    }
    if (this.etatMicro === 'actif' || this.etatMicro === 'demande') {
      this.etatMicro = 'inactif';
    }
  }

  /**
   * Injecteur de souffle synthétique déterministe (tests automatisés & démonstration sans micro).
   */
  injecterSouffle(pression = 0.72, turbulence = 0.35, dureeMs = 1600) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._souffleInjecte = {
      pression: clamp(pression, 0, 1),
      turbulence: clamp(turbulence, 0, 1),
      finMs: now + Math.max(100, dureeMs),
    };
  }

  _lireSouffle(dt) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now < this._souffleInjecte.finMs && this._souffleInjecte.pression > 0.01) {
      return {
        pression: this._souffleInjecte.pression,
        turbulence: this._souffleInjecte.turbulence,
        source: 'injecte',
      };
    }

    if (!this._microAnalyser || !this._microBufTemps || !this._microBufFreq) {
      return { pression: 0, turbulence: 0, source: 'aucun' };
    }

    this._microAnalyser.getFloatTimeDomainData(this._microBufTemps);
    let somme = 0;
    for (let i = 0; i < this._microBufTemps.length; i++) {
      const s = this._microBufTemps[i];
      somme += s * s;
    }
    const rms = Math.sqrt(somme / this._microBufTemps.length);

    // Calibration adaptative du plancher de bruit ambiant (premières 0,6 s puis suivi doux vers le bas)
    if (this._tempsCalibration < 0.6) {
      this._tempsCalibration += dt;
      this._plancherBruit = this._plancherBruit * 0.85 + Math.max(0.004, rms) * 0.15;
      return { pression: 0, turbulence: 0, source: 'calibration' };
    }
    if (rms < this._plancherBruit * 1.3) {
      this._plancherBruit = this._plancherBruit * 0.992 + Math.max(0.003, rms) * 0.008;
    }

    const utile = Math.max(0, rms - this._plancherBruit * 1.45);
    const pression = clamp(Math.pow(utile * 6.5, 0.78), 0, 1);

    // Ratio hautes/basses fréquences pour distinguer un souffle doux d'un souffle turbulent
    this._microAnalyser.getByteFrequencyData(this._microBufFreq);
    const nBins = this._microBufFreq.length;
    const split = Math.max(4, Math.floor(nBins * 0.22));
    let bas = 1e-3;
    let haut = 0;
    for (let i = 1; i < split; i++) bas += this._microBufFreq[i];
    for (let i = split; i < Math.min(nBins, split * 4); i++) haut += this._microBufFreq[i];
    const ratio = haut / (bas + haut);
    const turbulence = clamp((ratio - 0.18) * 1.9 * pression, 0, 1);

    return { pression, turbulence, source: 'micro' };
  }

  // --- Canal Contacteur (1 bouton souverain) ---

  contacteurAppui(maintenantMs = typeof performance !== 'undefined' ? performance.now() : Date.now()) {
    if (this._contacteurBas) return;
    this._contacteurBas = true;
    this._contacteurDebutMs = maintenantMs;
    this._contacteurMasse = 0;
  }

  annulerContacteur() {
    this._contacteurBas = false;
    this._contacteurMasse = 0;
    this._contacteurImpulsionFinMs = 0;
  }

  contacteurRelache(maintenantMs = typeof performance !== 'undefined' ? performance.now() : Date.now()) {
    if (!this._contacteurBas) return null;
    this._contacteurBas = false;
    const dureeMs = Math.max(0, maintenantMs - this._contacteurDebutMs);
    if (dureeMs < 450) {
      // Appui bref : avance d'un degré harmonique + floraison lumineuse
      this._contacteurDegre = (this._contacteurDegre + 1) % 7;
      this._contacteurImpulsionFinMs = maintenantMs + 900;
      this._jouerEclatModal(this._contacteurPose.nx, this._contacteurPose.ny, 0.58);
      return { type: 'bref', degre: this._contacteurDegre, nx: this._contacteurPose.nx, ny: this._contacteurPose.ny };
    }
    if (this._contacteurMasse >= 0.32) {
      const force = clamp(this._contacteurMasse, 0.32, 1.0);
      this.declencherFronde(this._contacteurPose.nx, this._contacteurPose.ny, force);
      return { type: 'fronde', force, nx: this._contacteurPose.nx, ny: this._contacteurPose.ny };
    }
    return { type: 'long', nx: this._contacteurPose.nx, ny: this._contacteurPose.ny };
  }

  contacteurImpulsion(dureeMs = 950) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._contacteurDegre = (this._contacteurDegre + 1) % 7;
    this._contacteurImpulsionFinMs = now + Math.max(250, dureeMs);
    this._jouerEclatModal(this._contacteurPose.nx, this._contacteurPose.ny, 0.62);
    return { nx: this._contacteurPose.nx, ny: this._contacteurPose.ny, degre: this._contacteurDegre };
  }

  // --- Canal Manette (Gamepad API, zone morte 0,08) ---

  _lireManette(dt) {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      this.manetteConnectee = false;
      this.nomManette = '';
      return null;
    }
    const pads = navigator.getGamepads();
    let pad = null;
    if (pads) {
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) {
          pad = pads[i];
          break;
        }
      }
    }
    if (!pad) {
      this.manetteConnectee = false;
      this.nomManette = '';
      return null;
    }
    this.manetteConnectee = true;
    this.nomManette = pad.id || 'Manette';

    const zoneMorte = (v) => (Math.abs(v || 0) < 0.08 ? 0 : (v - Math.sign(v) * 0.08) / 0.92);
    const ax = zoneMorte(pad.axes[0]);
    const ay = zoneMorte(pad.axes[1]);
    const az = zoneMorte(pad.axes[3]);

    this._manettePose.nx = clamp(this._manettePose.nx + ax * dt * 0.55, 0.04, 0.96);
    this._manettePose.ny = clamp(this._manettePose.ny + ay * dt * 0.55, 0.04, 0.96);
    if (az !== 0) {
      this._manettePose.alpha = clamp(this._manettePose.alpha - az * dt * 0.5, 0.65, 1.95);
    }

    const r2 = pad.buttons[7]?.value ?? 0;
    const l2 = pad.buttons[6]?.value ?? 0;
    const btnA = Boolean(pad.buttons[0]?.pressed);
    const magStick = Math.hypot(ax, ay);
    const pression = clamp(Math.max(r2, magStick * 0.85, btnA ? 0.72 : 0), 0, 1);
    const turbulence = clamp(l2, 0, 1);

    if (btnA && !this._manetteBoutonPrec) {
      this._jouerEclatModal(this._manettePose.nx, this._manettePose.ny, 0.55);
    }
    this._manetteBoutonPrec = btnA;
    this._manettePose.pression = pression;

    return {
      nx: this._manettePose.nx,
      ny: this._manettePose.ny,
      alpha: this._manettePose.alpha,
      pression,
      turbulence,
    };
  }

  /**
   * Déclenche une floraison harmonique consonnante (carillon/fronde/tremblement) sans jamais détonner.
   */
  _jouerEclatModal(nx, ny, force = 0.5, nbNotes = 1) {
    if (this.detruit || !this.ctx || !this.moteur) return;
    const t = this.ctx.currentTime + 0.005;
    const h = hauteurModalePourY(ny, this.tonique, this.nomMode, 52, 81);
    const g = h.gamme;
    const offsets = nbNotes >= 3 ? [0, 2, 4] : [0];

    for (let j = 0; j < offsets.length; j++) {
      const idx = clamp(h.index + offsets[j], 0, g.length - 1);
      const midi = g[idx];
      const hz = midiVersHz(midi);
      const tNote = t + j * 0.045;

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, tNote);
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(hz * 2.002, tNote);

      const env = this.ctx.createGain();
      const amp = clamp(0.08 * force / Math.sqrt(offsets.length), 0.015, 0.14);
      env.gain.setValueAtTime(0.0001, tNote);
      env.gain.linearRampToValueAtTime(amp, tNote + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, tNote + 1.35);

      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.24, tNote);

      const pan = this.ctx.createStereoPanner();
      pan.pan.setValueAtTime(clamp((nx * 2 - 1) * 0.65 + (j - 1) * 0.18, -0.85, 0.85), tNote);

      const rev = this.ctx.createGain();
      rev.gain.setValueAtTime(0.75, tNote);

      osc.connect(env);
      osc2.connect(g2);
      g2.connect(env);
      env.connect(pan);
      pan.connect(this.moteur.busSec);
      pan.connect(rev);
      if (this._busRevActuel) rev.connect(this._busRevActuel);

      osc.start(tNote);
      osc2.start(tNote);
      osc.stop(tNote + 1.42);
      osc2.stop(tNote + 1.42);
    }
  }

  declencherFronde(nx, ny, force = 0.7) {
    this._jouerEclatModal(nx, ny, clamp(force * 1.15, 0.4, 1.0), 3);
  }

  declencherMitose(fente, nx = 0.5) {
    if (this.detruit || !this.ctx || !fente) return;
    const t = this.ctx.currentTime || 0;
    const miroir = hauteurMitoseMiroir(this.midiCourant, this.tonique, this.nomMode, 45, 76);
    const duree = clamp(fente.vie || 3.4, 1.2, 4.5);
    const panOppose = clamp(-(nx * 2 - 1) * 0.72, -0.78, 0.78);
    const force = clamp(fente.force || 0.7, 0.35, 1.0);

    this.panJumelle.pan.setTargetAtTime(panOppose, t, 0.06);
    for (const p of this.partielsJumelle) {
      const fk = Math.min(this.ctx.sampleRate * 0.42, miroir.hz * Math.pow(p.k, this.alphaCourant));
      p.osc.frequency.setTargetAtTime(fk, t, 0.05);
    }
    this.gainJumelle.gain.cancelScheduledValues(t);
    this.gainJumelle.gain.setValueAtTime(Math.max(0.0001, this.gainJumelle.gain.value), t);
    this.gainJumelle.gain.linearRampToValueAtTime(0.24 * force, t + 0.14);
    this.gainJumelle.gain.setValueAtTime(0.22 * force, t + duree * 0.55);
    this.gainJumelle.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  }

  /**
   * Pas continu temps réel (60 Hz) : fusionne le canal souverain actif, l'état tactile
   * et le profil spectral Turing Gray-Scott pour sculpter l'organisme sonore.
   */
  mettreAJour(dt, tScene, etatTactile = null, profilTuring = null) {
    if (this.detruit || !this.ctx) return null;
    this.rafraichirBus();
    const h = clamp(Number.isFinite(dt) ? dt : 1 / 60, 1e-4, 0.08);
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const t = this.ctx.currentTime || 0;

    let nx = etatTactile?.nxLisse ?? 0.5;
    let ny = etatTactile?.nyLisse ?? 0.5;
    let pression = 0;
    let turbulence = etatTactile?.turbulence ?? 0;
    let chaleur = etatTactile?.chaleur ?? 0;
    let masseGravite = etatTactile?.masseGravite ?? 0;
    let tremblement = etatTactile?.tremblement ?? 0;
    let alpha = etatTactile?.alpha ?? this.alphaCourant;

    if (this.canal === 'doigt') {
      if (etatTactile?.actif) {
        pression = clamp(
          0.56 + chaleur * 0.18 + masseGravite * 0.16 + tremblement * 0.14 + (etatTactile.laminarite || 0) * 0.12,
          0.42,
          1.0
        );
      } else {
        pression = 0;
      }
    } else if (this.canal === 'souffle') {
      const s = this._lireSouffle(h);
      // En canal souffle, la trajectoire lente suit le pointeur s'il touche, sinon une respiration dorée douce
      if (!etatTactile?.actif) {
        this._contacteurT += h * (0.45 + s.pression * 0.75);
        nx = 0.5 + 0.28 * Math.sin(this._contacteurT * 0.42);
        ny = 0.5 + 0.26 * Math.sin(this._contacteurT * 0.42 * PHI + 0.4);
      }
      pression = Math.max(s.pression, etatTactile?.actif ? 0.5 : 0);
      turbulence = Math.max(turbulence, s.turbulence);
    } else if (this.canal === 'contacteur') {
      this._contacteurT += h * (this._contacteurBas ? 0.35 : 0.72);
      const phaseDeg = this._contacteurDegre * 0.52;
      nx = 0.5 + 0.34 * Math.sin(this._contacteurT * 0.36 + phaseDeg);
      ny = 0.5 + 0.30 * Math.sin(this._contacteurT * 0.36 * PHI + 0.7 + phaseDeg * 0.6);
      this._contacteurPose = { nx, ny };
      if (this._contacteurBas) {
        const tenuSec = Math.max(0, (nowMs - this._contacteurDebutMs) / 1000);
        pression = clamp(0.68 + tenuSec * 0.12, 0.65, 1.0);
        chaleur = Math.max(chaleur, clamp((tenuSec - 0.22) / 1.5, 0, 1));
        this._contacteurMasse = tenuSec > 0.85 ? clamp((tenuSec - 0.85) / 1.8, 0, 1) : 0;
        masseGravite = Math.max(masseGravite, this._contacteurMasse);
      } else if (nowMs < this._contacteurImpulsionFinMs) {
        const reste = (this._contacteurImpulsionFinMs - nowMs) / 950;
        pression = clamp(0.65 * Math.sin(Math.min(1, reste) * Math.PI * 0.5 + 0.35), 0.3, 0.78);
        this._contacteurMasse *= Math.exp(-h * 4);
      } else if (etatTactile?.actif) {
        pression = 0.55;
      } else {
        pression = 0;
        this._contacteurMasse *= Math.exp(-h * 4);
      }
    } else if (this.canal === 'manette') {
      const m = this._lireManette(h);
      if (m) {
        nx = m.nx;
        ny = m.ny;
        alpha = m.alpha;
        pression = Math.max(m.pression, etatTactile?.actif ? 0.52 : 0);
        turbulence = Math.max(turbulence, m.turbulence);
      } else if (etatTactile?.actif) {
        pression = 0.55;
      }
    }

    this.pressionCourante = pression;
    this.alphaCourant = clamp(alpha, 0.65, 1.95);

    // 1. Hauteur modale « zéro fausse note » + portamento soyeux 85 ms
    const note = hauteurModalePourY(ny, this.tonique, this.nomMode, 45, 76);
    this.midiCourant = note.midi;

    // 2. Enveloppe maîtresse de pression (attaque 45 ms, relâche 180 ms, plafond 0.42)
    const gainCible = pression > 0.01 ? clamp(0.04 + pression * 0.36, 0.0001, 0.42) : 0.0001;
    const tauPression = gainCible > this.gainPression.gain.value ? 0.045 : 0.18;
    this.gainPression.gain.setTargetAtTime(gainCible, t, tauPression);

    // Panoramique doux
    const panCible = clamp((nx * 2 - 1) * 0.62, -0.78, 0.78);
    this.pan.pan.setTargetAtTime(panCible, t, 0.05);

    // 3. Banc spectral 16 partiels modulé par formants + profil Turing Gray-Scott + Boltzmann
    const nxFormant = profilTuring
      ? clamp(nx * 0.78 + profilTuring.barycentreX * 0.22, 0, 1)
      : nx;
    const [f1, f2, f3] = interpolerFormants(nxFormant);
    const nyq = (this.ctx.sampleRate || 44100) * 0.42;
    const poidsTuring = profilTuring?.poids || null;
    const rugosite = profilTuring?.rugositeChimique ?? 0;

    for (let i = 0; i < this.partiels.length; i++) {
      const p = this.partiels[i];
      const fk = Math.min(nyq, note.hz * Math.pow(p.k, this.alphaCourant));
      p.osc.frequency.setTargetAtTime(fk, t, 0.085);

      const lf = Math.log(Math.max(25, fk));
      const d1 = (lf - Math.log(f1)) / 0.32;
      const d2 = (lf - Math.log(f2)) / 0.28;
      const d3 = (lf - Math.log(f3)) / 0.34;
      const envFormant = 0.16 + 0.84 * Math.min(
        1.25,
        Math.exp(-0.5 * d1 * d1) + 0.62 * Math.exp(-0.5 * d2 * d2) + 0.36 * Math.exp(-0.5 * d3 * d3)
      );

      // Sculpture par la grille Gray-Scott (boucle fermée lumière → son sans readPixels)
      const modTuring = poidsTuring ? (0.45 + 0.85 * poidsTuring[i % poidsTuring.length]) : 1.0;
      const brillance = 0.92 - chaleur * 0.22 - rugosite * 0.14;
      const amp = fk >= nyq * 0.96
        ? 0.0001
        : clamp((0.46 / Math.pow(p.k, Math.max(0.55, brillance))) * envFormant * modTuring, 0.0001, 0.55);
      p.g.gain.setTargetAtTime(amp, t, 0.04);
    }

    // 4. Vibrato doré & carillons de tremblement (tremblement → clinamen musical)
    const vibCents = 2.0 + tremblement * 22.0 + chaleur * 4.0;
    this.gainVib.gain.setTargetAtTime(vibCents, t, 0.05);
    if (tremblement > 0.32 && pression > 0.12 && tScene - this._dernierCarillonT > 0.28) {
      this._dernierCarillonT = tScene;
      const decalY = clamp(ny + this._rngCarillon.entre(-0.14, 0.14), 0.05, 0.95);
      this._jouerEclatModal(nx, decalY, tremblement * 0.55, 1);
    }

    // 5. Souffle turbulent filtré (rebrousse-poil / souffle)
    const freqSouffle = clamp(420 + nx * 1650 + turbulence * 620, 260, 3200);
    this.filtreSouffle.frequency.setTargetAtTime(freqSouffle, t, 0.04);
    this.gainSouffle.gain.setTargetAtTime(
      turbulence > 0.04 && pression > 0.02 ? clamp(turbulence * 0.42, 0.0001, 0.44) : 0.0001,
      t,
      0.06
    );

    // 6. Bourdon sous-octave + ondulation Doppler du puits de gravité
    this.oscBourdon.frequency.setTargetAtTime(Math.max(32, note.hz * 0.5), t, 0.09);
    this.lfoDoppler.frequency.setTargetAtTime(1.4 + masseGravite * 2.4, t, 0.08);
    this.gainDoppler.gain.setTargetAtTime(masseGravite * 26, t, 0.08);
    this.gainBourdon.gain.setTargetAtTime(
      masseGravite > 0.04 && pression > 0.02 ? clamp(masseGravite * 0.34, 0.0001, 0.36) : 0.0001,
      t,
      0.08
    );

    return {
      nx,
      ny,
      pression,
      turbulence,
      chaleur,
      masseGravite,
      tremblement,
      alpha: this.alphaCourant,
      midi: note.midi,
      nomNote: note.nom,
      canal: this.canal,
      etatMicro: this.etatMicro,
      manetteConnectee: this.manetteConnectee,
    };
  }

  detruire() {
    if (this.detruit) return;
    this.detruit = true;
    this._arreterMicro();
    const ctx = this.ctx;
    const t = ctx?.currentTime || 0;
    try {
      this.gainPression.gain.cancelScheduledValues(t);
      this.gainPression.gain.setTargetAtTime(0.0001, t, 0.03);
      this.gainJumelle.gain.cancelScheduledValues(t);
      this.gainJumelle.gain.setTargetAtTime(0.0001, t, 0.03);
      const stopT = t + 0.16;
      for (const p of this.partiels) p.osc.stop(stopT);
      for (const p of this.partielsJumelle) p.osc.stop(stopT);
      this.lfoVib.stop(stopT);
      this.srcBruit.stop(stopT);
      this.oscBourdon.stop(stopT);
      this.lfoDoppler.stop(stopT);
      setTimeout(() => {
        try {
          this.pan.disconnect();
          this.envoiRev.disconnect();
          this.panJumelle.disconnect();
          this.envoiRevJumelle.disconnect();
        } catch {
          // Déjà déconnecté
        }
      }, 220);
    } catch {
      // Contexte déjà fermé
    }
  }
}
