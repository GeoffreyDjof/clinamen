// Variables de compilation (langue 2) : des nombres donnés du dehors, par leur nom.
//
//   compiler(source, { variables: { souffle: 0.12, âge: 7, ton: -5 } })
//
//   clinamen souffle                                   là où un nombre est attendu, le nom vaut sa valeur
//   à 0s corde tire ciel génération âge température 0→souffle
//   à 4s verre rappelle thème transpose ton            (« transpose » veut un entier)
//
// La partition ne change pas : c'est le même texte, lu avec d'autres nombres. Une variable n'est ni un mot de la
// langue, ni une note, ni un nom déjà pris par une mémoire, un choix ou des possibles ; sans sa valeur, la ligne
// qui la nomme est une erreur (« valeur numérique invalide »), jamais un paramètre ignoré.
//
// Un seul espace de noms : une valeur écoutée (« soit nom = écoute … ») donne elle aussi un nombre à une ligne,
// par son nom. Les deux ne se confondent pas — un « soit », un réseau du nom d'une variable sont des doublons,
// refusés à leur ligne (« nom déjà déclaré »).

import { MODES } from '../solfege.js';
import { VOYELLES } from './phonetique.js';

const IDENTIFIANT = /^[\p{L}][\p{L}\p{M}\d_-]*$/u;

// Les mots qui structurent une ligne ou un en-tête, en plus des organes, des espaces et des paramètres.
const MOTS_DE_STRUCTURE = [
  'à', 'a', 'de', 'si', 'sur', 'motif', 'tire', 'rappelle', 'rétrograde', 'retrograde', 'transpose',
  'langue', 'titre', 'sous-titre', 'auteur', 'graine', 'tempo', 'durée', 'duree', 'espace', 'clinamen',
  'température', 'temperature', 'mode', 'section', 'mémoire', 'memoire', 'choix', 'possibles', 'étalon', 'etalon',
  'tempérament', 'temperament', 'gamme', 'selon', 'étiré', 'etire', 'mondes', 'écoute', 'ecoute', 'or', 'phi', 'φ',
  // L'oreille (« soit nom = écoute pouls … ») et l'élève (« réseau », « interroge ») : leurs mots propres.
  'soit', 'pouls', 'réseau', 'reseau', 'prolonge', 'neurones', 'vues', 'inédites', 'inedites', 'interroge', 'seul',
  'depuis', 'question', 'réponse', 'reponse', 'vérité', 'verite', 'époques', 'epoques', 'octave',
  // Les neurones qui déchargent (« neurones grappe = … », « décharge ») : leurs mots propres.
  'décharge', 'decharge', 'courant', 'fuite', 'inhibition', 'réfraction', 'refraction',
];
// Les mots qu'une valeur de paramètre peut écrire, hors des tables : refusés en disant ce qu'ils sont. Une variable
// de ce nom changerait « mode ré dorien » ou « voyelle ou→o » en une faute que la ligne mettrait sur la partition.
const MOTS_DE_VALEUR = new Map([
  ...Object.keys(MODES).map((mot) => [mot, 'un mode']),
  ...VOYELLES.map((mot) => [mot, 'une voyelle']),
]);
// Les déclarations dont le deuxième jeton est le nom déclaré : il n'est pas remplacé, pour que le parseur le lise
// et dise le doublon (son « nomPris » connaît les variables).
const DECLARATIONS = ['mémoire', 'memoire', 'possibles', 'soit', 'réseau', 'reseau', 'neurones'];

// Un nombre écrit sans exposant, relu par le parseur au bit près (1e-7 s'écrit 0.0000001).
export function ecrireNombre(v) {
  const s = String(v);
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  if (!m) return s;
  const [, signe, tete, queue = '', exposant] = m;
  const e = Number(exposant);
  if (e < 0) return `${signe}0.${'0'.repeat(-e - 1)}${tete}${queue}`;
  return `${signe}${tete}${queue}${'0'.repeat(Math.max(0, e - queue.length))}`;
}

// Rend la table des variables (nom composé → valeur) et les refus, dits en français.
// tables : les dictionnaires de mots du parseur (organes, paramètres, espaces…) ; lireNote : son lecteur de notes.
export function lireVariables(variables, tables, lireNote) {
  const table = new Map();
  const refus = [];
  if (variables === undefined || variables === null) return { table, refus };
  if (typeof variables !== 'object' || Array.isArray(variables)) {
    return { table, refus: ['option « variables » : attendu un objet { nom: nombre }'] };
  }
  const reserves = new Set(MOTS_DE_STRUCTURE);
  for (const t of tables) for (const mot of Object.keys(t)) reserves.add(mot);
  for (const [brut, valeur] of Object.entries(variables)) {
    const nom = brut.normalize('NFC');
    if (!IDENTIFIANT.test(nom)) refus.push(`option « variables » : « ${brut} » n’est pas un identifiant (une lettre, puis lettres, chiffres, _ ou -)`);
    else if (reserves.has(nom.toLowerCase())) refus.push(`option « variables » : « ${nom} » est un mot de la langue`);
    else if (MOTS_DE_VALEUR.has(nom.toLowerCase())) refus.push(`option « variables » : « ${nom} » est un mot de la langue (${MOTS_DE_VALEUR.get(nom.toLowerCase())})`);
    else if (lireNote(nom)) refus.push(`option « variables » : « ${nom} » est une note`);
    else if (typeof valeur !== 'number' || !Number.isFinite(valeur)) refus.push(`option « variables » : nombre fini attendu pour « ${nom} »`);
    else if (table.has(nom)) refus.push(`option « variables » : « ${nom} » est donné deux fois`);
    else table.set(nom, valeur);
  }
  return { table, refus };
}

// Remplace, dans les jetons d'une ligne, chaque nom de variable par sa valeur : seul, dans une rampe (a→b),
// ou derrière « × ». Le premier jeton (la directive ou le repère de temps) n'est jamais une variable, le nom
// qu'une déclaration donne non plus. Rend le motif d'un refus, ou null.
export function substituerVariables(jetons, table) {
  if (table.size === 0) return null;
  const mot0 = jetons[0]?.type === 'mot' ? jetons[0].valeur.toLowerCase() : '';
  if (mot0 === 'choix') {
    // Les options d'un choix sont des noms : elles ne doivent pas se confondre avec une variable. Le poids d'une
    // option (le jeton qui suit son nom, juste après « = » ou « | ») est un nombre : la variable y vaut sa valeur.
    for (let i = 1; i < jetons.length; i++) {
      const j = jetons[i];
      if (j.type !== 'mot' || !table.has(j.valeur.normalize('NFC'))) continue;
      if (i >= 4 && ['=', '|'].includes(jetons[i - 2]?.valeur)) jetons[i] = { ...j, valeur: ecrireNombre(table.get(j.valeur.normalize('NFC'))) };
      else return `« ${j.valeur.normalize('NFC')} » est une variable de compilation : nom déjà pris`;
    }
    return null;
  }
  const declare = DECLARATIONS.includes(mot0);
  const valeurDe = (brut) => {
    const nom = brut.normalize('NFC');
    return table.has(nom) ? ecrireNombre(table.get(nom)) : null;
  };
  for (let i = declare ? 2 : 1; i < jetons.length; i++) {
    const jeton = jetons[i];
    if (jeton.type !== 'mot') continue;
    const seul = valeurDe(jeton.valeur);
    if (seul !== null) {
      if (jetons[i - 1]?.type === 'mot' && jetons[i - 1].valeur.toLowerCase() === 'transpose' && !Number.isInteger(table.get(jeton.valeur.normalize('NFC')))) {
        return `« transpose » attend un nombre entier de demi-tons : « ${jeton.valeur} » vaut ${seul}`;
      }
      jetons[i] = { ...jeton, valeur: seul };
      continue;
    }
    const rampe = /^(.+?)(→|->)(.+)$/.exec(jeton.valeur);
    if (rampe) {
      const de = valeurDe(rampe[1]);
      const a = valeurDe(rampe[3]);
      if (de !== null || a !== null) jetons[i] = { ...jeton, valeur: `${de ?? rampe[1]}${rampe[2]}${a ?? rampe[3]}` };
      continue;
    }
    if (jeton.valeur.startsWith('×')) {
      const poids = valeurDe(jeton.valeur.slice(1));
      if (poids !== null) jetons[i] = { ...jeton, valeur: `×${poids}` };
    }
  }
  return null;
}
