// Duo : la partition qui grandit. Pendant que la main joue la cloche, l'instrument tient le journal de ses notes ;
// au premier silence, il les écrit dans une partition de langue 2, y ajoute la réponse, recompile, et ne rend que
// ce qui est nouveau. Ce qui répond n'est pas l'auteur : c'est une loi, écrite ici en trois lignes par tour.
//
//   à 0.00s cloche ré5 dévie 0                              la main, écrite après avoir sonné
//   mémoire appel-1 = écoute cloche de 0.00s à 1.25s toutes 0.25s
//   soit pouls-1 = écoute pouls cloche de 0.00s à 1.25s
//   à 1.87s verre rappelle appel-1 rétrograde transpose -12 toutes pouls-1 dévie 0
//
// Aucun mot nouveau. Sans appel, pas de réponse. Chaque tour n'ajoute que des lignes, toutes « dévie 0 », plus bas
// dans le texte et plus tard dans le temps que tout ce qui précède : ce qui a déjà sonné garde son identifiant,
// son instant et ses notes (tests/duo.test.mjs). Ce module ne touche ni au son ni à l'écran.

import { compiler } from '../langue/compile.js';
import { midiVersNom } from '../solfege.js';

// Le silence qui ferme un tour, le pas de la capture, et le plus long appel qu'une capture tienne (64 pas).
export const SILENCE_S = 0.6;
export const PAS_S = 0.25;
export const PAS_MAX = 64;
// Le temps d'écrire, de compiler et de programmer la réponse, entre le silence et son premier son.
export const MARGE_S = 0.15;
// Au-delà, le duo s'arrête et le dit (mesuré : voir RAPPORT, la compilation reste sous ~25 ms à dix minutes).
export const DUREE_MAX_S = 600;
// Un appel plus long est coupé : la note qui tomberait au-delà du 64e pas ferme le tour et ouvre le suivant.
// Deux attaques à moins de 30 ms n'en font qu'une, pour la langue (src/langue/ecoute.js) comme ici.
const FUSION_S = 0.03;
const EPS = 1e-9;

const centiemes = (t) => Math.round(t * 100) / 100;
const auCentiemeSuperieur = (t) => Math.ceil(t * 100 - EPS) / 100;
const instant = (t) => `${centiemes(t).toFixed(2)}s`;

function nbAttaques(instants) {
  let n = 0;
  let derniere = -Infinity;
  for (const t of instants) {
    if (t - derniere >= FUSION_S - EPS) {
      n++;
      derniere = t;
    }
  }
  return n;
}

export function creerDuo({ graine = 7 } = {}) {
  const entete = ['langue 2', 'titre « Duo »', `graine ${graine}`, 'clinamen 0.15'];
  const lignes = [];
  const joues = new Set();
  let phrase = []; // { t, midi } de l'appel en cours
  let finFenetre = 0; // la fin de la dernière fenêtre captée : aucune note ne s'écrit avant
  let nbTours = 0;
  let fini = false;
  let dernier = null;

  const texte = () => `${[...entete, ...lignes].join('\n')}\n`;

  // Ferme l'appel en cours à l'instant `tFermeture` (le silence, ou la note qui le déborde) et écrit sa réponse.
  function clore(tFermeture, { tReponse, parLeSilence = true } = {}) {
    if (phrase.length === 0) return null;
    const t1 = phrase[0].t;
    const derniere = phrase[phrase.length - 1].t;
    // La fenêtre finit au pas qui suit celui de la dernière note : la réponse commence par elle, sans silence devant.
    // Elle ne dépasse jamais l'instant où le tour se ferme : aucune note à venir n'y entre. Mais elle compte toujours
    // le pas de la dernière note (la langue arrondit la fenêtre au pas le plus proche) : fermée par le silence, elle
    // va au moins jusqu'au milieu de ce pas, même si l'horloge s'est figée (son coupé, onglet caché) ou si le duo
    // s'arrête aussitôt. Fermée par une note qui déborde, celle-ci tombe au-delà du 64e pas (voir noter) : la
    // fenêtre coupée à cette note compte encore ses 64 pas.
    const pas = Math.round((derniere - t1) / PAS_S) + 1;
    const plancher = t1 + (pas - 0.5) * PAS_S + 0.005;
    const fermeture = parLeSilence ? Math.max(tFermeture, plancher) : tFermeture;
    const t2 = centiemes(Math.min(t1 + pas * PAS_S, fermeture));
    const debut = Math.max(t2, auCentiemeSuperieur(tReponse ?? tFermeture + MARGE_S));
    const k = nbTours + 1;
    const lignesMain = [];
    for (const n of phrase) {
      lignesMain.push(lignes.length + entete.length + 1);
      lignes.push(`à ${instant(n.t)} cloche ${midiVersNom(n.midi)} dévie 0`);
    }
    lignes.push(`mémoire appel-${k} = écoute cloche de ${instant(t1)} à ${instant(t2)} toutes ${PAS_S}s`);
    // Une seule attaque n'a pas de pouls (la langue le dirait par un avertissement) : la réponse va au pas capté.
    let toutes = `${PAS_S}s`;
    if (nbAttaques(phrase.map((n) => n.t)) >= 2) {
      lignes.push(`soit pouls-${k} = écoute pouls cloche de ${instant(t1)} à ${instant(t2)}`);
      toutes = `pouls-${k}`;
    }
    lignes.push(`à ${instant(debut)} verre rappelle appel-${k} rétrograde transpose -12 toutes ${toutes} dévie 0`);
    phrase = [];
    finFenetre = t2;
    nbTours = k;

    const resultat = compiler(texte());
    const main = [];
    const aJouer = [];
    if (resultat.ok) {
      const deLaMain = new Set(lignesMain);
      for (const e of resultat.evenements) {
        if (joues.has(e.id)) continue;
        joues.add(e.id);
        // La main a déjà sonné sous la main : ses lignes sont écrites, pas rejouées.
        (deLaMain.has(e.ligne) ? main : aJouer).push(e);
      }
    }
    dernier = { tour: k, debut, resultat, main, aJouer };
    return dernier;
  }

  // Une note de la main, à l'instant `t` (secondes depuis la première note du duo). Rend le tour fermé si cette note
  // ferme l'appel en cours (trop long pour une capture, ou au-delà de dix minutes), sinon null.
  function noter(t, midi) {
    if (fini) return null;
    const tc = Math.max(centiemes(t), finFenetre);
    // Au-delà de dix minutes, la note n'est plus écrite : elle n'entre dans aucune fenêtre.
    if (tc > DUREE_MAX_S) return terminer(tc);
    let ferme = null;
    if (phrase.length > 0 && Math.round((tc - phrase[0].t) / PAS_S) >= PAS_MAX) ferme = clore(tc, { parLeSilence: false });
    phrase.push({ t: tc, midi });
    return ferme;
  }

  // Le duo s'arrête (dix minutes passées, avec ou sans nouvelle note) : l'appel en cours reçoit encore sa réponse,
  // puis plus rien ne s'écrit. Aucune note ne vient après : la fenêtre se ferme comme par le silence.
  function terminer(t) {
    if (fini) return null;
    const tour = clore(Math.max(centiemes(t), finFenetre), { parLeSilence: true });
    fini = true;
    return tour;
  }

  return {
    noter,
    terminer,
    // Le silence ferme le tour : `fermer(t)`, à l'instant `t` où il est constaté.
    fermer: (tFermeture, options = {}) => (fini ? null : clore(tFermeture, { ...options, parLeSilence: true })),
    texte,
    tours: () => nbTours,
    termine: () => fini,
    enAttente: () => phrase.length,
    dernier: () => dernier,
  };
}
