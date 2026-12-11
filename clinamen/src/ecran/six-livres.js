// Écran 2 bis : « Les Six Livres », sous-liste du répertoire.
// Six rangs, ceux du poème de Lucrèce ; un Livre qui n'est pas encore écrit se lit « à venir ».
// La liste vient de src/generated/livres.js, que tools/build.mjs construit depuis oeuvres/livres/*.clinamen :
// ajouter un fichier suffit. Touches 1–6 (le rang), flèches ↑/↓ + Entrée, Échap pour revenir, clic/tap direct.
// Après le Livre VI, sous l'intertitre « Hors des Livres », les pièces de oeuvres/hors-livres (touches 7…) : hors-livres.js.

import { LIVRES } from '../generated/livres.js';
import { lignesHorsLivres, intertitreHorsLivres } from './hors-livres.js';

const RANGS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// Rang du dernier Livre lancé : au retour du concert, le répertoire se rouvre sur la sous-liste, à ce rang.
let rangEnCours = null;

// « 3:30 » + « 3:44 » + … : la durée des Livres écrits, en minutes et secondes.
function dureeDesLivres() {
  const s = LIVRES.reduce((t, l) => {
    const [m, sec] = String(l.dureeTexte || '0:00').split(':').map(Number);
    return t + (m || 0) * 60 + (sec || 0);
  }, 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function entreeSixLivres() {
  return {
    type: 'livres',
    titre: 'Les Six Livres',
    detail: LIVRES.length < RANGS.length
      ? `D’après Lucrèce — ${LIVRES.length} Livres écrits sur ${RANGS.length}`
      : 'D’après Lucrèce — chaque Livre fait entendre un mécanisme ; à leur suite, les pièces hors des Livres',
    duree: dureeDesLivres(),
  };
}

export function sixLivresARouvrir() {
  return rangEnCours !== null;
}

// Une liste qui défile, ou qui apparaît, sous un pointeur immobile produit des survols sans mouvement :
// le survol ne reprend la main sur le clavier que si le pointeur a réellement bougé.
export function pointeurABouge(e) {
  return e.movementX === undefined || e.movementX !== 0 || e.movementY !== 0;
}

// Entrée sur un bouton qui n'est pas une ligne de la liste (le focus y est venu par Tab) n'est pas pour la liste.
export function commandeHorsDeLaListe(e, liste) {
  return Boolean(e.target?.closest?.('button, a, input, textarea, select')) && !liste.contains(e.target);
}

function element(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}

// « Livre II — une loi, deux mondes » : le rang est déjà dans la marge, on ne garde que la suite (de même pour
// « Hors des Livres — … », que l'intertitre dit déjà).
function sansRang(sousTitre) {
  const suite = String(sousTitre || '').replace(/^(?:Livre\s+[IVX]+|Hors des Livres)\s*[—–-]\s*/u, '');
  return suite.charAt(0).toUpperCase() + suite.slice(1);
}

// Ouvre la sous-liste à la place de la liste du répertoire `el`. Tant qu'elle est ouverte, le répertoire lui
// passe le clavier (surTouche). Elle se ferme par Échap ou par sa dernière ligne, puis appelle surFermeture.
export function ouvrirSixLivres(el, app, surFermeture) {
  const principale = el.querySelector('.rep-liste');
  const sousTitre = el.querySelector('.rep-sous');
  const aide = el.querySelector('.rep-pied span');
  const textesPrincipaux = [sousTitre.textContent, aide.textContent];

  const lignes = RANGS.map((romain, i) => ({ romain, livre: LIVRES.find((l) => l.rang === i + 1) || null }));
  lignes.push(...lignesHorsLivres(RANGS.length), { retour: true });
  const nbTouches = Math.min(9, lignes.length - 1);

  const ol = element('ol', 'rep-liste');
  ol.setAttribute('role', 'menu');
  ol.setAttribute('aria-label', 'Les Six Livres, d’après Lucrèce');

  let sel = 0;
  let auClavier = true;
  ol.addEventListener('pointermove', (e) => {
    if (!pointeurABouge(e)) return;
    auClavier = false;
    // Après les flèches, la ligne arrivée sous le pointeur par défilement : s'il y bouge, c'est elle qu'il désigne.
    const sous = boutons.indexOf(e.target?.closest?.('.rep-btn'));
    if (sous >= 0 && sous !== sel) selectionner(sous);
  });
  const boutons = lignes.map((ligne, i) => {
    const li = element('li', `rep-item${ligne.retour ? ' sep' : ''}`);
    const btn = element('button', 'rep-btn');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    const corps = element('span');
    if (ligne.retour) {
      btn.append(element('span', 'rep-num', '←'), corps, element('span', 'rep-duree', 'retour'));
      corps.append(element('span', 'rep-nom', 'Répertoire'), element('span', 'rep-detail', 'Revenir aux œuvres, au Jeu libre et à l’atelier'));
      btn.setAttribute('aria-label', 'Revenir au répertoire');
    } else if (ligne.livre) {
      btn.append(element('span', 'rep-num', ligne.romain), corps, element('span', 'rep-duree', ligne.livre.dureeTexte));
      corps.append(element('span', 'rep-nom', ligne.livre.titre), element('span', 'rep-detail', sansRang(ligne.livre.sousTitre)));
      btn.setAttribute('aria-label', `${ligne.etiquette || `Livre ${ligne.romain}`} — ${ligne.livre.titre}`);
    } else {
      btn.append(element('span', 'rep-num', ligne.romain), corps, element('span', 'rep-duree', ''));
      corps.append(element('span', 'rep-nom', 'à venir'), element('span', 'rep-detail', 'Ce Livre n’est pas encore écrit'));
      btn.setAttribute('aria-label', `Livre ${ligne.romain} — à venir`);
      btn.setAttribute('aria-disabled', 'true');
    }
    btn.addEventListener('mouseenter', () => {
      if (!auClavier) selectionner(i);
    });
    btn.addEventListener('focus', () => selectionner(i));
    btn.addEventListener('click', () => activer(i));
    li.appendChild(btn);
    if (ligne.sousIntertitre) ol.appendChild(intertitreHorsLivres());
    ol.appendChild(li);
    return btn;
  });

  // parTouche : la sélection vient du clavier — le focus la suit, la ligne reste visible, le survol attend.
  function selectionner(i, parTouche = false) {
    sel = ((i % lignes.length) + lignes.length) % lignes.length;
    boutons.forEach((b, k) => b.classList.toggle('selectionne', k === sel));
    if (parTouche) {
      auClavier = true;
      boutons[sel].focus({ preventScroll: true });
      boutons[sel].scrollIntoView({ block: 'nearest' });
    }
  }

  function fermer() {
    const avaitLeFocus = ol.contains(document.activeElement);
    rangEnCours = null;
    ol.remove();
    principale.hidden = false;
    [sousTitre.textContent, aide.textContent] = textesPrincipaux;
    surFermeture();
    if (avaitLeFocus) principale.querySelector('.rep-btn.selectionne')?.focus({ preventScroll: true });
  }

  function activer(i) {
    const ligne = lignes[i];
    if (!ligne) return;
    if (ligne.retour) {
      fermer();
    } else if (ligne.livre) {
      rangEnCours = ligne.livre.rang;
      app.naviguer('concert', { oeuvre: ligne.livre });
    }
    // Un Livre « à venir » se lit, il ne se lance pas.
  }

  function surTouche(e) {
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      selectionner(sel + 1, true);
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      selectionner(sel - 1, true);
    } else if (e.key === 'Enter') {
      if (commandeHorsDeLaListe(e, ol)) return; // « Guide », « Mouvement » : le navigateur active le bouton
      e.preventDefault();
      activer(sel);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      fermer();
    } else if (e.key >= '1' && e.key <= String(nbTouches)) {
      e.preventDefault();
      const i = parseInt(e.key, 10) - 1;
      selectionner(i, true);
      activer(i);
    }
  }

  principale.hidden = true;
  principale.after(ol);
  sousTitre.textContent = 'Les Six Livres, d’après Lucrèce';
  aide.textContent = `Touches 1–${nbTouches} · Flèches & Entrée · Échap : répertoire`;
  selectionner(rangEnCours !== null ? rangEnCours - 1 : 0, true);

  return { surTouche };
}
