// Écran 3 : Concert — plein écran, préparation « L'instrument s'accorde… », surtitres de pensées,
// partition vivante (P), pause (Espace), plein écran (F), volume (↑/↓), déviation humaine en direct.

import { compiler } from '../langue/compile.js';
import { Ordonnanceur } from '../son/ordonnanceur.js';
import { gammeMode, midiVersHz, midiVersNom } from '../solfege.js';
import { creerPartitionVivante } from './partition.js';

function formaterTemps(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

export function monterConcert(conteneur, app, { oeuvre, sourceDirecte = null, retour = 'repertoire' } = {}) {
  const source = sourceDirecte ?? oeuvre?.source ?? '';
  const compile = compiler(source);
  if (!compile.ok) {
    queueMicrotask(() => app.naviguer('ecrire', { source }));
    return () => {};
  }

  const el = document.createElement('section');
  el.className = 'ecran concert';
  el.setAttribute('aria-label', `Concert — ${compile.meta.titre}`);
  el.innerHTML = `
    <div class="concert-accord">
      <div class="concert-accord-texte">L’instrument s’accorde…</div>
      <div class="concert-jauge"><div class="concert-jauge-barre"></div></div>
    </div>
    <div class="toast-fugace" role="status" aria-live="polite"></div>
    <div class="pensee-couche" aria-live="polite"></div>
    <div class="concert-hud">
      <div class="concert-titre"></div>
      <div class="concert-meta">
        <span class="concert-section"></span>
        <span class="concert-temps">0:00 / ${formaterTemps(compile.duree)}</span>
      </div>
      <div class="concert-commandes">
        <button type="button" class="cmd-btn" data-cmd="pause">Pause (Espace)</button>
        <button type="button" class="cmd-btn" data-cmd="partition">Partition (P)</button>
        <button type="button" class="cmd-btn" data-cmd="plein">Plein écran (F)</button>
        <button type="button" class="cmd-btn" data-cmd="aide">Aide (?)</button>
        <button type="button" class="cmd-btn" data-cmd="retour">Répertoire (Échap)</button>
      </div>
    </div>
  `;
  conteneur.appendChild(el);

  const accordVoile = el.querySelector('.concert-accord');
  const jaugeBarre = el.querySelector('.concert-jauge-barre');
  const penseeEl = el.querySelector('.pensee-couche');
  const titreEl = el.querySelector('.concert-titre');
  const sectionEl = el.querySelector('.concert-section');
  const tempsEl = el.querySelector('.concert-temps');
  const hudEl = el.querySelector('.concert-hud');
  const toastEl = el.querySelector('.toast-fugace');
  const btnPause = el.querySelector('[data-cmd="pause"]');
  const btnPart = el.querySelector('[data-cmd="partition"]');
  titreEl.textContent = compile.meta.titre;
  sectionEl.textContent = compile.meta.sousTitre || '';

  const partition = creerPartitionVivante(el, source, {
    onFermer: () => {
      btnPart.classList.remove('actif');
      el.classList.remove('avec-partition');
    },
  });

  let demonte = false;
  let ordonnanceur = null;
  let moteurLocal = null;
  let ctxLocal = null;
  let timerPensee = null;
  let timerToast = null;
  let timerRepos = null;
  let timerHud = null;

  function afficherToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    clearTimeout(timerToast);
    timerToast = setTimeout(() => toastEl.classList.remove('visible'), 1600);
  }

  function reveillerHud() {
    hudEl.classList.remove('repos');
    clearTimeout(timerRepos);
    timerRepos = setTimeout(() => hudEl.classList.add('repos'), 4200);
  }

  function afficherPensee(texte, dureeSec) {
    clearTimeout(timerPensee);
    penseeEl.textContent = texte;
    penseeEl.classList.add('visible');
    timerPensee = setTimeout(() => {
      penseeEl.classList.remove('visible');
    }, Math.max(2200, dureeSec * 1000));
  }

  app.scene.reinitialiser(compile.meta.graine);
  app.scene.particules.etat.clinamen = compile.meta.clinamen ?? 0.15;
  requestAnimationFrame(() => el.classList.add('actif'));
  reveillerHud();

  // Préparation asynchrone puis lancement
  (async () => {
    const { ctx, moteur } = await app.assurerAudio(compile.meta.espace);
    // La compilation vient de se faire dans cette tâche : on rend la main au navigateur avant l'accordage,
    // sans quoi les deux n'en font qu'une, de plus de 50 ms au premier lancement d'une longue pièce.
    await new Promise((suite) => setTimeout(suite, 0));
    if (demonte) return;
    ctxLocal = ctx;
    moteurLocal = moteur;
    moteur.gainFondu.gain.cancelScheduledValues(ctx.currentTime);
    moteur.gainFondu.gain.setValueAtTime(1, ctx.currentTime);

    await moteur.preparer(compile.evenements, {
      ceder: true,
      onProgres: (p) => {
        if (!demonte) jaugeBarre.style.width = `${Math.round(p * 100)}%`;
      },
    });
    if (demonte) return;

    accordVoile.classList.add('cache');
    ordonnanceur = new Ordonnanceur(ctx, moteur, compile, {
      onSection: (nom) => {
        sectionEl.textContent = nom;
      },
      onPensee: (texte, dur) => {
        afficherPensee(texte, dur);
      },
      onLigneActive: (evt) => {
        partition.illuminer(evt);
      },
      onFin: () => {
        afficherToast('Fin de la pièce — Échap pour revenir au répertoire');
        reveillerHud();
      },
    });
    app.definirOrdonnanceurActif(ordonnanceur);
    ordonnanceur.demarrer();

    timerHud = setInterval(() => {
      if (ordonnanceur && !demonte) {
        tempsEl.textContent = `${formaterTemps(ordonnanceur.tempsCourant())} / ${formaterTemps(compile.duree)}`;
        // La main se retire d'elle-même, comme sur la scène (son énergie y décroît à chaque image) ; page cachée, rien.
        ordonnanceur.definirVivant(document.hidden ? 0 : app.scene.particules.pointeur.energie, ordonnanceur.vivant.nx, ordonnanceur.vivant.ny);
      }
    }, 250);
  })().catch((err) => {
    // L'entrée peut échouer (une carte son qui ne s'ouvre pas, un accordage qui lève) : le voile le dit, Échap ramène.
    if (demonte) return;
    console.error(err);
    clearInterval(timerHud);
    if (ordonnanceur) { ordonnanceur.arreter(); app.definirOrdonnanceurActif(null); ordonnanceur = null; }
    accordVoile.classList.remove('cache');
    el.querySelector('.concert-accord-texte').textContent = 'L’instrument ne s’accorde pas ici. Échap pour revenir.';
  });

  // --- Interactions directes pendant le concert ---
  function surPointeurBouge(e) {
    reveillerHud();
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    app.scene.particules.definirPointeur(nx, ny, true);
    if (ordonnanceur) {
      ordonnanceur.definirVivant(app.scene.particules.pointeur.energie, nx, ny);
    }
  }

  function surClicScene(e) {
    if (e.target.closest('.concert-hud, .partition-panneau, .concert-accord')) return;
    if (!ctxLocal || !moteurLocal || !ordonnanceur || ordonnanceur.enPause) return;
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    const mode = compile.modeA ? compile.modeA(ordonnanceur.tempsCourant()) : compile.meta.mode;
    const gamme = gammeMode(mode.tonique, mode.nom, 55, 84);
    const idx = Math.max(0, Math.min(gamme.length - 1, Math.floor((1 - ny) * gamme.length)));
    const midi = gamme[idx] ?? 69;
    const evt = {
      t: ordonnanceur.tempsCourant(),
      dur: 3.0,
      organe: 'verre',
      notes: [{ nom: midiVersNom(midi), midi, hz: midiVersHz(midi), cents: 0, dt: 0, devie: true }],
      params: { force: 0.42, resonance: 1.0, pan: (nx * 2 - 1) * 0.75 },
      ecart: { cents: 0, dt: 0, devie: true, collision: true, parent: 'humain' },
    };
    moteurLocal.jouer(evt, ctxLocal.currentTime + 0.01);
    app.scene.particules.injecterEvenement(evt, app.tempsScene());
  }

  async function basculerPause() {
    if (!ordonnanceur) return;
    const p = await ordonnanceur.basculerPause();
    if (demonte) return;
    btnPause.textContent = p ? 'Reprendre (Espace)' : 'Pause (Espace)';
    btnPause.classList.toggle('actif', p);
    afficherToast(p ? 'En pause' : 'Reprise');
  }

  function basculerPartition() {
    const o = partition.basculer();
    btnPart.classList.toggle('actif', o);
    el.classList.toggle('avec-partition', o);
  }

  function basculerPleinEcran() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function onKeyDown(e) {
    if (app.aideOuverte) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      app.naviguer(retour);
    } else if (e.key === ' ' && !e.target?.closest?.('button, a, input, textarea, select')) {
      // (Sur une commande, Espace l'active : c'est au navigateur.)
      e.preventDefault();
      basculerPause();
    } else if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      basculerPartition();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      basculerPleinEcran();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const v = app.changerVolume(0.08);
      afficherToast(`Volume ${Math.round(v * 100)} %`);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const v = app.changerVolume(-0.08);
      afficherToast(`Volume ${Math.round(v * 100)} %`);
    }
  }

  el.querySelector('[data-cmd="pause"]').addEventListener('click', basculerPause);
  el.querySelector('[data-cmd="partition"]').addEventListener('click', basculerPartition);
  el.querySelector('[data-cmd="plein"]').addEventListener('click', basculerPleinEcran);
  el.querySelector('[data-cmd="aide"]').addEventListener('click', () => app.basculerAide());
  el.querySelector('[data-cmd="retour"]').addEventListener('click', () => app.naviguer(retour));

  el.addEventListener('pointermove', surPointeurBouge);
  el.addEventListener('pointerdown', surClicScene);
  window.addEventListener('keydown', onKeyDown);

  return function demonter() {
    demonte = true;
    clearTimeout(timerPensee);
    clearTimeout(timerToast);
    clearTimeout(timerRepos);
    clearInterval(timerHud);
    el.removeEventListener('pointermove', surPointeurBouge);
    el.removeEventListener('pointerdown', surClicScene);
    window.removeEventListener('keydown', onKeyDown);
    if (ctxLocal?.state === 'suspended') ctxLocal.resume().catch(() => {});
    if (ordonnanceur) {
      ordonnanceur.arreter();
      app.definirOrdonnanceurActif(null);
    }
    app.scene.particules.definirPointeur(0.5, 0.5, false);
    partition.detruire();
    el.remove();
  };
}
