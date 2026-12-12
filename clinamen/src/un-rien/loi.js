// « Un rien » : la loi que la main pèse. Aucun son ni écran ici : des poids, une chaleur, un mot, et le texte
// qu'ils écrivent. Ce texte est une partition en langue 2 ; la page ne joue, n'affiche et ne rend que lui.

import { hashChaine } from '../hasard.js';

// Les hauteurs des colonnes, de gauche à droite. C'EST ICI QU'ELLES SE RÈGLENT, à l'oreille : une note par
// colonne, dans la notation de la langue (LANGUE.md, 3). Par défaut, le mode de la pluie de fond du Livre I
// (« mode la ionien », « hauteur la4 étendue 2 » : de la3 à la5). Les trois possibles de la cloche du manifeste
// (ré5, la4 et le silence) y ont leur place : la page s'ouvre sur eux.
export const HAUTEURS = ['la3', 'si3', 'do#4', 'ré4', 'mi4', 'fa#4', 'sol#4', 'la4', 'si4', 'do#5', 'ré5', 'mi5', 'fa#5', 'sol#5', 'la5'];

// La cloche du manifeste : « ré5 ×2 | la4 | _ ».
const CLOCHE = { 'ré5': 2, la4: 1, _: 1 };

const TITRE_PAR_DEFAUT = 'un rien';
const LONGUEUR_MOT = 24;
// La suite : cent tirages, un toutes les 0,4 s — quarante secondes de la température de départ à zéro.
const PAS = '0.4s';
const TIRAGES = 100;
const HALO = 0.4;
// La chaleur va de 0 à 1 ; elle retombe d'elle-même (constante de temps, en secondes) ; à 1, la suite part de 5.
const REPOS = 6;
const TEMPERATURE_MAX = 5;

export function creerEtat() {
  return {
    poids: HAUTEURS.map((h) => CLOCHE[h] || 0),
    silence: CLOCHE._,
    chaleur: 0,
    mot: '',
    motClos: false,
  };
}

export function toucher(etat, colonne) {
  if (!Number.isInteger(colonne) || colonne < 0 || colonne >= etat.poids.length) return;
  etat.poids[colonne] += 1;
}

export function toucherVide(etat) {
  etat.silence += 1;
}

export function chauffer(etat, quantite) {
  etat.chaleur = Math.max(0, Math.min(1, etat.chaleur + quantite));
}

export function refroidir(etat, secondes) {
  etat.chaleur *= Math.exp(-Math.max(0, secondes) / REPOS);
}

// La température d'où part la suite : 1 au repos (la loi telle qu'elle est écrite), au dixième près.
export function temperatureDe(etat) {
  return Math.round((1 + (TEMPERATURE_MAX - 1) * etat.chaleur) * 10) / 10;
}

// La colonne d'une lettre : a, b, c… de gauche à droite, et l'alphabet fait le tour. Les accents ne comptent pas.
export function colonneDeLettre(touche) {
  if (typeof touche !== 'string' || [...touche].length !== 1) return -1;
  const nue = touche.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (!/^[a-z]$/.test(nue)) return -1;
  return (nue.charCodeAt(0) - 97) % HAUTEURS.length;
}

// Une touche du clavier. Une lettre dévie sa colonne et s'ajoute au mot ; une espace clôt le mot. Rend la colonne
// déviée, ou -1.
export function taper(etat, touche) {
  if (touche === ' ') {
    etat.motClos = true;
    return -1;
  }
  const colonne = colonneDeLettre(touche);
  if (colonne < 0) return -1;
  if (etat.motClos) {
    etat.mot = '';
    etat.motClos = false;
  }
  if ([...etat.mot].length < LONGUEUR_MOT) etat.mot += touche.toLowerCase();
  toucher(etat, colonne);
  return colonne;
}

// La colonne la plus épaisse ; à poids égal, la plus à gauche.
export function colonneLaPlusLourde(etat) {
  let lourde = 0;
  for (let i = 1; i < etat.poids.length; i++) if (etat.poids[i] > etat.poids[lourde]) lourde = i;
  return lourde;
}

const possible = (valeur, poids) => (poids === 1 ? valeur : `${valeur} ×${poids}`);

// Le texte de la loi : cinq lignes. Les possibles vont du plus lourd au plus léger (à poids égal, du grave à
// l'aigu), le silence en dernier : à température zéro, la langue rend le plus lourd, et le premier écrit en cas
// d'égalité — la colonne la plus épaisse à l'écran.
export function ecrireLoi(etat) {
  const titre = etat.mot || TITRE_PAR_DEFAUT;
  const colonnes = etat.poids
    .map((poids, i) => ({ poids, i }))
    .filter((c) => c.poids > 0)
    .sort((a, b) => b.poids - a.poids || a.i - b.i)
    .map((c) => possible(HAUTEURS[c.i], c.poids));
  return [
    'langue 2',
    `titre « ${titre} »`,
    `graine ${hashChaine(titre)}`,
    `possibles pluie = ${[...colonnes, possible('_', etat.silence)].join(' | ')}`,
    `à 0s verre tire pluie toutes ${PAS} répète ${TIRAGES} température ${temperatureDe(etat)}→0 halo ${HALO}`,
  ].join('\n');
}

// Où tombe le doigt, sur un écran de cette largeur : la colonne touchée, ou -1 pour le vide. Les colonnes se
// partagent la largeur ; autour de chacune, trois dixièmes du pas de chaque côté sont à elle, le reste est du vide.
const PART_DE_LA_COLONNE = 0.3;

export function viser(x, largeur) {
  const pas = largeur / HAUTEURS.length;
  const colonne = Math.floor(x / pas);
  if (colonne < 0 || colonne >= HAUTEURS.length) return -1;
  return Math.abs(x - (colonne + 0.5) * pas) <= PART_DE_LA_COLONNE * pas ? colonne : -1;
}
