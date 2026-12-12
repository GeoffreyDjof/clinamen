// Écran 5 : Écrire — éditeur de la langue .clinamen sur la scène vivante.
// Cmd/Ctrl+Entrée joue ; erreurs en français cliquables avec n° de ligne ; Ouvrir/Télécharger .clinamen ; localStorage.

import { compiler } from '../langue/compile.js';
import { parser } from '../langue/parse.js';
import { apprendre, resteAApprendre } from '../langue/apprendre.js';
import { Ordonnanceur } from '../son/ordonnanceur.js';
import { LIVRES } from '../generated/livres.js';
import { HORS_LIVRES } from '../generated/hors-livres.js';
import { CLOCHE } from './cloche.js';

const CLE_STOCKAGE = 'clinamen.ecrire.source';
// La partition qui était sauvegardée ici avant qu'une autre page (« Un rien ») n'y dépose la sienne.
const CLE_PRECEDENTE = 'clinamen.ecrire.precedente';
const ID_PRECEDENTE = 'precedente';

function lirePrecedente() {
  try {
    return localStorage.getItem(CLE_PRECEDENTE) || null;
  } catch {
    return null;
  }
}

// Ce que « Charger… » propose, par groupes : la cloche d'abord (et la partition précédente, s'il y en a une), puis
// les lois (langue 2), puis les listes (première langue).
function groupesACharger(oeuvres, precedente) {
  const pourCommencer = [{ id: 'cloche', titre: 'La cloche — quatre lignes, huit tirages', source: CLOCHE }];
  if (precedente) pourCommencer.push({ id: ID_PRECEDENTE, titre: 'La partition précédente', source: precedente });
  return [
    { etiquette: 'Pour commencer', partitions: pourCommencer },
    { etiquette: 'Les Six Livres', partitions: LIVRES.map((l) => ({ id: `livre:${l.id}`, titre: `Livre ${['I', 'II', 'III', 'IV', 'V', 'VI'][l.rang - 1] || l.rang} — ${l.titre}`, source: l.source })) },
    { etiquette: 'Hors des Livres', partitions: HORS_LIVRES.map((p) => ({ id: `hors:${p.id}`, titre: p.titre, source: p.source })) },
    { etiquette: 'Avant la loi — première langue', partitions: oeuvres.map((o) => ({ id: `oeuvre:${o.id}`, titre: o.titre, source: o.source })) },
  ].filter((g) => g.partitions.length > 0);
}

export function monterEcrire(conteneur, app, { source: sourceInitiale = null } = {}) {
  let depart = sourceInitiale;
  if (depart === null) {
    try {
      depart = localStorage.getItem(CLE_STOCKAGE) || CLOCHE;
    } catch {
      depart = CLOCHE;
    }
  }

  const el = document.createElement('section');
  el.className = 'ecran ecrire';
  el.setAttribute('aria-label', 'Atelier d’écriture .clinamen');
  el.innerHTML = `
    <div class="ecrire-panneau">
      <div class="ecrire-barre">
        <button type="button" class="ecrire-btn primaire" data-act="jouer">Jouer (⌘↵)</button>
        <button type="button" class="ecrire-btn" data-act="arreter">Arrêter</button>
        <select class="ecrire-select" aria-label="Charger une partition du répertoire">
          <option value="">Charger…</option>
        </select>
        <button type="button" class="ecrire-btn" data-act="ouvrir">Ouvrir</button>
        <button type="button" class="ecrire-btn" data-act="telecharger">Télécharger</button>
        <button type="button" class="ecrire-btn" data-act="retour">Répertoire</button>
        <input type="file" accept=".clinamen,.txt" hidden>
      </div>
      <textarea class="ecrire-zone" spellcheck="false" aria-label="Code source de la partition .clinamen"></textarea>
      <div class="ecrire-statut" role="status" aria-live="polite">
        <div class="ecrire-ok">Prêt. Pressez Cmd/Ctrl+Entrée pour compiler et écouter.</div>
      </div>
    </div>
    <div class="pensee-couche" aria-live="polite"></div>
  `;
  conteneur.appendChild(el);

  const textarea = el.querySelector('.ecrire-zone');
  const statutEl = el.querySelector('.ecrire-statut');
  const select = el.querySelector('.ecrire-select');
  const inputFile = el.querySelector('input[type="file"]');
  const penseeEl = el.querySelector('.pensee-couche');

  textarea.value = depart;
  const aCharger = new Map();
  for (const groupe of groupesACharger(app.oeuvres, lirePrecedente())) {
    const og = document.createElement('optgroup');
    og.label = groupe.etiquette;
    for (const p of groupe.partitions) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.titre;
      og.appendChild(opt);
      aCharger.set(p.id, p);
    }
    select.appendChild(og);
  }

  let demonte = false;
  let ordonnanceur = null;
  let timerPensee = null;
  let idLecture = 0;

  function afficherStatutOk(texte) {
    statutEl.textContent = '';
    const d = document.createElement('div');
    d.className = 'ecrire-ok';
    d.textContent = texte;
    statutEl.appendChild(d);
  }

  requestAnimationFrame(() => el.classList.add('actif'));

  function sauvegarder() {
    try {
      localStorage.setItem(CLE_STOCKAGE, textarea.value);
    } catch {
      // Ignorer si stockage bloqué en file:// privé
    }
  }

  function allerALigne(numLigne) {
    const lignes = textarea.value.split('\n');
    let pos = 0;
    for (let i = 0; i < Math.min(numLigne - 1, lignes.length); i++) {
      pos += lignes[i].length + 1;
    }
    textarea.focus();
    textarea.setSelectionRange(pos, pos + (lignes[numLigne - 1]?.length || 0));
  }

  function arreterLecture() {
    idLecture++;
    if (ordonnanceur) {
      ordonnanceur.arreter();
      app.definirOrdonnanceurActif(null);
      ordonnanceur = null;
    }
    clearTimeout(timerPensee);
    penseeEl.classList.remove('visible');
  }

  async function jouerPartition() {
    arreterLecture();
    const monId = ++idLecture;
    sauvegarder();
    // Une partition à réseau s'apprend d'abord, hors du fil (la boucle reprend si le texte change entre-temps).
    while (resteAApprendre(textarea.value)) {
      const appris = await apprendre(textarea.value, {
        poursuivre: () => !demonte && monId === idLecture,
        onProgres: (part) => afficherStatutOk(`Le réseau apprend… ${Math.round(100 * part)} %`),
      });
      if (!appris) return;
    }
    const res = compiler(textarea.value);
    statutEl.textContent = '';

    if (!res.ok) {
      res.erreurs.forEach((err) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ecrire-erreur';
        b.textContent = err.message;
        b.addEventListener('click', () => allerALigne(err.ligne));
        statutEl.appendChild(b);
      });
      return;
    }

    res.avertissements.forEach((av) => {
      const d = document.createElement('div');
      d.className = 'ecrire-avert';
      d.textContent = av.message;
      statutEl.appendChild(d);
    });

    const okDiv = document.createElement('div');
    okDiv.className = 'ecrire-ok';
    okDiv.textContent = `Accordage… (${res.stats.nbEvenements} événements, ${res.stats.nbDevies} déviés, ${res.stats.nbCollisions} collisions)`;
    statutEl.appendChild(okDiv);

    const { ctx, moteur } = await app.assurerAudio(res.meta.espace);
    // Comme au concert : la compilation vient de se faire dans cette tâche, on rend la main avant l'accordage.
    await new Promise((suite) => setTimeout(suite, 0));
    if (demonte || monId !== idLecture) return;
    moteur.gainFondu.gain.cancelScheduledValues(ctx.currentTime);
    moteur.gainFondu.gain.setValueAtTime(1, ctx.currentTime);

    await moteur.preparer(res.evenements, { ceder: true });
    if (demonte || monId !== idLecture) return;

    app.scene.reinitialiser(res.meta.graine);
    app.scene.particules.etat.clinamen = res.meta.clinamen ?? 0.15;

    okDiv.textContent = `En lecture : « ${res.meta.titre} » (${Math.round(res.duree)} s · ${res.stats.nbDevies} écarts · ${res.stats.nbCollisions} collisions)`;

    ordonnanceur = new Ordonnanceur(ctx, moteur, res, {
      onPensee: (texte, dur) => {
        clearTimeout(timerPensee);
        penseeEl.textContent = texte;
        penseeEl.classList.add('visible');
        timerPensee = setTimeout(() => penseeEl.classList.remove('visible'), Math.max(2000, dur * 1000));
      },
      onFin: () => {
        okDiv.textContent = `Terminé : « ${res.meta.titre} ». Modifiez et pressez ⌘↵.`;
      },
    });
    app.definirOrdonnanceurActif(ordonnanceur);
    ordonnanceur.demarrer();
  }

  function telecharger() {
    sauvegarder();
    const res = parser(textarea.value);
    const slug = (res.meta?.titre || 'partition')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'partition';
    const blob = new Blob([textarea.value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.clinamen`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  textarea.addEventListener('input', sauvegarder);
  select.addEventListener('change', () => {
    const o = aCharger.get(select.value);
    if (o) {
      arreterLecture();
      let source = o.source;
      if (o.id === ID_PRECEDENTE) {
        // La partition précédente revient, et celle qu'elle remplace prend sa place : rien ne se perd. Si celle-ci
        // ne peut pas être mise de côté (stockage plein), la précédente n'est pas chargée : elle l'écraserait.
        source = lirePrecedente() ?? o.source;
        try {
          if (textarea.value && textarea.value !== source) localStorage.setItem(CLE_PRECEDENTE, textarea.value);
        } catch {
          statutEl.textContent = '';
          const d = document.createElement('div');
          d.className = 'ecrire-avert';
          d.textContent = 'La partition en cours n’a pas pu être mise de côté : la précédente n’est pas chargée. Téléchargez d’abord la partition en cours.';
          statutEl.appendChild(d);
          select.value = '';
          return;
        }
      }
      textarea.value = source;
      sauvegarder();
      afficherStatutOk(`Partition « ${o.titre} » chargée.`);
    }
    select.value = '';
  });

  el.querySelector('[data-act="jouer"]').addEventListener('click', jouerPartition);
  el.querySelector('[data-act="arreter"]').addEventListener('click', () => {
    arreterLecture();
    afficherStatutOk('Arrêté.');
  });
  el.querySelector('[data-act="ouvrir"]').addEventListener('click', () => inputFile.click());
  el.querySelector('[data-act="telecharger"]').addEventListener('click', telecharger);
  el.querySelector('[data-act="retour"]').addEventListener('click', () => app.naviguer('repertoire'));

  inputFile.addEventListener('change', async () => {
    const f = inputFile.files?.[0];
    if (!f) return;
    const texte = await f.text();
    // Un fichier ouvert remplace tout le texte, comme le sélecteur : ce qui jouait, ou s'apprenait pour jouer, s'arrête.
    arreterLecture();
    textarea.value = texte;
    sauvegarder();
    afficherStatutOk(`Fichier « ${f.name} » ouvert.`);
    inputFile.value = '';
  });

  function onKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      jouerPartition();
    } else if (e.key === 'Escape' && !app.aideOuverte) {
      e.preventDefault();
      app.naviguer('repertoire');
    }
  }

  window.addEventListener('keydown', onKeyDown);

  return function demonter() {
    demonte = true;
    arreterLecture();
    window.removeEventListener('keydown', onKeyDown);
    el.remove();
  };
}
