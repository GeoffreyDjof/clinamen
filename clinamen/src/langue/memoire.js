import { creerPRNG, hashChaine } from '../hasard.js';
import { midiVersNom, parserNote } from '../solfege.js';
import { midiVersHzExact } from './exact.js';
import { noteDuDegre } from './temperament.js';

function identifiant(token) {
  const nom = token?.valeur.normalize('NFC');
  if (token?.type !== 'mot' || !/^[\p{L}][\p{L}\p{M}\d_-]*$/u.test(nom)) {
    throw new SyntaxError('identifiant attendu (exemple : braise)');
  }
  return nom;
}

// lireNote : lecteur de notes de la partition (notes nommées, et degrés quand un tempérament est déclaré).
export function lireDeclaration(tokens, memoires, choix, parserNombre, lireNote = parserNote) {
  const nom = identifiant(tokens[1]);
  if (memoires.has(nom) || choix.has(nom)) throw new SyntaxError(`nom déjà déclaré « ${nom} »`);
  if (tokens[2]?.type !== 'mot' || tokens[2].valeur !== '=' || tokens.length <= 3) {
    throw new SyntaxError(`déclaration incomplète de « ${nom} » après le signe =`);
  }
  if (tokens[0].valeur.toLowerCase() !== 'choix') {
    const motif = tokens.slice(3).map((token) => {
      if (token.type === 'mot' && (token.valeur === '_' || token.valeur === '.')) return null;
      const note = token.type === 'mot' && lireNote(token.valeur);
      if (!note) throw new SyntaxError(`note inconnue « ${token.valeur} » dans la mémoire « ${nom} »`);
      if (!Number.isFinite(note.midiExact) || note.midiExact < 0 || note.midiExact > 127) {
        throw new SyntaxError(`note de « ${nom} » hors de la tessiture MIDI 0–127`);
      }
      return note;
    });
    memoires.set(nom, motif);
    return;
  }

  const options = new Map();
  let total = 0;
  for (let i = 3; i < tokens.length; i += 3) {
    const option = identifiant(tokens[i]);
    if (options.has(option)) throw new SyntaxError(`option répétée « ${option} » dans « ${nom} »`);
    const poids = tokens[i + 1]?.type === 'mot' ? parserNombre(tokens[i + 1].valeur) : null;
    if (!(poids > 0) || !Number.isFinite(total + poids)) {
      throw new SyntaxError(`poids strictement positif et fini attendu pour « ${option} »`);
    }
    options.set(option, poids);
    total += poids;
    if (i + 2 < tokens.length && (tokens[i + 2].type !== 'mot' || tokens[i + 2].valeur !== '|' || i + 3 >= tokens.length)) {
      throw new SyntaxError(`séparer les options de « ${nom} » par | suivi d'un nom et d'un poids`);
    }
  }
  if (options.size < 2) throw new SyntaxError(`deux options au moins sont attendues dans « ${nom} »`);
  choix.set(nom, [...options]);
}

export function lireCondition(tokens, curseur, choix, estParametre, lireNote = parserNote) {
  // « si » désigne aussi la note. Une suite de hauteurs comme « si do ré » reste un accord.
  const index = tokens.findIndex((token, i) => {
    if (i < curseur || token.type !== 'mot' || token.valeur.toLowerCase() !== 'si') return false;
    const suivant = tokens[i + 1];
    if (suivant?.type !== 'mot') return false;
    return choix.has(suivant.valeur.normalize('NFC')) ||
      (i === tokens.length - 3 && /^[\p{L}]/u.test(suivant.valeur) &&
        !lireNote(suivant.valeur) && !estParametre(suivant));
  });
  if (index < 0) return null;
  if (index + 3 !== tokens.length) throw new SyntaxError('terminer la ligne par « si nom-du-choix option »');
  const nom = identifiant(tokens[index + 1]);
  const option = identifiant(tokens[index + 2]);
  const options = choix.get(nom);
  if (!options) throw new SyntaxError(`choix inconnu « ${nom} »`);
  if (!options.some(([valeur]) => valeur === option)) throw new SyntaxError(`option inconnue « ${option} » dans « ${nom} »`);
  tokens.length = index;
  return { nom, option };
}

// temperament : celui de la partition, s'il y en a un (une note écrite en degrés se transpose sur sa grille).
export function lireRappel(tokens, curseur, memoires, temperament = null) {
  const nom = identifiant(tokens[curseur + 1]);
  const original = memoires.get(nom);
  if (!original) throw new SyntaxError(`mémoire inconnue « ${nom} »`);
  let fin = curseur + 2;
  let retrograde = false;
  let intervalle = null;
  while (tokens[fin]?.type === 'mot') {
    const mot = tokens[fin].valeur.toLowerCase();
    if (mot === 'rétrograde' || mot === 'retrograde') {
      if (retrograde) throw new SyntaxError('rétrograde répété dans le même rappel');
      retrograde = true;
      fin++;
    } else if (mot === 'transpose') {
      const valeur = tokens[fin + 1];
      if (intervalle !== null || valeur?.type !== 'mot' || !/^[+-]?\d+$/.test(valeur.valeur)) {
        throw new SyntaxError('« transpose » attend un seul intervalle entier en demi-tons');
      }
      intervalle = Number(valeur.valeur);
      if (!Number.isSafeInteger(intervalle)) throw new SyntaxError('intervalle de transposition trop grand');
      fin += 2;
    } else break;
  }

  const motif = original.map((note) => {
    if (!note || !intervalle) return note;
    const midi = note.midi + intervalle;
    const midiExact = midi + note.cents / 100;
    if (midiExact < 0 || midiExact > 127) throw new SyntaxError(`transposition de « ${nom} » hors de la tessiture MIDI 0–127`);
    // Une note écrite en degrés : si la transposition compte un nombre entier de degrés, elle reste sur la grille,
    // à son nouveau degré ; sinon elle la quitte et n'a plus de degré — c'est une hauteur nommée comme une autre.
    // Ce qui relit un degré (gamme selon spectre, horloge, chiffre, surprise) lit ainsi toujours le degré joué.
    const { degre, ...sansDegre } = note;
    if (degre !== undefined && temperament) {
      const pas = (intervalle * temperament.n) / (12 * temperament.etire);
      if (Math.abs(pas - Math.round(pas)) < 1e-9) return noteDuDegre(degre + Math.round(pas), temperament, midiVersHzExact);
    }
    const cents = note.cents ? `${note.cents > 0 ? '+' : ''}${note.cents}c` : '';
    return {
      ...sansDegre,
      nom: midiVersNom(midi) + cents,
      midi,
      midiExact,
      classe: ((midi % 12) + 12) % 12,
      octave: Math.floor(midi / 12) - 1,
      hz: midiVersHzExact(midiExact),
    };
  });
  if (retrograde) motif.reverse();
  return { motif, fin };
}

export function tirerChoix(declarations, graine) {
  return Object.fromEntries(declarations.map(([nom, options]) => {
    const total = options.reduce((somme, [, poids]) => somme + poids, 0);
    const tirage = creerPRNG(hashChaine(graine, 'choix', nom)).next() * total;
    let cumul = 0;
    for (const [option, poids] of options) {
      cumul += poids;
      if (tirage < cumul) return [nom, option];
    }
    return [nom, options.at(-1)[0]];
  }));
}
