// Écran 2 : Répertoire typographique par-dessus la pluie d'atomes.
// Touches 1–9 puis 0 pour la dixième entrée, flèches ↑/↓ + Entrée, clic/tap direct.

import { entreeSixLivres, ouvrirSixLivres, sixLivresARouvrir, pointeurABouge, commandeHorsDeLaListe } from './six-livres.js';

// Onze entrées aujourd'hui (la onzième n'a pas de touche : flèches et clic) ; une œuvre de plus ne s'écrirait pas
// en chiffres arabes au milieu des romains.
const ROMAINS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// Les œuvres de la première langue écrivent la suite des notes, pas une loi : elles viennent après, sous cet intertitre.
export const AVANT_LA_LOI = 'Avant la loi';

// Comme « Hors des Livres » : l'intertitre se voit sans se lire ; chaque œuvre le porte dans son nom accessible.
function intertitreAvantLaLoi() {
  const li = document.createElement('li');
  li.className = 'rep-intertitre';
  li.setAttribute('aria-hidden', 'true');
  li.textContent = `${AVANT_LA_LOI} — la première langue, qui écrit la suite des notes`;
  return li;
}

export function monterRepertoire(conteneur, app) {
  const el = document.createElement('section');
  el.className = 'ecran repertoire';
  el.setAttribute('aria-label', 'Répertoire');

  // Le tutoriel (00-…) reste dans « Écrire › Charger… » ; il n'est une entrée que s'il n'y a pas d'autre œuvre.
  const oeuvresPrincipales = app.oeuvres.filter((o) => !o.id.startsWith('00-'));
  const listeOeuvres = oeuvresPrincipales.length > 0 ? oeuvresPrincipales : app.oeuvres;

  // D'abord ce qui écrit des lois (les Livres, Le monde, Les relèves), puis les mains (Jeu libre, Écrire) ; les œuvres de la
  // première langue, qui écrivent des notes, viennent après, sous l'intertitre « Avant la loi ».
  const entrees = [
    entreeSixLivres(),
    {
      type: 'monde',
      titre: 'Le monde',
      detail: 'Une pièce sans début ni fin, la même pour tous au même instant',
      duree: 'sans fin',
    },
    {
      type: 'releves',
      titre: 'Les relèves',
      detail: 'Le monde, où deux fois par jour un modèle écrit la loi du nouveau-né',
      duree: 'sans fin',
    },
    {
      type: 'jeu-libre',
      titre: 'Jeu libre',
      detail: 'Votre main, vos touches, vos mots dévient la pluie en direct',
      duree: 'direct',
      sep: true,
    },
    {
      type: 'ecrire',
      titre: 'Écrire',
      detail: 'Une loi de quatre lignes : la changer, l’écouter aussitôt',
      duree: 'atelier',
    },
    ...listeOeuvres.map((o, k) => ({
      type: 'oeuvre',
      titre: o.titre,
      detail: o.sousTitre || 'Partition .clinamen',
      duree: o.dureeTexte || '',
      oeuvre: o,
      etiquette: AVANT_LA_LOI,
      intertitre: k === 0,
    })),
  ];

  el.innerHTML = `
    <header class="rep-entete">
      <h1 class="rep-marque">CLINAMEN <span class="rep-sous">machine à dévier</span></h1>
      <p class="rep-devise">Une partition est une loi, pas une liste. Jouer, c’est tirer.</p>
    </header>
    <ol class="rep-liste" role="menu"></ol>
    <footer class="rep-pied">
      <span>Touches ${entrees.length >= 10 ? '1–9, 0' : `1–${entrees.length}`} · Flèches &amp; Entrée · Glisser pour courber la pluie</span>
      <div class="rep-actions">
        <button type="button" class="lien-discret" data-act="reduit">Mouvement : ${app.mouvementReduit ? 'réduit' : 'libre'} (M)</button>
        <button type="button" class="lien-discret" data-act="aide">Guide (?)</button>
      </div>
    </footer>
  `;

  const ol = el.querySelector('.rep-liste');
  const boutons = [];
  let indexSel = 0;
  // La liste peut défiler sous un pointeur immobile : le survol ne reprend la main que si le pointeur bouge.
  let auClavier = false;
  ol.addEventListener('pointermove', (e) => {
    if (!pointeurABouge(e)) return;
    auClavier = false;
    const sous = boutons.indexOf(e.target?.closest?.('.rep-btn')); // la ligne arrivée sous le pointeur par défilement
    if (sous >= 0 && sous !== indexSel) majSelection(sous);
  });

  entrees.forEach((ent, i) => {
    const li = document.createElement('li');
    li.className = `rep-item${ent.sep ? ' sep' : ''}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rep-btn';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.index = String(i);
    btn.innerHTML = `
      <span class="rep-num">${ROMAINS[i] || i + 1}</span>
      <span>
        <span class="rep-nom">${ent.titre}</span>
        <span class="rep-detail">${ent.detail}</span>
      </span>
      <span class="rep-duree">${ent.duree}</span>
    `;
    // Le nom accessible garde tout ce que la ligne montre : l'intertitre, le chiffre, le titre, le détail, la durée.
    if (ent.etiquette) btn.setAttribute('aria-label', `${ent.etiquette} — ${ROMAINS[i] || i + 1}. ${ent.titre} — ${ent.detail}${ent.duree ? ` (${ent.duree})` : ''}`);
    btn.addEventListener('mouseenter', () => {
      if (!auClavier) majSelection(i);
    });
    btn.addEventListener('click', () => activer(i));
    li.appendChild(btn);
    if (ent.intertitre) ol.appendChild(intertitreAvantLaLoi());
    ol.appendChild(li);
    boutons.push(btn);
  });

  function majSelection(idx) {
    indexSel = ((idx % entrees.length) + entrees.length) % entrees.length;
    boutons.forEach((b, i) => b.classList.toggle('selectionne', i === indexSel));
  }

  // Sous-liste « Les Six Livres » : tant qu'elle est ouverte, elle reçoit le clavier.
  let sixLivres = null;
  function ouvrirLivres() {
    sixLivres = ouvrirSixLivres(el, app, () => {
      sixLivres = null;
      auClavier = true;
      majSelection(entrees.findIndex((ent) => ent.type === 'livres'));
    });
  }

  function activer(idx) {
    const ent = entrees[idx];
    if (!ent) return;
    if (ent.type === 'oeuvre') {
      app.naviguer('concert', { oeuvre: ent.oeuvre });
    } else if (ent.type === 'jeu-libre') {
      app.naviguer('jeu-libre');
    } else if (ent.type === 'ecrire') {
      app.naviguer('ecrire');
    } else if (ent.type === 'livres') {
      ouvrirLivres();
    } else if (ent.type === 'monde') {
      app.naviguer('monde');
    } else if (ent.type === 'releves') {
      app.naviguer('releves');
    }
  }

  const btnReduit = el.querySelector('[data-act="reduit"]');
  const btnAide = el.querySelector('[data-act="aide"]');
  btnReduit.addEventListener('click', () => {
    const r = app.basculerMouvementReduit();
    btnReduit.textContent = `Mouvement : ${r ? 'réduit' : 'libre'} (M)`;
  });
  btnAide.addEventListener('click', () => app.basculerAide());

  function onMouvement(e) {
    const r = typeof e.detail === 'boolean' ? e.detail : app.mouvementReduit;
    btnReduit.textContent = `Mouvement : ${r ? 'réduit' : 'libre'} (M)`;
  }

  function onKeyDown(e) {
    if (app.aideOuverte) return;
    if (sixLivres) {
      sixLivres.surTouche(e);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      auClavier = true;
      majSelection(indexSel + 1);
      boutons[indexSel].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      auClavier = true;
      majSelection(indexSel - 1);
      boutons[indexSel].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      if (commandeHorsDeLaListe(e, ol)) return; // « Guide », « Mouvement » : le navigateur active le bouton
      e.preventDefault();
      activer(indexSel);
    } else if (e.key >= '0' && e.key <= '9') {
      // Les neuf premières entrées ont leur chiffre ; la dixième a le zéro ; au-delà, flèches et clic.
      const n = e.key === '0' ? 9 : parseInt(e.key, 10) - 1;
      if (n < entrees.length) {
        e.preventDefault();
        activer(n);
      }
    }
  }

  function onPointerMove(e) {
    app.scene.particules.definirPointeur(
      e.clientX / Math.max(1, window.innerWidth),
      e.clientY / Math.max(1, window.innerHeight),
      true
    );
  }

  conteneur.appendChild(el);
  majSelection(0);
  if (sixLivresARouvrir()) ouvrirLivres();
  app.scene.particules.etat.clinamen = 0.14;
  app.scene.particules.etat.noirBlanc = 0;
  app.scene.particules.etat.briquets = 0;
  app.scene.particules.etat.memoire = 0.942;

  requestAnimationFrame(() => el.classList.add('actif'));
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('clinamen-mouvement', onMouvement);

  return function demonter() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('clinamen-mouvement', onMouvement);
    app.scene.particules.definirPointeur(0.5, 0.5, false);
    el.remove();
  };
}
