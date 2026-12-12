// Écran 4 : Jeu libre — instrument vivant réagissant à la main, au clavier, aux mots tapés,
// aux 5 gestes tactiles abstraits, à la morphogenèse Gray-Scott (Corail) et au Mode Aéronef.
// Glisser = courber la pluie ; clic = collision cloche ; maintien = voix/spectre ;
// 2 doigts ou molette = dilater α ; balayage vif = mitose ; arrêt long + relâche = puits & fronde ;
// Alt+G / F3 = Corail Gray-Scott ; Alt+A / F2 = Mode Aéronef (1 doigt, souffle, 1 bouton, manette) ;
// Alt+D / F4 = Duo : la main joue (cloche, accords), une loi répond au verre (src/duo/duo.js) ; Alt+P = sa partition.

import { gammeMode, accordDegre, midiVersHz, hzVersMidi, midiVersNom } from '../solfege.js';
import { phonetiser } from '../langue/phonetique.js';
import { FORMANTS_VOYELLES } from '../son/fonderie.js';
import { preparerModalNote } from '../son/organes/cloche.js';
import { couleurNote } from '../lumiere/synesthesie.js';
import { SystemeTactile, GrilleTuringSpectrale } from '../lumiere/tactile.js';
import { MoteurAeronef, CANAUX_AERONEF } from '../son/aeronef.js';
import { creerDuo, SILENCE_S, MARGE_S, DUREE_MAX_S } from '../duo/duo.js';
import { creerPartitionVivante } from './partition.js';

const VOYELLES_CONTINUUM = ['ou', 'o', 'a', 'è', 'é', 'i'];
const MODES_LIBRES = [
  { tonique: 2, nom: 'dorien', label: 'Ré dorien', espace: 'cathedrale', teinteCorail: 0.46 },
  { tonique: 9, nom: 'lydien', label: 'La lydien', espace: 'cathedrale', teinteCorail: 0.14 },
  { tonique: 4, nom: 'éolien', label: 'Mi éolien', espace: 'stade', teinteCorail: 0.62 },
  { tonique: 7, nom: 'pentatonique', label: 'Sol pentatonique', espace: 'abime', teinteCorail: 0.34 },
  { tonique: 9, nom: 'lydien', label: 'La spectral (φ · Alchimie)', espace: 'alchimie', spectral: true, teinteCorail: 0.24 },
];

const LABELS_GESTE = {
  repos: '',
  caresse: 'Caresse laminaire',
  turbulence: 'Rebrousse-poil · turbulence',
  chaleur: 'Chaleur de Boltzmann',
  gravite: 'Puits de gravité · relâchez pour fronde',
  mitose: 'Mitose contrapuntique',
  dilatation: 'Dilatation spectrale',
  tremblement: 'Tremblement → clinamen doré',
};

export function monterJeuLibre(conteneur, app, options = {}) {
  const el = document.createElement('section');
  el.className = 'ecran jeu-libre';
  el.setAttribute('aria-label', 'Jeu libre');
  el.innerHTML = `
    <div class="jeu-geste-badge" aria-live="polite"></div>
    <div class="aeronef-barre" hidden role="region" aria-label="Mode Aéronef">
      <div class="aeronef-entete">
        <span class="aeronef-titre">Mode Aéronef</span>
        <span class="aeronef-note-live" aria-live="polite">Zéro fausse note</span>
      </div>
      <div class="aeronef-canaux" role="group" aria-label="Canal d'expression">
        <button type="button" class="aeronef-pill actif" data-canal="doigt" aria-pressed="true">1 Doigt</button>
        <button type="button" class="aeronef-pill" data-canal="souffle" aria-pressed="false">Souffle</button>
        <button type="button" class="aeronef-pill" data-canal="contacteur" aria-pressed="false">1 Bouton</button>
        <button type="button" class="aeronef-pill" data-canal="manette" aria-pressed="false">Manette</button>
      </div>
      <div class="aeronef-statut" aria-live="polite">Touchez l’écran ou laissez la main trembler : chaque geste dévie la lumière.</div>
    </div>
    <button type="button" class="aeronef-contacteur" data-cmd="contacteur-appui" hidden aria-label="Contacteur unique : appuyer pour changer de couleur, maintenir pour chanter">
      <span class="contacteur-titre">Toucher · Maintenir</span>
      <span class="contacteur-sous">1 bouton ou barre Espace</span>
    </button>
    <div class="jeu-mots" aria-live="polite"></div>
    <div class="duo-loi" aria-hidden="true" hidden></div>
    <div class="jeu-bandeau">
      <div class="jeu-guides">
        <div><strong>Jeu libre</strong> · <span class="jeu-mode">Ré dorien</span></div>
        <div class="mono">Clic : collision · Maintien : voix · 2 doigts/Molette : α · Balayage : mitose · Lettres : chanter · 1–7 : orgue · Alt+D : duo</div>
        <div class="jeu-duo-statut" hidden aria-live="polite"></div>
      </div>
      <div class="jeu-mobile-outils">
        <input type="text" class="champ-voix-mobile" placeholder="Chanter un mot…" aria-label="Taper un mot à chanter">
        <button type="button" class="cmd-btn" data-cmd="corail" aria-pressed="false">Corail (Alt+G)</button>
        <button type="button" class="cmd-btn" data-cmd="aeronef" aria-pressed="false">Aéronef (Alt+A)</button>
        <button type="button" class="cmd-btn" data-cmd="duo" aria-pressed="false">Duo (Alt+D)</button>
        <button type="button" class="cmd-btn" data-cmd="duo-partition" aria-pressed="false" hidden>Partition (Alt+P)</button>
        <button type="button" class="cmd-btn" data-cmd="duo-telecharger" hidden>Télécharger</button>
        <button type="button" class="cmd-btn" data-cmd="mode">Mode</button>
        <button type="button" class="cmd-btn" data-cmd="retour">Répertoire (Échap)</button>
      </div>
    </div>
  `;
  conteneur.appendChild(el);

  const motsEl = el.querySelector('.jeu-mots');
  const modeLabelEl = el.querySelector('.jeu-mode');
  const champMobile = el.querySelector('.champ-voix-mobile');
  const gesteBadgeEl = el.querySelector('.jeu-geste-badge');
  const aeronefBarreEl = el.querySelector('.aeronef-barre');
  const aeronefStatutEl = el.querySelector('.aeronef-statut');
  const aeronefNoteEl = el.querySelector('.aeronef-note-live');
  const btnContacteur = el.querySelector('[data-cmd="contacteur-appui"]');
  const btnCorail = el.querySelector('[data-cmd="corail"]');
  const btnAeronef = el.querySelector('[data-cmd="aeronef"]');
  const btnsCanaux = [...el.querySelectorAll('.aeronef-pill')];
  const btnDuo = el.querySelector('[data-cmd="duo"]');
  const btnDuoPartition = el.querySelector('[data-cmd="duo-partition"]');
  const btnDuoTelecharger = el.querySelector('[data-cmd="duo-telecharger"]');
  const duoStatutEl = el.querySelector('.jeu-duo-statut');
  const loiDuoEl = el.querySelector('.duo-loi');

  let demonte = false;
  let idxMode = 0;
  let ctx = null;
  let moteur = null;
  let appuiContacteur = null;
  let majMaintenue = false;
  let altMaintenue = false;
  let voixTenue = null;
  let spectreTenu = null;
  let timerMaintien = null;
  let pointeurActif = false;
  let pointeurPos = { nx: 0.5, ny: 0.5 };
  let tamponTexte = '';
  let timerTexte = null;
  let timerDissout = null;

  // Corps tactile, morphogenèse Gray-Scott & Mode Aéronef
  const tactile = new SystemeTactile({ alphaInitial: 1.0 });
  const grilleTuring = new GrilleTuringSpectrale();
  let corailActif = false;
  let corailDesactiveManuellement = false;
  let aeronefActif = false;
  let canalAeronef = CANAUX_AERONEF.includes(options.canal) ? options.canal : 'doigt';
  let moteurAeronef = null;
  let pointeurAeronef = false;
  let gesteCourant = 'repos';
  let derniereBoucleMs = performance.now();
  let rafId = 0;
  let accumCatalyseur = 0;
  let accumHaloAero = 0;

  // Duo : la partition qui grandit. L'horloge du duo est celle du son ; son zéro, la première note de la main.
  let duo = null;
  let duoActif = false;
  let duoOrigine = null;
  let timerDuo = null;
  let timerFinDuo = null;
  let derniereCompilationMs = 0;
  let reponsesJouees = 0;
  let reponsesProgrammees = 0;
  let partitionDuo = null;
  const timersDuo = new Set();
  let loiDuo = null; // la loi dessinée : celle du dernier tour qui tire
  let traitsLoi = []; // un trait par possible (null pour le silence, qui n'a pas de hauteur)
  let traitDore = -1;

  app.scene.reinitialiser(7);
  app.scene.particules.etat.clinamen = 0.28;
  requestAnimationFrame(() => el.classList.add('actif'));

  function modeActuel() {
    return MODES_LIBRES[idxMode];
  }

  function gammeActuelle() {
    const m = modeActuel();
    return gammeMode(m.tonique, m.nom, 48, 84);
  }

  async function prechaufferMode() {
    if (!ctx || !moteur) return;
    const gamme = gammeActuelle();
    for (let i = 0; i < gamme.length; i++) {
      if (demonte) return;
      const midi = gamme[i];
      preparerModalNote('cloche', { midi, hz: midiVersHz(midi) }, 1, {}, ctx.sampleRate, moteur.cache);
      if (i % 3 === 2) await new Promise((r) => setTimeout(r, 0));
    }
  }

  function reprendreAudio() {
    if (ctx?.state === 'suspended') return ctx.resume();
  }

  async function assurerMoteurAudio() {
    if (!moteur) {
      ({ ctx, moteur } = app.preparerAudio(modeActuel().espace));
      moteur.gainFondu.gain.cancelScheduledValues(ctx.currentTime);
      moteur.gainFondu.gain.setValueAtTime(1, ctx.currentTime);
      prechaufferMode();
    }
    await reprendreAudio();
  }

  assurerMoteurAudio();
  el.addEventListener('click', reprendreAudio, true);

  function creerMoteurAeronef(avecMicro = true) {
    if (demonte || !ctx || !moteur || moteurAeronef) return moteurAeronef;
    const m = modeActuel();
    moteurAeronef = new MoteurAeronef(ctx, moteur, {
      tonique: m.tonique,
      nomMode: m.nom,
      canal: canalAeronef,
    });
    if (avecMicro && canalAeronef === 'souffle') {
      moteurAeronef.activerMicro().then(() => majStatutAeronef());
    }
    return moteurAeronef;
  }

  function libererPointeurAeronef() {
    if (!pointeurAeronef) return;
    pointeurAeronef = false;
    app.scene.particules.definirPointeur(pointeurPos.nx, pointeurPos.ny, pointeurActif);
  }

  function detruireMoteurAeronef() {
    libererPointeurAeronef();
    if (moteurAeronef) {
      moteurAeronef.detruire();
      moteurAeronef = null;
    }
  }

  function majStatutAeronef() {
    if (!aeronefActif) return;
    btnContacteur.hidden = canalAeronef !== 'contacteur';
    if (canalAeronef === 'doigt') {
      aeronefStatutEl.textContent = '1 doigt ou main qui tremble : le tremblement devient clinamen doré · zéro fausse note.';
    } else if (canalAeronef === 'souffle') {
      const etat = moteurAeronef?.etatMicro || 'inactif';
      if (etat === 'actif') {
        aeronefStatutEl.textContent = 'Micro calibré sans retour enceinte · soufflez doucement pour faire chanter le corail.';
      } else if (etat === 'demande') {
        aeronefStatutEl.textContent = 'Autorisez le micro pour jouer au souffle (ou touchez directement l’écran).';
      } else if (etat === 'indisponible') {
        aeronefStatutEl.textContent = 'Micro indisponible ici — touchez l’écran ou choisissez 1 Bouton.';
      } else {
        aeronefStatutEl.textContent = 'Soufflez vers le micro pour animer l’organisme sonore.';
      }
    } else if (canalAeronef === 'contacteur') {
      aeronefStatutEl.textContent = '1 seul bouton (ou Espace) : appui bref = fleur harmonique, appui long = chant & gravité.';
    } else if (canalAeronef === 'manette') {
      const statut = moteurAeronef?.manetteConnectee
        ? `Manette active (${moteurAeronef.nomManette.slice(0, 28)}) : stick = lumière, gâchette = souffle.`
        : 'Branchez une manette et bougez un stick ou une gâchette (zone morte douce).';
      if (aeronefStatutEl.textContent !== statut) aeronefStatutEl.textContent = statut;
    }
  }

  function basculerCorail(forceEtat = undefined, manuel = true) {
    const cible = forceEtat !== undefined ? Boolean(forceEtat) : !corailActif;
    corailActif = cible;
    if (manuel && !cible) corailDesactiveManuellement = true;
    if (cible) corailDesactiveManuellement = false;
    btnCorail.classList.toggle('actif', corailActif);
    btnCorail.setAttribute('aria-pressed', String(corailActif));
    if (corailActif) {
      grilleTuring.reinitialiserGerme();
      app.scene.definirMorphogenese(true, {
        feed: 0.037,
        kill: 0.060,
        teinte: modeActuel().teinteCorail,
        force: 0.92,
        reinitialiser: true,
      });
    } else {
      app.scene.definirMorphogenese(false);
      if (spectreTenu) appliquerProfilTenu(null);
    }
    return corailActif;
  }

  async function definirCanalAeronef(canal, avecMicro = true) {
    const cible = CANAUX_AERONEF.includes(canal) ? canal : 'doigt';
    if (canalAeronef !== cible) annulerContacteur();
    canalAeronef = cible;
    for (const b of btnsCanaux) {
      const actif = b.dataset.canal === cible;
      b.classList.toggle('actif', actif);
      b.setAttribute('aria-pressed', String(actif));
    }
    if (aeronefActif) {
      await assurerMoteurAudio();
      if (demonte || !aeronefActif || canalAeronef !== cible) return canalAeronef;
      if (!moteurAeronef) creerMoteurAeronef(avecMicro);
      if (moteurAeronef) {
        await moteurAeronef.definirCanal(cible, avecMicro);
      }
      majStatutAeronef();
    }
    return canalAeronef;
  }

  async function basculerAeronef(forceEtat = undefined, avecMicro = true) {
    const cible = forceEtat !== undefined ? Boolean(forceEtat) : !aeronefActif;
    aeronefActif = cible;
    el.classList.toggle('mode-aeronef', aeronefActif);
    aeronefBarreEl.hidden = !aeronefActif;
    btnContacteur.hidden = !(aeronefActif && canalAeronef === 'contacteur');
    btnAeronef.classList.toggle('actif', aeronefActif);
    btnAeronef.setAttribute('aria-pressed', String(aeronefActif));

    if (aeronefActif) {
      arreterVoixTenue();
      if (!corailActif && !corailDesactiveManuellement) {
        basculerCorail(true, false);
      }
      const audioPret = assurerMoteurAudio();
      creerMoteurAeronef(avecMicro);
      await audioPret;
      if (demonte || !aeronefActif) return aeronefActif;
      majStatutAeronef();
    } else {
      annulerContacteur();
      detruireMoteurAeronef();
    }
    return aeronefActif;
  }

  function deposerCatalyseurPartout(nx, ny, rayon = 0.075, dose = 0.85) {
    if (!corailActif) return;
    grilleTuring.deposerCatalyseur(nx, ny, rayon, dose);
    app.scene.deposerCatalyseur(nx, ny, rayon, dose);
  }

  function noteSelonY(ny, min = 48, max = 84) {
    const m = modeActuel();
    const g = gammeMode(m.tonique, m.nom, min, max);
    const idx = Math.max(0, Math.min(g.length - 1, Math.floor((1 - ny) * g.length)));
    const midi = g[idx] ?? 62;
    return { nom: midiVersNom(midi), midi, hz: midiVersHz(midi), cents: 0, dt: 0, devie: true };
  }

  // --- Voix tenue continue pendant un appui long (voyelle selon x, hauteur selon y) ---
  function demarrerVoixTenue(nx, ny) {
    if (!ctx || !moteur || voixTenue || aeronefActif) return;
    const t = ctx.currentTime;
    const note = noteSelonY(ny, 50, 76);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(note.hz, t);

    const vib = ctx.createOscillator();
    vib.frequency.setValueAtTime(5.4, t);
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, t);
    vibG.gain.linearRampToValueAtTime(28, t + 0.6);
    vib.connect(vibG);
    vibG.connect(osc.detune);

    const glotte = ctx.createBiquadFilter();
    glotte.type = 'lowpass';
    glotte.frequency.setValueAtTime(2900, t);
    osc.connect(glotte);

    const som = ctx.createGain();
    const f1 = ctx.createBiquadFilter();
    const f2 = ctx.createBiquadFilter();
    const f3 = ctx.createBiquadFilter();
    f1.type = f2.type = f3.type = 'bandpass';
    const g1 = ctx.createGain(); g1.gain.value = 1.0;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    const g3 = ctx.createGain(); g3.gain.value = 0.25;

    glotte.connect(f1); f1.connect(g1); g1.connect(som);
    glotte.connect(f2); f2.connect(g2); g2.connect(som);
    glotte.connect(f3); f3.connect(g3); g3.connect(som);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.36, t + 0.14);

    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime((nx * 2 - 1) * 0.6, t);

    const rev = ctx.createGain();
    rev.gain.setValueAtTime(0.55, t);

    som.connect(env);
    env.connect(pan);
    pan.connect(moteur.busSec);
    pan.connect(rev);
    rev.connect(moteur.busReverbe);

    osc.start(t);
    vib.start(t);
    voixTenue = { osc, vib, f1, f2, f3, env, pan, midi: note.midi };
    majVoixTenue(nx, ny);
  }

  function majVoixTenue(nx, ny) {
    if (!voixTenue || !ctx) return;
    const t = ctx.currentTime;
    const note = noteSelonY(ny, 50, 76);
    voixTenue.midi = note.midi;
    voixTenue.osc.frequency.setTargetAtTime(note.hz, t, 0.04);
    voixTenue.pan.pan.setTargetAtTime((nx * 2 - 1) * 0.65, t, 0.04);

    // Interpolation continue entre les voyelles ou → o → a → è → é → i
    const pos = Math.max(0, Math.min(1, nx)) * (VOYELLES_CONTINUUM.length - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(VOYELLES_CONTINUUM.length - 1, i0 + 1);
    const frac = pos - i0;
    const a = FORMANTS_VOYELLES[VOYELLES_CONTINUUM[i0]];
    const b = FORMANTS_VOYELLES[VOYELLES_CONTINUUM[i1]];
    const v1 = a[0] + (b[0] - a[0]) * frac;
    const v2 = a[1] + (b[1] - a[1]) * frac;
    const v3 = a[2] + (b[2] - a[2]) * frac;

    voixTenue.f1.frequency.setTargetAtTime(v1, t, 0.035);
    voixTenue.f1.Q.setTargetAtTime(v1 / 80, t, 0.035);
    voixTenue.f2.frequency.setTargetAtTime(v2, t, 0.035);
    voixTenue.f2.Q.setTargetAtTime(v2 / 100, t, 0.035);
    voixTenue.f3.frequency.setTargetAtTime(v3, t, 0.035);
    voixTenue.f3.Q.setTargetAtTime(v3 / 140, t, 0.035);

    // Émettre un voile lumineux à la position de la main
    const cn = couleurNote(note.midi, 0.72);
    const aspect = app.scene.particules.aspect;
    app.scene.particules.emettre({
      x: (nx * 2 - 1) * aspect,
      y: 1 - ny * 2,
      vx: 0,
      vy: 0.04,
      r: cn.r,
      g: cn.g,
      b: cn.b,
      a: 0.045,
      size: 0.26 * cn.echelleTaille,
      kind: 2,
      vie: 1.2,
    });
  }

  function arreterVoixTenue() {
    if (voixTenue && ctx) {
      const v = voixTenue;
      voixTenue = null;
      const t = ctx.currentTime;
      v.env.gain.cancelScheduledValues(t);
      v.env.gain.setTargetAtTime(0.0001, t, 0.07);
      v.osc.stop(t + 0.35);
      v.vib.stop(t + 0.35);
    }
    if (spectreTenu && ctx) {
      const sp = spectreTenu;
      spectreTenu = null;
      const t = ctx.currentTime;
      sp.env.gain.cancelScheduledValues(t);
      sp.env.gain.setTargetAtTime(0.0001, t, 0.09);
      for (const p of sp.partiels) p.osc.stop(t + 0.45);
    }
  }

  // --- Organisme spectral interactif à 20 partiels : Y ou α tactile étire, X glisse les formants ---
  function demarrerSpectreTenu(nx, ny) {
    if (!ctx || !moteur || spectreTenu || aeronefActif) return;
    const t = ctx.currentTime;
    const f0 = midiVersHz(36 + (modeActuel().tonique % 12));
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.28, t + 0.18);

    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime((nx * 2 - 1) * 0.55, t);
    const rev = ctx.createGain();
    rev.gain.setValueAtTime(0.62, t);

    env.connect(pan);
    pan.connect(moteur.busSec);
    pan.connect(rev);
    rev.connect(moteur.busReverbe);

    const partiels = [];
    for (let k = 1; k <= 20; k++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * k, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5 / k, t);
      osc.connect(g);
      g.connect(env);
      osc.start(t);
      partiels.push({ k, osc, g });
    }

    spectreTenu = { f0, partiels, env, pan };
    majSpectreTenu(nx, ny);
  }

  function majSpectreTenu(nx, ny) {
    if (!spectreTenu || !ctx) return;
    const t = ctx.currentTime;
    const alphaY = 0.72 + (1 - Math.max(0, Math.min(1, ny))) * 1.13;
    const alpha = Math.abs(tactile.alpha - 1.0) > 0.04 ? tactile.alpha : alphaY;
    const pos = Math.max(0, Math.min(1, nx)) * (VOYELLES_CONTINUUM.length - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(VOYELLES_CONTINUUM.length - 1, i0 + 1);
    const frac = pos - i0;
    const vA = FORMANTS_VOYELLES[VOYELLES_CONTINUUM[i0]];
    const vB = FORMANTS_VOYELLES[VOYELLES_CONTINUUM[i1]];
    const f1 = vA[0] + (vB[0] - vA[0]) * frac;
    const f2 = vA[1] + (vB[1] - vA[1]) * frac;
    const f3 = vA[2] + (vB[2] - vA[2]) * frac;

    spectreTenu.pan.pan.setTargetAtTime((nx * 2 - 1) * 0.6, t, 0.04);
    const aspect = app.scene.particules.aspect;
    const nyq = ctx.sampleRate * 0.44;
    const profil = corailActif ? grilleTuring.profilSpectral(20) : null;

    for (let idx = 0; idx < spectreTenu.partiels.length; idx++) {
      const p = spectreTenu.partiels[idx];
      const fk = Math.min(nyq, spectreTenu.f0 * Math.pow(p.k, alpha));
      p.osc.frequency.setTargetAtTime(fk, t, 0.03);
      const lf = Math.log(Math.max(20, fk));
      const d1 = (lf - Math.log(f1)) / 0.28;
      const d2 = (lf - Math.log(f2)) / 0.25;
      const d3 = (lf - Math.log(f3)) / 0.3;
      const form = 0.12 + 0.88 * Math.min(1.2, Math.exp(-0.5 * d1 * d1) + 0.6 * Math.exp(-0.5 * d2 * d2) + 0.35 * Math.exp(-0.5 * d3 * d3));
      p.amplitude = fk >= nyq * 0.96 ? 0 : (0.52 / Math.pow(p.k, 0.95)) * form;

      if (p.k <= 12 && fk < 10000) {
        const cn = couleurNote(hzVersMidi(fk), 0.78);
        const yK = Math.max(-0.9, Math.min(0.9, (Math.log2(fk / 55) / 7.2) * 1.7 - 0.85));
        app.scene.particules.emettre({
          x: (nx * 2 - 1) * aspect * 0.65,
          y: yK,
          vx: 0,
          vy: 0,
          r: cn.r * 1.05,
          g: cn.g * 1.05,
          b: cn.b * 1.05,
          a: 0.036 / Math.pow(p.k, 0.4),
          size: 0.26,
          kind: 7,
          vie: 0.55,
        });
      }
    }
    appliquerProfilTenu(profil);
  }

  function appliquerProfilTenu(profil) {
    for (const [i, p] of spectreTenu.partiels.entries()) {
      const poids = profil ? 0.45 + 0.8 * profil.poids[i] : 1;
      p.g.gain.setTargetAtTime(p.amplitude * poids || 0.0001, ctx.currentTime, 0.03);
    }
  }

  // --- Frappe ponctuelle (cloche ou power chord saturé si Maj) ---
  function frapperPoint(nx, ny) {
    if (!ctx || !moteur) return;
    const t = ctx.currentTime + 0.008;
    const pan = (nx * 2 - 1) * 0.78;

    if (majMaintenue) {
      const note = noteSelonY(ny, 40, 57);
      const notes = [note.midi, note.midi + 7, note.midi + 12].map((m) => ({
        nom: midiVersNom(m),
        midi: m,
        hz: midiVersHz(m),
        cents: 0,
        dt: 0,
        devie: false,
      }));
      const evt = {
        t: 0,
        dur: 2.8,
        organe: 'corde',
        notes,
        params: { force: 0.8, sature: 0.82, pan },
        ecart: { cents: 0, dt: 0, devie: false, collision: false, parent: null },
      };
      moteur.jouer(evt, t);
      app.scene.particules.injecterEvenement(evt, app.tempsScene());
      if (duoActif) noterDuo(t, notes.map((n) => n.midi), 'corde');
    } else {
      const note = noteSelonY(ny, 52, 84);
      const evt = {
        t: 0,
        dur: 4.0,
        organe: 'cloche',
        notes: [note],
        params: { force: 0.68, resonance: 1.0, pan },
        ecart: { cents: 0, dt: 0, devie: true, collision: false, parent: null },
      };
      moteur.jouer(evt, t);
      app.scene.particules.injecterEvenement(evt, app.tempsScene());
      if (duoActif) noterDuo(t, note.midi, 'cloche');
    }
  }

  // --- Duo : la main joue (la cloche au clic, les accords de Maj + clic et des chiffres) ; au premier silence de
  // 0,6 s, une loi écrite répond au verre. Les voix tenues, le chœur des lettres et l'Aéronef restent hors du duo :
  // des sons continus, ou sans hauteur écrite. ---
  function annoncerDuo(texte) {
    duoStatutEl.textContent = texte;
    duoStatutEl.hidden = !texte;
  }

  function majBoutonsDuo() {
    btnDuo.classList.toggle('actif', duoActif);
    btnDuo.setAttribute('aria-pressed', String(duoActif));
    btnDuoPartition.hidden = !partitionDuo;
    const ouverte = Boolean(partitionDuo?.estOuvert());
    btnDuoPartition.classList.toggle('actif', ouverte);
    btnDuoPartition.setAttribute('aria-pressed', String(ouverte));
    el.classList.toggle('avec-partition', ouverte);
    btnDuoTelecharger.hidden = !(duo && duo.tours() > 0);
  }

  function basculerPartitionDuo(etat) {
    if (!partitionDuo) return false;
    const o = partitionDuo.basculer(etat);
    majBoutonsDuo();
    return o;
  }

  function telechargerDuo() {
    if (!duo) return;
    const url = URL.createObjectURL(new Blob([duo.texte()], { type: 'text/plain;charset=utf-8' }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = 'duo.clinamen';
    lien.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function noterDuo(tAudio, midi, organe) {
    if (!duo || duo.termine()) return;
    if (duoOrigine === null) {
      duoOrigine = tAudio;
      // Dix minutes après la première note, le duo s'arrête, que la main joue encore ou non.
      timerFinDuo = setTimeout(finirDixMinutes, DUREE_MAX_S * 1000);
    }
    clearTimeout(timerDuo);
    const ferme = duo.noter(tAudio - duoOrigine, midi, organe);
    if (ferme) jouerTourDuo(ferme);
    if (duo.termine()) {
      finirDuo(MESSAGE_DIX_MINUTES);
      return;
    }
    timerDuo = setTimeout(fermerTourDuo, SILENCE_S * 1000);
  }

  function fermerTourDuo() {
    if (!duo || !ctx || duoOrigine === null) return;
    const maintenant = ctx.currentTime - duoOrigine;
    // La réponse est écrite assez loin pour que l'écrire, la compiler et la programmer tienne avant son premier son.
    const marge = Math.max(MARGE_S, (2 * derniereCompilationMs) / 1000 + 0.05);
    const debut = performance.now();
    const tour = duo.fermer(maintenant, { tReponse: maintenant + marge });
    derniereCompilationMs = performance.now() - debut;
    if (tour) jouerTourDuo(tour);
  }

  // La loi du prochain tirage, le long de l'axe où le clic choisit la hauteur de la cloche (noteSelonY, de 52 à 84) :
  // un trait par possible, long de sa probabilité après température ; en or, celui qui vient d'être tiré. Une hauteur
  // hors de l'axe (un accord grave, sa note la plus grave ; la note d'un mode quitté) y est ramenée d'octave en
  // octave, entre les deux degrés du mode qui l'encadrent. Le silence n'a pas de hauteur : pas de trait.
  function yDeHauteur(midis) {
    const m = modeActuel();
    const g = gammeMode(m.tonique, m.nom, 52, 84);
    let h = midis[0];
    while (h < 52) h += 12;
    while (h > 84) h -= 12;
    const i = g.indexOf(h);
    const rang = i >= 0 ? i + 0.5 : g.filter((x) => x < h).length;
    return 1 - rang / g.length;
  }

  // Redessinée (le mode a changé), la même loi garde son or ; une loi nouvelle commence sans.
  function dessinerLoiDuo(loi) {
    const garde = loi && loi === loiDuo ? traitDore : -1;
    loiDuo = loi;
    traitsLoi = [];
    traitDore = -1;
    loiDuoEl.replaceChildren();
    loiDuoEl.hidden = !loi;
    if (!loi) return;
    loi.possibles.forEach((p, i) => {
      if (!p.midis) {
        traitsLoi.push(null);
        return;
      }
      const trait = document.createElement('span');
      trait.className = 'duo-loi-trait';
      trait.style.top = `${(yDeHauteur(p.midis) * 100).toFixed(3)}%`;
      trait.style.width = `${(loi.probabilites[i] * 100).toFixed(3)}%`;
      loiDuoEl.appendChild(trait);
      traitsLoi.push(trait);
    });
    if (traitsLoi[garde]) {
      traitDore = garde;
      traitsLoi[garde].classList.add('tire');
    }
  }

  // En mouvement réduit, l'or ne saute pas de trait en trait au pouls : la loi reste, immobile. Un silence tiré n'a pas
  // de trait : l'or s'éteint.
  function dorerTirage(choisi) {
    if (app.mouvementReduit) return;
    traitsLoi[traitDore]?.classList.remove('tire');
    traitDore = traitsLoi[choisi] ? choisi : -1;
    traitsLoi[traitDore]?.classList.add('tire');
  }

  function jouerTourDuo(tour) {
    if (!tour.resultat.ok) {
      finirDuo('Le duo s’arrête : sa partition ne compile plus.');
      return;
    }
    partitionDuo?.ecrire(duo.texte());
    for (const e of tour.main) partitionDuo?.illuminer(e);
    if (tour.loi) dessinerLoiDuo(tour.loi);
    // Ne sonne que ce qui est nouveau : la réponse. La main a déjà sonné sous la main. Une réponse peut durer
    // longtemps (ses pas × le pouls) : chaque note n'est remise au moteur qu'un quart de seconde avant son instant,
    // comme le fait l'ordonnanceur, et tout ce qui n'est pas encore remis s'annule avec le duo ou l'écran.
    if (moteur && tour.aJouer.length) moteur.preparer(tour.aJouer, { ceder: true }).catch(() => {});
    for (const e of tour.aJouer) {
      const quand = duoOrigine + e.t;
      reponsesProgrammees++;
      programmerDuo(quand - 0.25, () => {
        if (!moteur || !ctx) return;
        moteur.jouer(e, Math.max(ctx.currentTime + 0.005, quand));
        reponsesJouees++;
        programmerDuo(quand, () => {
          partitionDuo?.illuminer(e);
          app.scene.particules.injecterEvenement(e, app.tempsScene());
        });
      });
    }
    // L'or suit chaque tirage à son instant, silence compris : un silence tiré n'a pas de trait, il éteint l'or.
    if (tour.loi) {
      for (const x of tour.resultat.tirages) {
        if (x.nom !== tour.loi.nom) continue;
        programmerDuo(duoOrigine + x.t, () => {
          if (loiDuo === tour.loi) dorerTirage(x.choisi);
        });
      }
    }
    annoncerDuo(tour.loi ? `Duo · tour ${tour.tour} · le verre tire dans la loi de vos tours` : `Duo · tour ${tour.tour} · le verre répond`);
    majBoutonsDuo();
  }

  // Un geste du duo à l'instant `quand` de l'horloge du son.
  function programmerDuo(quand, geste) {
    const id = setTimeout(() => {
      timersDuo.delete(id);
      if (!demonte) geste();
    }, Math.max(0, (quand - (ctx?.currentTime ?? quand)) * 1000));
    timersDuo.add(id);
  }

  function annulerReponsesDuo() {
    for (const id of timersDuo) clearTimeout(id);
    timersDuo.clear();
  }

  const MESSAGE_DIX_MINUTES = 'Dix minutes : le duo s’arrête ici. Sa partition reste à lire et à télécharger.';

  function finirDixMinutes() {
    if (!duo || duo.termine() || !ctx || duoOrigine === null) return;
    clearTimeout(timerDuo);
    const tour = duo.terminer(ctx.currentTime - duoOrigine);
    if (tour) jouerTourDuo(tour);
    finirDuo(MESSAGE_DIX_MINUTES);
  }

  function finirDuo(message) {
    clearTimeout(timerDuo);
    clearTimeout(timerFinDuo);
    duoActif = false;
    annoncerDuo(message);
    majBoutonsDuo();
  }

  function basculerDuo(forceEtat) {
    const cible = forceEtat !== undefined ? Boolean(forceEtat) : !duoActif;
    if (cible === duoActif) return duoActif;
    if (cible) {
      assurerMoteurAudio();
      duo = creerDuo({
        graine: 1 + Math.floor(Math.random() * 9999),
        gamme: () => gammeMode(modeActuel().tonique, modeActuel().nom, 52, 84),
      });
      dessinerLoiDuo(null);
      annulerReponsesDuo();
      clearTimeout(timerFinDuo);
      duoOrigine = null;
      reponsesJouees = 0;
      reponsesProgrammees = 0;
      derniereCompilationMs = 0;
      if (!partitionDuo) {
        partitionDuo = creerPartitionVivante(el, duo.texte(), { raccourci: 'Alt+P', onFermer: majBoutonsDuo });
      } else {
        partitionDuo.ecrire(duo.texte());
      }
      duoActif = true;
      basculerPartitionDuo(true);
      annoncerDuo('Duo · jouez une phrase (cloche, accords), puis taisez-vous : le verre répond.');
    } else {
      // L'appel en cours, s'il y en a un, reçoit encore sa réponse : sans appel seulement, Clinamen se tait.
      clearTimeout(timerDuo);
      if (duo?.enAttente()) fermerTourDuo();
      clearTimeout(timerFinDuo);
      duoActif = false;
      dessinerLoiDuo(null);
      annoncerDuo('');
      basculerPartitionDuo(false);
    }
    majBoutonsDuo();
    return duoActif;
  }

  // --- Chanter le texte tapé et dissoudre les lettres en atomes colorés ---
  function chanterTexte(texteBrut) {
    const propre = texteBrut.trim();
    if (!propre || !ctx || !moteur) return;
    const syllabes = phonetiser(propre);
    if (!syllabes.length) return;

    const gamme = gammeMode(modeActuel().tonique, modeActuel().nom, 57, 74);
    const notes = syllabes.map((_, i) => {
      const midi = gamme[(i * 2 + propre.length) % gamme.length];
      return { nom: midiVersNom(midi), midi, hz: midiVersHz(midi), cents: 0, dt: 0, devie: false };
    });
    const dur = Math.max(1.2, syllabes.length * 0.42);
    const evt = {
      t: 0,
      dur,
      organe: 'choeur',
      texte: propre,
      syllabes,
      notes,
      params: { voix: 4, registre: 'alto', vibrato: 0.55, souffle: 0.14, force: 0.72 },
      ecart: { cents: 0, dt: 0, devie: false, collision: false, parent: null },
    };
    moteur.jouer(evt, ctx.currentTime + 0.01);
    app.scene.particules.injecterEvenement(evt, app.tempsScene());

    motsEl.textContent = propre;
    motsEl.classList.remove('dissout');
    clearTimeout(timerDissout);
    timerDissout = setTimeout(() => {
      motsEl.classList.add('dissout');
      const aspect = app.scene.particules.aspect;
      for (let k = 0; k < Math.min(90, propre.length * 10); k++) {
        const cn = couleurNote(notes[k % notes.length].midi, 0.85);
        app.scene.particules.emettre({
          x: ((k / Math.max(1, propre.length * 10)) - 0.5) * aspect * 0.9,
          y: 0.06 + (Math.random() - 0.5) * 0.14,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -0.25 - Math.random() * 0.45,
          r: cn.r,
          g: cn.g,
          b: cn.b,
          a: 0.55,
          size: 0.009,
          kind: 0,
          vie: 2.0 + Math.random() * 1.4,
          courbure: (Math.random() - 0.5) * 0.9,
        });
      }
    }, Math.min(900, dur * 550));
  }

  function jouerDegre(degre) {
    if (!ctx || !moteur) return;
    const m = modeActuel();
    const midis = majMaintenue
      ? [accordDegre(m.tonique, m.nom, degre, 2)[0], accordDegre(m.tonique, m.nom, degre, 2)[0] + 7, accordDegre(m.tonique, m.nom, degre, 2)[0] + 12]
      : accordDegre(m.tonique, m.nom, degre, 3);
    const notes = midis.map((midi) => ({ nom: midiVersNom(midi), midi, hz: midiVersHz(midi), cents: 0, dt: 0, devie: false }));
    const evt = majMaintenue
      ? {
          t: 0,
          dur: 2.6,
          organe: 'corde',
          notes,
          params: { force: 0.82, sature: 0.84 },
          ecart: { cents: 0, dt: 0, devie: false, collision: false, parent: null },
        }
      : {
          t: 0,
          dur: 3.4,
          organe: 'orgue',
          notes,
          params: { jeu: 'celeste', force: 0.6 },
          ecart: { cents: 0, dt: 0, devie: false, collision: false, parent: null },
        };
    const t = ctx.currentTime + 0.01;
    moteur.jouer(evt, t);
    app.scene.particules.injecterEvenement(evt, app.tempsScene());
    if (duoActif) noterDuo(t, midis, evt.organe);
  }

  function changerMode() {
    idxMode = (idxMode + 1) % MODES_LIBRES.length;
    const m = modeActuel();
    modeLabelEl.textContent = m.label;
    if (moteur) {
      moteur.configurerEspace(m.espace);
      prechaufferMode();
    }
    if (moteurAeronef) {
      moteurAeronef.definirMode(m.tonique, m.nom);
      moteurAeronef.rafraichirBus();
    }
    if (corailActif) {
      app.scene.definirMorphogenese(true, { teinte: m.teinteCorail });
    }
    // La loi dessinée suit l'axe du nouveau mode.
    if (loiDuo) dessinerLoiDuo(loiDuo);
  }

  // --- Boucle temps réel (60 Hz) : tactile + Gray-Scott CPU/GPU + Mode Aéronef ---
  function boucleTactile(maintenantMs) {
    if (demonte) return;
    rafId = requestAnimationFrame(boucleTactile);

    const dt = Math.min(0.06, Math.max(0.001, (maintenantMs - derniereBoucleMs) / 1000));
    derniereBoucleMs = maintenantMs;
    const tScene = app.tempsScene();

    const etatTactile = tactile.pas(dt, tScene, { vx: 0, vy: -1 });
    gesteCourant = etatTactile.gesteDominant;

    // 1. Appliquer le champ tactile continu sur les particules WebGL2
    app.scene.particules.appliquerChampTactile(etatTactile, dt);

    // 2. Fronde harmonique au relâchement d'un puits de gravité
    if (etatTactile.fronde) {
      const f = etatTactile.fronde;
      app.scene.particules.declencherFronde(f.x, f.y, f.force, 44);
      deposerCatalyseurPartout(f.x, f.y, 0.13, 0.95);
      if (moteurAeronef) {
        moteurAeronef.declencherFronde(f.x, f.y, f.force);
      } else {
        frapperPoint(f.x, f.y);
      }
    }

    // 3. Mitose contrapuntique (fente lumineuse + voix jumelle miroir)
    if (etatTactile.fente && etatTactile.fente.nouvelle) {
      app.scene.particules.declencherMitoseVisuelle(etatTactile.fente, 192);
      const mx = (etatTactile.fente.x0 + etatTactile.fente.x1) * 0.5;
      const my = (etatTactile.fente.y0 + etatTactile.fente.y1) * 0.5;
      deposerCatalyseurPartout(mx, my, 0.11, 0.92);
      if (moteurAeronef) {
        moteurAeronef.declencherMitose(etatTactile.fente, mx);
      }
    }

    // 4. Faire évoluer la grille Turing CPU (couplée au spectre sans readPixels)
    let profilTuring = null;
    if (corailActif) {
      // Les gestes modulent subtilement les constantes chimiques (feed/kill) du corail
      const feed = 0.037 + etatTactile.chaleur * 0.008 - etatTactile.turbulence * 0.004;
      const kill = 0.060 + etatTactile.laminarite * 0.003 - etatTactile.tremblement * 0.003;
      grilleTuring.pas(dt, { feed, kill, vitesse: app.mouvementReduit ? 0.5 : 1.0 });
      app.scene.definirMorphogenese(true, { feed, kill });
      if (spectreTenu) appliquerProfilTenu(grilleTuring.profilSpectral(spectreTenu.partiels.length));
      if (aeronefActif) profilTuring = grilleTuring.profilSpectral(16);

      accumCatalyseur += dt;
      if (etatTactile.actif && accumCatalyseur >= 0.045) {
        accumCatalyseur = 0;
        const rayon = 0.06 + etatTactile.chaleur * 0.04 + etatTactile.masseGravite * 0.05;
        deposerCatalyseurPartout(etatTactile.nxLisse, etatTactile.nyLisse, rayon, 0.78);
      }
    }

    // 5. Piloter l'organisme sonore continu en Mode Aéronef
    let etatAero = null;
    if (aeronefActif && moteurAeronef) {
      etatAero = moteurAeronef.mettreAJour(dt, tScene, etatTactile, profilTuring);
      if (etatAero && etatAero.pression > 0.06) {
        pointeurAeronef = true;
        app.scene.particules.definirPointeur(etatAero.nx, etatAero.ny, true);
        if (corailActif && !etatTactile.actif && accumCatalyseur >= 0.05) {
          accumCatalyseur = 0;
          deposerCatalyseurPartout(etatAero.nx, etatAero.ny, 0.065 + etatAero.pression * 0.045, 0.72 * etatAero.pression);
        }
        // Émettre un halo de souffle/chant doux sur la trajectoire souveraine
        // (cadencé à ~11 Hz et très translucide : la mémoire lumineuse ×17 ne doit jamais brûler au blanc)
        accumHaloAero += dt;
        if (!etatTactile.actif && accumHaloAero >= 0.09) {
          accumHaloAero = 0;
          const cn = couleurNote(etatAero.midi, 0.75);
          const aspect = app.scene.particules.aspect;
          app.scene.particules.emettre({
            x: (etatAero.nx * 2 - 1) * aspect,
            y: 1 - etatAero.ny * 2,
            vx: (etatAero.turbulence > 0.2 ? (Math.sin(tScene * 7) * 0.14) : 0),
            vy: 0.03 + etatAero.pression * 0.06,
            r: cn.r,
            g: cn.g,
            b: cn.b,
            a: 0.022 + 0.022 * etatAero.pression,
            size: 0.16 + 0.1 * etatAero.pression,
            kind: 2,
            vie: 1.0,
          });
        }
        aeronefNoteEl.textContent = `${etatAero.nomNote} · α ${etatAero.alpha.toFixed(2)}`;
      } else {
        libererPointeurAeronef();
        aeronefNoteEl.textContent = `Zéro fausse note · α ${tactile.alpha.toFixed(2)}`;
      }
      if (canalAeronef === 'manette') {
        majStatutAeronef();
      }
    }

    // 6. Étiquette discrète du geste dominant
    let texteBadge = LABELS_GESTE[gesteCourant] || '';
    if (gesteCourant === 'dilatation') {
      texteBadge = `Dilatation spectrale · α = ${tactile.alpha.toFixed(2)}`;
    } else if (!texteBadge && corailActif) {
      texteBadge = 'Corail Gray-Scott actif';
    }
    if (gesteBadgeEl.textContent !== texteBadge) {
      gesteBadgeEl.textContent = texteBadge;
      gesteBadgeEl.classList.toggle('visible', Boolean(texteBadge));
    }
  }

  rafId = requestAnimationFrame(boucleTactile);

  // --- Événements pointeur multi-touch, molette & clavier ---

  function estZoneInterface(target) {
    return Boolean(target?.closest?.('.jeu-bandeau, .aeronef-barre, .aeronef-contacteur, .partition-panneau'));
  }

  function onPointerDown(e) {
    if (estZoneInterface(e.target)) return;
    assurerMoteurAudio();
    pointeurActif = true;
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    pointeurPos = { nx, ny };
    tactile.pointerDown(e.pointerId ?? 1, nx, ny, app.tempsScene());
    app.scene.particules.definirPointeur(nx, ny, true);
    deposerCatalyseurPartout(nx, ny, 0.085, 0.88);

    if (aeronefActif) {
      if (moteurAeronef) {
        moteurAeronef._jouerEclatModal(nx, ny, 0.42, 1);
      }
      return;
    }

    frapperPoint(nx, ny);
    clearTimeout(timerMaintien);
    timerMaintien = setTimeout(() => {
      if (!pointeurActif || aeronefActif) return;
      if (altMaintenue || modeActuel().spectral) {
        demarrerSpectreTenu(pointeurPos.nx, pointeurPos.ny);
      } else {
        demarrerVoixTenue(pointeurPos.nx, pointeurPos.ny);
      }
    }, 180);
  }

  function onPointerMove(e) {
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    pointeurPos = { nx, ny };
    if (tactile.pointeurs.has(e.pointerId ?? 1)) {
      tactile.pointerMove(e.pointerId ?? 1, nx, ny, app.tempsScene());
    }
    app.scene.particules.definirPointeur(nx, ny, true);
    if (voixTenue) majVoixTenue(nx, ny);
    if (spectreTenu) majSpectreTenu(nx, ny);
  }

  function onPointerUp(e) {
    const pid = e?.pointerId ?? 1;
    tactile.pointerUp(pid, app.tempsScene());
    if (tactile.pointeurs.size === 0) {
      pointeurActif = false;
      clearTimeout(timerMaintien);
      arreterVoixTenue();
    }
  }

  function onWheel(e) {
    if (estZoneInterface(e.target)) return;
    tactile.molette(e.deltaY);
    if (spectreTenu) majSpectreTenu(pointeurPos.nx, pointeurPos.ny);
  }

  // Contacteur 1-bouton (pointeur & clavier dédié)
  function declencherContacteurBas(source) {
    if (appuiContacteur) return;
    const appui = { source };
    appuiContacteur = appui;
    assurerMoteurAudio().then(() => {
      if (appuiContacteur !== appui || demonte) return;
      if (!moteurAeronef && aeronefActif) creerMoteurAeronef();
      if (!moteurAeronef) return;
      moteurAeronef.contacteurAppui(performance.now());
      btnContacteur.classList.add('appuye');
      deposerCatalyseurPartout(moteurAeronef._contacteurPose.nx, moteurAeronef._contacteurPose.ny, 0.11, 0.92);
    });
  }

  function annulerContacteur() {
    appuiContacteur = null;
    btnContacteur.classList.remove('appuye');
    moteurAeronef?.annulerContacteur();
  }

  function declencherContacteurHaut(source) {
    if (appuiContacteur?.source !== source) return;
    appuiContacteur = null;
    btnContacteur.classList.remove('appuye');
    if (!moteurAeronef) return;
    const res = moteurAeronef.contacteurRelache(performance.now());
    if (res?.type === 'fronde') {
      app.scene.particules.declencherFronde(res.nx, res.ny, res.force, 44);
      deposerCatalyseurPartout(res.nx, res.ny, 0.13, 0.95);
    } else if (res?.type === 'bref') {
      deposerCatalyseurPartout(res.nx, res.ny, 0.1, 0.88);
    }
  }

  btnContacteur.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (appuiContacteur || e.button !== 0) return;
    btnContacteur.setPointerCapture(e.pointerId);
    declencherContacteurBas(e.pointerId);
  });
  btnContacteur.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    declencherContacteurHaut(e.pointerId);
  });
  for (const evenement of ['pointercancel', 'lostpointercapture']) {
    btnContacteur.addEventListener(evenement, (e) => {
      if (appuiContacteur?.source === e.pointerId) annulerContacteur();
    });
  }
  btnContacteur.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) declencherContacteurBas(e.key);
    }
  });
  btnContacteur.addEventListener('blur', () => {
    if (typeof appuiContacteur?.source === 'string') annulerContacteur();
  });

  function onKeyDown(e) {
    reprendreAudio();
    if (e.key === 'Shift') {
      majMaintenue = true;
      return;
    }
    if (e.key === 'Alt') {
      altMaintenue = true;
      return;
    }
    if (document.activeElement === champMobile) {
      if (e.key === 'Enter') {
        e.preventDefault();
        chanterTexte(champMobile.value);
        champMobile.value = '';
        champMobile.blur();
      } else if (e.key === 'Escape') {
        champMobile.blur();
      }
      return;
    }
    if (app.aideOuverte) return;

    // Raccourcis dédiés Chantier γ (jamais de lettres simples pour préserver le chant tapé)
    if ((e.altKey && (e.code === 'KeyA' || e.key.toLowerCase() === 'a')) || e.key === 'F2') {
      e.preventDefault();
      basculerAeronef();
      return;
    }
    if ((e.altKey && (e.code === 'KeyG' || e.key.toLowerCase() === 'g')) || e.key === 'F3') {
      e.preventDefault();
      basculerCorail(undefined, true);
      return;
    }
    if ((e.altKey && (e.code === 'KeyD' || e.key.toLowerCase() === 'd')) || e.key === 'F4') {
      e.preventDefault();
      basculerDuo();
      return;
    }
    if (e.altKey && (e.code === 'KeyP' || e.key.toLowerCase() === 'p')) {
      e.preventDefault();
      basculerPartitionDuo();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      app.naviguer('repertoire');
      return;
    }
    if (e.key === 'Tab' && !aeronefActif) {
      e.preventDefault();
      changerMode();
      return;
    }

    const bouton = e.target.closest?.('button');
    const espaceContacteur = e.key === ' ' && bouton?.dataset.canal === 'contacteur' && canalAeronef === 'contacteur';
    if (aeronefActif && bouton && !espaceContacteur && (e.key === ' ' || e.key === 'Enter')) return;

    // Contacteur 1-bouton sur Espace UNIQUEMENT en Mode Aéronef canal contacteur avec tampon texte vide
    if (e.key === ' ' && aeronefActif && canalAeronef === 'contacteur' && tamponTexte === '') {
      e.preventDefault();
      if (!e.repeat) declencherContacteurBas(e.key);
      return;
    }

    // Chiffres 1..7 (avec ou sans Maj, gère clavier AZERTY via e.code Digit1..7 et e.key 1..7)
    const digitMatch = /^Digit([1-7])$/.exec(e.code) || /^([1-7])$/.exec(e.key);
    if (digitMatch) {
      e.preventDefault();
      jouerDegre(parseInt(digitMatch[1], 10));
      return;
    }

    // Lettres pour faire chanter le chœur
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === 'Backspace') {
        tamponTexte = tamponTexte.slice(0, -1);
        motsEl.textContent = tamponTexte;
        motsEl.classList.remove('dissout');
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (tamponTexte.trim()) {
          e.preventDefault();
          clearTimeout(timerTexte);
          const aChanter = tamponTexte;
          tamponTexte = '';
          chanterTexte(aChanter);
        }
        return;
      }
      if (e.key.length === 1 && /[a-zàâäéèêëîïôöùûüÿçœ'’-]/i.test(e.key)) {
        tamponTexte += e.key;
        motsEl.textContent = tamponTexte;
        motsEl.classList.remove('dissout');
        clearTimeout(timerTexte);
        timerTexte = setTimeout(() => {
          if (tamponTexte.trim()) {
            const aChanter = tamponTexte;
            tamponTexte = '';
            chanterTexte(aChanter);
          }
        }, 550);
      }
    }
  }

  function onKeyUp(e) {
    if (e.key === 'Shift') majMaintenue = false;
    if (e.key === 'Alt') altMaintenue = false;
    declencherContacteurHaut(e.key);
  }

  function onBlur() {
    for (const id of [...tactile.pointeurs.keys()]) {
      tactile.pointerUp(id, app.tempsScene());
    }
    pointeurActif = false;
    clearTimeout(timerMaintien);
    arreterVoixTenue();
    annulerContacteur();
    majMaintenue = false;
    altMaintenue = false;
  }

  btnCorail.addEventListener('click', () => basculerCorail(undefined, true));
  btnAeronef.addEventListener('click', () => basculerAeronef());
  for (const b of btnsCanaux) {
    b.addEventListener('click', () => definirCanalAeronef(b.dataset.canal));
  }
  btnDuo.addEventListener('click', () => basculerDuo());
  btnDuoPartition.addEventListener('click', () => basculerPartitionDuo());
  btnDuoTelecharger.addEventListener('click', telechargerDuo);
  el.querySelector('[data-cmd="mode"]').addEventListener('click', changerMode);
  el.querySelector('[data-cmd="retour"]').addEventListener('click', () => app.naviguer('repertoire'));

  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Contrôleur exposé à main.js (état lecture seule + pilotage déterministe pour tests)
  app.definirControleurJeuLibre?.({
    etat() {
      return {
        aeronef: aeronefActif,
        canalAeronef,
        corail: corailActif,
        geste: gesteCourant,
        alpha: +tactile.alpha.toFixed(3),
        duo: {
          actif: duoActif,
          tours: duo?.tours() ?? 0,
          termine: duo?.termine() ?? false,
          reponsesJouees,
          reponsesProgrammees,
          partitionOuverte: Boolean(partitionDuo?.estOuvert()),
          texte: duo?.texte() ?? '',
          dernier: duo?.dernier()
            ? {
                tour: duo.dernier().tour,
                loi: duo.dernier().loi && { nom: duo.dernier().loi.nom, temperature: duo.dernier().loi.temperature, n: duo.dernier().loi.n },
                main: duo.dernier().main.map((e) => ({ t: e.t, organe: e.organe, notes: e.notes.map((n) => n.midi) })),
                aJouer: duo.dernier().aJouer.map((e) => ({ t: e.t, notes: e.notes.map((n) => n.midi), tirage: Boolean(e.tirage) })),
              }
            : null,
          axe: { visible: !loiDuoEl.hidden, traits: traitsLoi.filter(Boolean).length, dore: traitDore },
        },
      };
    },
    activerDuo(v) {
      return basculerDuo(v);
    },
    activerCorail(v) {
      return basculerCorail(v, false);
    },
    async activerAeronef(v) {
      return await basculerAeronef(v);
    },
    async definirCanal(c) {
      return await definirCanalAeronef(c);
    },
    async injecterSouffle(pression = 0.75, turbulence = 0.35, dureeMs = 1600) {
      await assurerMoteurAudio();
      if (!aeronefActif) await basculerAeronef(true, false);
      if (canalAeronef !== 'souffle') await definirCanalAeronef('souffle', false);
      if (moteurAeronef) {
        moteurAeronef.injecterSouffle(pression, turbulence, dureeMs);
        deposerCatalyseurPartout(0.5, 0.5, 0.11, 0.92);
      }
      return true;
    },
    async contacteurImpulsion(dureeMs = 950) {
      await assurerMoteurAudio();
      if (!aeronefActif) await basculerAeronef(true);
      if (canalAeronef !== 'contacteur') await definirCanalAeronef('contacteur');
      if (moteurAeronef) {
        const res = moteurAeronef.contacteurImpulsion(dureeMs);
        deposerCatalyseurPartout(res.nx, res.ny, 0.1, 0.9);
        return res;
      }
      return null;
    },
    deposerCatalyseur(nx, ny, rayon = 0.085, dose = 0.9) {
      deposerCatalyseurPartout(nx, ny, rayon, dose);
    },
  });

  // Auto-activation si demandé par ?aeronef=1 / #aeronef ou options
  if (options.corail) basculerCorail(true, false);
  if (options.aeronef) basculerAeronef(true);

  return function demonter() {
    demonte = true;
    annulerContacteur();
    cancelAnimationFrame(rafId);
    clearTimeout(timerMaintien);
    clearTimeout(timerTexte);
    clearTimeout(timerDissout);
    clearTimeout(timerDuo);
    clearTimeout(timerFinDuo);
    annulerReponsesDuo();
    partitionDuo?.detruire();
    arreterVoixTenue();
    detruireMoteurAeronef();
    app.definirControleurJeuLibre?.(null);
    app.scene.definirMorphogenese(false, { immediat: true });
    if (app.scene.particules.puitsVisuel) {
      app.scene.particules.puitsVisuel.force = 0;
    }
    el.removeEventListener('pointerdown', onPointerDown);
    el.removeEventListener('wheel', onWheel);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    app.scene.particules.definirPointeur(0.5, 0.5, false);
    el.remove();
  };
}
