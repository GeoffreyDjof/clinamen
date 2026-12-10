// Tempéraments de la langue 2 : une grille de degrés égaux, sur laquelle l'arithmétique est exacte.
//
//   tempérament 53 sur la3            53 marches égales par octave ; le degré 0 est la3 (220 Hz)
//   tempérament 53 sur la3 étiré or   les 53 marches divisent la pseudo-octave 2^α (ici α = φ) : la gamme
//                                     suit un spectre étiré f_k = f0·k^α, dont elle garde les consonances
//   gamme selon spectre               chaque « spectre » ou « chimère » lit ses degrés avec son propre étirement
//
//   à 0:00 corde 11°                  le onzième degré au-dessus de la3
//   à 0:01 corde 11°+29°              40° : additionner des degrés, c'est transposer
//   à 0:02 corde 44°+21° horloge      12° : la somme fait le tour de l'horloge (modulo 53)
//   possibles atomes = 0°..52°        tous les degrés d'une étendue, à poids égaux
//
// Pourquoi 53 : pour l'oreille, la quinte (31°) est à 0,07 cent de la quinte pure et la tierce (17°) à 1,4 cent
// de la tierce pure ; pour la machine, 53 est premier. La même grille sert deux écoutes.
//
// Un degré k vaut, en hauteur MIDI, ref + 12·α·k/N : une expression en + × ÷ seulement, donc exacte au bit
// dans tous les moteurs (les fréquences en Hz en sont tirées par exact.js).

const DEGRE = /^[+-]?\d+°(?:[+-]\d+°)*$/;
const ETENDUE = /^([+-]?\d+)°\.\.([+-]?\d+)°$/;

export function estDegre(brut) {
  return typeof brut === 'string' && DEGRE.test(brut);
}

export function estEtendue(brut) {
  return typeof brut === 'string' && ETENDUE.test(brut);
}

// « 11°+29°-3° » → 37. Au-delà des entiers sûrs (2^53) l'arithmétique des degrés n'est plus exacte : NaN,
// que l'appelant refuse à la ligne. La somme est vérifiée à chaque terme : sortie des entiers sûrs, elle a pu
// s'arrondir, même si la suite l'y ramène.
export function valeurDegre(brut) {
  let total = 0;
  for (const m of brut.matchAll(/([+-]?)(\d+)°/g)) {
    const terme = parseInt(m[2], 10);
    if (!Number.isSafeInteger(terme)) return NaN;
    total += (m[1] === '-' ? -1 : 1) * terme;
    if (!Number.isSafeInteger(total)) return NaN;
  }
  return total;
}

export function bornesEtendue(brut) {
  const m = ETENDUE.exec(brut);
  return [parseInt(m[1], 10), parseInt(m[2], 10)];
}

// tempérament <N> [sur <note>] [étiré <α | or>]
export function lireTemperament(tokens, lireNote, lireEtirement) {
  const n = tokens[1]?.type === 'mot' && /^\d+$/.test(tokens[1].valeur) ? parseInt(tokens[1].valeur, 10) : null;
  if (n === null || n < 2 || n > 311) throw new SyntaxError('nombre de degrés attendu entre 2 et 311 (exemple : tempérament 53 sur la3)');
  let reference = lireNote('la3');
  let etire = 1;
  let i = 2;
  while (i < tokens.length) {
    const mot = tokens[i].type === 'mot' ? tokens[i].valeur.toLowerCase() : null;
    if (mot === 'sur') {
      reference = tokens[i + 1]?.type === 'mot' ? lireNote(tokens[i + 1].valeur) : null;
      if (!reference) throw new SyntaxError(`note de référence inconnue « ${tokens[i + 1]?.valeur ?? ''} » après « sur »`);
      i += 2;
    } else if (mot === 'étiré' || mot === 'etire') {
      etire = tokens[i + 1]?.type === 'mot' ? lireEtirement(tokens[i + 1].valeur) : null;
      if (etire === null || !(etire >= 0.5 && etire <= 2.5)) throw new SyntaxError('étirement attendu entre 0.5 et 2.5 (ou « or ») après « étiré »');
      i += 2;
    } else {
      throw new SyntaxError(`« ${tokens[i].valeur} » inattendu dans le tempérament`);
    }
  }
  return { n, reference: { nom: reference.nom, midiExact: reference.midiExact }, etire };
}

// Hauteur MIDI exacte du degré k (éventuellement avec un étirement propre à l'événement).
export function midiDuDegre(k, temperament, etirement = temperament.etire) {
  return temperament.reference.midiExact + (12 * etirement * k) / temperament.n;
}

// Un degré écrit devient une note comme les autres : nom « 40° », hauteur MIDI fractionnaire, et son rang gardé
// pour l'arithmétique (horloge, gamme selon spectre). La fréquence en Hz est recalculée exactement à la compilation.
// Une note qui porte un degré est toujours sur la grille, exactement : « transpose » le met à jour ou le retire.
export function noteDuDegre(k, temperament, versHz) {
  const midiExact = midiDuDegre(k, temperament);
  const midi = Math.round(midiExact);
  return {
    nom: `${k}°`,
    degre: k,
    classe: ((midi % 12) + 12) % 12,
    octave: Math.floor(midi / 12) - 1,
    midi,
    midiExact,
    cents: (midiExact - midi) * 100,
    hz: versHz(midiExact),
  };
}

export function replier(k, n) {
  return ((k % n) + n) % n;
}

// « horloge » : la note fait le tour du cercle. Une note écrite en degrés tourne par son degré (modulo N) ; une note
// sans degré — nommée, transposée hors de la grille, captée — tourne par sa hauteur, ramenée dans la pseudo-octave
// qui part de la référence. Déjà dans le cercle, elle est rendue telle quelle.
export function tourDHorloge(note, temperament, versHz, nommer) {
  if (note.degre !== undefined) return noteDuDegre(replier(note.degre, temperament.n), temperament, versHz);
  const tour = 12 * temperament.etire;
  const ecart = (note.midiExact ?? note.midi) - temperament.reference.midiExact;
  // À une précision près : une note posée sur la borne haute (72,6 − 57 < 12 × 1,3 en virgule flottante), ou une
  // pseudo-octave pile sous la référence, en fait le tour et retombe sur la référence.
  const PRECISION = 1e-9;
  if (ecart >= 0 && ecart < tour - PRECISION) return note;
  let reste = ecart % tour;
  if (reste < 0) reste += tour;
  if (tour - reste < PRECISION) reste = 0;
  const midiExact = temperament.reference.midiExact + reste;
  const midi = Math.round(midiExact);
  const cents = (midiExact - midi) * 100;
  // Le nom garde les cents au dixième, comme les écarts du clinamen : 57,01 se nomme « la3+1c », non « la3+0.999999999999801c ».
  const centsDuNom = Math.round(cents * 10) / 10;
  return {
    ...note,
    nom: nommer(midi) + (centsDuNom ? `${centsDuNom > 0 ? '+' : ''}${centsDuNom}c` : ''),
    classe: ((midi % 12) + 12) % 12,
    octave: Math.floor(midi / 12) - 1,
    midi,
    midiExact,
    cents,
    hz: versHz(midiExact),
  };
}
