// Écran « Le monde » — une pièce sans début ni fin, la même pour tous au même instant.
// On n'assiste pas à un concert : on entre dans un lieu. L'écran reprend le voile, les surtitres et le HUD du
// concert ; le HUD dit l'heure universelle, la région, l'âge des deux lignées et l'adresse de la page.
// Pas de pause : Échap quitte le monde, qui continue ; on le retrouve où il en est.

import { MONDE } from '../generated/monde.js';
import { RELEVES } from '../generated/releves.js';
import { lireLoi } from '../monde/loi.js';
import { lireReleves } from '../monde/releves.js';
import { teteDuRegistre, entreeDuRegistre, relevesPassees } from './registre.js';
import { JeuSansFin } from '../monde/jeu.js';

const deux = (n) => String(n).padStart(2, '0');

function direAge(ms) {
  const minutes = Math.floor(ms / 60000);
  return `${Math.floor(minutes / 60)} h ${deux(minutes % 60)}`;
}

// options.horloge : une fonction qui rend des millisecondes UTC (par défaut, l'heure de la machine).
// options.piece : « monde » ou « releves » — le même lieu ; les relèves y ajoutent le registre (R).
export function monterMonde(conteneur, app, { horloge = () => Date.now(), retour = 'repertoire', piece = 'monde' } = {}) {
  const releves = piece === 'releves';
  const loi = releves ? lireReleves(RELEVES.source, RELEVES.lignes) : lireLoi(MONDE.source);

  const el = document.createElement('section');
  el.className = `ecran concert monde${releves ? ' releves' : ''}`;
  el.setAttribute('aria-label', loi.titre);
  el.innerHTML = `
    <div class="concert-accord">
      <div class="concert-accord-texte">On entre…</div>
      <div class="concert-jauge"><div class="concert-jauge-barre"></div></div>
    </div>
    <div class="toast-fugace" role="status" aria-live="polite"></div>
    <div class="pensee-couche" aria-live="polite"></div>
    <div class="concert-hud">
      <div class="concert-titre"></div>
      <div class="concert-meta">
        <span class="concert-section" data-monde="lieu"></span>
        <span class="concert-temps" data-monde="heure"></span>
      </div>
      <div class="concert-meta">
        <span class="concert-section" data-monde="lignees"></span>
        <span class="concert-temps" data-monde="adresse"></span>
      </div>
      <div class="concert-commandes">
        <button type="button" class="cmd-btn" data-cmd="plein">Plein écran (F)</button>
        ${releves ? '<button type="button" class="cmd-btn" data-cmd="registre" aria-expanded="false">Registre (R)</button>' : ''}
        <button type="button" class="cmd-btn" data-cmd="aide">Aide (?)</button>
        <button type="button" class="cmd-btn" data-cmd="retour">Quitter le monde (Échap)</button>
      </div>
    </div>
    ${releves ? '<aside class="registre" aria-label="Registre des relèves" hidden><div class="registre-tete"></div><ol class="registre-liste"></ol></aside>' : ''}
  `;
  conteneur.appendChild(el);

  const voile = el.querySelector('.concert-accord');
  const jauge = el.querySelector('.concert-jauge-barre');
  const penseeEl = el.querySelector('.pensee-couche');
  const hudEl = el.querySelector('.concert-hud');
  const toastEl = el.querySelector('.toast-fugace');
  const champ = (nom) => el.querySelector(`[data-monde="${nom}"]`);
  el.querySelector('.concert-titre').textContent = loi.titre;
  const registreEl = releves ? el.querySelector('.registre') : null;
  const boutonRegistre = releves ? el.querySelector('[data-cmd="registre"]') : null;

  let demonte = false;
  let jeu = null;
  let timerPensee = null;
  let timerToast = null;
  let timerRepos = null;
  let timerHud = null;

  function afficherToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    clearTimeout(timerToast);
    timerToast = setTimeout(() => toastEl.classList.remove('visible'), 2200);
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
    timerPensee = setTimeout(() => penseeEl.classList.remove('visible'), Math.max(2200, dureeSec * 1000));
  }

  function ecrireHud() {
    if (!jeu || demonte) return;
    const e = jeu.etat();
    const [ainee, cadette] = e.lignees;
    champ('heure').textContent = `${deux(e.heureUTC.h)}:${deux(e.heureUTC.m)}:${deux(e.heureUTC.s)} UTC`;
    champ('lieu').textContent = `Région : ${e.region.nom}${e.heure === 'ordinaire' ? '' : ` — ${e.heure}`}`;
    const dire = (l) => `${l.place}${l.ecrite ? (l.ecrite.nee ? ', écrite' : ', place vide') : ''}`;
    champ('lignees').textContent = `Aînée (${dire(ainee)}) ${direAge(ainee.age)} · cadette (${dire(cadette)}) ${direAge(cadette.age)}`;
    if (registreEl && !registreEl.hidden && relevesPassees(horloge()) !== registreMontre) ecrireRegistre();
    champ('adresse').textContent = e.adresse.texte;
    // La main se retire d'elle-même : l'énergie de la scène décroît à chaque image, le jeu la reçoit ici. Page
    // cachée, plus d'images (l'énergie resterait figée) et plus de main : rien.
    jeu.definirVivant(document.hidden ? 0 : app.scene.particules.pointeur.energie, jeu.vivant.nx, jeu.vivant.ny);
  }

  app.scene.reinitialiser(loi.graine);
  requestAnimationFrame(() => el.classList.add('actif'));
  reveillerHud();

  (async () => {
    const { ctx, moteur } = await app.assurerAudio(loi.espace);
    if (demonte) return;
    jeu = new JeuSansFin(ctx, moteur, loi, {
      horloge,
      chrono: () => performance.now(),
      callbacks: {
        onPensee: (texte, dur) => afficherPensee(texte, dur),
        onRupture: () => afficherToast('Le monde a continué sans vous : le revoici, à l’heure'),
        onPage: (etat) => {
          app.scene.particules.etat.clinamen = etat.optionsDeCompilation.variables.météo;
        },
      },
    });
    window.CLINAMEN._monde = {
      etat: () => jeu.etat(),
      journal: () => jeu.journal.slice(),
      compte: () => ({ ...jeu.compte, cacheOctets: moteur.cache.octets ?? null, cacheEntrees: moteur.cache.taille }),
      // Une main simulée agit comme la vraie : sur la scène (d'où le HUD la relit), et sur le jeu.
      main: (energie, nx = 0.5, ny = 0.5) => {
        app.scene.particules.pointeur.energie = energie;
        jeu.definirVivant(energie, nx, ny);
      },
    };
    ecrireHud();
    await jeu.accorder((p) => {
      if (!demonte) jauge.style.width = `${Math.round(p * 100)}%`;
    });
    if (demonte) return;
    voile.classList.add('cache');
    app.definirOrdonnanceurActif(jeu);
    jeu.demarrer();
    timerHud = setInterval(ecrireHud, 250);
  })().catch(entreeManquee);

  // L'entrée peut échouer (une carte son qui ne s'ouvre pas, une page qui ne compile pas) : le voile le dit, rien ne
  // reste du jeu, et Échap ramène d'où l'on vient.
  function entreeManquee(err) {
    if (demonte) return;
    console.error(err);
    clearInterval(timerHud);
    if (jeu) {
      jeu.arreter();
      app.definirOrdonnanceurActif(null);
      jeu = null;
    }
    delete window.CLINAMEN._monde;
    voile.classList.remove('cache');
    el.querySelector('.concert-accord-texte').textContent = 'Le monde ne s’ouvre pas ici. Échap pour revenir.';
  }

  // Le registre : l'en-tête, puis une entrée par relève passée, la plus récente d'abord. Il se réécrit quand une
  // relève passe pendant qu'il est ouvert.
  let registreMontre = -1;
  function ecrireRegistre() {
    const n = relevesPassees(horloge());
    registreMontre = n;
    const tete = registreEl.querySelector('.registre-tete');
    tete.textContent = '';
    for (const { titre, texte } of teteDuRegistre(RELEVES.bilan, RELEVES.reglages, Math.min(n, loi.releves))) {
      const h = document.createElement('h3');
      h.textContent = titre;
      const p = document.createElement('pre');
      p.textContent = texte;
      tete.appendChild(h);
      tete.appendChild(p);
    }
    const liste = registreEl.querySelector('.registre-liste');
    liste.textContent = '';
    for (let r = Math.min(n, loi.releves) - 1; r >= 0; r--) {
      const li = document.createElement('li');
      li.textContent = entreeDuRegistre(loi.ecrite(r)).join('\n');
      liste.appendChild(li);
    }
  }
  function basculerRegistre() {
    if (!registreEl) return;
    registreEl.hidden = !registreEl.hidden;
    boutonRegistre.setAttribute('aria-expanded', String(!registreEl.hidden));
    if (!registreEl.hidden) ecrireRegistre();
    reveillerHud();
  }

  function surPointeurBouge(e) {
    reveillerHud();
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    app.scene.particules.definirPointeur(nx, ny, true);
    if (jeu) jeu.definirVivant(app.scene.particules.pointeur.energie, nx, ny);
  }

  function basculerPleinEcran() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }

  function onKeyDown(e) {
    if (app.aideOuverte) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      app.naviguer(retour);
    } else if (e.key === ' ' && !e.target?.closest?.('button, a, input, textarea, select')) {
      // (Sur une commande, Espace l'active : c'est au navigateur.)
      e.preventDefault();
      afficherToast('Le monde ne s’arrête pas. Échap pour le quitter : il continuera.');
      reveillerHud();
    } else if (releves && (e.key === 'r' || e.key === 'R')) {
      e.preventDefault();
      basculerRegistre();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      basculerPleinEcran();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const v = app.changerVolume(e.key === 'ArrowUp' ? 0.08 : -0.08);
      afficherToast(`Volume ${Math.round(v * 100)} %`);
    }
  }

  el.querySelector('[data-cmd="plein"]').addEventListener('click', basculerPleinEcran);
  el.querySelector('[data-cmd="aide"]').addEventListener('click', () => app.basculerAide());
  if (boutonRegistre) boutonRegistre.addEventListener('click', basculerRegistre);
  el.querySelector('[data-cmd="retour"]').addEventListener('click', () => app.naviguer(retour));
  el.addEventListener('pointermove', surPointeurBouge);
  window.addEventListener('keydown', onKeyDown);

  return function demonter() {
    demonte = true;
    clearTimeout(timerPensee);
    clearTimeout(timerToast);
    clearTimeout(timerRepos);
    clearInterval(timerHud);
    el.removeEventListener('pointermove', surPointeurBouge);
    window.removeEventListener('keydown', onKeyDown);
    if (jeu) {
      jeu.arreter();
      app.definirOrdonnanceurActif(null);
    }
    delete window.CLINAMEN._monde;
    app.scene.particules.definirPointeur(0.5, 0.5, false);
    el.remove();
  };
}
