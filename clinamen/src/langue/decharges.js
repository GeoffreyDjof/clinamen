// Décharges (langue 2) : un temps que personne n'écrit.
//
//   neurones grappe = 0° 9° 17° 31° 44° fuite 0.8s inhibition 0.6 réfraction 0.1s
//   de 0:10 à 1:10 verre décharge grappe courant 0.9→1.4
//
// Une grappe de neurones à intégration et fuite, un par note. Chacun reçoit le courant de la ligne, l'accumule et le
// perd (la fuite est la constante de temps de sa membrane) ; quand son potentiel passe le seuil, il décharge : sa note
// sonne, son potentiel retombe à zéro et il se tait le temps de sa réfraction. Chaque décharge retire aux autres
// l'inhibition : c'est la compétition latérale, et le gagnant peut prendre tout. Aucun tempo, aucune grille : les
// instants naissent de la compétition.
//
// Unités : le seuil vaut 1, le repos 0 ; courant et inhibition se comptent en seuils. À courant constant I, un neurone
// seul et sans bruit tend vers I : sous 1, il ne décharge jamais ; au-dessus, toutes les fuite·ln(I / (I − 1)) secondes,
// réfraction en plus.
//
// Le bruit d'entrée vient de la graine, et la température le règle : T = clinamen(t) / étalon, ou la « température » de
// la ligne. Comme une agitation thermique, la variance du potentiel lui est proportionnelle : à courant constant, il
// fluctue autour de sa valeur d'équilibre avec un écart type de 0,1·√T seuil. À T = 0, la grappe est déterministe — ses
// potentiels de départ viennent encore de la graine.
//
// Tout est résolu à la compilation, par une simulation à pas fixe (2 ms) qui n'emploie que + − × ÷, la racine carrée
// et exp de exact.js : les mêmes instants, au bit, dans tous les moteurs. L'instant d'une décharge n'est pas celui d'un
// pas : il est interpolé là où le potentiel passe le seuil.

import { creerPRNG, hashChaine } from '../hasard.js';
import { exp } from './exact.js';
import { contenu, identifiant } from './noyau.js';

export const PAS_DECHARGE = 0.002;
export const BRUIT = 0.1;
export const SEUIL = 1;
export const PLAFOND_DECHARGES = 1024;
export const FENETRE_MAX = 300;
export const BORNES_DECHARGE = Object.freeze({
  neurones: [1, 16],
  fuite: [0.02, 10],
  refraction: [0.02, 4],
  inhibition: [0, 4],
  courant: [0, 10],
});
export const DEFAUTS_DECHARGE = Object.freeze({ fuite: 0.5, refraction: 0.1, inhibition: 0.5, courant: 1.2 });

// Les mots propres aux décharges : aucun nom ne les porte.
export const MOTS_DECHARGE = ['neurones', 'décharge', 'decharge', 'courant', 'fuite', 'inhibition', 'réfraction', 'refraction'];

const RACINE_3 = Math.sqrt(3);
const CLES_DECLARATION = { fuite: 'fuite', inhibition: 'inhibition', réfraction: 'refraction', refraction: 'refraction' };

const mmss = (s) => `${Math.floor(s / 60)}:${(s - 60 * Math.floor(s / 60)).toFixed(1).padStart(4, '0')}`;

// --------------------------------------------------------------------------------------------- lecture

// neurones <nom> = <note> <note> … [fuite D] [inhibition g] [réfraction D]
export function lireNeurones(tokens, etat, { lireNote, estParametre, parserNombre, parserDuree }) {
  const nom = identifiant(tokens[1]);
  if (lireNote(nom) || estParametre(tokens[1]) || MOTS_DECHARGE.includes(nom.toLowerCase())) {
    throw new SyntaxError('le nom des neurones doit être distinct des notes et des paramètres');
  }
  if (etat.nomPris(nom)) throw new SyntaxError(`nom déjà déclaré « ${nom} »`);
  if (tokens[2]?.type !== 'mot' || tokens[2].valeur !== '=' || tokens.length <= 3) {
    throw new SyntaxError(`déclaration incomplète de « ${nom} » après le signe =`);
  }
  const notes = [];
  let i = 3;
  for (; i < tokens.length; i++) {
    const brut = tokens[i].type === 'mot' ? tokens[i].valeur : '';
    if (Object.hasOwn(CLES_DECLARATION, brut.toLowerCase())) break;
    if (brut === '_' || brut === '.') throw new SyntaxError(`un neurone porte une note, pas un silence (« ${nom} »)`);
    const note = lireNote(brut);
    if (!note) throw new SyntaxError(`note inconnue « ${brut || tokens[i].valeur} » dans « ${nom} »`);
    if (!(note.midiExact >= 0 && note.midiExact <= 127)) throw new SyntaxError(`degré « ${note.nom} » hors de la tessiture MIDI 0–127 dans « ${nom} »`);
    notes.push(note);
  }
  const [nMin, nMax] = BORNES_DECHARGE.neurones;
  if (notes.length < nMin || notes.length > nMax) throw new SyntaxError(`de 1 à 16 neurones dans « ${nom} », une note par neurone`);
  const reglages = {};
  for (; i < tokens.length; i += 2) {
    const mot = tokens[i].type === 'mot' ? tokens[i].valeur.toLowerCase() : '';
    const cle = Object.hasOwn(CLES_DECLARATION, mot) ? CLES_DECLARATION[mot] : null;
    if (!cle) throw new SyntaxError(`« ${tokens[i].valeur} » inattendu dans les neurones « ${nom} »`);
    if (cle in reglages) throw new SyntaxError(`« ${tokens[i].valeur} » écrit deux fois dans « ${nom} »`);
    const valeur = tokens[i + 1]?.type === 'mot' ? tokens[i + 1].valeur : null;
    const [min, max] = BORNES_DECHARGE[cle];
    const v = cle === 'inhibition' ? parserNombre(valeur) : parserDuree(valeur);
    if (v === null || !(v >= min && v <= max)) {
      if (cle === 'inhibition') throw new SyntaxError('« inhibition » attend un nombre entre 0 et 4 (exemple : inhibition 0.6)');
      if (cle === 'fuite') throw new SyntaxError('« fuite » attend une durée entre 0.02s et 10s (exemple : fuite 0.8s)');
      throw new SyntaxError('« réfraction » attend une durée entre 0.02s et 4s (exemple : réfraction 0.1s)');
    }
    reglages[cle] = v;
  }
  const { fuite, refraction, inhibition } = DEFAUTS_DECHARGE;
  etat.neurones.set(nom, { notes, fuite, refraction, inhibition, ...reglages });
}

function retirer(tokens, depuis, mots) {
  const i = tokens.findIndex((tok, k) => k >= depuis && tok.type === 'mot' && mots.includes(tok.valeur.toLowerCase()));
  if (i < 0) return undefined;
  const [, valeur] = tokens.splice(i, 2);
  return valeur ?? null;
}

const SOURCES = ['motif', 'sur', 'tire', 'rappelle', 'interroge', 'décharge', 'decharge'];
const SANS_GRILLE = ['toutes', 'répète', 'repete'];
const D_AUTRES_LIGNES = ['noyau', 'halo', 'génération', 'generation', 'échantillon', 'echantillon', 'surprise', 'netteté', 'nettete', 'oubli', 'résumé', 'resume'];

// <organe> décharge <nom> [courant c|c0→c1] [inhibition g|g0→g1] [durée D] …, sur une fenêtre « de T1 à T2 ».
// Lu juste après l'organe. « courant », « inhibition » et « durée », propres à ce mot, sont retirés de la ligne ; le
// reste (température, force, pan, réverbe…) est lu comme sur toute autre ligne.
export function lireDecharge(tokens, curseur, etat, { organeAHauteurs, dejaSource, debut, fenetre, condition, ligne, lireNote, parserRampe, parserDuree }) {
  if (!organeAHauteurs) throw new SyntaxError('une décharge se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)');
  if (dejaSource) throw new SyntaxError('choisir une seule source de notes : « tire », « interroge » ou « décharge »');
  const nom = identifiant(tokens[curseur + 1]);
  const grappe = etat.neurones.get(nom);
  if (!grappe) throw new SyntaxError(`neurones inconnus « ${nom} »`);
  if (!(fenetre > 0)) {
    throw new SyntaxError(`une ligne « décharge » s’écrit sur une fenêtre : de <T1> à <T2> (exemple : de 0:10 à 1:10 verre décharge ${nom})`);
  }
  if (fenetre > FENETRE_MAX) throw new SyntaxError('fenêtre de décharges trop longue : 300 s au plus');
  const fin = curseur + 2;
  const mot = (i) => (tokens[i]?.type === 'mot' ? tokens[i].valeur.toLowerCase() : '');
  for (let i = fin; i < tokens.length; i++) {
    const m = mot(i);
    if (SOURCES.includes(m) || (tokens[i].type === 'mot' && lireNote(tokens[i].valeur))) {
      throw new SyntaxError('une ligne « décharge » est sa seule source de notes (placer « décharge nom » juste après l’organe)');
    }
    if (SANS_GRILLE.includes(m)) throw new SyntaxError(`« ${tokens[i].valeur} » n’a pas cours sur une ligne « décharge » : son temps est celui des décharges`);
    if (D_AUTRES_LIGNES.includes(m)) throw new SyntaxError(`« ${tokens[i].valeur} » n’a pas cours sur une ligne « décharge »`);
    if (m === 'fuite') throw new SyntaxError(`« ${tokens[i].valeur} » se déclare avec les neurones (exemple : neurones ${nom} = 0° 9° 17° fuite 0.8s)`);
    if (m === 'réfraction' || m === 'refraction') {
      throw new SyntaxError(`« ${tokens[i].valeur} » se déclare avec les neurones (exemple : neurones ${nom} = 0° 9° 17° réfraction 0.1s)`);
    }
    if (m === 'fondamentale') throw new SyntaxError('« fondamentale » fixerait la hauteur du spectre : une ligne « décharge » est sa seule source de notes');
    if ((m === 'dévie' || m === 'devie') && parserRampe(tokens[i + 1]?.valeur) !== 0) {
      throw new SyntaxError('« dévie » n’a pas cours sur une ligne « décharge » : ses instants et ses hauteurs sont ceux des décharges');
    }
  }
  const rampe = (cle, refus) => {
    const brut = retirer(tokens, fin, [cle]);
    if (brut === undefined) return undefined;
    const v = brut?.type === 'mot' ? parserRampe(brut.valeur) : null;
    const [min, max] = BORNES_DECHARGE[cle];
    const bornes = v !== null && typeof v === 'object' ? [v.de, v.a] : [v];
    if (v === null || bornes.some((x) => !(x >= min && x <= max))) throw new SyntaxError(refus);
    return v;
  };
  const courant = rampe('courant', '« courant » attend un nombre ou une rampe entre 0 et 10 (exemple : courant 0.9→1.4)');
  const inhibition = rampe('inhibition', '« inhibition » attend un nombre ou une rampe entre 0 et 4 (exemple : inhibition 0.2→0.8)');
  const brutDuree = retirer(tokens, fin, ['durée', 'duree']);
  let tenue;
  if (brutDuree !== undefined) {
    tenue = brutDuree?.type === 'mot' ? parserDuree(brutDuree.valeur) : null;
    if (tenue === null || !(tenue > 0)) throw new SyntaxError('« durée » attend la durée de chaque note (exemple : durée 0.8s)');
  }
  // Une grappe ne vit qu'une histoire : deux lignes ne la jouent pas en même temps (sauf sous deux options d'un même
  // choix, qui ne sonnent jamais ensemble).
  const occupees = etat.fenetresNeurones ?? (etat.fenetresNeurones = new Map());
  const exclusives = (x, y) => Boolean(x && y) && x.nom === y.nom && x.option !== y.option;
  for (const autre of occupees.get(nom) ?? []) {
    if (debut < autre.t2 && autre.t1 < debut + fenetre && !exclusives(condition, autre.condition)) {
      throw new SyntaxError(`les neurones « ${nom} » jouent déjà de ${mmss(autre.t1)} à ${mmss(autre.t2)} (ligne ${autre.ligne}) : une seule ligne à la fois`);
    }
  }
  occupees.set(nom, [...(occupees.get(nom) ?? []), { t1: debut, t2: debut + fenetre, condition, ligne }]);
  const decharge = {
    nom,
    notes: grappe.notes,
    fuite: grappe.fuite,
    refraction: grappe.refraction,
    inhibition: inhibition ?? grappe.inhibition,
    courant: courant ?? DEFAUTS_DECHARGE.courant,
    fenetre,
    ...(tenue !== undefined && { tenue }),
  };
  return { decharge, fin };
}

// --------------------------------------------------------------------------------------------- simulation

// La grappe, pas à pas. Rend les décharges, dans l'ordre du temps : { t (depuis le début de la fenêtre), neurone,
// potentiels (de chaque neurone à cet instant, avant l'inhibition qu'il reçoit : 1 pour celui qui décharge, 0 pour ceux
// qui se taisent encore) } ; l'instant où le plafond a arrêté la grappe (null s'il ne l'a pas atteint) ; et l'état où
// elle est laissée (« etat » : l'instant « fin », les potentiels « v » et les fins de réfraction, depuis le début de la
// fenêtre).
//   initiaux : les potentiels de départ (sous le seuil) ; refractaires : la fin de réfraction de chacun (−∞ : aucune).
//   courant(t), inhibition(t), temperature(t) : leurs valeurs à l'instant t de la fenêtre ; aleatoire() : le bruit, de
//   [0, 1). Un tirage par neurone et par pas, dans l'ordre des neurones, réfraction comprise : le flux ne dépend de rien
//   d'autre que du nombre de pas.
export function simulerDecharges({ n, fuite, refraction, fenetre, initiaux, refractaires = null, courant, inhibition, temperature, aleatoire, plafond = PLAFOND_DECHARGES }) {
  // Un pas de membrane : v ← a·v + (1 − a)·I + σ·√(1 − a²)·ξ, avec ξ de variance 1 — la discrétisation exacte d'un
  // potentiel qui fuit vers I, et dont la fluctuation d'équilibre, d'écart type σ, ne dépend pas du pas.
  const a = exp(-PAS_DECHARGE / fuite);
  const b = 1 - a;
  const s = Math.sqrt(1 - a * a);
  const v = initiaux.slice(0, n);
  const finRefraction = refractaires ? refractaires.slice(0, n) : new Array(n).fill(-Infinity);
  const nv = new Array(n);
  const depuis = new Array(n); // instant d'où part la montée de ce pas (son début, ou la fin de la réfraction) ; null : muet tout le pas
  const avant = new Array(n); // potentiel à cet instant
  const decharges = [];
  let k = 0;
  for (; k * PAS_DECHARGE < fenetre; k++) {
    const t0 = k * PAS_DECHARGE;
    // Le dernier pas s'arrête à la fin de la fenêtre, si elle ne tombe pas sur la grille : rien n'est intégré au-delà, et
    // la grappe est laissée à la ligne suivante telle qu'elle est à cet instant.
    const entier = (k + 1) * PAS_DECHARGE <= fenetre;
    const t1 = entier ? (k + 1) * PAS_DECHARGE : fenetre;
    let ak = a;
    let bk = b;
    let sk = s;
    if (!entier) {
      ak = exp(-(t1 - t0) / fuite);
      bk = 1 - ak;
      sk = Math.sqrt(1 - ak * ak);
    }
    const I = courant(t0);
    const g = inhibition(t0);
    const sigma = BRUIT * Math.sqrt(Math.max(0, temperature(t0)));
    for (let i = 0; i < n; i++) {
      const xi = (2 * aleatoire() - 1) * RACINE_3;
      if (finRefraction[i] >= t1) {
        nv[i] = 0;
        depuis[i] = null;
      } else if (finRefraction[i] > t0) {
        // Sorti de réfraction pendant le pas : il repart de zéro, et ne monte que le reste du pas.
        depuis[i] = finRefraction[i];
        avant[i] = 0;
        nv[i] = I * (1 - exp(-(t1 - finRefraction[i]) / fuite));
      } else {
        depuis[i] = t0;
        avant[i] = v[i];
        nv[i] = ak * v[i] + bk * I + sigma * sk * xi;
      }
    }
    // Ceux qui passent le seuil pendant le pas déchargent dans l'ordre où ils le passent (interpolé sur le pas) ; chaque
    // décharge inhibe les autres à son instant, et l'inhibition fuit, elle aussi, jusqu'à la fin du pas. Un neurone que
    // l'inhibition repousse sous le seuil ne décharge pas ; elle en recule d'autres, chacun selon sa montée : après chaque
    // décharge, le suivant est celui qui passe le seuil le plus tôt, recalculé (à instant égal, le premier dans l'ordre
    // des neurones).
    let candidats = null;
    for (let i = 0; i < n; i++) if (depuis[i] !== null && nv[i] >= SEUIL) (candidats ??= []).push(i);
    if (candidats) {
      // (Un neurone déjà au seuil au début du pas — laissé là par la fin d'une ligne — décharge à ce début.)
      const instant = (i) => (avant[i] >= SEUIL ? depuis[i] : depuis[i] + ((t1 - depuis[i]) * (SEUIL - avant[i])) / (nv[i] - avant[i]));
      let precedent = t0;
      for (;;) {
        let i = -1;
        let ti = Infinity;
        for (const j of candidats) {
          if (depuis[j] === null || nv[j] < SEUIL) continue;
          const tj = instant(j);
          if (tj < ti) {
            i = j;
            ti = tj;
          }
        }
        if (i < 0) break;
        const tc = Math.max(precedent, ti);
        if (tc >= fenetre) break;
        precedent = tc;
        const potentiels = new Array(n);
        for (let j = 0; j < n; j++) {
          if (j === i) potentiels[j] = SEUIL;
          else if (depuis[j] === null || depuis[j] > tc) potentiels[j] = 0;
          else potentiels[j] = avant[j] + ((nv[j] - avant[j]) * (tc - depuis[j])) / (t1 - depuis[j]);
        }
        decharges.push({ t: tc, neurone: i, potentiels });
        nv[i] = 0;
        depuis[i] = null;
        finRefraction[i] = tc + refraction;
        if (g > 0) {
          const effet = g * exp(-(t1 - tc) / fuite);
          for (let j = 0; j < n; j++) if (j !== i && depuis[j] !== null && depuis[j] <= tc) nv[j] -= effet;
        }
        if (decharges.length >= plafond) {
          // La grappe s'arrête ici : elle est laissée telle qu'elle est à la fin de ce pas.
          return { decharges, plafond: tc, etat: { fin: t1, v: nv.slice(), finRefraction: finRefraction.slice() } };
        }
      }
    }
    for (let i = 0; i < n; i++) v[i] = nv[i];
  }
  return { decharges, plafond: null, etat: { fin: Math.min(k * PAS_DECHARGE, fenetre), v: v.slice(), finRefraction: finRefraction.slice() } };
}

// --------------------------------------------------------------------------------------------- déroulement

// Déroule une ligne « décharge » : une note par décharge, à son instant. Générateur, comme « tire ».
// Identité : la ligne telle qu'elle est écrite (les neurones qu'elle joue compris) et son rang parmi les lignes
// identiques — sans le tempo, auquel rien ici ne se mesure : il ne change ni le bruit ni un instant. Les neurones sont les mêmes d'une ligne à l'autre : la première qui les joue les éveille — leurs
// potentiels de départ ne dépendent que de la graine et de leur nom, dans les deux mondes ; chacune des suivantes les
// reprend là où la précédente les a laissés, après qu'ils ont fui, sans courant ni bruit, le temps qui les sépare. Le
// bruit dépend de la ligne et du monde.
export function* deroulerDecharges(brut, ctx) {
  const d = brut.decharge;
  const { ligne, tempo, ...musique } = brut;
  const signature = hashChaine('décharge', contenu(musique)).toString(36);
  const rang = ctx.occurrencesTirage.get(`d${signature}`) ?? 0;
  ctx.occurrencesTirage.set(`d${signature}`, rang + 1);
  const ancre = `d${signature}.${rang}`;

  const n = d.notes.length;
  const laisses = ctx.etatsNeurones.get(d.nom);
  let initiaux;
  let refractaires = null;
  if (laisses) {
    const fuiteEntre = exp(-Math.max(0, brut.t - laisses.fin) / d.fuite);
    initiaux = laisses.v.map((x) => x * fuiteEntre);
    refractaires = laisses.finRefraction.map((x) => x - brut.t);
  } else {
    const eveil = creerPRNG(hashChaine(ctx.graine, 'neurones', d.nom));
    initiaux = Array.from({ length: n }, () => eveil.next());
  }
  const bruit = creerPRNG(hashChaine(ctx.graine, ctx.monde, 'décharge', ancre));
  const W = d.fenetre;
  const courant = (t) => ctx.evalRampe(d.courant, t / W, DEFAUTS_DECHARGE.courant);
  const inhibition = (t) => ctx.evalRampe(d.inhibition, t / W, DEFAUTS_DECHARGE.inhibition);
  const temperature = (t) =>
    brut.params.temperature !== undefined
      ? Math.max(0, ctx.evalRampe(brut.params.temperature, t / W, 1))
      : Math.max(0, ctx.clinamenA(brut.t + t)) / ctx.etalon;
  const { decharges, plafond, etat } = simulerDecharges({
    n, fuite: d.fuite, refraction: d.refraction, fenetre: W, initiaux, refractaires, courant, inhibition, temperature, aleatoire: bruit.next,
  });
  ctx.etatsNeurones.set(d.nom, { fin: brut.t + etat.fin, v: etat.v, finRefraction: etat.finRefraction.map((x) => x + brut.t) });
  // La ligne occupe toute sa fenêtre, même muette (comme un tirage silencieux) : la durée de la pièce en tient compte.
  ctx.finDesTirages = Math.max(ctx.finDesTirages ?? 0, brut.t + W);
  if (plafond !== null) {
    ctx.avertir(brut.ligne, `« décharge ${d.nom} » atteint ${PLAFOND_DECHARGES} décharges à ${mmss(brut.t + plafond)} : la ligne se tait ensuite (moins de courant, une réfraction plus longue ou une fenêtre plus courte)`);
  }

  // Les rampes de la ligne (force 0.2→0.6, pan…) s'étalent sur la fenêtre : chaque décharge prend la valeur de son instant.
  const figer = (v, frac) => (v && typeof v === 'object' && 'de' in v && typeof v.de === 'number' ? ctx.evalRampe(v, frac, 0) : v);
  const paramsA = (frac) => {
    const p = {};
    for (const [k, v] of Object.entries(brut.params)) {
      if (k === 'temperature') continue;
      p[k] = k === 'filtre' && v ? { ...v, freq: figer(v.freq, frac) } : figer(v && typeof v === 'object' ? { ...v } : v, frac);
    }
    p.devie = 0;
    return p;
  };
  const dur = d.tenue ?? ctx.dureeDefaut(brut.organe);
  for (let k = 0; k < decharges.length; k++) {
    const x = decharges[k];
    const frac = x.t / W;
    const t = brut.t + x.t;
    ctx.decharges.push({
      id: `${ancre}.${k}.0`,
      t,
      ligne: brut.ligne,
      nom: d.nom,
      neurone: x.neurone,
      potentiels: x.potentiels,
      courant: courant(x.t),
      inhibition: inhibition(x.t),
      temperature: temperature(x.t),
      ...(ctx.monde && { monde: ctx.monde }),
    });
    yield {
      ...brut,
      decharge: undefined,
      t,
      dur,
      notes: [{ ...d.notes[x.neurone] }],
      motif: null,
      params: paramsA(frac),
      _ancre: `${ancre}.${k}`,
      _meta: { decharge: { nom: d.nom, neurone: x.neurone } },
    };
  }
}

// Journal des décharges, dans l'ordre du temps (à instant égal, l'ordre des lignes).
export function journalDecharges(ctx) {
  return [...(ctx.decharges || [])].sort((x, y) => x.t - y.t || x.ligne - y.ligne);
}
