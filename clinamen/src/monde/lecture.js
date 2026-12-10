// Lire une page du monde : ce que chaque cellule fait entendre — le geste du matin, celui du soir, la réponse.
// C'est le journal dont se servent les vérifications à heure fixe (relève, ablation, raccord) : il ne lit que
// la liste des événements compilés.

import { CELLULE } from './horloge.js';

const ORGANE_DE = { matin: 'corde', soir: 'verre' };

// Le geste d'une place : les événements tirés de la loi d'une lignée, sur l'organe de sa place.
export function estGeste(e, place) {
  return e.organe === ORGANE_DE[place] && Boolean(e.rappel) && Boolean(e.tirage);
}

// Une réponse : le rappel de ce qu'une écoute a capté à la place de l'autre.
export function estReponse(e) {
  return typeof e.rappel === 'string' && e.rappel.startsWith('appel-') && e.notes?.length > 0;
}

export function estNom(e) {
  return e.organe === 'orgue' && (e.rappel === 'ton' || e.rappel === 'ton-haut');
}

// Ce qui se compare d'un événement, d'une page à l'autre : sa place dans la cellule, son organe, sa hauteur,
// sa durée, sa force. Ni son identifiant ni la graine de sa synthèse (qui tiennent à la page).
function trait(e, debut) {
  const t = Math.round(((e.tNominal ?? e.t) - debut) * 1000) / 1000;
  return `${t}:${e.organe}:${e.notes.map((n) => Math.round(n.midi * 100) / 100).join('+')}:${e.dur}:${JSON.stringify(e.params.force ?? null)}`;
}

// Les cellules d'une page : pour chacune, les traits du geste de chaque place, de la réponse, et du nom.
export function lireCellules(compile, dureeDePage) {
  const cellules = [];
  for (let k = 0; k * CELLULE < dureeDePage; k++) {
    const debut = k * CELLULE;
    const dans = compile.evenements.filter((e) => {
      const t = e.tNominal ?? e.t;
      return e.notes?.length > 0 && t >= debut && t < debut + CELLULE;
    });
    const traits = (filtre) => dans.filter(filtre).map((e) => trait(e, debut));
    cellules.push({
      rang: k,
      matin: traits((e) => estGeste(e, 'matin')),
      soir: traits((e) => estGeste(e, 'soir')),
      reponse: traits(estReponse),
      nom: traits(estNom),
    });
  }
  return cellules;
}

// Une cellule en une ligne, pour l'œil : « matin ré4 ré4 · soir la5 · réponse — ».
export function direCellule(compile, rang) {
  const debut = rang * CELLULE;
  const dans = compile.evenements.filter((e) => {
    const t = e.tNominal ?? e.t;
    return e.notes?.length > 0 && t >= debut && t < debut + CELLULE;
  });
  const noms = (filtre) => dans.filter(filtre).map((e) => e.notes.map((n) => n.nom).join('+')).join(' ') || '—';
  const nom = noms(estNom);
  return `matin ${noms((e) => estGeste(e, 'matin'))} · soir ${noms((e) => estGeste(e, 'soir'))} · réponse ${noms(estReponse)}${nom === '—' ? '' : ` · nom ${nom}`}`;
}
