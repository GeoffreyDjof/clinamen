// Surprise : ce qu'un événement apprend à qui l'attendait, en bits.
//
// Un petit modèle prédictif suit la pièce note après note : il compte ce qui a suivi chaque contexte de 0 à 3 notes
// (mélange par échappement, méthode C de la famille PPM — celle du modèle IDyOM de l'attente mélodique) et donne
// à la note suivante une probabilité. La surprise d'une note vaut −log2 de cette probabilité : 0 bit si elle était
// certaine, log2(N) bits si rien ne la laissait prévoir. C'est la grandeur que minimise l'apprentissage d'un modèle
// de langue, et celle que la théorie de l'attente musicale (Meyer, Huron, Pearce) met au cœur de l'émotion.
//
// Le modèle n'emploie que des comptes entiers et des divisions : mêmes résultats dans tous les moteurs.

import { log2 } from './exact.js';

export function creerModele({ alphabet = 12, ordreMax = 3 } = {}) {
  const tables = Array.from({ length: ordreMax + 1 }, () => new Map());
  const passe = [];

  function probabilite(symbole) {
    let p = 1 / alphabet;
    for (let k = 0; k <= Math.min(ordreMax, passe.length); k++) {
      const contexte = k === 0 ? '' : passe.slice(passe.length - k).join(',');
      const entree = tables[k].get(contexte);
      if (!entree) continue;
      const vu = entree.comptes.get(symbole) ?? 0;
      const distincts = entree.comptes.size;
      p = vu / (entree.total + distincts) + (distincts / (entree.total + distincts)) * p;
    }
    return p;
  }

  function observer(symbole) {
    for (let k = 0; k <= Math.min(ordreMax, passe.length); k++) {
      const contexte = k === 0 ? '' : passe.slice(passe.length - k).join(',');
      let entree = tables[k].get(contexte);
      if (!entree) {
        entree = { total: 0, comptes: new Map() };
        tables[k].set(contexte, entree);
      }
      entree.total++;
      entree.comptes.set(symbole, (entree.comptes.get(symbole) ?? 0) + 1);
    }
    passe.push(symbole);
    if (passe.length > ordreMax) passe.shift();
  }

  return {
    alphabet,
    probabilite,
    surprise: (symbole) => -log2(probabilite(symbole)),
    observer,
  };
}

// Symbole d'une note : son degré sur le cercle du tempérament s'il y en a un, sinon sa classe de hauteur (12).
// La hauteur lue est la hauteur exacte : « midi » dans un événement compilé, « midiExact » dans une note de la
// partition (son « midi » n'y est que le demi-ton arrondi).
export function symboleDeNote(note, temperament) {
  if (temperament && note.degre !== undefined) return ((note.degre % temperament.n) + temperament.n) % temperament.n;
  const hauteur = note.midiExact ?? note.midi;
  if (temperament) {
    // note sans degré dans une pièce tempérée (nommée, transposée hors de la grille, captée) : degré le plus proche
    const k = Math.round(((hauteur - temperament.reference.midiExact) * temperament.n) / (12 * temperament.etire));
    return ((k % temperament.n) + temperament.n) % temperament.n;
  }
  const midi = Math.round(hauteur);
  return ((midi % 12) + 12) % 12;
}

// Parcourt les événements dans l'ordre du temps et donne à chaque événement à hauteurs sa surprise moyenne (bits).
// Les fantômes du halo et les collisions n'entrent pas dans le modèle : ils ne sont pas « dits ».
export function mesurerSurprise(evenements, temperament) {
  const modele = creerModele({ alphabet: temperament ? temperament.n : 12 });
  const mesures = new Map();
  let somme = 0;
  let nombre = 0;
  for (const e of evenements) {
    if (!e.notes || e.notes.length === 0 || e.halo || e.ecart?.collision) continue;
    const symboles = e.notes.map((n) => symboleDeNote(n, temperament)).sort((a, b) => a - b);
    let bits = 0;
    for (const s of symboles) {
      bits += modele.surprise(s);
      modele.observer(s);
    }
    const moyenne = bits / symboles.length;
    mesures.set(e.id, moyenne);
    somme += moyenne;
    nombre++;
  }
  return { mesures, moyenne: nombre > 0 ? somme / nombre : 0, nombre, plafond: log2(temperament ? temperament.n : 12) };
}
