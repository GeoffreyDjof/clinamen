// « Hors des Livres » : les pièces qui ne sont pas des Livres, au bas de la sous-liste des Six Livres, après le Livre VI
// et sous un intertitre. La liste vient de src/generated/hors-livres.js, que tools/build.mjs construit depuis
// oeuvres/hors-livres/*.clinamen : ajouter un fichier suffit. Une pièce se lit, se touche et se lance comme un Livre ;
// son chiffre suit ceux des Livres (VII, touche 7), mais elle ne se dit jamais « Livre ».

import { HORS_LIVRES } from '../generated/hors-livres.js';

export const INTERTITRE = 'Hors des Livres';

const ROMAINS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// Les lignes de la sous-liste qui suivent les `nbLivres` rangs des Livres. Le `rang` donné à la pièce est sa place dans
// la sous-liste (le Livre VI est au rang 6, la première pièce au 7) : au retour du concert, la sous-liste s'y rouvre.
export function lignesHorsLivres(nbLivres) {
  return HORS_LIVRES.map((piece, k) => ({
    romain: ROMAINS[nbLivres + k] || String(nbLivres + k + 1),
    livre: { ...piece, rang: nbLivres + k + 1 },
    etiquette: INTERTITRE,
    sousIntertitre: k === 0,
  }));
}

// L'intertitre se voit sans se lire : chaque pièce porte déjà « Hors des Livres » dans son nom accessible, et les
// flèches passent de ligne en ligne sans s'y arrêter.
export function intertitreHorsLivres() {
  const li = document.createElement('li');
  li.className = 'rep-intertitre';
  li.setAttribute('aria-hidden', 'true');
  li.textContent = INTERTITRE;
  return li;
}
