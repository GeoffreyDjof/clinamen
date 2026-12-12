// Le jeu sans fin : l'ordonnanceur du monde.
//
// Il présente à la boucle d'animation le même visage que l'ordonnanceur du concert (dont il hérite la main du
// visiteur et sa garde de « dévie 0 », la file des événements visibles, la coupure) ; mais il ne joue pas une
// pièce depuis son début : il joue la page que l'heure désigne, à partir de sa phase, prépare la suivante
// pendant qu'elle sonne, et enchaîne sans fin. L'heure lui est donnée (une fonction qui rend des millisecondes
// UTC) : il ne lit aucune horloge.
//
// Le temps du monde et celui de la carte son ne battent pas ensemble : chaque tic les rapproche. Un petit écart
// se rattrape sans bruit au bord d'une page ; un grand (onglet endormi, contexte suspendu, horloge sautée)
// est une rupture : on se recale sur l'heure, on ne rejoue pas ce qui est passé, et l'on rentre par un fondu.
// On ne met pas le monde en pause : on le quitte, et on le retrouve où il en est.

import { Ordonnanceur } from '../son/ordonnanceur.js';
import { etatDuMonde } from './horloge.js';
import { compilerPage } from './loi.js';
import { fonduDEntree } from './tissage.js';
import { creerCacheBorne } from './cache.js';

const TIC_MS = 25;
const ANTICIPATION = 0.35; // secondes ; s'élargit seule quand les tics s'espacent (onglet en arrière-plan)
const ANTICIPATION_MAX = 8;
const MARGE = 0.06; // l'heure du monde sonne ce temps après l'instant où on la lit : la première fenêtre reste propre
const RUPTURE = 0.12; // au-delà de cet écart entre l'heure et la carte son, on se recale
const RETARD_TOLERE = 0.03; // un événement en retard de moins que cela part tout de suite ; au-delà il est passé
const AVANCE_DE_PREPARATION = 0.25; // la page suivante se prépare dès le quart de la page courante
const PAUSE_ENTRE_PREPARATIONS_MS = 20;
const A_PREPARER = new Set(['pluie', 'cloche', 'verre', 'corde', 'porte', 'soupir', 'foule', 'spectre', 'chimere']);

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export class JeuSansFin extends Ordonnanceur {
  // loi : ce que rend lireLoi() ; horloge : () => millisecondes UTC ; callbacks : ceux du concert, plus
  // onPage(etat) à chaque page entamée et onRupture(ecartEnSecondes) à chaque recalage ; chrono : de quoi
  // mesurer ses propres tâches (millisecondes), si l'appelant veut les connaître.
  constructor(ctx, moteur, loi, { horloge, callbacks = {}, octetsMax, chrono = () => 0 } = {}) {
    super(ctx, moteur, { evenements: [], meta: { langue: 2 }, duree: Infinity }, callbacks);
    if (typeof horloge !== 'function') throw new TypeError('jeu sans fin : une horloge est attendue (une fonction qui rend des millisecondes UTC)');
    this.loi = loi;
    this.horloge = horloge;
    this._chrono = chrono;
    this.dureeMs = loi.dureeDePage * 1000;
    this.pages = new Map(); // numéro → { etat, compile, evenements, curseur, prepares, enPreparation }
    this.ancre = null; // { utc (ms), audio (s) } : un même instant, dans les deux temps
    this.dernierTic = null;
    this.dernierAudio = null; // l'instant de la carte son au tic précédent : s'il n'a pas bougé, elle ne bat plus
    this.pageCourante = null;
    this.journal = []; // ce qui est parti au moteur : { id, organe, utc, audio, notes, devie, vivant }
    this.compte = { joues: 0, passes: 0, ruptures: 0, pages: 0, preparations: 0, preparationMaxMs: 0, compilationMaxMs: 0 };
    this.octetsMax = octetsMax;
    this.cacheDessous = null;
    this.chaine = Promise.resolve(); // une seule préparation à la fois, un événement par tâche
  }

  etat() {
    return this.loi.etat ? this.loi.etat(this.horloge()) : etatDuMonde(this.horloge(), this.loi);
  }

  // L'instant audio d'un instant UTC, selon l'ancre.
  _audioDe(utc) {
    return this.ancre.audio + (utc - this.ancre.utc) / 1000;
  }

  // Compile une page (synchrone : quelques millisecondes) et range ses événements dans l'ordre où ils partent.
  _charger(numero) {
    if (this.pages.has(numero)) return this.pages.get(numero);
    const t0 = this._chrono();
    const { etat, compile } = compilerPage(this.loi, numero);
    this.compte.compilationMaxMs = Math.max(this.compte.compilationMaxMs, this._chrono() - t0);
    if (!compile.ok) throw new Error(`Le monde ne compile pas à la page ${numero} : ${compile.erreurs.map((e) => e.message).join(' ; ')}`);
    const debut = numero * this.dureeMs;
    const evenements = compile.evenements
      .map((e) => ({ ...e, id: `p${numero}.${e.id}`, page: numero, utc: debut + e.t * 1000, _tPlanif: e.t - (e.preecho || 0) }))
      .sort((a, b) => a._tPlanif - b._tPlanif || a.t - b.t);
    const page = { numero, etat, compile, evenements, curseur: 0, enPreparation: false };
    this.pages.set(numero, page);
    this.compte.pages++;
    return page;
  }

  // Prépare les tampons d'une page, un événement par tâche (une pluie ou un soupir coûtent 40 ms : deux de suite
  // feraient une tâche longue), dans l'ordre du temps, à partir de « depuis » (secondes dans la page).
  _preparer(numero, depuis = 0) {
    const page = this.pages.get(numero);
    if (!page || page.enPreparation) return this.chaine;
    page.enPreparation = true;
    this.chaine = this.chaine.then(async () => {
      const aFaire = page.evenements.filter((e) => A_PREPARER.has(e.organe) && e.t >= depuis).sort((a, b) => a.t - b.t);
      for (const evenement of aFaire) {
        if (this.arrete || this.pages.get(numero) !== page) return;
        await pause(PAUSE_ENTRE_PREPARATIONS_MS);
        // La pause rend la main : on a pu quitter le monde, ou un recul a pu oublier cette page (et l'heure la recréer).
        if (this.arrete || this.pages.get(numero) !== page) return;
        const t0 = this._chrono();
        await this.moteur.preparer([evenement], { ceder: false });
        this.compte.preparations++;
        this.compte.preparationMaxMs = Math.max(this.compte.preparationMaxMs, this._chrono() - t0);
      }
    });
    return this.chaine;
  }

  // Avant le premier son : compile la page de l'heure et prépare ce qui sonnera dans les premières secondes.
  // Rien ne joue encore : ces tâches peuvent être longues. Le monde, lui, n'attend pas — la phase court.
  async accorder(onProgres = null) {
    this.cacheDessous = this.moteur.cache;
    this.moteur.cache = creerCacheBorne(this.cacheDessous, this.octetsMax ? { octetsMax: this.octetsMax } : undefined);
    const maintenant = this.horloge();
    const page = this._charger(Math.floor(maintenant / this.dureeMs));
    const phase = (maintenant - page.numero * this.dureeMs) / 1000;
    const proches = page.evenements.filter((e) => A_PREPARER.has(e.organe) && e.t >= phase && e.t < phase + 9);
    for (let i = 0; i < proches.length; i++) {
      await this.moteur.preparer([proches[i]], { ceder: false });
      if (onProgres) onProgres((i + 1) / proches.length);
      await pause(0);
      if (this.arrete) return;
    }
    if (onProgres) onProgres(1);
  }

  demarrer() {
    if (this.enCours) return;
    if (!this.cacheDessous) {
      this.cacheDessous = this.moteur.cache;
      this.moteur.cache = creerCacheBorne(this.cacheDessous, this.octetsMax ? { octetsMax: this.octetsMax } : undefined);
    }
    this.fileVisuelle = [];
    this.fini = false;
    this.enPause = false;
    this.enCours = true;
    this.arrete = false;
    this.dernierAudio = null;
    this.tDepart = this.ctx.currentTime + 0.06;
    // L'accordage a pu finir dans la page suivante : on oublie la sienne et l'on charge celle de l'heure, pour que
    // l'ancrage lui rende sa lumière (sans un éclair de la page d'avant).
    const numero = Math.floor(this.horloge() / this.dureeMs);
    for (const n of this.pages.keys()) if (n < numero) this.pages.delete(n);
    this._charger(numero);
    this._ancrer(true);
    this._tic();
    this.timer = setInterval(() => this._tic(), TIC_MS);
  }

  // Pose l'ancre sur l'instant présent. À l'entrée (ou après une rupture) : fondu, et rien de ce qui est passé.
  _ancrer(entree, dureeDuFondu = 3) {
    const utc = this.horloge();
    const audio = this.ctx.currentTime + MARGE;
    this.ancre = { utc, audio };
    if (!entree) return;
    this.moteur.jouer(fonduDEntree(dureeDuFondu), audio);
    for (const page of this.pages.values()) {
      while (page.curseur < page.evenements.length && page.evenements[page.curseur].utc < utc) {
        const passe = page.evenements[page.curseur++];
        // Ce qui règle la lumière ne sonne pas : on en retrouve l'état.
        if (passe.organe === 'lumiere' && passe.dur === 0) this.fileVisuelle.push({ ...passe, t: audio - this.tDepart });
        else this.compte.passes++;
      }
    }
  }

  // L'heure de la machine a reculé : ce qui était passé ne l'est plus. Les pages redevenues à venir sont oubliées
  // (recompilées et préparées quand leur heure reviendra, entières) ; les autres repartent de leur début, et
  // l'ancrage qui suit les remet à l'heure corrigée, lumière comprise. Ce qui avait déjà sonné depuis cette heure
  // sonne de nouveau : c'est ce que la page fait entendre à cette heure.
  _reculer(utc) {
    const numero = Math.floor(utc / this.dureeMs);
    for (const [n, page] of this.pages) {
      if (n > numero) this.pages.delete(n);
      else page.curseur = 0;
    }
  }

  _tic() {
    if (!this.enCours || this.enPause) return;
    const utc = this.horloge();
    const audio = this.ctx.currentTime;

    // La carte son ne bat plus (contexte suspendu, session audio interrompue) : que l'heure avance ou recule, on ne
    // recale ni ne planifie rien sur un instant figé — tout s'y entasserait et partirait d'un bloc à la reprise.
    // La reprise fera une seule rupture : on retrouvera le monde où il en est, sans rejouer ce qui est passé.
    const figee = this.dernierAudio !== null && audio <= this.dernierAudio;
    this.dernierAudio = audio;
    if (figee) {
      this.dernierTic = utc;
      return;
    }

    // L'heure et la carte son s'accordent-elles encore ?
    const ecart = audio + MARGE - this._audioDe(utc);
    if (Math.abs(ecart) > RUPTURE) {
      this.compte.ruptures++;
      // Ce que le moteur tient encore sous l'ancienne ancre n'est plus à l'heure : on le coupe, et ses images avec.
      // Les pages repartent de leur début : l'ancrage passe ce qui est passé (et en redit la lumière), le tic renvoie
      // ce qui reste à venir — y compris ce que la coupure vient de faire taire avant qu'il ne sonne.
      this.moteur.couperTout();
      this.fileVisuelle = [];
      if (ecart > 0) this._reculer(utc);
      else for (const page of this.pages.values()) page.curseur = 0;
      // La page de l'heure est ancrée avec les autres : elle retrouve sa lumière, comme à l'entrée.
      this._charger(Math.floor(utc / this.dureeMs));
      this._ancrer(true, 1.5);
      if (this.cb.onRupture) this.cb.onRupture(ecart);
    }

    // Tics espacés (onglet ralenti) : on regarde plus loin, pour que rien ne s'affame.
    const depuisLeDernier = this.dernierTic === null ? 0 : (utc - this.dernierTic) / 1000;
    this.dernierTic = utc;
    const horizon = Math.max(ANTICIPATION, Math.min(ANTICIPATION_MAX, 2.5 * depuisLeDernier));

    const numero = Math.floor(utc / this.dureeMs);
    const courante = this._charger(numero);
    if (this.pageCourante !== numero) {
      // Bord de page : un petit écart d'horloges se rattrape ici, sans bruit (rien n'est encore planifié au-delà).
      if (this.pageCourante !== null && Math.abs(ecart) <= RUPTURE) this._ancrer(false);
      this.pageCourante = numero;
      if (this.cb.onPage) this.cb.onPage(courante.etat);
      // La page où l'on entre n'a de prêt que ses premières secondes : le reste se prépare en jouant.
      this._preparer(numero, (utc - numero * this.dureeMs) / 1000);
    }
    const phase = (utc - numero * this.dureeMs) / 1000;
    if (phase >= this.loi.dureeDePage * AVANCE_DE_PREPARATION && !this.pages.has(numero + 1)) {
      this._charger(numero + 1);
      this._preparer(numero + 1);
    }

    // Une page passée reste le temps d'envoyer ce qu'elle porte encore (une collision née près de son bord lui
    // appartient, et peut commencer après lui), puis s'oublie.
    const passees = [];
    for (const [n, page] of this.pages) {
      if (n >= numero) continue;
      if (page.curseur >= page.evenements.length) this.pages.delete(n);
      else passees.push(page);
    }
    let ajoute = false;
    const limite = audio + horizon;
    for (const page of [...passees, courante, this.pages.get(numero + 1)]) {
      if (!page) continue;
      this.compile = page.compile; // la garde de « dévie 0 » lit la langue de la page
      while (page.curseur < page.evenements.length) {
        const brut = page.evenements[page.curseur];
        const quand = this._audioDe(brut.utc);
        if (quand - (brut.preecho || 0) > limite) break;
        page.curseur++;
        if (quand < audio - RETARD_TOLERE) {
          this.compte.passes++;
          continue;
        }
        const evenement = this._appliquerEcartVivant(brut);
        const tAudio = Math.max(audio + 0.005, quand);
        this.moteur.jouer(evenement, tAudio);
        this.compte.joues++;
        this.journal.push({
          id: brut.id,
          organe: brut.organe,
          utc: brut.utc,
          audio: tAudio,
          notes: brut.notes?.length ?? 0,
          devie: brut.params?.devie,
          vivant: Boolean(evenement.ecart?.vivant),
        });
        if (this.journal.length > 4000) this.journal.splice(0, 1000);
        this.fileVisuelle.push({ ...evenement, t: tAudio - this.tDepart });
        ajoute = true;
      }
    }
    if (ajoute) this.fileVisuelle.sort((a, b) => a.t - b.t);
    // Onglet caché : personne ne vide la file des événements visibles. Elle ne grossit pas sans borne.
    if (this.fileVisuelle.length > 600) this.fileVisuelle.splice(0, this.fileVisuelle.length - 300);
  }

  arreter() {
    this.arrete = true;
    if (this.cacheDessous) {
      this.moteur.cache = this.cacheDessous;
      this.cacheDessous = null;
    }
    this.pages.clear();
    super.arreter();
  }
}
