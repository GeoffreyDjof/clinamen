// Duo : la partition qui grandit. Pendant que la main joue (la cloche au clic, les accords de la corde et de l'orgue),
// l'instrument tient le journal de ses notes ; au premier silence, il les écrit dans une partition de langue 2, y
// ajoute la réponse, recompile, et ne rend que ce qui est nouveau. Ce qui répond n'est pas l'auteur : c'est une loi.
//
// Le premier tour est l'écho : rien n'a encore été joué, il n'y a pas de loi.
//   à 0.00s cloche ré5 dévie 0                              la main, écrite après avoir sonné
//   à 0.50s corde ré3 la3 ré4 dévie 0                       un accord, avec l'organe qui l'a joué
//   mémoire appel-1 = écoute de 0.00s à 1.25s toutes 0.25s
//   soit pouls-1 = écoute pouls de 0.00s à 1.25s
//   à 1.87s verre rappelle appel-1 rétrograde transpose -12 toutes pouls-1 dévie 0
//
// À partir du deuxième, Clinamen tire dans la loi de ce que la main a joué aux tours précédents (loiDuTour), à la
// température de l'écart de l'appel à cette loi (temperatureDe), autant de fois que l'appel a de notes :
//   soit pouls-2 = écoute pouls cloche de 3.00s à 3.50s
//   possibles loi-2 = ré5 ×2 | fa5 | mi3 | … | _
//   à 4.05s verre tire loi-2 toutes pouls-2 répète 2 température 2 dévie 0
//
// Aucun mot nouveau. Sans appel, pas de réponse. Chaque tour n'ajoute que des lignes, toutes « dévie 0 », plus bas
// dans le texte et plus tard dans le temps que tout ce qui précède ; un tirage ne dépend que de la graine et du texte
// de sa ligne (jamais « surprise », qui relirait tout le passé) : ce qui a déjà sonné garde son identifiant, son
// instant et ses notes (tests/duo.test.mjs, tests/duo-loi.test.mjs). Ce module ne touche ni au son ni à l'écran.

import { compiler } from '../langue/compile.js';
import { boltzmann } from '../langue/exact.js';
import { midiVersNom } from '../solfege.js';

// Le silence qui ferme un tour, le pas de la capture, et le plus long appel qu'une capture tienne (64 pas).
export const SILENCE_S = 0.6;
export const PAS_S = 0.25;
export const PAS_MAX = 64;
// Le temps d'écrire, de compiler et de programmer la réponse, entre le silence et son premier son.
export const MARGE_S = 0.15;
// Une ligne de la langue tire 256 fois au plus : un appel plus nombreux (un chiffre tenu, que le clavier répète) est
// coupé à sa 256e note, comme un appel trop long l'est à son 64e pas.
export const NOTES_MAX = 256;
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

// La température d'un tour, de la part de l'appel absente des tours précédents (0 : tout connu, 1 : tout neuf).
// Appel connu : 0,3, Clinamen tient le pacte et rend ce que la main a le plus joué. Appel neuf : 2, il s'ouvre.
// Entre les deux, linéaire, au dixième. C'est la seule écriture de cette formule.
export const T_CONNU = 0.3;
export const T_NEUF = 2;
export function temperatureDe(part) {
  const p = Math.max(0, Math.min(1, part));
  return Math.round(T_CONNU * 10 + (T_NEUF - T_CONNU) * 10 * p) / 10;
}

// Ce que la main a joué : une note de cloche, ou un accord (ses notes, de la plus grave à la plus aiguë). Un accord
// est un seul possible, comme une note : c'est la même unité pour les poids, pour N et pour la part de l'appel absente.
const cleDe = (midis) => midis.join(' ');
const valeurDe = (midis) => midis.map(midiVersNom).join(' ');

// La loi du tour : chaque note ou accord joué aux tours précédents, au nombre de fois qu'il a sonné (dans l'ordre où
// il a sonné la première fois) ; puis les hauteurs du mode que la main n'a pas jouées en note seule, à 1 ; puis le
// silence, à 1. Sans le mode, rien n'existerait entre l'attendu et le jamais entendu.
export function loiDuTour(comptes, gamme = []) {
  const possibles = [...comptes.values()].map((c) => ({ cle: c.cle, midis: c.midis.slice(), poids: c.poids }));
  const jouees = new Set(possibles.filter((p) => p.midis.length === 1).map((p) => p.midis[0]));
  for (const m of gamme) if (!jouees.has(m)) possibles.push({ cle: cleDe([m]), midis: [m], poids: 1 });
  possibles.push({ cle: '_', midis: null, poids: 1 });
  return possibles;
}

const ecrirePossible = (p) => `${p.midis ? valeurDe(p.midis) : '_'}${p.poids === 1 ? '' : ` ×${p.poids}`}`;
const ecrireNombre = (x) => String(Math.round(x * 10) / 10);

// Ce que l'écoute d'un appel entend. Un seul organe : celui-là (la cloche le plus souvent). Plusieurs : tous, si rien
// d'autre que la main ne sonne dans la fenêtre ; sinon (la main reprend pendant que le verre répond encore) l'organe
// qui a joué le plus de notes de l'appel, le premier joué à égalité. `entendus` : les notes que la ligne entendra.
function oreille(appel, t1, t2, instantsReponse) {
  const organes = [];
  const nb = new Map();
  for (const n of appel) {
    if (!nb.has(n.organe)) organes.push(n.organe);
    nb.set(n.organe, (nb.get(n.organe) ?? 0) + 1);
  }
  if (organes.length === 1) return { organe: organes[0], entendus: appel };
  if (!instantsReponse.some((t) => t >= t1 - EPS && t < t2 - EPS)) return { organe: null, entendus: appel };
  let organe = organes[0];
  for (const o of organes) if (nb.get(o) > nb.get(organe)) organe = o;
  return { organe, entendus: appel.filter((n) => n.organe === organe) };
}

// `gamme` : les hauteurs du mode en cours, lues à la fermeture de chaque tour (le mode peut changer pendant le duo).
export function creerDuo({ graine = 7, gamme = () => [] } = {}) {
  const entete = ['langue 2', 'titre « Duo »', `graine ${graine}`, 'clinamen 0.15'];
  const lignes = [];
  const joues = new Set();
  const comptes = new Map(); // ce que la main a joué aux tours fermés : clé → { cle, midis, poids }
  const instantsReponse = []; // les instants où le verre a répondu : l'écoute d'un appel ne doit pas l'entendre
  let phrase = []; // { t, organe, midis } de l'appel en cours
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
      lignes.push(`à ${instant(n.t)} ${n.organe} ${valeurDe(n.midis)} dévie 0`);
    }
    const { organe, entendus } = oreille(phrase, t1, t2, instantsReponse);
    const ecoute = organe ? `écoute ${organe}` : 'écoute';
    const fenetre = `de ${instant(t1)} à ${instant(t2)}`;
    // Une seule attaque n'a pas de pouls (la langue le dirait par un avertissement) : la réponse va au pas capté.
    let toutes = `${PAS_S}s`;
    const pouls = nbAttaques(entendus.map((n) => n.t)) >= 2;
    let loi = null;
    if (comptes.size === 0) {
      // Premier tour : l'écho, la phrase captée rendue à l'envers, une octave plus bas.
      lignes.push(`mémoire appel-${k} = ${ecoute} ${fenetre} toutes ${PAS_S}s`);
      if (pouls) lignes.push(`soit pouls-${k} = ${ecoute.replace('écoute', 'écoute pouls')} ${fenetre}`);
      if (pouls) toutes = `pouls-${k}`;
      lignes.push(`à ${instant(debut)} verre rappelle appel-${k} rétrograde transpose -12 toutes ${toutes} dévie 0`);
    } else {
      // Ensuite : un tirage par note de l'appel, dans la loi des tours précédents.
      const possibles = loiDuTour(comptes, gamme());
      const absentes = phrase.filter((n) => !comptes.has(cleDe(n.midis))).length;
      const temperature = temperatureDe(absentes / phrase.length);
      loi = {
        nom: `loi-${k}`,
        possibles,
        temperature,
        n: phrase.length,
        probabilites: boltzmann(possibles.map((p) => p.poids), temperature),
      };
      if (pouls) lignes.push(`soit pouls-${k} = ${ecoute.replace('écoute', 'écoute pouls')} ${fenetre}`);
      if (pouls) toutes = `pouls-${k}`;
      lignes.push(`possibles ${loi.nom} = ${possibles.map(ecrirePossible).join(' | ')}`);
      lignes.push(
        `à ${instant(debut)} verre tire ${loi.nom} toutes ${toutes} répète ${loi.n} température ${ecrireNombre(temperature)} dévie 0`,
      );
    }
    // L'appel entre dans la loi des tours suivants, pas dans la sienne.
    for (const n of phrase) {
      const cle = cleDe(n.midis);
      const c = comptes.get(cle);
      if (c) c.poids++;
      else comptes.set(cle, { cle, midis: n.midis.slice(), poids: 1 });
    }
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
      for (const e of aJouer) instantsReponse.push(e.t);
    }
    dernier = { tour: k, debut, resultat, main, aJouer, loi };
    return dernier;
  }

  // Une note de la main, à l'instant `t` (secondes depuis la première note du duo) : `midi`, ou les notes d'un accord
  // (un tableau), et l'organe qui l'a jouée. Rend le tour fermé si cette note ferme l'appel en cours (trop long pour
  // une capture, ou au-delà de dix minutes), sinon null.
  function noter(t, midi, organe = 'cloche') {
    if (fini) return null;
    const tc = Math.max(centiemes(t), finFenetre);
    // Au-delà de dix minutes, la note n'est plus écrite : elle n'entre dans aucune fenêtre.
    if (tc > DUREE_MAX_S) return terminer(tc);
    let ferme = null;
    if (phrase.length > 0 && (Math.round((tc - phrase[0].t) / PAS_S) >= PAS_MAX || phrase.length >= NOTES_MAX)) {
      ferme = clore(tc, { parLeSilence: false });
    }
    const midis = (Array.isArray(midi) ? [...midi] : [midi]).sort((x, y) => x - y);
    phrase.push({ t: tc, organe: organe || 'cloche', midis });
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
