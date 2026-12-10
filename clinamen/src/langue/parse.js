// Parseur de la langue .clinamen : texte source → AST structuré + erreurs/avertissements en français.

import { parserNote, parserTonique, normaliserMode } from '../solfege.js';
import { VOYELLES } from './phonetique.js';
import { lireCondition, lireDeclaration, lireRappel } from './memoire.js';
import { lirePossibles, lireTire } from './noyau.js';
import { lireRappelAssocie, lireRappelDiffere, lireCapture } from './souvenir.js';
import { estDegre, valeurDegre, lireTemperament, noteDuDegre, midiDuDegre, replier } from './temperament.js';
import { midiVersHzExact } from './exact.js';
import { lireReseau, lireInterroge } from './reseau.js';
import { lireNeurones, lireDecharge } from './decharges.js';
import { lireEcoute, lireLiaisons } from './ecoute.js';
import { lireVariables, substituerVariables } from './variables.js';

const PHI = (1 + Math.sqrt(5)) / 2;

const ESPACES = {
  cathédrale: 'cathedrale',
  cathedrale: 'cathedrale',
  chambre: 'chambre',
  abîme: 'abime',
  abime: 'abime',
  stade: 'stade',
  sec: 'sec',
  'anti-cathédrale': 'anti-cathedrale',
  'anti-cathedrale': 'anti-cathedrale',
  anticathédrale: 'anti-cathedrale',
  anticathedrale: 'anti-cathedrale',
  alchimie: 'alchimie',
  möbius: 'mobius',
  mobius: 'mobius',
};

const ORGANES = {
  pluie: 'pluie',
  cloche: 'cloche',
  verre: 'verre',
  chœur: 'choeur',
  choeur: 'choeur',
  corde: 'corde',
  orgue: 'orgue',
  batterie: 'batterie',
  porte: 'porte',
  soupir: 'soupir',
  foule: 'foule',
  spectre: 'spectre',
  chimère: 'chimere',
  chimere: 'chimere',
  pensée: 'pensee',
  pensee: 'pensee',
  section: 'section',
  fondu: 'fondu',
  clinamen: 'clinamen',
  température: 'clinamen',
  temperature: 'clinamen',
  lumière: 'lumiere',
  lumiere: 'lumiere',
  mode: 'mode',
  tempo: 'tempo',
  espace: 'espace',
};

const ORGANES_NOTES = new Set(['cloche', 'verre', 'corde', 'orgue', 'spectre', 'chimere']);

const PARAMS_CONNUS = {
  force: 'force',
  durée: 'duree',
  duree: 'duree',
  pan: 'pan',
  réverbe: 'reverbe',
  reverbe: 'reverbe',
  dévie: 'devie',
  devie: 'devie',
  répète: 'repete',
  repete: 'repete',
  toutes: 'toutes',
  renverse: 'renverse',
  vitesse: 'vitesse',
  sillon: 'sillon',
  filtre: 'filtre',
  densité: 'densite',
  densite: 'densite',
  hauteur: 'hauteur',
  étendue: 'etendue',
  etendue: 'etendue',
  eau: 'eau',
  résonance: 'resonance',
  resonance: 'resonance',
  voix: 'voix',
  registre: 'registre',
  syllabe: 'syllabe',
  vibrato: 'vibrato',
  glossolalie: 'glossolalie',
  souffle: 'souffle',
  continu: 'continu',
  glottes: 'glottes',
  écart: 'ecart',
  ecart: 'ecart',
  sature: 'sature',
  sourdine: 'sourdine',
  larsen: 'larsen',
  jeu: 'jeu',
  trémolo: 'tremolo',
  tremolo: 'tremolo',
  tension: 'tension',
  voyelle: 'voyelle',
  applaudit: 'applaudit',
  fondamentale: 'fondamentale',
  partiels: 'partiels',
  étirement: 'etirement',
  etirement: 'etirement',
  inharmonicité: 'etirement',
  inharmonicite: 'etirement',
  impairs: 'impairs',
  pente: 'pente',
  spirale: 'spirale',
  corps: 'corps',
  âme: 'ame',
  ame: 'ame',
  hybridation: 'hybridation',
  'pré-écho': 'preecho',
  preecho: 'preecho',
  préecho: 'preecho',
  mémoire: 'memoire',
  memoire: 'memoire',
  'noir-blanc': 'noirBlanc',
  noirblanc: 'noirBlanc',
  briquets: 'briquets',
  teinte: 'teinte',
  intensité: 'intensite',
  intensite: 'intensite',
};

const CORPS_CHIMERE = {
  porte: 'porte',
  soupir: 'soupir',
  pluie: 'pluie',
  foule: 'foule',
};

const AMES_CHIMERE = {
  spectre: 'spectre',
  verre: 'verre',
  cloche: 'cloche',
  corde: 'corde',
};

const JEUX_ORGUE = {
  flûte: 'flute',
  flute: 'flute',
  principal: 'principal',
  pleinjeu: 'pleinjeu',
  céleste: 'celeste',
  celeste: 'celeste',
  roue: 'roue',
};

const REGISTRES = {
  basse: 'basse',
  ténor: 'tenor',
  tenor: 'tenor',
  alto: 'alto',
  soprano: 'soprano',
};

const FILTRES = {
  grave: 'grave',
  aigu: 'aigu',
  bande: 'bande',
};

const PARAMS_TEMPS = new Set(['duree', 'toutes', 'syllabe']);

// Paramètres du noyau : reconnus seulement après « langue 2 ».
const PARAMS_V2 = {
  noyau: 'noyau',
  halo: 'halo',
  température: 'temperature',
  temperature: 'temperature',
  netteté: 'nettete',
  nettete: 'nettete',
  oubli: 'oubli',
  résumé: 'resume',
  resume: 'resume',
  horloge: 'horloge',
  surprise: 'surprise',
  chiffre: 'chiffre',
  delta: 'delta',
  trame: 'trame',
  génération: 'generation',
  generation: 'generation',
  échantillon: 'echantillon',
  echantillon: 'echantillon',
};

// Bornes des paramètres du noyau (langue 2) : [minimum, maximum, minimum exclu]. Hors de là, erreur à la ligne —
// avant, la valeur était bornée ou ignorée en silence (« noyau 0 » laissait la loi entière).
const BORNES_V2 = {
  noyau: [0, 1, true],
  halo: [0, 1, false],
  temperature: [0, Infinity, false],
  nettete: [0, Infinity, false],
  resume: [0, 1, true],
  generation: [0, 512, false],
  echantillon: [2, 4096, false],
  surprise: [0, Infinity, false],
};

function tokeniserLigne(ligne, numLigne, erreurs) {
  const tokens = [];
  let i = 0;
  const n = ligne.length;

  while (i < n) {
    const ch = ligne[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === '#' && (i === 0 || ligne[i - 1] === ' ' || ligne[i - 1] === '\t')) {
      break; // commentaire jusqu'à la fin de la ligne
    }
    if (ch === '«' || ch === '"') {
      const fermant = ch === '«' ? '»' : '"';
      i++;
      let buf = '';
      let ferme = false;
      while (i < n) {
        if (ligne[i] === fermant) {
          ferme = true;
          i++;
          break;
        }
        buf += ligne[i++];
      }
      if (!ferme) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : guillemet « ${ch} » non refermé`,
        });
        return null;
      }
      tokens.push({ type: 'texte', valeur: buf.trim() });
      continue;
    }
    let debut = i;
    while (i < n && !' \t\r«"'.includes(ligne[i])) {
      i++;
    }
    tokens.push({ type: 'mot', valeur: ligne.slice(debut, i) });
  }
  return tokens;
}

export function parserNombre(brut) {
  if (typeof brut !== 'string') return null;
  const s = brut.replace(',', '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : null;
}

export function parserRampeOuNombre(brut) {
  if (typeof brut !== 'string') return null;
  const m = /^(.+?)(?:→|->)(.+)$/.exec(brut);
  if (m) {
    const de = parserNombre(m[1]);
    const a = parserNombre(m[2]);
    if (de !== null && a !== null) return { de, a };
    return null;
  }
  return parserNombre(brut);
}

function parserAtomeSymb(brut, suffixeRe = null) {
  if (typeof brut !== 'string') return null;
  let s = brut.trim().toLowerCase();
  if (s === 'or' || s === 'phi' || s === 'φ') return PHI;
  if (suffixeRe) s = s.replace(suffixeRe, '');
  return parserNombre(s);
}

function parserRampeSymb(brut, suffixeRe = null) {
  if (typeof brut !== 'string') return null;
  const m = /^(.+?)(?:→|->)(.+)$/.exec(brut);
  if (m) {
    const de = parserAtomeSymb(m[1], suffixeRe);
    const a = parserAtomeSymb(m[2], suffixeRe);
    if (de !== null && a !== null) return { de, a };
    return null;
  }
  return parserAtomeSymb(brut, suffixeRe);
}

export function parserTemps(brut, tempo = 72) {
  if (typeof brut !== 'string') return null;
  const s = brut.trim().replace(',', '.');

  // m:ss(.d)
  const mmss = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (mmss) {
    const min = parseInt(mmss[1], 10);
    const sec = parseFloat(mmss[2]);
    if (sec >= 60) return null;
    return min * 60 + sec;
  }

  // Nt (temps au tempo courant)
  const temps = /^(\d+(?:\.\d+)?)t$/i.exec(s);
  if (temps) {
    return parseFloat(temps[1]) * (60 / tempo);
  }

  // Ns ou N (secondes)
  const secs = /^(\d+(?:\.\d+)?)s?$/i.exec(s);
  if (secs) {
    return parseFloat(secs[1]);
  }

  return null;
}

function estMotCleParamV1(tok) {
  if (!tok || tok.type !== 'mot') return false;
  const cle = tok.valeur.toLowerCase();
  return cle in PARAMS_CONNUS || cle === 'sur' || cle === 'motif';
}

function ressembleAValeur(tok) {
  if (!tok) return false;
  if (tok.type === 'texte') return true;
  const v = tok.valeur;
  return parserRampeOuNombre(v) !== null || parserTemps(v, 72) !== null;
}

export function parser(source, options = {}) {
  const lignes = String(source || '').split(/\n/);
  const meta = {
    titre: 'Sans titre',
    sousTitre: '',
    auteur: 'CLINAMEN',
    graine: 1,
    tempo: 72,
    duree: null,
    espace: 'cathedrale',
    clinamen: 0.15,
    mode: { tonique: 2, toniqueNom: 'ré', nom: 'dorien' },
  };
  const evenements = [];
  const erreurs = [];
  const avertissements = [];

  // Langue 2 (mémoires, choix, conditions) : rien de ce qui suit ne s'active sans « langue 2 » en première instruction.
  let premiereInstruction = true;
  const memoires = new Map();
  const choix = new Map();
  const possibles = new Map();
  const memoiresCaptees = new Set();
  const etatNoyau = {
    possibles,
    memoires,
    lireRappel: (jetons, curseur) => lireRappel(jetons, curseur, memoires, meta.temperament),
    captees: memoiresCaptees,
    nomPris: (nom) => memoires.has(nom) || choix.has(nom) || possibles.has(nom) || memoiresCaptees.has(nom),
  };
  const estMotCleParam = (tok) =>
    estMotCleParamV1(tok) || (meta.langue === 2 && tok?.type === 'mot' && tok.valeur.toLowerCase() in PARAMS_V2);
  // Hauteurs écoutées que la ligne en cours de lecture peut employer comme notes (ecoute.js) ; nul hors de ses arguments.
  let notesLiees = null;
  // Lecteur de notes de la partition : notes nommées, et degrés « 17° » dès qu'un tempérament est déclaré.
  const lireNote = (brut) => {
    if (notesLiees && typeof brut === 'string' && notesLiees.has(brut.normalize('NFC'))) return { soit: brut.normalize('NFC') };
    const note = parserNote(brut);
    if (note || meta.langue !== 2 || !meta.temperament || !estDegre(brut)) return note;
    const k = valeurDegre(brut);
    return Number.isSafeInteger(k) ? noteDuDegre(k, meta.temperament, midiVersHzExact) : null;
  };
  etatNoyau.temperament = () => meta.temperament;
  // Réseaux déclarés (« réseau nom = transpose ») : leurs noms sont pris comme les autres.
  etatNoyau.reseaux = new Map();
  // Neurones déclarés (« neurones grappe = 0° 9° 17° ») : decharges.js.
  etatNoyau.neurones = new Map();
  const nomDejaPris = etatNoyau.nomPris;
  etatNoyau.nomPris = (nom) => nomDejaPris(nom) || etatNoyau.reseaux.has(nom) || etatNoyau.neurones.has(nom) || etatNoyau.variables.has(nom);
  // Valeurs écoutées (« soit nom = écoute … ») : liées à la ligne de leur écoute, annoncées dès la lecture du texte.
  etatNoyau.variables = new Map();
  etatNoyau.annoncees = new Map(lignes.flatMap((ligne, i) => {
    const m = /^\s*soit\s+(\S+)/i.exec(ligne);
    return m ? [[m[1].normalize('NFC'), i + 1]] : [];
  }));
  const motFixe = (mot) => mot in ORGANES || mot in ESPACES || mot in JEUX_ORGUE || mot in REGISTRES || mot in FILTRES ||
    mot in CORPS_CHIMERE || mot in AMES_CHIMERE || VOYELLES.includes(mot);
  // Variables de compilation (langue 2) : des nombres donnés par compiler(source, { variables }). Leurs noms sont pris.
  const variables = lireVariables(options.variables, [ORGANES, ESPACES, PARAMS_CONNUS, PARAMS_V2, JEUX_ORGUE, REGISTRES, FILTRES, CORPS_CHIMERE, AMES_CHIMERE], parserNote);
  for (const message of variables.refus) erreurs.push({ ligne: null, message });
  const nomPrisHorsVariables = etatNoyau.nomPris;
  etatNoyau.nomPris = (nom) => nomPrisHorsVariables(nom) || variables.table.has(nom);

  let sectionCourante = '';
  let sectionEnAttente = null;
  let tempoCourant = meta.tempo;
  let dernierT = 0;
  let derniereDur = null;
  // L'en-tête dure tant qu'aucun événement n'est écrit. Une écoute déclarée (« mémoire … = écoute », « soit … = écoute »)
  // est un pseudo-événement du compilateur, permis en en-tête : elle ne le ferme pas.
  const enTeteOuvert = () => evenements.every((e) => e.organe === 'capture' || e.organe === 'ecoute');

  for (let idx = 0; idx < lignes.length; idx++) {
    const numLigne = idx + 1;
    const tokens = tokeniserLigne(lignes[idx], numLigne, erreurs);
    if (!tokens || tokens.length === 0) continue;
    notesLiees = null;

    const enTete = premiereInstruction;
    premiereInstruction = false;
    const premier = tokens[0];
    if (premier.type !== 'mot') {
      erreurs.push({
        ligne: numLigne,
        message: `ligne ${numLigne} : instruction attendue en début de ligne`,
      });
      continue;
    }

    const mot0 = premier.valeur.toLowerCase();

    if (mot0 === 'langue') {
      if (!enTete || tokens.length !== 2 || tokens[1].type !== 'mot' || tokens[1].valeur !== '2') {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : « langue 2 » doit être la première instruction` });
      } else {
        meta.langue = 2;
      }
      continue;
    }

    // Variables de compilation : là où un nombre est attendu, le nom d'une variable vaut sa valeur.
    if (meta.langue === 2 && variables.table.size > 0) {
      const refus = substituerVariables(tokens, variables.table);
      if (refus) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${refus}` });
        continue;
      }
    }

    if (meta.langue === 2 && ['mémoire', 'memoire', 'choix', 'possibles'].includes(mot0)) {
      try {
        // Le nom est comparé aux mots réservés dans sa forme composée (« é » tapé e + accent reste « é »).
        const nomEcrit = tokens[1]?.type === 'mot' ? { type: 'mot', valeur: tokens[1].valeur.normalize('NFC') } : tokens[1];
        const estMemoire = mot0 === 'mémoire' || mot0 === 'memoire';
        if (!estMemoire && (lireNote(nomEcrit?.valeur) || estMotCleParam(nomEcrit))) {
          throw new SyntaxError(`le nom ${mot0 === 'choix' ? "d'un choix" : 'des possibles'} doit être distinct des notes et des paramètres`);
        }
        // Une mémoire peut porter le nom d'un paramètre (« écart »), pas celui d'une note : « si » est aussi le mot des conditions.
        if (estMemoire && lireNote(nomEcrit?.valeur)) throw new SyntaxError('le nom d’une mémoire doit être distinct des notes');
        if (tokens[1]?.type === 'mot' && etatNoyau.nomPris(tokens[1].valeur.normalize('NFC'))) {
          throw new SyntaxError(`nom déjà déclaré « ${tokens[1].valeur.normalize('NFC')} »`);
        }
        const captee = (mot0 === 'mémoire' || mot0 === 'memoire') && tokens[2]?.valeur === '=' &&
          ['écoute', 'ecoute'].includes(tokens[3]?.valeur?.toLowerCase());
        if (mot0 === 'possibles') lirePossibles(tokens, etatNoyau, lireNote, parserNombre);
        else if (captee) {
          // Mémoire captée : ce qui a réellement sonné dans la fenêtre. Pseudo-événement, consommé par le compilateur.
          const capture = lireCapture(tokens, ORGANES, parserTemps, tempoCourant);
          memoiresCaptees.add(capture.nom);
          evenements.push({
            t: capture.t2, dur: 0, organe: 'capture', notes: [], motif: null, texte: null, params: {},
            capture, ligne: numLigne, section: sectionCourante, tempo: tempoCourant,
          });
        } else lireDeclaration(tokens, memoires, choix, parserNombre, lireNote);
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${e.message}` });
      }
      continue;
    }

    if (meta.langue === 2 && (mot0 === 'étalon' || mot0 === 'etalon')) {
      const v = tokens[1] && parserNombre(tokens[1].valeur);
      if (v === null || !(v > 0) || v > 2) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : étalon attendu entre 0 (exclu) et 2 (exemple : étalon 0.15)` });
      } else {
        meta.etalon = v;
      }
      continue;
    }

    if (meta.langue === 2 && (mot0 === 'tempérament' || mot0 === 'temperament')) {
      try {
        // Un réseau apprend sur les degrés du tempérament en vigueur à sa déclaration : il ne se redéclare plus après.
        if (evenements.length > 0 || memoires.size > 0 || possibles.size > 0 || etatNoyau.reseaux.size > 0) {
          throw new SyntaxError('le tempérament se déclare avant les mémoires, les possibles, les réseaux et les événements');
        }
        meta.temperament = lireTemperament(tokens, parserNote, (brut) => parserAtomeSymb(brut));
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${e.message}` });
      }
      continue;
    }

    if (meta.langue === 2 && mot0 === 'gamme') {
      const suite = tokens.slice(1).map((t) => t.valeur.toLowerCase()).join(' ');
      if (suite !== 'selon spectre' || !meta.temperament) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : attendu « gamme selon spectre », après un tempérament` });
      } else {
        meta.gammeSelonSpectre = true;
      }
      continue;
    }

    if (meta.langue === 2 && mot0 === 'mondes') {
      const v = tokens[1] && parserNombre(tokens[1].valeur);
      if ((v !== 1 && v !== 2) || tokens.length !== 2) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : « mondes 2 » fait entendre deux mondes, un par oreille (1 ou 2 attendu)` });
      } else if (v === 2 && etatNoyau.reseaux.size > 0) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : « mondes 2 » ne s’emploie pas avec un réseau : il n’y a qu’un apprentissage` });
      } else {
        meta.mondes = v;
      }
      continue;
    }

    if (meta.langue === 2 && (mot0 === 'réseau' || mot0 === 'reseau')) {
      try {
        lireReseau(tokens, etatNoyau, meta, lireNote, estMotCleParam, parserNombre);
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${e.message}` });
      }
      continue;
    }

    if (meta.langue === 2 && mot0 === 'neurones') {
      try {
        lireNeurones(tokens, etatNoyau, { lireNote, estParametre: estMotCleParam, parserNombre, parserDuree: (brut) => parserTemps(brut, tempoCourant) });
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${e.message}` });
      }
      continue;
    }

    if (meta.langue === 2 && mot0 === 'soit') {
      try {
        const ecoute = lireEcoute(tokens, etatNoyau, ORGANES, motFixe, lireNote, estMotCleParam, parserTemps, tempoCourant);
        etatNoyau.variables.set(ecoute.nom, { mesure: ecoute.mesure, t2: ecoute.t2 });
        // Pseudo-événement, consommé par le compilateur : il mesure ce qui est compilé au-dessus de lui.
        evenements.push({
          t: ecoute.t2, dur: 0, organe: 'ecoute', notes: [], motif: null, texte: null, params: {},
          ecoute, ligne: numLigne, section: sectionCourante, tempo: tempoCourant,
        });
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${e.message}` });
      }
      continue;
    }

    // --- Directives d'en-tête / globales ---
    if (mot0 === 'titre' || mot0 === 'sous-titre' || mot0 === 'auteur') {
      const val = tokens[1];
      if (!val || val.type !== 'texte') {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : texte entre « » attendu après ${mot0}`,
        });
        continue;
      }
      if (mot0 === 'titre') meta.titre = val.valeur;
      else if (mot0 === 'sous-titre') meta.sousTitre = val.valeur;
      else meta.auteur = val.valeur;
      continue;
    }

    if (mot0 === 'graine') {
      const n = tokens[1] && parserNombre(tokens[1].valeur);
      if (n === null || !Number.isInteger(n)) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : entier attendu après graine`,
        });
        continue;
      }
      meta.graine = n;
      continue;
    }

    if (mot0 === 'tempo') {
      const n = tokens[1] && parserNombre(tokens[1].valeur);
      // Langue 2 : « tempo » sans valeur est une erreur (la première langue le laissait passer, et le garde).
      if (n === null || n <= 0 || n > 400 || (meta.langue === 2 && !(n > 0))) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : tempo invalide « ${tokens[1]?.valeur ?? ''} »`,
        });
        continue;
      }
      tempoCourant = n;
      if (enTeteOuvert()) meta.tempo = n;
      continue;
    }

    if (mot0 === 'durée' || mot0 === 'duree') {
      const t = tokens[1] && parserTemps(tokens[1].valeur, tempoCourant);
      if (t === null || t <= 0) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : durée invalide « ${tokens[1]?.valeur ?? ''} »`,
        });
        continue;
      }
      meta.duree = t;
      continue;
    }

    if (mot0 === 'espace') {
      const val = tokens[1]?.valeur?.toLowerCase();
      if (!val || !(val in ESPACES)) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : espace inconnu « ${tokens[1]?.valeur ?? ''} » (attendu : cathédrale, chambre, abîme, stade, sec, anti-cathédrale, alchimie ou möbius)`,
        });
        continue;
      }
      if (enTeteOuvert()) meta.espace = ESPACES[val];
      else {
        evenements.push({
          t: dernierT,
          dur: 0,
          organe: 'espace',
          notes: [],
          motif: null,
          texte: null,
          params: { espace: ESPACES[val] },
          ligne: numLigne,
          section: sectionCourante,
          tempo: tempoCourant,
        });
      }
      continue;
    }

    if (mot0 === 'clinamen' || mot0 === 'température' || mot0 === 'temperature') {
      const v = tokens[1] && parserNombre(tokens[1].valeur);
      if (v === null || v < 0 || v > 2) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : valeur de clinamen attendue entre 0 et 2`,
        });
        continue;
      }
      meta.clinamen = v;
      continue;
    }

    if (mot0 === 'mode') {
      const ton = tokens[1] && parserTonique(tokens[1].valeur);
      const nomMode = tokens[2] && normaliserMode(tokens[2].valeur);
      if (ton === null || !nomMode) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : mode invalide (exemple : mode ré dorien)`,
        });
        continue;
      }
      const m = { tonique: ton, toniqueNom: tokens[1].valeur, nom: nomMode };
      if (enTeteOuvert()) meta.mode = m;
      else {
        evenements.push({
          t: dernierT,
          dur: 0,
          organe: 'mode',
          notes: [],
          motif: null,
          texte: null,
          params: { mode: m },
          ligne: numLigne,
          section: sectionCourante,
          tempo: tempoCourant,
        });
      }
      continue;
    }

    if (mot0 === 'section') {
      const val = tokens[1];
      if (!val || val.type !== 'texte') {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : nom de section entre « » attendu`,
        });
        continue;
      }
      sectionCourante = val.valeur;
      // Rattachée à l'instant du prochain événement horodaté
      sectionEnAttente = { texte: val.valeur, ligne: numLigne, tempo: tempoCourant };
      continue;
    }

    // --- Événements horodatés ---
    let t = null;
    let durExplicite = null;
    let cursor = 0;

    if (mot0 === 'à' || mot0 === 'a') {
      const parsed = tokens[1] && parserTemps(tokens[1].valeur, tempoCourant);
      if (parsed === null) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : temps invalide « ${tokens[1]?.valeur ?? ''} »`,
        });
        continue;
      }
      t = parsed;
      derniereDur = null;
      cursor = 2;
    } else if (mot0 === 'de') {
      const t1 = tokens[1] && parserTemps(tokens[1].valeur, tempoCourant);
      const motA = tokens[2]?.valeur?.toLowerCase();
      const t2 = tokens[3] && parserTemps(tokens[3].valeur, tempoCourant);
      if (t1 === null || (motA !== 'à' && motA !== 'a') || t2 === null) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : intervalle invalide (attendu : de <T1> à <T2>)`,
        });
        continue;
      }
      if (t2 < t1) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : temps de fin (${tokens[3].valeur}) antérieur au début (${tokens[1].valeur})`,
        });
        continue;
      }
      t = t1;
      durExplicite = t2 - t1;
      derniereDur = durExplicite;
      cursor = 4;
    } else if (mot0.startsWith('+')) {
      const reste = mot0.slice(1);
      let dStr = reste;
      cursor = 1;
      if (!dStr) {
        dStr = tokens[1]?.valeur ?? '';
        cursor = 2;
      }
      const d = parserTemps(dStr, tempoCourant);
      if (d === null) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : décalage temporel invalide « +${dStr} »`,
        });
        continue;
      }
      t = dernierT + d;
      derniereDur = null;
    } else if (mot0 === '&') {
      t = dernierT;
      durExplicite = derniereDur;
      cursor = 1;
    } else {
      erreurs.push({
        ligne: numLigne,
        message: `ligne ${numLigne} : directive ou repère temporel inconnu « ${premier.valeur} »`,
      });
      continue;
    }

    dernierT = t;

    if (sectionEnAttente) {
      evenements.push({
        t,
        dur: 0,
        organe: 'section',
        notes: [],
        motif: null,
        texte: sectionEnAttente.texte,
        params: {},
        ligne: sectionEnAttente.ligne,
        section: sectionEnAttente.texte,
        tempo: sectionEnAttente.tempo,
      });
      sectionEnAttente = null;
    }

    const tokOrg = tokens[cursor];
    if (!tokOrg || tokOrg.type !== 'mot') {
      erreurs.push({
        ligne: numLigne,
        message: `ligne ${numLigne} : nom d'organe attendu`,
      });
      continue;
    }

    const organe = ORGANES[tokOrg.valeur.toLowerCase()];
    if (!organe) {
      erreurs.push({
        ligne: numLigne,
        message: `ligne ${numLigne} : organe inconnu « ${tokOrg.valeur} »`,
      });
      continue;
    }
    cursor++;

    const evt = {
      t,
      dur: durExplicite,
      organe,
      notes: [],
      motif: null,
      texte: null,
      params: {},
      ligne: numLigne,
      section: sectionCourante,
      tempo: tempoCourant,
    };

    if (meta.langue === 2) {
      try {
        // Une ligne « mode » commence par sa tonique, qui peut être « si » : la condition se cherche après le nom du mode.
        const condition = lireCondition(tokens, organe === 'mode' ? cursor + 2 : cursor, choix, estMotCleParam, lireNote);
        if (condition) {
          if (organe === 'tempo' || organe === 'section') {
            throw new SyntaxError('le tempo et le nom de section sont communs aux options');
          }
          evt.condition = condition;
        }
        if (tokens[cursor]?.type === 'mot' && tokens[cursor].valeur.toLowerCase() === 'tire') {
          if (!ORGANES_NOTES.has(organe)) throw new SyntaxError('un tirage se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)');
          const tirage = lireTire(tokens, cursor, etatNoyau);
          evt.tire = tirage.tire;
          cursor = tirage.fin;
        }
        if (tokens[cursor]?.type === 'mot' && tokens[cursor].valeur.toLowerCase() === 'interroge') {
          const interrogation = lireInterroge(tokens, cursor, etatNoyau, ORGANES_NOTES.has(organe), Boolean(evt.tire), lireNote, parserRampeOuNombre);
          evt.interroge = interrogation.interroge;
          cursor = interrogation.fin;
        }
        if (tokens[cursor]?.type === 'mot' && ['décharge', 'decharge'].includes(tokens[cursor].valeur.toLowerCase())) {
          const lu = lireDecharge(tokens, cursor, etatNoyau, {
            organeAHauteurs: ORGANES_NOTES.has(organe), dejaSource: Boolean(evt.tire || evt.interroge),
            debut: t, fenetre: durExplicite, condition: evt.condition, ligne: numLigne,
            lireNote, parserRampe: parserRampeOuNombre, parserDuree: (brut) => parserTemps(brut, tempoCourant),
          });
          evt.decharge = lu.decharge;
          cursor = lu.fin;
        }
        if (tokens[cursor]?.type === 'mot' && tokens[cursor].valeur.toLowerCase() === 'rappelle') {
          if (evt.tire) throw new SyntaxError('un tirage est sa seule source de notes (placer « tire nom » juste après l’organe)');
          if (!ORGANES_NOTES.has(organe)) throw new SyntaxError('un rappel se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)');
          const cible = tokens[cursor + 1];
          if (cible?.type === 'mot' && cible.valeur === '~') {
            // Rappel par ressemblance : un indice, et la mémoire répond.
            const assoc = lireRappelAssocie(tokens, cursor, lireNote, estMotCleParam);
            evt.rappelAssocie = { indice: assoc.indice };
            cursor = assoc.fin;
          } else if (cible?.type === 'mot' && memoiresCaptees.has(cible.valeur.normalize('NFC'))) {
            const differe = lireRappelDiffere(tokens, cursor);
            evt.rappelDiffere = differe.rappelDiffere;
            cursor = differe.fin;
          } else {
            const rappel = lireRappel(tokens, cursor, memoires, meta.temperament);
            evt.motif = rappel.motif;
            evt.rappel = tokens[cursor + 1].valeur.normalize('NFC');
            cursor = rappel.fin;
          }
        }
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${e.message}` });
        continue;
      }
    }

    // Cas simples à arguments positionnels
    if (organe === 'mode') {
      const ton = tokens[cursor] && parserTonique(tokens[cursor].valeur);
      const nomMode = tokens[cursor + 1] && normaliserMode(tokens[cursor + 1].valeur);
      if (ton === null || !nomMode) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : mode invalide (exemple : à 1:20 mode la lydien)`,
        });
        continue;
      }
      evt.params.mode = { tonique: ton, toniqueNom: tokens[cursor].valeur, nom: nomMode };
      evenements.push(evt);
      continue;
    }

    if (organe === 'tempo') {
      const bpm = tokens[cursor] && parserNombre(tokens[cursor].valeur);
      if (bpm === null || bpm <= 0 || (meta.langue === 2 && !(bpm > 0))) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : tempo invalide`,
        });
        continue;
      }
      tempoCourant = bpm;
      evt.params.tempo = bpm;
      evenements.push(evt);
      continue;
    }

    if (organe === 'espace') {
      const nomEsp = tokens[cursor]?.valeur?.toLowerCase();
      if (!nomEsp || !(nomEsp in ESPACES)) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : espace inconnu « ${tokens[cursor]?.valeur ?? ''} »`,
        });
        continue;
      }
      evt.params.espace = ESPACES[nomEsp];
      evenements.push(evt);
      continue;
    }

    if (organe === 'fondu' || organe === 'clinamen') {
      const val = tokens[cursor] && parserRampeOuNombre(tokens[cursor].valeur);
      if (val === null) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : valeur ou rampe attendue après ${organe} (exemple : 0→1)`,
        });
        continue;
      }
      evt.params.valeur = val;
      cursor++;
    }

    // Valeurs écoutées employées sur cette ligne : durées posées sur l'événement, hauteurs lues comme des notes.
    if (meta.langue === 2 && etatNoyau.annoncees.size > 0) {
      try {
        notesLiees = lireLiaisons(tokens, cursor, evt, etatNoyau);
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${e.message}` });
        continue;
      }
    }

    // Parcours des arguments restants
    let ligneEnErreur = false;
    while (cursor < tokens.length) {
      const tok = tokens[cursor];

      // Texte entre guillemets
      if (tok.type === 'texte') {
        evt.texte = tok.valeur;
        if (organe === 'section') {
          sectionCourante = tok.valeur;
          evt.section = sectionCourante;
        }
        cursor++;
        continue;
      }

      const mot = tok.valeur.toLowerCase();

      if (evt.tire && (mot === 'motif' || mot === 'sur' || mot === 'tire' || lireNote(tok.valeur))) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : un tirage est sa seule source de notes (placer « tire nom » juste après l’organe)` });
        ligneEnErreur = true;
        break;
      }
      if ((evt.rappel || evt.rappelAssocie || evt.rappelDiffere) && (mot === 'motif' || mot === 'sur' || lireNote(tok.valeur))) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : choisir une seule source de notes pour le rappel` });
        ligneEnErreur = true;
        break;
      }
      if (meta.langue === 2 && ['rappelle', 'rétrograde', 'retrograde', 'transpose'].includes(mot)) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : placer « rappelle nom » puis ses transformations juste après l’organe` });
        ligneEnErreur = true;
        break;
      }

      // Mot-clé « sur » (notes du chœur)
      if (mot === 'sur') {
        cursor++;
        let auMoinsUne = false;
        while (cursor < tokens.length && tokens[cursor].type === 'mot' && !estMotCleParam(tokens[cursor])) {
          const note = lireNote(tokens[cursor].valeur);
          if (!note) {
            // Vérifier si c'est un paramètre inconnu suivi d'une valeur
            if (tokens[cursor + 1] && ressembleAValeur(tokens[cursor + 1]) && auMoinsUne) {
              break;
            }
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : note inconnue « ${tokens[cursor].valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.notes.push(note);
          auMoinsUne = true;
          cursor++;
        }
        if (ligneEnErreur) break;
        if (!auMoinsUne) {
          erreurs.push({
            ligne: numLigne,
            message: `ligne ${numLigne} : au moins une note attendue après « sur »`,
          });
          ligneEnErreur = true;
          break;
        }
        continue;
      }

      // Mot-clé « motif »
      if (mot === 'motif') {
        cursor++;
        if (organe === 'batterie') {
          const pat = tokens[cursor];
          if (!pat || pat.type !== 'texte') {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : chaîne entre guillemets attendue après motif (exemple : motif "k.h.s.h.")`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.motif = pat.valeur;
          cursor++;
        } else {
          const seq = [];
          while (cursor < tokens.length && tokens[cursor].type === 'mot' && !estMotCleParam(tokens[cursor])) {
            const brut = tokens[cursor].valeur;
            if (brut === '_' || brut === '.') {
              seq.push(null);
              cursor++;
            } else {
              const note = lireNote(brut);
              if (!note) {
                if (tokens[cursor + 1] && ressembleAValeur(tokens[cursor + 1]) && seq.length > 0) {
                  break;
                }
                erreurs.push({
                  ligne: numLigne,
                  message: `ligne ${numLigne} : note inconnue « ${brut} »`,
                });
                ligneEnErreur = true;
                break;
              }
              seq.push(note);
              cursor++;
            }
          }
          if (ligneEnErreur) break;
          if (seq.length === 0) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : motif vide`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.motif = seq;
        }
        continue;
      }

      // Paramètre connu
      if (mot in PARAMS_CONNUS || (meta.langue === 2 && mot in PARAMS_V2)) {
        const cle = PARAMS_CONNUS[mot] ?? PARAMS_V2[mot];
        cursor++;

        if (cle === 'renverse') {
          evt.params.renverse = true;
          continue;
        }
        if (cle === 'horloge') {
          evt.params.horloge = true;
          continue;
        }

        if (cle === 'sillon') {
          const dTok = tokens[cursor];
          const nTok = tokens[cursor + 1];
          const d = dTok && parserTemps(dTok.valeur, tempoCourant);
          let n = null;
          if (nTok && nTok.type === 'mot') {
            const m = /^[×x]?(\d+)$/i.exec(nTok.valeur);
            if (m) n = parseInt(m[1], 10);
          }
          if (d === null || d <= 0 || n === null || n < 1) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : sillon invalide (exemple : sillon 0.4s ×8)`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.sillon = { duree: d, repetitions: n };
          cursor += 2;
          continue;
        }

        if (cle === 'filtre') {
          const typeBrut = tokens[cursor]?.valeur?.toLowerCase();
          const freqTok = tokens[cursor + 1];
          const freq = freqTok && parserRampeOuNombre(freqTok.valeur);
          if (!typeBrut || !(typeBrut in FILTRES) || freq === null) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : filtre invalide (exemple : filtre grave 800)`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.filtre = { type: FILTRES[typeBrut], freq };
          cursor += 2;
          continue;
        }

        const valTok = tokens[cursor];
        if (!valTok) {
          erreurs.push({
            ligne: numLigne,
            message: `ligne ${numLigne} : valeur manquante pour « ${tok.valeur} »`,
          });
          ligneEnErreur = true;
          break;
        }
        cursor++;

        if (cle === 'chiffre') {
          // Double écoute : le spectre porte, dans le désaccord de ses partiels, une mémoire que seule une machine lit.
          // La mémoire peut être écrite ou captée ; une mémoire captée est chiffrée telle qu'elle existe quand la ligne du spectre commence (8.11).
          const nomMemoire = valTok.valeur.normalize('NFC');
          if (organe !== 'spectre' || !(memoires.has(nomMemoire) || memoiresCaptees.has(nomMemoire))) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : « chiffre » s’écrit sur un spectre et attend une mémoire déclarée (exemple : spectre … chiffre secret)`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.chiffre = nomMemoire;
          continue;
        }

        if (cle === 'delta') {
          const d = parserRampeSymb(valTok.valeur, /(?:cents|c)$/i);
          if (typeof d !== 'number' || !(d >= 0.05 && d <= 20)) {
            erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : delta attendu entre 0.05 et 20 cents (exemple : delta 0.5c)` });
            ligneEnErreur = true;
            break;
          }
          evt.params.delta = d;
          continue;
        }

        if (PARAMS_TEMPS.has(cle) || (meta.langue === 2 && (cle === 'oubli' || cle === 'trame'))) {
          const d = parserTemps(valTok.valeur, tempoCourant);
          if (d === null || d <= 0) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : durée invalide « ${valTok.valeur} » pour « ${tok.valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          if (cle === 'duree') evt.dur = d;
          else evt.params[cle] = d;
          continue;
        }

        if (cle === 'hauteur') {
          const note = lireNote(valTok.valeur);
          if (!note) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : note inconnue « ${valTok.valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.hauteur = note;
          continue;
        }

        if (cle === 'jeu') {
          const j = JEUX_ORGUE[valTok.valeur.toLowerCase()];
          if (!j) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : jeu d'orgue inconnu « ${valTok.valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.jeu = j;
          continue;
        }

        if (cle === 'registre') {
          const r = REGISTRES[valTok.valeur.toLowerCase()];
          if (!r) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : registre inconnu « ${valTok.valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.registre = r;
          continue;
        }

        if (cle === 'voyelle') {
          const brut = valTok.valeur.toLowerCase();
          const mV = /^(.+?)(?:→|->)(.+)$/.exec(brut);
          if (mV) {
            const vDe = mV[1].trim();
            const vA = mV[2].trim();
            if (!VOYELLES.includes(vDe) || !VOYELLES.includes(vA)) {
              erreurs.push({
                ligne: numLigne,
                message: `ligne ${numLigne} : transition de voyelles inconnue « ${valTok.valeur} »`,
              });
              ligneEnErreur = true;
              break;
            }
            evt.params.voyelle = { de: vDe, a: vA };
            continue;
          }
          if (!VOYELLES.includes(brut)) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : voyelle inconnue « ${valTok.valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.voyelle = brut;
          continue;
        }

        if (cle === 'corps') {
          const c = CORPS_CHIMERE[valTok.valeur.toLowerCase()];
          if (!c) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : corps de chimère inconnu « ${valTok.valeur} » (attendu : porte, soupir, pluie ou foule)`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.corps = c;
          continue;
        }

        if (cle === 'ame') {
          const a = AMES_CHIMERE[valTok.valeur.toLowerCase()];
          if (!a) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : âme de chimère inconnue « ${valTok.valeur} » (attendu : spectre, verre, cloche ou corde)`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.ame = a;
          continue;
        }

        if (cle === 'preecho') {
          const d = parserTemps(valTok.valeur, tempoCourant);
          if (d === null || d < 0) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : durée de pré-écho invalide « ${valTok.valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.preecho = d;
          continue;
        }

        if (cle === 'fondamentale') {
          const hzVal = parserRampeSymb(valTok.valeur, /hz$/i);
          if (hzVal === null) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : fréquence fondamentale invalide « ${valTok.valeur} »`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.fondamentale = hzVal;
          continue;
        }

        if (cle === 'etirement') {
          const etVal = parserRampeSymb(valTok.valeur);
          if (etVal === null) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : étirement spectral invalide « ${valTok.valeur} » (exemple : 1→or ou 1.618)`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.etirement = etVal;
          continue;
        }

        if (cle === 'ecart') {
          const ecVal = parserRampeSymb(valTok.valeur, /(?:cents|c)$/i);
          if (ecVal === null) {
            erreurs.push({
              ligne: numLigne,
              message: `ligne ${numLigne} : écart de glotte invalide « ${valTok.valeur} » (exemple : 702c ou 20→702)`,
            });
            ligneEnErreur = true;
            break;
          }
          evt.params.ecart = ecVal;
          continue;
        }

        const val = parserRampeOuNombre(valTok.valeur);
        if (val === null) {
          erreurs.push({
            ligne: numLigne,
            message: `ligne ${numLigne} : valeur numérique invalide « ${valTok.valeur} » pour « ${tok.valeur} »`,
          });
          ligneEnErreur = true;
          break;
        }
        if (meta.langue === 2 && cle in BORNES_V2) {
          const [min, max, minExclu] = BORNES_V2[cle];
          const enRampe = typeof val === 'object';
          const dans = (v) => (minExclu ? v > min : v >= min) && v <= max;
          let refus = null;
          if (cle === 'echantillon' && enRampe) refus = `« ${tok.valeur} » attend une valeur fixe (pas de rampe), entre ${min} et ${max}`;
          else if (!(enRampe ? dans(val.de) && dans(val.a) : dans(val))) {
            refus = `valeur de « ${tok.valeur} » attendue ${max === Infinity ? `à partir de ${min}` : `entre ${min}${minExclu ? ' (exclu)' : ''} et ${max}`}`;
          }
          if (refus) {
            erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${refus}` });
            ligneEnErreur = true;
            break;
          }
        }
        evt.params[cle] = val;
        continue;
      }

      // Notes directes pour les organes mélodiques/harmoniques
      const note = lireNote(tok.valeur);
      if (note && ORGANES_NOTES.has(organe)) {
        evt.notes.push(note);
        cursor++;
        continue;
      }

      // Distinguer paramètre inconnu (avertissement) vs note invalide (erreur)
      const suivant = tokens[cursor + 1];
      if (suivant && ressembleAValeur(suivant) && !estMotCleParam(suivant)) {
        avertissements.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : paramètre inconnu « ${tok.valeur} » ignoré`,
        });
        cursor += 2;
        continue;
      }

      if (ORGANES_NOTES.has(organe)) {
        erreurs.push({
          ligne: numLigne,
          message: `ligne ${numLigne} : note inconnue « ${tok.valeur} »`,
        });
        ligneEnErreur = true;
        break;
      }

      avertissements.push({
        ligne: numLigne,
        message: `ligne ${numLigne} : paramètre inconnu « ${tok.valeur} » ignoré`,
      });
      cursor++;
    }

    if (!ligneEnErreur && meta.langue === 2 && evt.params.fondamentale !== undefined) {
      // L'organe joue la fondamentale dès qu'elle est écrite : sur une ligne qui tire, rappelle ou interroge, le journal,
      // la surprise et l'écoute parleraient d'une note qui ne sonne pas. (La première langue garde la forme.)
      const source = evt.tire ? 'tire' : evt.interroge ? 'interroge' : evt.rappel || evt.rappelAssocie || evt.rappelDiffere ? 'rappelle' : null;
      if (source) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : « fondamentale » sur une ligne qui ${source} : la ligne n’a pas d’autre source de notes` });
        ligneEnErreur = true;
      }
    }

    if (!ligneEnErreur && evt.params.horloge) {
      // Horloge : les notes de la ligne font le tour du cercle. Le tour se fait à la compilation, sur les notes
      // que la ligne joue vraiment — écrites, rappelées, tirées, interrogées ou captées (compile.js). Ici on vérifie
      // seulement que le mot a de quoi agir : un tempérament, et une ligne qui porte des hauteurs. Un motif (écrit ou
      // rappelé) doit avoir une note ; une loi, un possible qui puisse sonner.
      const sonore = (motif) => Array.isArray(motif) && motif.some(Boolean);
      const loiSonore = evt.tire && (possibles.get(evt.tire.nom) ?? []).some((o) => o.notes.length > 0 || sonore(o.motif));
      const porteDesHauteurs = evt.notes.length > 0 || sonore(evt.motif) || loiSonore || evt.interroge || evt.decharge || evt.rappelAssocie || evt.rappelDiffere || evt.params.hauteur;
      if (!meta.temperament) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : « horloge » demande un tempérament (exemple : tempérament 53 sur la3)` });
        ligneEnErreur = true;
      } else if (!porteDesHauteurs) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : « horloge » fait tourner des hauteurs, et cette ligne n’en porte aucune` });
        ligneEnErreur = true;
      }
    }
    if (!ligneEnErreur && meta.langue === 2 && meta.temperament) {
      // Un degré écrit sur la ligne doit pouvoir sonner : dans la tessiture MIDI 0–127, comme les notes d'une mémoire
      // (sous « horloge », c'est le degré ramené sur le cercle qui compte). Sans cela, « 2048° » donnait une fréquence infinie.
      const sonne = (n) => {
        const midi = evt.params.horloge ? midiDuDegre(replier(n.degre, meta.temperament.n), meta.temperament) : n.midiExact;
        return midi >= 0 && midi <= 127;
      };
      const injouable = [...evt.notes, ...(Array.isArray(evt.motif) ? evt.motif : []), evt.params.hauteur].find((n) => n && n.degre !== undefined && !sonne(n));
      if (injouable) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : degré « ${injouable.nom} » hors de la tessiture MIDI 0–127` });
        ligneEnErreur = true;
      }
    }
    if (!ligneEnErreur && evt.params.chiffre) {
      // Double écoute : un message n'a de sens que si le décodeur publié peut le relire. Il lui faut un spectre tenu
      // — rien qui déplace, retourne ou découpe ses partiels —, une seule hauteur, et le centre : il lit le canal gauche,
      // où un panoramique mêle le canal droit (celui des micro-battements) ou éteint le gauche.
      const p = evt.params;
      const enRampe = (v) => Boolean(v) && typeof v === 'object' && 'de' in v;
      const brouille = [['spirale', 'spirale'], ['renverse', 'renverse'], ['sillon', 'sillon'], ['vitesse', 'vitesse']].find(([cle]) => p[cle] !== undefined);
      const mobile = [['fondamentale', 'fondamentale'], ['etirement', 'étirement'], ['partiels', 'partiels']].find(([cle]) => enRampe(p[cle]));
      let refus = null;
      if (brouille) refus = `« chiffre » demande un spectre tenu : « ${brouille[1]} » brouille le message`;
      else if (mobile) refus = `« chiffre » demande un spectre tenu : « ${mobile[1]} » doit rester fixe (pas de rampe)`;
      // Le dernier partiel d'un nombre fractionnaire sonne affaibli, mais compterait comme un porteur entier.
      else if (typeof p.partiels === 'number' && !Number.isInteger(p.partiels)) refus = '« chiffre » demande un nombre entier de partiels';
      else if (p.trame !== undefined && p.trame < 0.1) refus = '« chiffre » demande une trame d’au moins 0.1s';
      else if (p.pan !== undefined && p.pan !== 0) refus = '« chiffre » demande un spectre au centre (pan 0) : le décodeur lit le canal gauche';
      else if (evt.notes.length > 1) refus = '« chiffre » demande une seule hauteur (une note, ou « fondamentale »)';
      if (refus) {
        erreurs.push({ ligne: numLigne, message: `ligne ${numLigne} : ${refus}` });
        ligneEnErreur = true;
      }
    }
    if (!ligneEnErreur) {
      evenements.push(evt);
    }
  }

  // Sous « mondes 2 », chaque monde tire ses choix à part : un fondu conditionné pourrait ne jouer que dans l'un des
  // deux. Or le moteur n'a qu'un gain de fondu, après le mélange des deux oreilles : le fondu d'un monde ferait taire
  // l'autre. La forme est donc refusée, quoi que tire la graine — et ici, à la fin de l'analyse, parce que « mondes 2 »
  // peut être écrit plus bas que le fondu.
  if (meta.langue === 2 && meta.mondes === 2) {
    const conditionnes = evenements.filter((e) => e.organe === 'fondu' && e.condition);
    for (const { ligne } of conditionnes) {
      erreurs.push({ ligne, message: `ligne ${ligne} : sous « mondes 2 », un fondu ne se conditionne pas : son gain est commun aux deux mondes` });
    }
    if (conditionnes.length > 0) erreurs.sort((a, b) => a.ligne - b.ligne);
  }

  return {
    ok: erreurs.length === 0,
    ...(meta.langue === 2 && { choix: [...choix], possibles: [...possibles], memoires: [...memoires] }),
    meta,
    evenements,
    avertissements,
    erreurs,
  };
}
