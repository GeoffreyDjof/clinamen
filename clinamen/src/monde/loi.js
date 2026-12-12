// La loi du monde : une partition d'une page (oeuvres/monde/monde.clinamen), et ce que l'horloge y lit.
// Une page se compile à son adresse — (loi, graine du monde, numéro de page) — et à rien d'autre : ni l'heure
// de la machine, ni ce qui a été joué avant. C'est ce qui permet d'entrer au milieu.

import { hashChaine } from '../hasard.js';
import { parser } from '../langue/parse.js';
import { compiler } from '../langue/compile.js';
import { etatDeLaPage, PLACES, ETALON } from './horloge.js';

// Deux options des choix « matin » et « soir » ne sont pas des manières : « naissante » (la lignée vient de
// naître : on n'entend que son nom) et « absente » (la place est vide : aucune ligne ne la porte).
const ETATS = ['naissante', 'absente'];

// Ce que l'horloge a besoin de savoir de la loi : sa graine (celle du monde), la durée d'une page, et les
// manières qu'une lignée peut recevoir à chaque place — les options des choix « matin » et « soir », hormis
// ces deux états. Ajouter un habitant à la partition suffit : rien n'est tenu ici à la main.
// (Lue sans les nombres de l'horloge, la partition a des lignes en erreur : seuls son en-tête et ses choix servent ici.)
export function lireLoi(source) {
  const ast = parser(source);
  if (ast.meta.langue !== 2) throw new Error('loi du monde : « langue 2 » attendu en première instruction');
  const choix = new Map(ast.choix);
  const manieres = {};
  for (const place of PLACES) {
    const options = choix.get(place);
    if (!options) throw new Error(`loi du monde : le choix « ${place} » manque (les manières de cette place)`);
    for (const etat of ETATS) {
      if (!options.some(([nom]) => nom === etat)) throw new Error(`loi du monde : le choix « ${place} » doit offrir « ${etat} »`);
    }
    manieres[place] = options.map(([nom]) => nom).filter((nom) => !ETATS.includes(nom));
  }
  if ((ast.meta.etalon ?? 0.15) !== ETALON) throw new Error(`loi du monde : l’horloge compte avec « étalon ${ETALON} »`);
  if (!(ast.meta.duree > 0)) throw new Error('loi du monde : la durée de la page manque (exemple : durée 1:00)');
  // Les écoutes de la loi. Si l'une d'elles ne se lit pas sans les nombres de l'horloge (sa fenêtre en dépend),
  // elles seront relues à chaque page ; sinon elles sont connues une fois pour toutes.
  const lignesSources = source.split(/\n/);
  const ecouteIllisible = ast.erreurs.some((e) => /^\s*m[ée]moire\s+\S+\s*=\s*[ée]coute\b/i.test(lignesSources[e.ligne - 1] ?? ''));
  return {
    source,
    graine: ast.meta.graine,
    dureeDePage: ast.meta.duree,
    manieres,
    titre: ast.meta.titre,
    espace: ast.meta.espace,
    empreinte: hashChaine(source).toString(36),
    ecoutes: ecouteIllisible ? null : ecoutesDe(ast),
  };
}

function ecoutesDe(ast) {
  return ast.evenements.filter((e) => e.organe === 'capture').map((e) => ({ ...e.capture, ligne: e.ligne }));
}

// Règle de profondeur : jamais une réponse de réponse. Une écoute ne doit rien entendre qui soit soi-même
// le rappel d'une écoute ; sinon l'état d'une page dépendrait d'une chaîne sans fin, et l'on ne pourrait plus entrer.
// Rend les fautes, en français.
function fautesDeProfondeur(ecoutes, compile) {
  const captees = new Set(ecoutes.map((c) => c.nom));
  const fautes = [];
  for (const e of compile.evenements) {
    // Une réponse : le rappel d'une écoute, ou un rappel par ressemblance (qui peut puiser dans une écoute).
    if (!e.notes?.length || !(captees.has(e.rappel) || e.attention)) continue;
    const ecrit = e.tNominal ?? e.t;
    for (const capture of ecoutes) {
      if (capture.organe && capture.organe !== e.organe) continue;
      if (ecrit >= capture.t1 && ecrit < capture.t2) {
        fautes.push({
          ligne: capture.ligne,
          message: `ligne ${capture.ligne} : réponse de réponse — « ${capture.nom} » écouterait le rappel de « ${e.rappel} » (ligne ${e.ligne}) : une écoute n’entend que des sources`,
        });
      }
    }
  }
  return fautes.filter((f, i) => fautes.findIndex((g) => g.message === f.message) === i);
}

// L'orgue du monde. Qui entre au milieu n'a pas la même origine de rendu que qui joue depuis le bord de la page ;
// or un oscillateur dont la fréquence n'est que planifiée part d'une phase qui dépend de la place de son attaque
// dans le quantum de rendu. Les sons d'orgue d'une page du monde portent donc ce drapeau, et l'organe qui le voit
// prérègle sa phase de départ (src/son/organes/orgue.js) : le même orgue pour tous, jusqu'à la phase.
// Rien d'autre que compilerPage ne le pose, et aucune partition ne peut l'écrire : pour les œuvres et les Livres,
// l'organe ne fait pas un geste de plus (tests/monde-orgue.test.mjs).
function prereglerOrgue(compile) {
  for (const e of compile.evenements) if (e.organe === 'orgue') e.phasePrereglee = true;
  return compile;
}

// Compile la page « page » de la loi. Rend { etat, compile } ; compile.ok est faux si la loi est fautive, si elle
// enfreint la règle de profondeur, ou si un événement dépasse la page (une page ne déborde pas sur la suivante
// autrement que par ses résonances : tout ce qu'elle joue commence chez elle).
export function compilerPage(loi, page, { sans = null } = {}) {
  const etat = loi.etat ? loi.etat(page * loi.dureeDePage * 1000) : etatDeLaPage(page, loi); // une loi peut dire l'état de ses pages (les relèves)
  const options = etat.optionsDeCompilation;
  // « sans » : la même page, une place vidée (épreuve de l'ablation). Rien n'y sonne, pas même un nom — ni la réponse
  // que cette place donnait : si c'est elle qui répond, l'autre « répond » à sa place, à une place vide où rien n'est capté.
  const repond = sans && options.choixImposes.répond === sans ? { répond: PLACES.find((p) => p !== sans) } : {};
  const choixImposes = sans ? { ...options.choixImposes, [sans]: 'absente', ...repond } : options.choixImposes;
  const naissances = { ...options.naissances };
  if (sans) for (const l of etat.lignees) if (l.place === sans) delete naissances[`loi-${l.maniere}`];
  const compile = compiler(etat.texte ?? loi.source, { ...options, choixImposes, naissances });
  if (!compile.ok) return { etat, compile };
  const ecoutes = loi.ecoutes ?? ecoutesDe(parser(loi.source, { variables: options.variables }));
  const fautes = fautesDeProfondeur(ecoutes, compile);
  // (Une collision suit la note dont elle naît, d'un tiers de seconde au plus : elle appartient à sa page.)
  const tardif = compile.evenements.find((e) => !e.ecart?.collision && (e.tNominal ?? e.t) >= loi.dureeDePage);
  if (tardif) fautes.push({ ligne: tardif.ligne, message: `ligne ${tardif.ligne} : un événement commence après la fin de la page (${loi.dureeDePage} s)` });
  if (fautes.length > 0) return { etat, compile: { ...compile, ok: false, evenements: [], erreurs: fautes } };
  return { etat, compile: prereglerOrgue(compile) };
}
