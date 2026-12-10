// Moteur audio unifié : fonctionne indifféremment avec AudioContext (temps réel) et OfflineAudioContext.
// Chaîne master : session(busSec + busReverbe par espace → convolver) → HP 25 Hz → compresseur doux → limiteur → gain 0.9 → destination.
// Supporte les changements d'espace en cours de pièce (y compris hors-ligne) et le pré-écho causal (anti-cathédrale).

import { genererRI } from './espace.js';
import { creerCacheFonderie, versAudioBuffer } from './fonderie.js';
import { appliquerParam, clamp, valDebut, valFin } from './commun.js';
import { preparerPluie, jouerPluie } from './organes/pluie.js';
import { preparerCloche, jouerCloche } from './organes/cloche.js';
import { jouerChoeur } from './organes/choeur.js';
import { preparerCorde, jouerCorde } from './organes/corde.js';
import { jouerOrgue } from './organes/orgue.js';
import { jouerBatterie } from './organes/batterie.js';
import { preparerConcret, jouerConcret } from './organes/concret.js';
import { preparerSpectre, jouerSpectre } from './organes/spectre.js';
import { compiler } from '../langue/compile.js';
import { apprendre } from '../langue/apprendre.js';

// Préparation en temps réel : durée de travail après laquelle le fil principal est rendu au navigateur.
const TRANCHE_MS = 4;

export class MoteurSon {
  constructor(ctx, { espace = 'cathedrale', cache = null, volume = 0.9 } = {}) {
    this.ctx = ctx;
    this.cache = cache || creerCacheFonderie();
    this.espace = espace;
    this.noeudsActifs = 0;
    this.estHorsLigne = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    this._timersNoeuds = new Set();
    this._espacesSession = new Map();
    this._busReverbeCourantEvt = null;

    // Somme avant traitement master
    this.somme = ctx.createGain();
    this.somme.gain.setValueAtTime(1, 0);

    // Passe-haut 25 Hz (supprime sub-infrasons et dérive DC)
    this.hp = ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.hp.frequency.setValueAtTime(25, 0);

    // Compresseur doux
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.setValueAtTime(-18, 0);
    this.comp.knee.setValueAtTime(12, 0);
    this.comp.ratio.setValueAtTime(2.5, 0);
    this.comp.attack.setValueAtTime(0.02, 0);
    this.comp.release.setValueAtTime(0.25, 0);

    // Limiteur brique douce
    this.limiteur = ctx.createDynamicsCompressor();
    this.limiteur.threshold.setValueAtTime(-3, 0);
    this.limiteur.knee.setValueAtTime(0, 0);
    this.limiteur.ratio.setValueAtTime(20, 0);
    this.limiteur.attack.setValueAtTime(0.001, 0);
    this.limiteur.release.setValueAtTime(0.1, 0);

    // Fondu de partition (commandé par l'organe `fondu`)
    this.gainFondu = ctx.createGain();
    this.gainFondu.gain.setValueAtTime(1, 0);

    // Master volume (0.9 par défaut)
    this.gainMaster = ctx.createGain();
    this.gainMaster.gain.setValueAtTime(volume, 0);

    this.somme.connect(this.hp);
    this.hp.connect(this.comp);
    this.comp.connect(this.limiteur);
    this.limiteur.connect(this.gainFondu);
    this.gainFondu.connect(this.gainMaster);
    this.gainMaster.connect(ctx.destination);

    this._creerSessionBus();
    this.configurerEspace(espace);
  }

  _creerSessionBus() {
    const ctx = this.ctx;
    const t = ctx.currentTime || 0;

    this.busSec = ctx.createGain();
    this.busSec.gain.setValueAtTime(1, t);
    this.busSec.connect(this.somme);

    this._espacesSession = new Map();
    this._busReverbeCourantEvt = null;
    this.busReverbe = null;
    this.convolver = null;
    this.retourReverbe = null;
  }

  _obtenirBusEspace(nomEspace) {
    const nom = nomEspace || 'cathedrale';
    if (this._espacesSession.has(nom)) {
      return this._espacesSession.get(nom);
    }

    const ctx = this.ctx;
    const t = ctx.currentTime || 0;
    const cle = `ri|${nom}|${ctx.sampleRate}`;
    let ri = this.cache.get(cle);
    if (ri === undefined) {
      ri = genererRI(nom, ctx.sampleRate);
      this.cache.set(cle, ri);
    }

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1, t);
    const retour = ctx.createGain();
    let convolver = null;

    if (!ri) {
      retour.gain.setValueAtTime(0, t);
      bus.connect(retour);
      retour.connect(this.somme);
    } else {
      convolver = ctx.createConvolver();
      convolver.buffer = versAudioBuffer(ctx, ri);
      retour.gain.setValueAtTime(ri.gain, t);
      bus.connect(convolver);
      convolver.connect(retour);
      retour.connect(this.somme);
    }

    const entree = { nom, bus, convolver, retour };
    this._espacesSession.set(nom, entree);
    return entree;
  }

  configurerEspace(nomEspace) {
    this.espace = nomEspace || 'cathedrale';
    const entree = this._obtenirBusEspace(this.espace);
    this.busReverbe = entree.bus;
    this.convolver = entree.convolver;
    this.retourReverbe = entree.retour;
  }

  obtenirBusReverbePour(evt) {
    if (evt && evt.espace) {
      return this._obtenirBusEspace(evt.espace).bus;
    }
    return this._busReverbeCourantEvt ?? this.busReverbe;
  }

  // Pré-écho causal (entropie négative) : injecte la version inversée du son de [quand - durPre .. quand]
  // qui enfle exponentiellement et se coupe net en 12 ms à l'instant exact où l'impact sec démarre.
  programmerPreEcho(audioBuf, evt, quand, durPre, gainAmp = 0.35) {
    const dur = Math.min(quand, Math.max(0.2, Math.min(3.5, durPre)));
    if (dur < 0.2 || !audioBuf || audioBuf.length < 128) return 0;

    const ctx = this.ctx;
    const sr = audioBuf.sampleRate;
    const nPre = Math.min(audioBuf.length, Math.floor(dur * sr));
    const revBuf = ctx.createBuffer(audioBuf.numberOfChannels, nPre, sr);

    for (let c = 0; c < audioBuf.numberOfChannels; c++) {
      const srcData = audioBuf.getChannelData(c);
      const dstData = revBuf.getChannelData(c);
      const finFade = Math.min(Math.floor(0.012 * sr), Math.floor(nPre / 6));
      for (let i = 0; i < nPre; i++) {
        const frac = i / Math.max(1, nPre - 1);
        // Enveloppe aspirée exponentielle culminant juste avant l'impact
        let env = Math.exp(3.4 * (frac - 1));
        if (i >= nPre - finFade) env *= (nPre - i) / finFade;
        dstData[i] = srcData[nPre - 1 - i] * env;
      }
    }

    const tDebut = Math.max(0, quand - nPre / sr);
    const maintenant = this.estHorsLigne ? 0 : (ctx.currentTime || 0);
    const retard = Math.max(0, maintenant - tDebut);
    if (tDebut + retard >= quand - 0.02) return 0;

    const src = ctx.createBufferSource();
    src.buffer = revBuf;

    // Passe-bas ouvrant de 700 Hz → 5800 Hz pendant l'aspiration fantôme
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, tDebut);
    lp.frequency.exponentialRampToValueAtTime(5800, Math.max(tDebut + 0.05, quand - 0.01));

    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(valDebut(evt.params?.pan, 0), tDebut);

    const gSec = ctx.createGain();
    gSec.gain.setValueAtTime(Math.max(0.001, gainAmp * 0.42), tDebut);
    gSec.gain.setValueAtTime(Math.max(0.001, gainAmp * 0.42), Math.max(tDebut + 0.02, quand - 0.012));
    gSec.gain.linearRampToValueAtTime(0.0001, quand + 0.005);

    src.connect(lp);
    lp.connect(pan);
    pan.connect(gSec);
    gSec.connect(this.busSec);

    const busRev = this.obtenirBusReverbePour(evt);
    const revParam = evt.params?.reverbe;
    const revActif =
      revParam === undefined ? 1 : Math.max(valDebut(revParam, 0), valFin(revParam, 0));
    if (busRev && revActif > 0.001) {
      const revMult = revParam === undefined ? 1 : clamp(valDebut(revParam, 1), 0, 1.5);
      const gRev = ctx.createGain();
      gRev.gain.setValueAtTime(Math.max(0.001, gainAmp * 0.32 * revMult), tDebut);
      gRev.gain.linearRampToValueAtTime(0.0001, quand + 0.01);
      pan.connect(gRev);
      gRev.connect(busRev);
    }

    if (retard > 0) src.start(maintenant, retard);
    else src.start(tDebut);
    src.stop(quand + 0.03);
    return 5;
  }

  reglerVolume(v) {
    const c = Math.max(0, Math.min(1.2, v));
    this.gainMaster.gain.setTargetAtTime(c, this.ctx.currentTime || 0, 0.02);
  }

  async preparer(evenements, { onProgres = null, ceder = true } = {}) {
    // En temps réel (ceder), la main se rend au temps passé et non au compte : une réponse impulsionnelle ou un
    // long tampon ne s'ajoute plus à ses voisins dans la même tâche, et les tampons déjà fondus ne coûtent
    // aucune attente. Hors ligne, rien ne change : les mêmes tampons, dans le même ordre.
    let debut = ceder ? performance.now() : 0;
    const souffler = async () => {
      await new Promise((r) => setTimeout(r, 0));
      debut = performance.now();
    };

    // Pré-calculer aussi les RI des changements d'espace en cours de pièce (et espaces d'impact résolus)
    for (const evt of evenements) {
      if (evt.organe === 'espace' && evt.params?.espace) {
        this._obtenirBusEspace(evt.params.espace);
      }
      if (evt.espace) {
        this._obtenirBusEspace(evt.espace);
      }
      if (ceder && performance.now() - debut >= TRANCHE_MS) await souffler();
    }

    const aPreparer = evenements.filter(
      (e) =>
        e.organe === 'pluie' ||
        e.organe === 'cloche' ||
        e.organe === 'verre' ||
        e.organe === 'corde' ||
        e.organe === 'porte' ||
        e.organe === 'soupir' ||
        e.organe === 'foule' ||
        e.organe === 'spectre' ||
        e.organe === 'chimere'
    );
    const total = aPreparer.length;
    if (total === 0) {
      if (onProgres) onProgres(1);
      return;
    }

    for (let i = 0; i < total; i++) {
      const evt = aPreparer[i];
      if (evt.organe === 'pluie') preparerPluie(evt, this.ctx.sampleRate, this.cache);
      else if (evt.organe === 'cloche' || evt.organe === 'verre') preparerCloche(evt, this.ctx.sampleRate, this.cache);
      else if (evt.organe === 'corde') preparerCorde(evt, this.ctx.sampleRate, this.cache);
      else if (evt.organe === 'porte' || evt.organe === 'soupir' || evt.organe === 'foule') {
        preparerConcret(evt, this.ctx.sampleRate, this.cache);
      } else if (evt.organe === 'spectre' || evt.organe === 'chimere') {
        preparerSpectre(evt, this.ctx.sampleRate, this.cache);
      }
      if (onProgres) onProgres((i + 1) / total);
      if (ceder && performance.now() - debut >= TRANCHE_MS) await souffler();
    }
  }

  jouer(evt, quand) {
    const t = Math.max(0, quand);
    let n = 0;
    const prevBusEvt = this._busReverbeCourantEvt;
    if (evt.organe !== 'espace' && evt.espace) {
      this._busReverbeCourantEvt = this._obtenirBusEspace(evt.espace).bus;
    }
    try {
      switch (evt.organe) {
        case 'pluie':
          n = jouerPluie(this.ctx, this, evt, t);
          break;
        case 'cloche':
        case 'verre':
          n = jouerCloche(this.ctx, this, evt, t);
          break;
        case 'choeur':
          n = jouerChoeur(this.ctx, this, evt, t);
          break;
        case 'corde':
          n = jouerCorde(this.ctx, this, evt, t);
          break;
        case 'orgue':
          n = jouerOrgue(this.ctx, this, evt, t);
          break;
        case 'batterie':
          n = jouerBatterie(this.ctx, this, evt, t);
          break;
        case 'porte':
        case 'soupir':
        case 'foule':
          n = jouerConcret(this.ctx, this, evt, t);
          break;
        case 'spectre':
        case 'chimere':
          n = jouerSpectre(this.ctx, this, evt, t);
          break;
        case 'espace':
          if (evt.params?.espace) {
            this.configurerEspace(evt.params.espace);
          }
          break;
        case 'fondu': {
          const val = evt.params?.valeur;
          if (val !== undefined) {
            appliquerParam(this.gainFondu.gain, val, t, Math.max(0.02, evt.dur || 2), 1, 0, 1.5);
          }
          break;
        }
        default:
          break;
      }
    } finally {
      this._busReverbeCourantEvt = prevBusEvt;
    }
    if (n > 0) {
      this.noeudsActifs += n;
      if (!this.estHorsLigne) {
        const finMs = Math.max(200, ((t + (evt.dur || 2) + 0.5) - (this.ctx.currentTime || 0)) * 1000);
        const id = setTimeout(() => {
          this._timersNoeuds.delete(id);
          this.noeudsActifs = Math.max(0, this.noeudsActifs - n);
        }, Math.min(60000, finMs));
        this._timersNoeuds.add(id);
      }
    }
    return n;
  }

  // Coupe net la session en cours (fondu 35 ms + déconnexion de tous les bus d'espaces)
  // et prépare instantanément des bus vierges pour la prochaine session.
  couperTout() {
    const t = this.ctx.currentTime || 0;
    const ancienSec = this.busSec;
    const anciensEspaces = [...this._espacesSession.values()];

    ancienSec.gain.cancelScheduledValues(t);
    ancienSec.gain.setValueAtTime(ancienSec.gain.value, t);
    ancienSec.gain.linearRampToValueAtTime(0.0001, t + 0.035);

    for (const esp of anciensEspaces) {
      esp.bus.gain.cancelScheduledValues(t);
      esp.bus.gain.setValueAtTime(esp.bus.gain.value, t);
      esp.bus.gain.linearRampToValueAtTime(0.0001, t + 0.035);
      esp.retour.gain.cancelScheduledValues(t);
      esp.retour.gain.setValueAtTime(esp.retour.gain.value, t);
      esp.retour.gain.linearRampToValueAtTime(0.0001, t + 0.035);
    }

    setTimeout(() => {
      try {
        ancienSec.disconnect();
      } catch {
        // Déjà déconnecté
      }
      for (const esp of anciensEspaces) {
        try {
          esp.bus.disconnect();
          esp.convolver?.disconnect();
          esp.retour.disconnect();
        } catch {
          // Déjà déconnecté
        }
      }
    }, 80);

    for (const id of this._timersNoeuds) clearTimeout(id);
    this._timersNoeuds.clear();
    this.noeudsActifs = 0;

    this.gainFondu.gain.cancelScheduledValues(t);
    this.gainFondu.gain.setValueAtTime(1, t);
    const espActuel = this.espace;
    this._creerSessionBus();
    this.configurerEspace(espActuel);
  }
}

export async function rendreHorsLigne(sourceOuCompile, { sampleRate = 44100, jusqua = null, cache = null } = {}) {
  if (typeof sourceOuCompile === 'string') await apprendre(sourceOuCompile);
  const compile = typeof sourceOuCompile === 'string' ? compiler(sourceOuCompile) : sourceOuCompile;
  if (!compile.ok) {
    throw new Error(`Compilation impossible : ${compile.erreurs.map((e) => e.message).join(' ; ')}`);
  }

  const duree = Math.max(0.5, jusqua ?? compile.duree);
  const longueur = Math.ceil(duree * sampleRate);
  const offline = new OfflineAudioContext(2, longueur, sampleRate);
  const moteur = new MoteurSon(offline, { espace: compile.meta.espace, cache });

  // Inclure tout événement dont le début (ou le pré-écho causal) tombe avant la fin de l'extrait `duree`
  const utiles = compile.evenements.filter((e) => e.t - (e.preecho || 0) < duree);
  await moteur.preparer(utiles, { ceder: false });

  for (const evt of utiles) {
    moteur.jouer(evt, evt.t);
  }

  const audioBuffer = await offline.startRendering();
  return { audioBuffer, compile, duree, sampleRate };
}
