// L'horloge du monde : l'état du monde est une fonction pure de l'heure universelle.
//
//   état = f(UTC, graine du monde)
//
// L'heure n'est pas une graine qu'on relance : c'est une adresse. Tout se calcule directement depuis l'instant
// (jamais en sommant depuis une origine), en entiers : la page, la région, les deux lignées et leur usure, le temps
// qu'il fait. L'heure est donnée par l'appelant, en millisecondes UTC ; ce module ne lit aucune horloge.
//
// Ce qui suit le jour : six régions de quatre heures, et deux relèves, à 6 h et à 18 h UTC — une mort, une naissance.
// Ce qui ne le suit pas : le temps qu'il fait, trois cycles dont les périodes (en pages) sont des nombres premiers,
// sans mesure commune entre eux ni avec le jour. Le monde ne repasse jamais par le même état.

import { creerPRNG, hashChaine } from '../hasard.js';

const HEURE = 3600000;
const JOUR = 24 * HEURE;
const DEMI_JOUR = 12 * HEURE;
const PREMIERE_RELEVE = 6 * HEURE;

// Six régions de quatre heures, une par Livre.
export const REGIONS = ['atomes', 'clinamen', 'mémoire', 'simulacres', 'langage', 'peste'];
export const DUREE_REGION = 4 * HEURE;

// L'étalon de la loi : le clinamen qui vaut la température 1.
export const ETALON = 0.15;

// Une cellule : six secondes. Le matin l'ouvre, le soir vient deux secondes après, la réponse deux secondes plus tard.
export const CELLULE = 6;

// Les deux places : la lignée née à 6 h tient la place du matin, celle née à 18 h la place du soir, toute leur vie.
export const PLACES = ['matin', 'soir'];

// Les sept degrés où vivent les lignées, en demi-tons au-dessus de ré : ré mi fa sol la si do. Toutes les régions
// tournent autour de ces sept notes (seule la finale change) : une lignée traverse le jour sans changer de gamme.
export const DEGRES = [0, 2, 3, 5, 7, 9, 10];

// L'usure : âge (en heures) où une lignée passe à la génération suivante. Tardive — la cadette rencontre une aînée
// qui a encore plusieurs degrés, les dernières heures n'en font plus entendre que deux ou trois. Aucun seuil à
// douze heures juste : c'est l'âge de la survivante à la relève, et son geste doit être le même des deux côtés.
export const USURE = [4.5, 8.5, 12.5, 13.5, 14.5, 15.5, 16.5, 17.5, 18.5, 19.5, 20.5, 21.5];

// Le temps qu'il fait : périodes en pages, premières, donc sans mesure commune entre elles ni avec le jour
// (1 440 pages d'une minute). Chaque cycle est une marée en dents de scie douces : il monte puis redescend,
// sans saut. souffle : le clinamen ; registre : la hauteur où l'on se répond ; densité : la pluie et le fond.
export const CYCLES = { souffle: 97, registre: 229, densite: 541 };

// Les couches du temps qu'il fait qui vont et viennent : nombre de pas dans la page, premier pas et écart entre
// deux pas (en dixièmes de seconde), et combien de pas d'affilée une couche peut tenir. La loi écrit les mêmes
// pas (« toutes »). Les pas pavent la page depuis son début : une couche tenue d'une page à l'autre garde son
// pas au bord, et la page ne s'entend pas. Le fond, lui, ne va ni ne vient : c'est le sol du lieu.
export const COUCHES = {
  pluie: { pas: 8, debut: 0, dixiemes: 75, min: 3, max: 10 },
  air: { pas: 40, debut: 0, dixiemes: 15, min: 12, max: 50 },
};

// Autour de l'heure d'une relève, là où la loi tient le clinamen des voix à zéro — après la cinquième cellule de la
// veille (0:30), jusqu'à la cinquième de la relève (0:24) — deux choses s'écartent, pour que la réponse s'entende,
// puis son absence. Le fond se tait : la cadette répond souvent dans le grave, à la hauteur même que tiendrait une
// basse. Et ce qu'une région a de propre (un chœur, à dix-huit heures) passe avant ou après : ses trois instants,
// tirés comme ailleurs, sont resserrés hors de ces cellules. Le sol revient après le nom du nouveau-né, avec le
// clinamen. La pluie et l'air, eux, ne connaissent pas l'heure.
export const FOND_AUTOUR_DE_L_HEURE = { veille: { depart: 0, coups: 5 }, relève: { depart: 4, coups: 6 } };
// Les instants, en dixièmes de seconde : le premier possible, et l'étendue où ils sont tirés (le plus long de ces
// sons dure 4,2 s : la veille, tout est fini avant 0:30).
export const INSTANTS = { ordinaire: { debut: 0, etendue: 500 }, veille: { debut: 0, etendue: 250 }, relève: { debut: 240, etendue: 260 } };

// Le souffle : une voix ou une couche tient « coups » pas d'affilée à partir de « depart ». Sa tenue — d'autant
// plus longue que le temps est dense, parfois plus longue que la page — est posée au hasard sur un tour plus
// large que la page, puis coupée à ses bords : chaque pas de la page a ainsi la même chance d'être tenu, et la
// page n'a ni temps fort ni creux à ses bords. (« min » et « max » : longueurs de la tenue avant la coupe.)
function souffle(graineDePage, nom, pas, min, max, densite) {
  const tirage = creerPRNG(hashChaine(graineDePage, 'souffle', nom));
  const longueur = Math.min(max, min + Math.floor((max - min + 1) * (0.5 * tirage.next() + 0.5 * densite)));
  const debut = Math.floor(tirage.next() * (pas + longueur - 1)) - (longueur - 1);
  const depart = Math.max(0, debut);
  return { depart, coups: Math.min(pas, debut + longueur) - depart };
}

const partieEntiere = (a, b) => Math.floor(a / b);
const reste = (a, b) => a - b * Math.floor(a / b);

function maree(page, periode) {
  const phase = reste(page, periode);
  const montee = periode - Math.abs(2 * phase - periode);
  return { periode, phase, montee, valeur: montee / periode };
}

function generationA(age) {
  let g = 0;
  while (g < USURE.length && age >= USURE[g] * HEURE) g++;
  return g;
}

// Une lignée, connue par son rang de naissance (une naissance toutes les douze heures depuis l'origine des temps
// UTC). Elle se reconstruit depuis sa graine de naissance : son nom (trois degrés), l'ordre de ses sept degrés
// (les poids de sa loi) et sa manière. Rien de ce qu'elle a joué n'est nécessaire pour la connaître.
function lignee(rang, instant, loi) {
  const naissance = PREMIERE_RELEVE + rang * DEMI_JOUR;
  const graine = hashChaine(loi.graine, 'naissance', rang);
  const place = PLACES[reste(rang, 2)];
  const degres = DEGRES.slice();
  const hasard = creerPRNG(hashChaine(graine, 'loi'));
  for (let i = degres.length - 1; i > 0; i--) {
    const j = Math.floor(hasard.next() * (i + 1));
    [degres[i], degres[j]] = [degres[j], degres[i]];
  }
  const manieres = loi.manieres[place];
  const age = instant - naissance;
  return {
    rang,
    place,
    naissance,
    graine,
    age,
    generation: generationA(age),
    nom: degres.slice(0, 3),
    degres,
    maniere: manieres[hashChaine(graine, 'manière') % manieres.length],
  };
}

function exigerLoi(loi) {
  if (!loi || !Number.isSafeInteger(loi.graine)) throw new TypeError('horloge du monde : la loi doit donner sa graine (un entier)');
  const duree = loi.dureeDePage;
  if (!(duree > 0) || !Number.isInteger(duree * 1000) || reste(DUREE_REGION, duree * 1000) !== 0) {
    throw new TypeError('horloge du monde : la durée de page doit diviser quatre heures (relèves et régions tombent sur un bord de page)');
  }
  // La grille est écrite pour une minute : les cellules, les pas des couches (huit de pluie, quarante d'air), la veille
  // et la relève (0:24, 0:30). Une autre durée qui divise quatre heures n'y suffit pas (64 s : la relève de 6 h tombe
  // au milieu d'une page ; 48 s : ses coups du fond sortent de la page).
  if (duree !== 60) throw new TypeError('horloge du monde : la page dure une minute (cellules, pas des couches, veille et relève sont comptés sur 60 s)');
  for (const place of PLACES) {
    if (!Array.isArray(loi.manieres?.[place]) || loi.manieres[place].length === 0) {
      throw new TypeError(`horloge du monde : la loi doit nommer au moins une manière pour la place « ${place} »`);
    }
  }
}

// L'état du monde à l'instant « ms » (millisecondes UTC). loi : { graine, dureeDePage (secondes), manieres:
// { matin: [...], soir: [...] }, empreinte } — ce que lireLoi() tire de la partition du monde.
export function etatDuMonde(ms, loi) {
  exigerLoi(loi);
  if (!Number.isFinite(ms)) throw new TypeError('horloge du monde : instant attendu en millisecondes UTC');
  const dureeMs = loi.dureeDePage * 1000;
  const page = partieEntiere(ms, dureeMs);
  const debut = page * dureeMs;
  const jour = partieEntiere(ms, JOUR);
  const dansLeJour = reste(ms, JOUR);
  const rangRegion = partieEntiere(dansLeJour, DUREE_REGION);

  // Les deux lignées vivantes. Leur âge court avec l'instant ; ce qui règle la page (usure, rôles) se lit à son début.
  const rangCadette = partieEntiere(debut - PREMIERE_RELEVE, DEMI_JOUR);
  const ainee = { ...lignee(rangCadette - 1, debut, loi), role: 'aînée' };
  const cadette = { ...lignee(rangCadette, debut, loi), role: 'cadette' };
  const pagesDepuisLaReleve = partieEntiere(cadette.age, dureeMs);
  const pagesAvantLaReleve = partieEntiere(DEMI_JOUR - cadette.age, dureeMs);
  const heure = pagesDepuisLaReleve === 0 ? 'relève' : pagesAvantLaReleve === 1 ? 'veille' : 'ordinaire';
  // Une lignée née à cette page n'attaque pas encore : elle n'a pas de manière, on n'entendra que son nom.
  // Et c'est encore la survivante qui écoute la place de la morte — où plus personne n'appelle.
  const naissante = heure === 'relève';
  const repond = naissante ? ainee.place : cadette.place;

  const cycles = {
    souffle: maree(page, CYCLES.souffle),
    registre: maree(page, CYCLES.registre),
    densite: maree(page, CYCLES.densite),
  };
  const etage = Math.min(2, Math.floor((3 * cycles.registre.montee) / cycles.registre.periode));

  const meteo = 0.04 + 0.22 * cycles.souffle.valeur;
  const variables = {
    // Le temps qu'il fait : son clinamen, et la température qu'il donne (T = clinamen / étalon, étalon 0,15).
    météo: meteo,
    chaleur: meteo / ETALON,
    grain: 0.05 + 0.2 * cycles.densite.valeur,
    voile: 0.03 + 0.05 * cycles.densite.valeur,
    'écho-matin': [-24, -12, -12][etage],
    'écho-soir': [0, 12, 12][etage],
  };
  const choixImposes = {
    région: REGIONS[rangRegion],
    seuil: reste(debut, DUREE_REGION) === 0 ? REGIONS[rangRegion] : 'aucun',
    heure,
    répond: repond,
  };
  const naissances = {};
  const graineDePage = hashChaine(loi.graine, 'page', page);
  const cellules = Math.round(loi.dureeDePage / CELLULE);
  for (const l of [ainee, cadette]) {
    l.degres.forEach((d, i) => {
      variables[`${l.place}${i + 1}`] = d;
    });
    variables[`usure-${l.place}`] = l.generation;
    const muette = naissante && l === cadette;
    choixImposes[l.place] = muette ? 'naissante' : l.maniere;
    if (!muette) naissances[`loi-${l.maniere}`] = l.graine;
    // La veille et à la relève, une voix tient toutes ses cellules : rien ne doit manquer que ce que la mort retire.
    // Et la nouvelle-née tient toute sa première page de voix.
    const entiere = heure !== 'ordinaire' || (l === cadette && pagesDepuisLaReleve === 1);
    const tenue = entiere ? { depart: 0, coups: cellules } : souffle(graineDePage, l.place, cellules, 8, 2 * cellules, cycles.densite.valeur);
    variables[`coups-${l.place}`] = tenue.coups;
    variables[`départ-${l.place}`] = tenue.depart * CELLULE + PLACES.indexOf(l.place) * 2;
  }
  // Trois instants par page, où passe ce que la région a de propre (un soupir, une voix, un coup) : tirés par la
  // page, en dixièmes de seconde, ils ne reviennent pas à heure fixe. Autour d'une relève, ils évitent le gel.
  const instants = creerPRNG(hashChaine(graineDePage, 'instants'));
  const ou = INSTANTS[heure];
  for (let i = 1; i <= 3; i++) variables[`instant-${i}`] = (ou.debut + Math.floor(instants.next() * ou.etendue)) / 10;
  // Le temps qu'il fait a son souffle aussi : la pluie et l'air vont et viennent sans se concerter.
  for (const [nom, c] of Object.entries(COUCHES)) {
    const tenue = souffle(graineDePage, nom, c.pas, c.min, c.max, cycles.densite.valeur);
    variables[`coups-${nom}`] = tenue.coups;
    variables[`départ-${nom}`] = (c.debut + tenue.depart * c.dixiemes) / 10;
  }
  // Le fond tient toutes ses cellules, sauf autour de l'heure.
  const fond = FOND_AUTOUR_DE_L_HEURE[heure] ?? { depart: 0, coups: cellules };
  variables['coups-fond'] = fond.coups;
  variables['départ-fond'] = fond.depart * CELLULE;

  const s = partieEntiere(dansLeJour, 1000);
  return {
    ms,
    page,
    phase: (ms - debut) / 1000,
    dureeDePage: loi.dureeDePage,
    jour,
    heureUTC: { h: partieEntiere(s, 3600), m: reste(partieEntiere(s, 60), 60), s: reste(s, 60) },
    region: { rang: rangRegion, nom: REGIONS[rangRegion] },
    heure,
    // Âges à l'instant donné ; la génération est celle de la page.
    lignees: [ainee, cadette].map((l) => ({ ...l, age: ms - l.naissance })),
    cycles: { ...cycles, etage },
    adresse: { loi: loi.empreinte ?? null, graine: loi.graine, page, texte: `monde:${loi.empreinte ?? '?'}/${loi.graine}/${page}` },
    optionsDeCompilation: { graine: graineDePage, choixImposes, variables, naissances },
  };
}

// L'état d'une page, par son numéro : son adresse suffit.
export function etatDeLaPage(page, loi) {
  exigerLoi(loi);
  return etatDuMonde(page * loi.dureeDePage * 1000, loi);
}
