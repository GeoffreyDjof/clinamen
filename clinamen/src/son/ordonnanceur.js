// Ordonnanceur temps réel : anticipation 0,20 s, tic 25 ms, synchronisation audio/lumière,
// pause/reprise via AudioContext.suspend/resume, et écart vivant alimenté par le pointeur humain.

import { midiVersHz } from '../solfege.js';

const ANTICIPATION_SEC = 0.25;
const TIC_MS = 25;

// « dévie 0 » : zéro écrit tel quel, ou rampe de zéro à zéro.
function estDestin(devie) {
  if (devie && typeof devie === 'object') return devie.de === 0 && devie.a === 0;
  return devie === 0;
}

export class Ordonnanceur {
  constructor(ctx, moteur, compile, callbacks = {}) {
    this.ctx = ctx;
    this.moteur = moteur;
    this.compile = compile;
    this.cb = callbacks;

    // Tri par instant de planification (t - preecho) afin que les pré-échos de l'anti-cathédrale démarrent en temps réel
    this.evenements = (compile.evenements || [])
      .map((e) => ({ ...e, _tPlanif: Math.max(0, e.t - (e.preecho || 0)) }))
      .sort((a, b) => a._tPlanif - b._tPlanif || a.t - b.t);
    this.cursor = 0;
    this.fileVisuelle = [];
    this.tDepart = 0;
    this.enCours = false;
    this.enPause = false;
    this.fini = false;
    this.timer = null;

    // Écart vivant (énergie du pointeur humain en direct ; Math.random autorisé ici seulement)
    this.vivant = { energie: 0, nx: 0.5, ny: 0.5 };
  }

  definirVivant(energie, nx = 0.5, ny = 0.5) {
    this.vivant.energie = Math.max(0, Math.min(1.5, energie));
    this.vivant.nx = nx;
    this.vivant.ny = ny;
  }

  tempsCourant() {
    if (!this.enCours) return 0;
    return Math.max(0, this.ctx.currentTime - this.tDepart);
  }

  demarrer() {
    if (this.enCours) return;
    this.cursor = 0;
    this.fileVisuelle = [];
    this.fini = false;
    this.enPause = false;
    this.enCours = true;
    // Petit décalage initial de 60 ms pour laisser la première fenêtre propre
    this.tDepart = this.ctx.currentTime + 0.06;
    this._tic();
    this.timer = setInterval(() => this._tic(), TIC_MS);
  }

  async basculerPause() {
    if (!this.enCours || this.fini) return this.enPause;
    if (this.enPause) {
      await this.ctx.resume();
      if (!this.enCours) return false;
      this.enPause = false;
    } else {
      await this.ctx.suspend();
      if (!this.enCours) {
        await this.ctx.resume().catch(() => {});
        return false;
      }
      this.enPause = true;
    }
    return this.enPause;
  }

  _appliquerEcartVivant(evt) {
    const en = this.vivant.energie;
    if (en < 0.04 || !evt.notes || evt.notes.length === 0) return evt;
    if (evt.organe === 'fondu' || evt.organe === 'lumiere' || evt.organe === 'clinamen') return evt;
    // Langue 2 : « dévie 0 » est la part du destin. Ni le clinamen ni la main du spectateur ne la touchent
    // (les fantômes d'un halo sont compilés « dévie 0 »). La première langue garde son comportement.
    if (this.compile.meta?.langue === 2 && estDestin(evt.params?.devie)) return evt;

    // Écart vivant en temps réel (seul endroit où Math.random est permis)
    if (Math.random() > Math.min(0.85, en * 0.65)) return evt;

    const deltaCents = (Math.random() * 2 - 1) * 32 * Math.min(1, en);
    const panHumain = (this.vivant.nx * 2 - 1) * 0.65;
    const notes = evt.notes.map((n) => {
      const midi = n.midi + deltaCents / 100;
      return {
        ...n,
        midi,
        hz: midiVersHz(midi),
        cents: Math.round(((n.cents || 0) + deltaCents) * 10) / 10,
        devie: true,
      };
    });
    const params = {
      ...evt.params,
      pan: evt.params?.pan !== undefined ? evt.params.pan : panHumain,
    };
    return {
      ...evt,
      notes,
      params,
      ecart: {
        ...evt.ecart,
        cents: Math.round(((evt.ecart?.cents || 0) + deltaCents) * 10) / 10,
        devie: true,
        vivant: true,
      },
    };
  }

  _tic() {
    if (!this.enCours || this.enPause) return;
    const t = this.tempsCourant();
    const horizon = t + ANTICIPATION_SEC;

    let ajouteVisuel = false;
    while (this.cursor < this.evenements.length && this.evenements[this.cursor]._tPlanif <= horizon) {
      const brut = this.evenements[this.cursor++];
      const evt = this._appliquerEcartVivant(brut);
      const tAudio = Math.max(this.ctx.currentTime + 0.005, this.tDepart + evt.t);
      this.moteur.jouer(evt, tAudio);
      if (evt.preecho && evt.preecho >= 0.2) {
        this.fileVisuelle.push({
          ...evt,
          t: Math.max(0, evt.t - evt.preecho),
          _estPreEchoVisuel: true,
        });
      }
      this.fileVisuelle.push(evt);
      ajouteVisuel = true;
    }
    if (ajouteVisuel) {
      this.fileVisuelle.sort((a, b) => a.t - b.t);
    }

    // Détection de fin de pièce
    if (!this.fini && this.cursor >= this.evenements.length && t >= (this.compile.duree || 0) + 0.6) {
      this.fini = true;
      if (this.cb.onFin) this.cb.onFin();
    }
  }

  // Consommé à chaque frame d'animation à l'instant exact où le son retentit
  extraireVisuels() {
    if (!this.enCours || this.enPause) return [];
    const t = this.tempsCourant();
    const prets = [];

    while (this.fileVisuelle.length > 0 && this.fileVisuelle[0].t <= t + 0.01) {
      const evt = this.fileVisuelle.shift();
      prets.push(evt);
      if (evt.organe === 'section' && evt.texte && this.cb.onSection) {
        this.cb.onSection(evt.texte, evt);
      } else if (evt.organe === 'pensee' && evt.texte && this.cb.onPensee) {
        this.cb.onPensee(evt.texte, evt.dur || 4, evt);
      }
      if (evt.ligne && this.cb.onLigneActive) {
        this.cb.onLigneActive(evt);
      }
    }
    return prets;
  }

  // La pièce a tout joué : le tic s'arrête, et ce qui sonne encore sonne jusqu'au bout (« arreter », lui, coupe tout).
  // Le temps de la pièce continue de courir ; « arreter » reste possible ensuite.
  reposer() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  arreter() {
    this.enCours = false;
    this.enPause = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.fileVisuelle = [];
    this.moteur.couperTout();
  }
}
