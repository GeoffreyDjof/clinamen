// Les deux portes d'« Un rien » vers « Écrire » : le fichier .clinamen, et l'adresse de l'instrument.

// La clé sous laquelle « Écrire » garde sa partition (src/ecran/ecrire.js) : la page y dépose sa loi.
export const CLE_ECRIRE = 'clinamen.ecrire.source';

// Où est « Écrire », vu d'ici. Hors ligne, la page est le fichier un-rien.html, voisin de clinamen.html ; sur le
// site, le dossier un-rien/, voisin de instrument/ ; en studio, où rien n'est construit, le gabarit un-rien.html,
// voisin de index.html.
export function adresseEcrire(chemin, { construite = true } = {}) {
  if (!/\/un-rien\.html$/.test(chemin)) return '../instrument/#ecrire';
  return construite ? 'clinamen.html#ecrire' : 'index.html#ecrire';
}

// Le nom du fichier téléchargé, tiré du titre comme le fait « Écrire ».
export function nomFichier(titre) {
  const nom = String(titre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${nom || 'partition'}.clinamen`;
}
