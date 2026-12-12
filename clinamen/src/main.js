// Point d'entrée CLINAMEN — machine à dévier.
// Orchestre la scène WebGL2 temps réel, le moteur audio, les écrans et l'API hors-ligne window.CLINAMEN.

import { OEUVRES } from './generated/oeuvres.js';
import { compiler } from './langue/compile.js';
import { MoteurSon, rendreHorsLigne } from './son/moteur.js';
import { creerCacheFonderie } from './son/fonderie.js';
import { creerPercepteurTempsReel, creerPercepteurTampon } from './son/perception.js';
import { SceneLumiere } from './lumiere/scene.js';
import { monterOuverture } from './ecran/ouverture.js';
import { monterRepertoire } from './ecran/repertoire.js';
import { monterConcert } from './ecran/concert.js';
import { monterApresApprentissage } from './ecran/apprentissage.js';
import { monterJeuLibre } from './ecran/jeu-libre.js';
import { monterEcrire } from './ecran/ecrire.js';
import { monterMonde } from './ecran/monde.js';

const VERSION = typeof __CLINAMEN_VERSION__ !== 'undefined' ? __CLINAMEN_VERSION__ : '0.4.0-dev';

const cacheGlobal = creerCacheFonderie();
let dernierRendu = null;
let sceneImagesHorsLigne = null;
let sceneFilmHorsLigne = null;
let etatFilm = null;
let boucleEnPauseHorsLigne = false;

// --- Utilitaires d'incrustation texte multi-lignes (surtitres hors-ligne & planches) ---

function decoupLignes(ctx2d, texte, maxLargeur) {
  const mots = String(texte || '').split(/\s+/).filter(Boolean);
  const lignes = [];
  let courante = '';
  for (const mot of mots) {
    const essai = courante ? `${courante} ${mot}` : mot;
    if (ctx2d.measureText(essai).width <= maxLargeur || !courante) {
      courante = essai;
    } else {
      lignes.push(courante);
      courante = mot;
    }
  }
  if (courante) lignes.push(courante);
  return lignes.slice(0, 2);
}

function dessinerSurtitre(ctx2d, texte, largeur, hauteur, alpha = 1) {
  if (!texte || alpha <= 0.01) return;
  const taille = Math.max(12, Math.round(hauteur * 0.044));
  ctx2d.save();
  ctx2d.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx2d.font = `italic ${taille}px "Iowan Old Style", Palatino, Georgia, serif`;
  ctx2d.textAlign = 'center';
  ctx2d.textBaseline = 'middle';
  const lignes = decoupLignes(ctx2d, texte, largeur * 0.84);
  const interligne = taille * 1.38;
  const baseY = hauteur * 0.84 - ((lignes.length - 1) * interligne) * 0.5;
  ctx2d.shadowColor = 'rgba(5, 5, 8, 0.96)';
  ctx2d.shadowBlur = Math.max(6, Math.round(taille * 0.6));
  ctx2d.fillStyle = '#ede6d6';
  for (let i = 0; i < lignes.length; i++) {
    ctx2d.fillText(lignes[i], largeur * 0.5, baseY + i * interligne);
  }
  ctx2d.restore();
}

function formaterHorodatage(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec - m * 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

function int16EnBase64(int16) {
  const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
  let bin = '';
  const pas = 0x8000;
  for (let i = 0; i < bytes.length; i += pas) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + pas));
  }
  return btoa(bin);
}

function obtenirSceneHorsLigne(usage, largeur, hauteur, graine) {
  const existante = usage === 'film' ? sceneFilmHorsLigne : sceneImagesHorsLigne;
  let scene;
  if (!existante) {
    const canvas = document.createElement('canvas');
    scene = new SceneLumiere(canvas, {
      largeur,
      hauteur,
      graine,
      preserveDrawingBuffer: true,
    });
    if (usage === 'film') sceneFilmHorsLigne = scene;
    else sceneImagesHorsLigne = scene;
  } else {
    scene = existante;
    scene.redimensionner(largeur, hauteur);
    scene.reinitialiser(graine);
  }
  return scene;
}

// --- Application interactive ---

function demarrerApplication() {
  const canvas = document.getElementById('scene');
  const conteneur = document.getElementById('app');
  if (!canvas || !conteneur) return;

  const prefReduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const modeDebug = new URLSearchParams(window.location.search).has('debug');

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let scene = null;
  try {
    scene = new SceneLumiere(canvas, {
      largeur: Math.round(window.innerWidth * dpr),
      hauteur: Math.round(window.innerHeight * dpr),
      graine: 1,
      mouvementReduit: prefReduit,
    });
  } catch (err) {
    // Repli gracieux si WebGL2 est absent dans un environnement restreint
    console.warn('WebGL2 indisponible :', err.message);
    scene = {
      particules: {
        aspect: window.innerWidth / Math.max(1, window.innerHeight),
        nbActifs: 0,
        etat: { clinamen: 0.1, memoire: 0.94, noirBlanc: 0, briquets: 0, teinte: 0, intensite: 1 },
        pointeur: { energie: 0 },
        puitsVisuel: { uvX: 0.5, uvY: 0.5, force: 0 },
        definirPointeur() {},
        appliquerChampTactile() {},
        declencherFronde() {},
        declencherMitoseVisuelle() {},
        injecterEvenement() {},
        emettre() {},
      },
      reinitialiser() {},
      redimensionner() {},
      definirMouvementReduit() {},
      definirMorphogenese() {},
      deposerCatalyseur() {},
      pas() {},
      dessiner() {},
    };
  }

  // Modale d'aide (?)
  const aideVoile = document.createElement('div');
  aideVoile.className = 'aide-voile';
  aideVoile.hidden = true;
  aideVoile.setAttribute('role', 'dialog');
  aideVoile.setAttribute('aria-modal', 'true');
  aideVoile.setAttribute('aria-label', 'Guide de CLINAMEN');
  aideVoile.innerHTML = `
    <div class="aide-boite">
      <h2>CLINAMEN — machine à dévier</h2>
      <div class="aide-principe">
        <p>Dans les Livres et dans Le monde, une partition n’écrit pas la suite des notes : elle écrit celles qui peuvent sonner, et à quel poids. L’instrument tire, comme un modèle de langue tire son mot suivant.</p>
        <p>La <em>température</em> règle le tirage : à zéro, il joue toujours le possible le plus lourd ; plus chaude, les possibles se rapprochent. La <em>graine</em> fixe le hasard : même graine, mêmes tirages. Chaque note peut encore s’écarter d’un rien, en hauteur et dans le temps : c’est le <em>clinamen</em> ; votre main la dévie aussi, sauf là où une partition en langue 2 écrit « dévie 0 ».</p>
        <p>« Écrire » s’ouvre sur une loi de quatre lignes, la cloche, tant qu’aucune partition n’y est sauvegardée ; « Charger… » la rend toujours. Changez la graine, ajoutez une température, écoutez.</p>
      </div>
      <h3>Gestes et raccourcis</h3>
      <div class="aide-grille">
        <kbd>1 – 9, 0</kbd><span>Choisir une œuvre, le Jeu libre ou Écrire depuis le répertoire</span>
        <kbd>Pointeur</kbd><span>Courber la pluie d’atomes et dévier les prochaines notes en direct</span>
        <kbd>Clic / Tap</kbd><span>Collision lumineuse (cloche/verre) · Maintenir en Jeu libre pour une voix tenue</span>
        <kbd>Lettres</kbd><span>En Jeu libre, le chœur chante les mots tapés qui se dissolvent en atomes</span>
        <kbd>Alt+A / F2</kbd><span>Mode Aéronef en Jeu libre (1 doigt, souffle micro, 1 bouton, manette · zéro fausse note)</span>
        <kbd>Alt+G / F3</kbd><span>Corail vivant Gray-Scott en Jeu libre (morphogenèse couplée au spectre)</span>
        <kbd>Alt+D / F4</kbd><span>Duo en Jeu libre : vous jouez une phrase (la cloche au clic, les accords de Maj + clic et des chiffres) ; au premier silence, une loi écrite répond au verre. Au premier tour, elle rend la phrase à l’envers, une octave plus bas, à votre pouls ; ensuite, elle tire, autant de fois que vous avez joué de notes, dans ce que vous avez joué aux tours d’avant, les notes du mode que vous n’avez pas jouées et le silence : plus votre phrase s’en écarte, plus elle s’ouvre. Cette loi se dessine à gauche, le long de la hauteur du clic ; en or, ce qu’elle vient de tirer. Les voix tenues, le chœur des lettres et l’Aéronef restent hors du duo. Sans appel, pas de réponse. La partition s’écrit à mesure (Alt+P) et se télécharge.</span>
        <kbd>2 doigts / Molette</kbd><span>Dilater le spectre α (0,65 → φ → 1,95) en Jeu libre</span>
        <kbd>P</kbd><span>Ouvrir ou fermer la partition vivante pendant un concert</span>
        <kbd>Espace</kbd><span>Mettre le concert en pause ou reprendre</span>
        <kbd>↑ / ↓</kbd><span>Régler le volume</span>
        <kbd>F</kbd><span>Plein écran</span>
        <kbd>M</kbd><span>Mouvement réduit (sans déformation ni scintillement)</span>
        <kbd>Échap</kbd><span>Revenir au répertoire</span>
      </div>
      <button type="button" class="aide-fermer">Fermer (Échap ou ?)</button>
    </div>
  `;
  document.body.appendChild(aideVoile);

  let debugEl = null;
  if (modeDebug) {
    debugEl = document.createElement('div');
    debugEl.className = 'debug-badge';
    document.body.appendChild(debugEl);
  }

  let audioCtx = null;
  let moteurAudio = null;
  let percepteur = null;
  let volumeMaster = 0.9;
  let ordonnanceurActif = null;
  let controleurJeuLibre = null;
  let demonterEcran = null;
  let nomEcran = 'ouverture';
  let navId = 0;

  const app = {
    oeuvres: OEUVRES,
    scene,
    mouvementReduit: prefReduit,
    aideOuverte: false,

    tempsScene() {
      return tScene;
    },

    preparerAudio(espace = 'cathedrale') {
      if (!audioCtx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtor();
        moteurAudio = new MoteurSon(audioCtx, { espace, cache: cacheGlobal, volume: volumeMaster });
        percepteur = creerPercepteurTempsReel(audioCtx, moteurAudio.gainMaster);
      } else {
        moteurAudio.configurerEspace(espace);
      }
      return { ctx: audioCtx, moteur: moteurAudio };
    },

    async assurerAudio(espace) {
      const audio = this.preparerAudio(espace);
      if (audio.ctx.state === 'suspended') await audio.ctx.resume();
      return audio;
    },

    changerVolume(delta) {
      volumeMaster = Math.max(0, Math.min(1, Math.round((volumeMaster + delta) * 100) / 100));
      if (moteurAudio) moteurAudio.reglerVolume(volumeMaster);
      return volumeMaster;
    },

    basculerMouvementReduit() {
      app.mouvementReduit = !app.mouvementReduit;
      scene.definirMouvementReduit(app.mouvementReduit);
      window.dispatchEvent(new CustomEvent('clinamen-mouvement', { detail: app.mouvementReduit }));
      return app.mouvementReduit;
    },

    basculerAide(etat) {
      app.aideOuverte = etat !== undefined ? Boolean(etat) : !app.aideOuverte;
      aideVoile.hidden = !app.aideOuverte;
      return app.aideOuverte;
    },

    definirOrdonnanceurActif(ord) {
      ordonnanceurActif = ord;
    },

    definirControleurJeuLibre(ctrl) {
      controleurJeuLibre = ctrl;
    },

    naviguer(destination, options = {}) {
      const monNav = ++navId;
      if (demonterEcran) {
        const ancien = demonterEcran;
        demonterEcran = null;
        ancien();
      }
      nomEcran = destination;
      let fn = null;
      if (destination === 'ouverture') fn = monterOuverture(conteneur, app, options);
      else if (destination === 'repertoire') fn = monterRepertoire(conteneur, app, options);
      else if (destination === 'concert') fn = monterApresApprentissage(conteneur, app, options, monterConcert);
      else if (destination === 'jeu-libre') fn = monterJeuLibre(conteneur, app, options);
      else if (destination === 'ecrire') fn = monterEcrire(conteneur, app, options);
      else if (destination === 'monde') fn = monterMonde(conteneur, app, options);
      else if (destination === 'releves') fn = monterMonde(conteneur, app, { ...options, piece: 'releves' });
      // Ne pas écraser une navigation réentrante survenue pendant le montage
      if (monNav === navId) demonterEcran = fn;
    },
  };

  aideVoile.querySelector('.aide-fermer').addEventListener('click', () => app.basculerAide(false));
  aideVoile.addEventListener('click', (e) => {
    if (e.target === aideVoile) app.basculerAide(false);
  });

  window.addEventListener('keydown', (e) => {
    const dansSaisie = document.activeElement?.tagName === 'TEXTAREA' || document.activeElement?.tagName === 'INPUT';
    if (e.key === '?' && !dansSaisie) {
      e.preventDefault();
      app.basculerAide();
    } else if (e.key === 'Escape' && app.aideOuverte) {
      e.preventDefault();
      e.stopImmediatePropagation();
      app.basculerAide(false);
    } else if ((e.key === 'm' || e.key === 'M') && !dansSaisie && nomEcran !== 'jeu-libre') {
      e.preventDefault();
      app.basculerMouvementReduit();
    }
  });

  window.addEventListener('resize', () => {
    const r = Math.min(2, window.devicePixelRatio || 1);
    scene.redimensionner(Math.round(window.innerWidth * r), Math.round(window.innerHeight * r));
  });

  // Boucle d'animation temps réel (pas fixe 1/60 s)
  const PAS = 1 / 60;
  let dernierMs = performance.now();
  let accum = 0;
  let tScene = 0;
  let fpsCompteur = 0;
  let fpsChrono = dernierMs;
  let fpsCourant = 60;

  function boucle(maintenant) {
    requestAnimationFrame(boucle);
    if (boucleEnPauseHorsLigne) {
      dernierMs = maintenant;
      return;
    }

    const dtBrut = Math.min(0.08, Math.max(0, (maintenant - dernierMs) / 1000));
    dernierMs = maintenant;
    accum += dtBrut;

    const percep = percepteur ? percepteur.lire() : null;
    const evtsVisuels = ordonnanceurActif ? ordonnanceurActif.extraireVisuels() : [];

    let pasFaits = 0;
    while (accum >= PAS && pasFaits < 3) {
      const duPas = pasFaits === 0 ? evtsVisuels : [];
      tScene += PAS;
      scene.pas(PAS, tScene, duPas, percep);
      accum -= PAS;
      pasFaits++;
    }
    if (pasFaits === 0 && evtsVisuels.length > 0) {
      scene.pas(0.001, tScene, evtsVisuels, percep);
    }
    scene.dessiner();

    if (debugEl) {
      fpsCompteur++;
      if (maintenant - fpsChrono >= 500) {
        fpsCourant = Math.round((fpsCompteur * 1000) / (maintenant - fpsChrono));
        fpsCompteur = 0;
        fpsChrono = maintenant;
        debugEl.textContent = `${fpsCourant} fps · ${scene.particules.nbActifs} part. · ${moteurAudio?.noeudsActifs || 0} nœuds · ${nomEcran}`;
      }
    }
  }

  const paramsUrl = new URLSearchParams(window.location.search);
  const demarrerAeronef = paramsUrl.has('aeronef') || window.location.hash === '#aeronef';
  if (demarrerAeronef) {
    app.naviguer('jeu-libre', { aeronef: true, corail: true });
  } else if (window.location.hash === '#ecrire') {
    // « Écrire » relit la partition sauvegardée (clé « clinamen.ecrire.source ») : une autre page du site, « Un rien »,
    // y dépose sa loi avant de mener ici.
    app.naviguer('ecrire');
  } else {
    app.naviguer('ouverture');
  }
  requestAnimationFrame(boucle);

  // Exposer état lecture seule et pilotage de Jeu libre utiles aux tests
  window.CLINAMEN._etat = () => {
    const jl = controleurJeuLibre?.etat?.() || null;
    return {
      ecran: nomEcran,
      particules: scene.particules.nbActifs,
      mouvementReduit: app.mouvementReduit,
      fps: fpsCourant,
      aeronef: jl ? jl.aeronef : false,
      canalAeronef: jl ? jl.canalAeronef : null,
      corail: jl ? jl.corail : false,
      geste: jl ? jl.geste : 'repos',
      duo: jl ? jl.duo : null,
    };
  };

  window.CLINAMEN._piloterJeuLibre = {
    activerCorail(v) {
      return controleurJeuLibre ? controleurJeuLibre.activerCorail(v) : false;
    },
    activerAeronef(v) {
      return controleurJeuLibre ? controleurJeuLibre.activerAeronef(v) : Promise.resolve(false);
    },
    definirCanal(c) {
      return controleurJeuLibre ? controleurJeuLibre.definirCanal(c) : Promise.resolve(null);
    },
    injecterSouffle(pression, turbulence, dureeMs) {
      return controleurJeuLibre ? controleurJeuLibre.injecterSouffle(pression, turbulence, dureeMs) : Promise.resolve(false);
    },
    contacteurImpulsion(dureeMs) {
      return controleurJeuLibre ? controleurJeuLibre.contacteurImpulsion(dureeMs) : Promise.resolve(null);
    },
    deposerCatalyseur(nx, ny, rayon, dose) {
      if (controleurJeuLibre) controleurJeuLibre.deposerCatalyseur(nx, ny, rayon, dose);
    },
    activerDuo(v) {
      return controleurJeuLibre ? controleurJeuLibre.activerDuo(v) : false;
    },
  };
}

// --- API globale (tests, outils d'écoute et de film hors-ligne) ---

function construireEvenementsVisuels(compile) {
  const evts = [];
  for (const e of compile.evenements || []) {
    if (e.preecho && e.preecho >= 0.2) {
      evts.push({ ...e, t: Math.max(0, e.t - e.preecho), _estPreEchoVisuel: true });
    }
    evts.push(e);
  }
  evts.sort((a, b) => a.t - b.t);
  return evts;
}

window.CLINAMEN = {
  version: VERSION,
  oeuvres: OEUVRES,
  compiler,

  async rendreSon(source, { sampleRate = 44100, jusqua = null } = {}) {
    boucleEnPauseHorsLigne = true;
    try {
      dernierRendu = await rendreHorsLigne(source, { sampleRate, jusqua, cache: cacheGlobal });
      return {
        duree: dernierRendu.duree,
        sampleRate: dernierRendu.sampleRate,
        longueur: dernierRendu.audioBuffer.length,
        canaux: dernierRendu.audioBuffer.numberOfChannels,
        meta: dernierRendu.compile.meta,
        stats: dernierRendu.compile.stats,
      };
    } finally {
      boucleEnPauseHorsLigne = false;
    }
  },

  pcm16(debutSec, finSec) {
    if (!dernierRendu) throw new Error('Aucun rendu audio en mémoire. Appelez rendreSon() d’abord.');
    const buf = dernierRendu.audioBuffer;
    const sr = buf.sampleRate;
    const i0 = Math.max(0, Math.floor(debutSec * sr));
    const i1 = Math.min(buf.length, Math.floor(finSec * sr));
    const n = Math.max(0, i1 - i0);
    const chL = buf.getChannelData(0);
    const chR = buf.numberOfChannels > 1 ? buf.getChannelData(1) : chL;
    const inter = new Int16Array(n * 2);
    let nans = 0;
    let ecretes = 0;

    for (let i = 0; i < n; i++) {
      let l = chL[i0 + i];
      let r = chR[i0 + i];
      if (!Number.isFinite(l)) { nans++; l = 0; }
      if (!Number.isFinite(r)) { nans++; r = 0; }
      if (Math.abs(l) >= 0.999) ecretes++;
      if (Math.abs(r) >= 0.999) ecretes++;
      const cl = Math.max(-1, Math.min(1, l));
      const cr = Math.max(-1, Math.min(1, r));
      inter[i * 2] = cl < 0 ? Math.round(cl * 32768) : Math.round(cl * 32767);
      inter[i * 2 + 1] = cr < 0 ? Math.round(cr * 32768) : Math.round(cr * 32767);
    }

    return {
      base64: int16EnBase64(inter),
      echantillons: n,
      sampleRate: sr,
      canaux: 2,
      nans,
      ecretes,
    };
  },

  async rendreImages(
    temps,
    { largeur = 480, hauteur = 270, fps = 30, format = 'image/png', qualite = 0.92, horodater = false, surtitres = false } = {}
  ) {
    if (!dernierRendu) throw new Error('Aucun rendu audio en mémoire. Appelez rendreSon() d’abord.');
    boucleEnPauseHorsLigne = true;
    try {
      const { audioBuffer, compile } = dernierRendu;
      const percepteur = creerPercepteurTampon(audioBuffer);
      const scene = obtenirSceneHorsLigne('images', largeur, hauteur, compile.meta.graine);
      scene.particules.etat.clinamen = compile.meta.clinamen ?? 0.15;

      const avecOverlay = horodater || surtitres;
      let overlayCanvas = null;
      let overlayCtx = null;
      if (avecOverlay) {
        overlayCanvas = document.createElement('canvas');
        overlayCanvas.width = largeur;
        overlayCanvas.height = hauteur;
        overlayCtx = overlayCanvas.getContext('2d');
      }

      const cibles = [...temps].map((t, idx) => ({ t, idx })).sort((a, b) => a.t - b.t);
      const sorties = new Array(temps.length);
      const dt = 1 / fps;
      const evts = construireEvenementsVisuels(compile);
      let evtCursor = 0;
      let tSim = 0;
      let sectionActive = '';
      let penseeActive = null;

      for (const cible of cibles) {
        const tBut = Math.max(0, cible.t);
        const nbPas = Math.max(1, Math.ceil((tBut - tSim) / dt));
        for (let step = 0; step < nbPas; step++) {
          const tSuiv = Math.min(tBut, tSim + dt);
          const pasDt = Math.max(1e-4, tSuiv - tSim);
          const duPas = [];
          while (evtCursor < evts.length && evts[evtCursor].t <= tSuiv + 1e-6) {
            const e = evts[evtCursor++];
            duPas.push(e);
            if (e.organe === 'section' && e.texte) sectionActive = e.texte;
            if (e.organe === 'pensee' && e.texte) {
              penseeActive = { texte: e.texte, debut: e.t, fin: e.t + (e.dur || 4) };
            }
          }
          const percep = percepteur.evaluer(tSuiv);
          scene.pas(pasDt, tSuiv, duPas, percep);
          scene.dessiner();
          tSim = tSuiv;
        }

        if (avecOverlay && overlayCtx) {
          overlayCtx.drawImage(scene.canvas, 0, 0);
          if (penseeActive && tBut >= penseeActive.debut && tBut <= penseeActive.fin) {
            const fadeIn = Math.min(1, (tBut - penseeActive.debut) / 0.5);
            const fadeOut = Math.min(1, (penseeActive.fin - tBut) / 0.5);
            dessinerSurtitre(overlayCtx, penseeActive.texte, largeur, hauteur, Math.min(fadeIn, fadeOut));
          }
          if (horodater) {
            overlayCtx.fillStyle = 'rgba(5, 5, 8, 0.62)';
            overlayCtx.fillRect(8, hauteur - 26, Math.min(largeur - 16, 250), 19);
            overlayCtx.font = '11px "SF Mono", Menlo, monospace';
            overlayCtx.fillStyle = '#ede6d6';
            const label = sectionActive ? `${formaterHorodatage(tBut)} · ${sectionActive}` : formaterHorodatage(tBut);
            overlayCtx.fillText(label.slice(0, 34), 13, hauteur - 13);
          }
          sorties[cible.idx] = overlayCanvas.toDataURL(format, qualite);
        } else {
          sorties[cible.idx] = scene.capturerDataURL(format, qualite);
        }
      }

      return sorties;
    } finally {
      boucleEnPauseHorsLigne = false;
    }
  },

  async ouvrirFilm({ largeur = 960, hauteur = 540, fps = 30, de = 0, surtitres = true } = {}) {
    if (!dernierRendu) throw new Error('Aucun rendu audio en mémoire. Appelez rendreSon() d’abord.');
    boucleEnPauseHorsLigne = true;
    try {
      const { audioBuffer, compile } = dernierRendu;
      const percepteur = creerPercepteurTampon(audioBuffer);
      const scene = obtenirSceneHorsLigne('film', largeur, hauteur, compile.meta.graine);
      scene.particules.etat.clinamen = compile.meta.clinamen ?? 0.15;

      let overlayCanvas = null;
      let overlayCtx = null;
      if (surtitres) {
        overlayCanvas = document.createElement('canvas');
        overlayCanvas.width = largeur;
        overlayCanvas.height = hauteur;
        overlayCtx = overlayCanvas.getContext('2d');
      }

      const dt = 1 / fps;
      const evts = construireEvenementsVisuels(compile);
      let evtCursor = 0;
      let tSim = 0;
      let penseeActive = null;

      // Avance rapide de la physique jusqu'à `de` (et préchauffage du tampon mémoire sur les 2,5 s précédant `de`)
      const debutDessin = Math.max(0, de - 2.5);
      const nbPasAvance = Math.floor(de * fps);
      for (let k = 0; k < nbPasAvance; k++) {
        const tSuiv = (k + 1) * dt;
        const duPas = [];
        while (evtCursor < evts.length && evts[evtCursor].t <= tSuiv + 1e-6) {
          const e = evts[evtCursor++];
          duPas.push(e);
          if (e.organe === 'pensee' && e.texte) {
            penseeActive = { texte: e.texte, debut: e.t, fin: e.t + (e.dur || 4) };
          }
        }
        const percep = tSuiv >= debutDessin ? percepteur.evaluer(tSuiv) : null;
        scene.pas(dt, tSuiv, duPas, percep);
        if (tSuiv >= debutDessin) scene.dessiner();
        tSim = tSuiv;
      }

      etatFilm = {
        scene,
        percepteur,
        evts,
        evtCursor,
        tSim,
        dt,
        largeur,
        hauteur,
        surtitres,
        overlayCanvas,
        overlayCtx,
        penseeActive,
      };
      return { pret: true, tSim };
    } finally {
      boucleEnPauseHorsLigne = false;
    }
  },

  lotFilm(nbImages = 30, { format = 'image/jpeg', qualite = 0.88 } = {}) {
    if (!etatFilm) throw new Error('Appelez ouvrirFilm() avant lotFilm().');
    boucleEnPauseHorsLigne = true;
    try {
      const st = etatFilm;
      const sorties = [];

      for (let k = 0; k < nbImages; k++) {
        const tSuiv = st.tSim + st.dt;
        const duPas = [];
        while (st.evtCursor < st.evts.length && st.evts[st.evtCursor].t <= tSuiv + 1e-6) {
          const e = st.evts[st.evtCursor++];
          duPas.push(e);
          if (e.organe === 'pensee' && e.texte) {
            st.penseeActive = { texte: e.texte, debut: e.t, fin: e.t + (e.dur || 4) };
          }
        }
        const percep = st.percepteur.evaluer(tSuiv);
        st.scene.pas(st.dt, tSuiv, duPas, percep);
        st.scene.dessiner();
        st.tSim = tSuiv;

        if (st.surtitres && st.overlayCtx) {
          st.overlayCtx.drawImage(st.scene.canvas, 0, 0);
          if (st.penseeActive && tSuiv >= st.penseeActive.debut && tSuiv <= st.penseeActive.fin) {
            const fadeIn = Math.min(1, (tSuiv - st.penseeActive.debut) / 0.5);
            const fadeOut = Math.min(1, (st.penseeActive.fin - tSuiv) / 0.5);
            dessinerSurtitre(st.overlayCtx, st.penseeActive.texte, st.largeur, st.hauteur, Math.min(fadeIn, fadeOut));
          }
          sorties.push(st.overlayCanvas.toDataURL(format, qualite));
        } else {
          sorties.push(st.scene.capturerDataURL(format, qualite));
        }
      }

      return sorties;
    } finally {
      boucleEnPauseHorsLigne = false;
    }
  },
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', demarrerApplication);
} else {
  demarrerApplication();
}
