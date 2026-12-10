// Compilateur .clinamen : AST → liste d'événements dépliés avec écarts déterministes (clinamen).
// Aucun Math.random() ici : tout dépend exclusivement de la graine et de l'identité de chaque événement
// (son numéro de ligne dans la première langue, son contenu musical en langue 2).

import { creerPRNG, hashChaine } from '../hasard.js';
import { midiVersHz, hzVersMidi, midiVersNom, bornerEtirement } from '../solfege.js';
import { parser } from './parse.js';
import { tirerChoix } from './memoire.js';
import { contenu, deroulerTirage, fusionnerMondes } from './noyau.js';
import { capturer, creerReveils, resoudreRappel, resumer } from './souvenir.js';
import { exp2, puissance, midiVersHzExact, hzVersMidiExact } from './exact.js';
import { midiDuDegre, tourDHorloge } from './temperament.js';
import { mesurerSurprise } from './surprise.js';
import { avecInterrogations, journalInterrogations, journalReseaux, journalTours, preparerReseaux } from './reseau.js';
import { avecEcoutes, journalEcoutes } from './ecoute.js';
import { deroulerDecharges, journalDecharges } from './decharges.js';
import { phonetiser, VOYELLES, CONSONNES } from './phonetique.js';

const RAPPORTS_COLLISION = [3 / 2, 2, 4 / 3, 45 / 32, 5 / 4];
const PHI = (1 + Math.sqrt(5)) / 2;
const ORGANES_PREECHO = new Set(['cloche', 'verre', 'corde', 'porte', 'soupir', 'spectre', 'chimere']);

function dureeTamponPreEcho(item) {
  const p = item.params || {};
  const org = item.organe;
  let durSrc;
  if (org === 'cloche' || org === 'verre') {
    const rawRes = p.resonance !== undefined && p.resonance !== null ? valDebut(p.resonance, 1) : 1;
    const nRes = Number(rawRes);
    const res = Math.max(0.2, Math.min(3, Number.isFinite(nRes) ? nRes : 1));
    const durAuto = org === 'verre' ? Math.min(9, 5.5 * res) : Math.min(13, 9.5 * res);
    durSrc = Math.min(14, Math.max(0.8, durAuto));
  } else if (org === 'corde') {
    const d = Math.max(0.3, item.dur || 3.2);
    durSrc = Math.min(12, Math.max(1.2, d + 0.6));
  } else if (org === 'porte' || org === 'soupir') {
    durSrc = Math.max(0.2, Math.min(20, item.dur || 2.5));
  } else if (org === 'foule') {
    durSrc = Math.max(0.2, Math.min(45, item.dur || 8));
  } else if (org === 'spectre' || org === 'chimere') {
    durSrc = Math.max(0.1, Math.min(180, item.dur || (org === 'chimere' ? 5.5 : 6)));
  } else {
    durSrc = Math.max(0.1, item.dur || 2);
  }

  if (p.sillon && p.sillon.duree > 0 && p.sillon.repetitions >= 1) {
    const dureeDemandee = Math.max(0.02, Math.min(12, p.sillon.duree));
    const segDur = Math.min(durSrc, dureeDemandee);
    const repetitions = Math.max(1, Math.min(200, Math.round(p.sillon.repetitions)));
    const repBornees = Math.max(1, Math.min(repetitions, Math.floor(60 / segDur)));
    return segDur * repBornees;
  }

  return durSrc;
}

// Double écoute — ce que le décodeur publié (tools/double-ecoute.mjs) relira d'un spectre chiffré. Il lit des trames
// entières, jusqu'à un quart de seconde de la fin ; dans chacune, un bit par partiel au-dessus du premier (les
// « porteurs »), tant que le partiel reste sous 0,4 fois la fréquence d'échantillonnage — comptée ici au plus bas,
// 44,1 kHz, avec 2 % de marge sur le diapason. Tout passe par exact.js : la décision est la même dans tous les moteurs.
function porteursLisibles({ partiels, etirement, fondamentale }) {
  let n = 0;
  while (n < partiels - 1 && fondamentale * puissance(n + 2, etirement) * 1.02 <= 0.4 * 44100) n++;
  return n;
}

// Nombre de bits du message (sur « longueur ») qui seront lus au moins une fois.
function bitsPortes({ dur, trame, partiels }, porteurs, longueur) {
  const trames = Math.floor((dur - 0.25) / trame);
  const lus = new Set();
  for (let j = 0; j < trames && lus.size < longueur; j++) {
    for (let k = 0; k < porteurs; k++) lus.add((j * (partiels - 1) + k) % longueur);
  }
  return lus.size;
}

// Ce qui empêcherait le décodeur de lire le sens du désaccord, ou null. Il mesure chaque raie sur 0,72 trame, sous
// une fenêtre de Hann, dans une bande de ±1,2 % autour de sa place. Trois conditions, calées par balayage (tampon
// synthétisé puis relu, 44,1 et 48 kHz, timbres pleins ou creusés) avec une marge :
//  1. les raies sont séparées — partiels voisins, et la fondamentale de son image — d'au moins six largeurs de raie ;
//  2. le désaccord du premier porteur, en cycles sur la fenêtre, dépasse ce que ses voisines y débordent
//     (un débord qui décroît comme le cube de leur écart) : plus la trame est courte, plus il faut de désaccord ;
//  3. désaccordée, la voisine du plus haut partiel lu reste hors de la bande où le décodeur le cherche.
function obstacleDeLecture({ trame, partiels, etirement, fondamentale, delta }, porteurs) {
  const fenetre = 0.72 * trame;
  const haut = porteurs + 1;
  const rapport = (k) => puissance(k, etirement);
  const voisines = [rapport(haut) - rapport(haut - 1)];
  if (haut < partiels) voisines.push(rapport(haut + 1) - rapport(haut));
  const ecartHaut = Math.min(...voisines);
  const desaccord = exp2(delta / 1200) - 1;
  const separation = Math.min(rapport(2) - 1, ecartHaut, 2) * fondamentale * fenetre;
  if (separation < 6) return 'trame trop courte pour séparer ses partiels';
  if (fondamentale * rapport(2) * desaccord * fenetre * separation * separation * separation < 16) {
    return '« delta » trop fin pour cette trame et cette fondamentale';
  }
  if (ecartHaut / rapport(haut) < 0.012 + desaccord + 3 / (fenetre * fondamentale * rapport(haut))) {
    return '« delta » trop grand, ou partiels trop serrés dans l’aigu';
  }
  return null;
}

const DUREES_DEFAUT = {
  pluie: 8,
  cloche: 6,
  verre: 4,
  choeur: 4,
  corde: 3,
  orgue: 4,
  batterie: 0.5,
  porte: 2.5,
  soupir: 2.5,
  foule: 6,
  spectre: 6,
  chimere: 5.5,
  pensee: 4,
  fondu: 2,
  clinamen: 0,
  lumiere: 0,
  section: 0,
  mode: 0,
  tempo: 0,
  espace: 0,
};

function valDebut(v, def = 0) {
  if (v === undefined || v === null) return def;
  return typeof v === 'object' && 'de' in v ? v.de : v;
}

function evalRampe(v, frac, def = 0) {
  if (v === undefined || v === null) return def;
  if (typeof v === 'object' && 'de' in v) {
    return v.de + (v.a - v.de) * Math.max(0, Math.min(1, frac));
  }
  return v;
}

function construireCourbeClinamen(valeurInitiale, astEvents) {
  const segments = astEvents
    .filter((e) => e.organe === 'clinamen')
    .map((e) => ({
      t0: e.t,
      t1: e.t + (e.dur || 0),
      de: valDebut(e.params.valeur, valeurInitiale),
      a: typeof e.params.valeur === 'object' ? e.params.valeur.a : e.params.valeur,
    }))
    .sort((a, b) => a.t0 - b.t0);

  return function clinamenA(t) {
    let val = valeurInitiale;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      if (t < s.t0) break;
      if (s.t1 > s.t0 && t < s.t1) {
        const frac = (t - s.t0) / (s.t1 - s.t0);
        return Math.max(0, Math.min(2, s.de + (s.a - s.de) * frac));
      }
      val = s.a;
    }
    return Math.max(0, Math.min(2, val));
  };
}

function construireCourbeMode(modeInitial, astEvents) {
  const changements = astEvents
    .filter((e) => e.organe === 'mode' && e.params.mode)
    .map((e) => ({ t: e.t, mode: e.params.mode }))
    .sort((a, b) => a.t - b.t);

  return function modeA(t) {
    let courant = modeInitial;
    for (let i = 0; i < changements.length; i++) {
      if (t < changements[i].t) break;
      courant = changements[i].mode;
    }
    return courant;
  };
}

function construireCourbeEspace(espaceInitial, astEvents) {
  const changements = astEvents
    .filter((e) => e.organe === 'espace' && e.params.espace)
    .map((e) => ({ t: e.t, espace: e.params.espace }))
    .sort((a, b) => a.t - b.t);

  return function espaceA(t) {
    let courant = espaceInitial;
    for (let i = 0; i < changements.length; i++) {
      if (t < changements[i].t) break;
      courant = changements[i].espace;
    }
    return courant;
  };
}

function dureePensee(texte) {
  const mots = String(texte || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(3, Math.min(10, 1.8 + mots * 0.35));
}

function clonerParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params)) {
    out[k] = v && typeof v === 'object' ? { ...v } : v;
  }
  return out;
}

function deplierEvenement(evt) {
  const liste = [];
  const repete = Math.max(1, Math.min(256, Math.round(valDebut(evt.params.repete, 1))));
  const pasDefaut = 60 / (evt.tempo || 72);

  // Cas 1 : batterie avec motif texte
  if (evt.organe === 'batterie' && typeof evt.motif === 'string') {
    const chars = evt.motif.replace(/\s+/g, '');
    const pas = evt.params.toutes || pasDefaut * 0.5;
    let idx = 0;
    for (let r = 0; r < repete; r++) {
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i].toLowerCase();
        if (ch !== '.' && ch !== '_') {
          const p = clonerParams(evt.params);
          delete p.repete;
          delete p.toutes;
          p.coup = ch;
          liste.push({
            ...evt,
            t: evt.t + (r * chars.length + i) * pas,
            dur: evt.dur ?? (ch === 'c' ? 2.5 : ch === 'o' ? 0.6 : 0.4),
            params: p,
            indexDepliage: idx++,
          });
        }
      }
    }
    return liste;
  }

  // Cas 2 : motif mélodique (notes et silences null)
  if (Array.isArray(evt.motif)) {
    const pas = evt.params.toutes || pasDefaut;
    const durNote = evt.dur ?? Math.max(0.25, pas * 0.95);
    let idx = 0;
    for (let r = 0; r < repete; r++) {
      for (let i = 0; i < evt.motif.length; i++) {
        const note = evt.motif[i];
        if (!note) continue;
        const p = clonerParams(evt.params);
        delete p.repete;
        delete p.toutes;
        liste.push({
          ...evt,
          t: evt.t + (r * evt.motif.length + i) * pas,
          dur: durNote,
          notes: [{ ...note }],
          motif: null,
          params: p,
          indexDepliage: idx++,
        });
      }
    }
    return liste;
  }

  // Cas 3 : répétition simple
  if (repete > 1) {
    const dur = evt.dur ?? DUREES_DEFAUT[evt.organe] ?? 2;
    const pas = evt.params.toutes || dur;
    for (let r = 0; r < repete; r++) {
      const p = clonerParams(evt.params);
      delete p.repete;
      delete p.toutes;
      liste.push({
        ...evt,
        t: evt.t + r * pas,
        dur,
        notes: evt.notes.map((n) => ({ ...n })),
        params: p,
        indexDepliage: r,
      });
    }
    return liste;
  }

  // Cas 4 : événement unique
  let dur = evt.dur;
  if (dur === null || dur === undefined) {
    if (evt.organe === 'pensee') dur = dureePensee(evt.texte);
    else if (evt.organe === 'choeur' && evt.params.syllabe) {
      const nSyl = Math.max(1, phonetiser(evt.texte || '').length);
      dur = nSyl * evt.params.syllabe;
    } else {
      dur = DUREES_DEFAUT[evt.organe] ?? 2;
    }
  }
  const p = clonerParams(evt.params);
  delete p.repete;
  liste.push({
    ...evt,
    dur,
    notes: evt.notes.map((n) => ({ ...n })),
    params: p,
    indexDepliage: 0,
  });
  return liste;
}

// Une mémoire écrite que la ligne joue (rappelée par son nom, ou tirée) : ravivée pour « oubli », et réduite à son
// squelette si la ligne dit « résumé ».
function jouerMemoire(brut, ctx, raviver) {
  if (raviver) ctx.ravive.set(brut.rappel, brut.t);
  const proportion = ctx.valDebut(brut.params.resume, 1);
  if (!(proportion < 1)) return brut;
  const { resume, ...params } = brut.params;
  return { ...brut, motif: resumer(brut.motif, proportion), params };
}

// Langue 2 : déroule la partition ligne par ligne, dans l'ordre du temps — l'instant où chaque ligne commence ;
// à instant égal, l'ordre du texte (le tri est stable). Les lignes du noyau (tirages, rappels, écoutes) sont
// développées au moment où le compilateur les demande, donc après la compilation de tout ce qui commence avant
// elles, où que ce soit écrit : une mémoire captée peut se déclarer en en-tête, et une ligne écrite plus bas
// mais plus tôt dans le temps est entendue par celles qui la suivent.
function* derouler(partition, ctx) {
  const enTemps = [...partition].sort((a, b) => a.t - b.t);
  preparerReseaux(enTemps, ctx);
  for (const brut of avecInterrogations(avecEcoutes(enTemps, ctx), ctx)) {
    if (brut.organe === 'capture') {
      capturer(brut.capture, ctx);
    } else if (brut.tire) {
      // Une mémoire tirée est jouée comme une mémoire rappelée : ravivée, résumée si la ligne le demande.
      // Le fantôme d'une mémoire non tirée (halo) est résumé de même, mais ne ravive rien.
      for (const tire of deroulerTirage(brut, ctx)) yield tire.rappel && tire.motif ? jouerMemoire(tire, ctx, !tire._meta?.halo) : tire;
    } else if (brut.decharge) {
      // Une note à chaque décharge des neurones (decharges.js).
      yield* deroulerDecharges(brut, ctx);
    } else if (brut.rappelAssocie || brut.rappelDiffere) {
      // Identité tirée de la ligne écrite, non du souvenir retrouvé : deux mondes peuvent ainsi être comparés.
      const { ligne, ...musique } = brut;
      const signature = hashChaine('rappel', contenu(musique)).toString(36);
      const rang = ctx.occurrencesTirage.get(`r${signature}`) ?? 0;
      ctx.occurrencesTirage.set(`r${signature}`, rang + 1);
      const resolu = resoudreRappel({ ...brut, _signature: `${signature}.${rang}` }, ctx);
      if (resolu) yield { ...resolu, _ancre: `r${signature}.${rang}` };
    } else if (brut.rappel && brut.motif) {
      yield jouerMemoire(brut, ctx, true);
    } else {
      yield brut;
    }
  }
}

export function compiler(sourceOuAst, options = null) {
  // Seules l'absence d'options et « null » valent « sans options » : une valeur fausse (false, 0, '', NaN) est refusée.
  if (options !== null && options !== undefined) return compilerAvecOptions(sourceOuAst, options);
  const ast = typeof sourceOuAst === 'string' ? parser(sourceOuAst) : sourceOuAst;
  if (ast.ok && ast.meta.langue === 2 && ast.meta.mondes === 2) {
    // Deux mondes tirés de la même loi : mêmes écarts, tirages indépendants. Ce qui coïncide reste au centre.
    return fusionnerMondes(compilerUnMonde(ast, ''), compilerUnMonde(ast, 'B'));
  }
  return compilerUnMonde(ast, '');
}

function compilerUnMonde(ast, monde) {
  if (!ast.ok) {
    return {
      ok: false,
      meta: ast.meta,
      evenements: [],
      erreurs: ast.erreurs,
      avertissements: ast.avertissements,
      duree: 0,
      stats: { nbEvenements: 0, nbDevies: 0, nbCollisions: 0 },
    };
  }

  // Langue 2 : les choix pondérés sont tirés une fois pour toute la partition ; les lignes conditionnées
  // par une option non retenue sont muettes. La première langue ne passe par aucun de ces chemins.
  const v2 = ast.meta.langue === 2;
  // Dans le second monde, les choix de la partition sont tirés à part (même loi, autre tirage).
  const choix = v2 ? tirerChoix(ast.choix, monde ? hashChaine(ast.meta.graine, 'monde', monde) : ast.meta.graine) : null;
  if (v2 && ast.choixImposes) Object.assign(choix, ast.choixImposes);
  const partition = v2
    ? ast.evenements.filter(({ condition }) => !condition || choix[condition.nom] === condition.option)
    : ast.evenements;
  const clinamenA = construireCourbeClinamen(ast.meta.clinamen, partition);
  const modeA = construireCourbeMode(ast.meta.mode, partition);
  const espaceA = construireCourbeEspace(ast.meta.espace, partition);

  const resultat = [];
  let compteurId = 1;
  let nbDevies = 0;
  let nbCollisions = 0;

  // Langue 2 : toutes les hauteurs passent par exact.js (mêmes bits dans tous les moteurs).
  const versHz = v2 ? midiVersHzExact : midiVersHz;
  const versMidi = v2 ? hzVersMidiExact : hzVersMidi;
  const deux = v2 ? exp2 : (x) => Math.pow(2, x);

  const tirages = [];
  const rappels = [];
  const captures = [];
  const messages = [];
  // Avertissements nés à la compilation : dans un tableau à part, car le même AST est compilé une fois par monde.
  const avertis = [];
  const avertir = (ligne, texte) => {
    const message = `ligne ${ligne} : ${texte}`;
    if (!avertis.some((a) => a.message === message)) avertis.push({ ligne, message });
  };
  const rangsRappel = new Map();
  const ctxNoyau = v2 && {
    graine: ast.meta.graine,
    monde,
    etalon: ast.meta.etalon ?? 0.15,
    clinamenA,
    possibles: new Map(ast.possibles),
    memoires: new Map((ast.memoires || []).map(([nom, motif]) => [nom, motif])),
    ravive: creerReveils(),
    joues: resultat,
    occurrencesTirage: new Map(),
    lignees: new Map(),
    temperament: ast.meta.temperament,
    rangRappel: (signature) => {
      const n = rangsRappel.get(signature) ?? 0;
      rangsRappel.set(signature, n + 1);
      return n;
    },
    journal: tirages,
    rappels,
    captures,
    decharges: [],
    etatsNeurones: new Map(),
    avertir,
    nommer: midiVersNom,
    versHz: midiVersHzExact,
    valDebut,
    evalRampe,
    dureeDefaut: (organe) => DUREES_DEFAUT[organe] ?? 2,
  };

  if (ctxNoyau && ast.naissances) ctxNoyau.naissances = ast.naissances;

  const occurrences = new Map();
  for (const brut of v2 ? derouler(partition, ctxNoyau) : partition) {
    // Identité d'un événement : son numéro de ligne (première langue) ou son contenu musical et le rang
    // de ses occurrences identiques (langue 2) — insérer un commentaire ne déplace alors plus aucun écart.
    let ancre = brut.ligne;
    if (v2 && brut._ancre) {
      ancre = brut._ancre;
    } else if (v2) {
      const { ligne, ...musique } = brut;
      const signature = hashChaine('événement', contenu(musique)).toString(36);
      const n = occurrences.get(signature) ?? 0;
      occurrences.set(signature, n + 1);
      ancre = `m${signature}.${n}`;
    }
    const deplies = deplierEvenement(brut);

    for (const item of deplies) {
      const id = v2 ? `${ancre}.${item.indexDepliage}` : `e${compteurId++}`;
      const rng = creerPRNG(hashChaine(ast.meta.graine, ancre, item.indexDepliage));
      const pGlobal = clinamenA(item.t);
      const p = item.params.devie !== undefined ? valDebut(item.params.devie, pGlobal) : pGlobal;
      const modeCourant = modeA(item.t);

      // Horloge : les notes que la ligne joue font le tour du cercle, d'où qu'elles viennent — écrites, rappelées,
      // tirées (fantômes du halo compris), captées — avant toute relecture de gamme et avant l'écart. Le mot a alors
      // fait son œuvre : il ne reste pas dans l'événement.
      // Le contrôle de tessiture de l'analyse porte sur ce qui est écrit : ce que la compilation transforme ensuite (le
      // tour, la relecture de la gamme) peut en sortir. Ce son se tait alors, et la compilation le dit — comme une
      // transposition captée qui en sort (souvenir.js).
      const horsTessiture = () => [...(item.notes ?? []), item.params.hauteur].some((n) => n && !((n.midiExact ?? n.midi) >= 0 && (n.midiExact ?? n.midi) <= 127));
      if (v2 && item.params.horloge) {
        const tour = (n) => tourDHorloge(n, ast.meta.temperament, versHz, midiVersNom);
        item.notes = item.notes.map(tour);
        if (item.params.hauteur) item.params.hauteur = tour(item.params.hauteur);
        delete item.params.horloge;
        if (horsTessiture()) {
          avertir(item.ligne, 'le tour d’« horloge » sort de la tessiture MIDI 0–127 : ce son se tait');
          continue;
        }
      }

      // Enrichir pluie avec mode courant et clinamen
      if (v2 && item.params.hauteur) {
        item.params.hauteur = { ...item.params.hauteur, hz: versHz(item.params.hauteur.midiExact) };
      }
      if (item.organe === 'pluie') {
        item.params.mode = modeCourant;
        item.params.clinamen = p;
        item.params.graine = hashChaine(ast.meta.graine, ancre, item.indexDepliage, 'pluie');
      }
      if (
        item.organe === 'porte' ||
        item.organe === 'soupir' ||
        item.organe === 'foule' ||
        item.organe === 'corde' ||
        item.organe === 'spectre' ||
        item.organe === 'chimere'
      ) {
        item.params.graine = hashChaine(ast.meta.graine, ancre, item.indexDepliage, item.organe);
      }

      // Phonétique et glossolalie du chœur
      let syllabes = null;
      if (item.organe === 'choeur') {
        const brutSyl = phonetiser(item.texte || 'a');
        const baseSyl = brutSyl.length > 0 ? brutSyl : [{ texte: 'a', consonnes: [], voyelle: 'a', coda: [] }];
        const glossoParam = item.params.glossolalie;
        syllabes = baseSyl.map((syl, sIdx) => {
          const frac = baseSyl.length > 1 ? sIdx / (baseSyl.length - 1) : 0;
          const g = evalRampe(glossoParam, frac, 0);
          let voyelle = syl.voyelle;
          let consonnes = [...syl.consonnes];
          let mutee = false;
          if (g > 0 && rng.next() < g) {
            voyelle = rng.choix(VOYELLES);
            mutee = true;
          }
          if (g > 0 && rng.next() < g * 0.8) {
            consonnes = rng.next() < 0.2 ? [] : [rng.choix(CONSONNES)];
            mutee = true;
          }
          return { ...syl, consonnes, voyelle, mutee };
        });
      }

      // Gamme selon spectre : un spectre étiré (f_k = f0·k^α) lit ses degrés sur la pseudo-octave 2^α,
      // là où ses partiels coïncident. Les consonances d'un timbre étiré sont les intervalles justes élevés à la puissance α.
      // α est l'étirement que le timbre joue, borné comme lui : celui de la ligne, sinon celui de l'organe — 1 pour le
      // spectre, le nombre d'or pour la chimère dont l'âme est un spectre (les autres âmes ne s'étirent pas).
      // Une note qui porte un degré est sur la grille, à son degré joué (« transpose » l'a mis à jour, ou retiré) :
      // c'est lui qui est relu ; une note sans degré garde sa hauteur.
      if (v2 && ast.meta.gammeSelonSpectre && (item.organe === 'spectre' || item.organe === 'chimere')) {
        const ameSpectrale = item.organe === 'spectre' || (item.params.ame ?? 'spectre') === 'spectre';
        const propre = item.organe === 'chimere' ? PHI : 1;
        const alpha = ameSpectrale ? bornerEtirement(valDebut(item.params.etirement, propre)) : 1;
        item.notes = item.notes.map((n) => (n.degre === undefined ? n : { ...n, midiExact: midiDuDegre(n.degre, ast.meta.temperament, alpha) }));
        if (horsTessiture()) {
          avertir(item.ligne, 'relue selon le spectre, une hauteur sort de la tessiture MIDI 0–127 : ce son se tait');
          continue;
        }
      }

      // Algorithme du clinamen sur les notes
      let ecartPrincipal = { cents: 0, dt: 0, devie: false, collision: false, parent: null };
      const collisionsAInserer = [];

      if (item.notes && item.notes.length > 0) {
        let sommeCents = 0;
        let nbNotesDeviees = 0;
        let premierDt = 0;

        const notesCompilees = item.notes.map((n, indexNote) => {
          let cents = 0;
          let dt = 0;
          let devie = false;
          if (p > 0 && rng.next() < p) {
            cents = (2 * rng.next() - 1) * 60 * p;
            dt = (2 * rng.next() - 1) * 0.08 * p;
            devie = true;
            sommeCents += cents;
            if (nbNotesDeviees === 0) premierDt = dt;
            nbNotesDeviees++;

            // Collision
            if (rng.next() < 0.5 * p * p) {
              const rapport = rng.choix(RAPPORTS_COLLISION);
              const delai = 0.05 + rng.next() * 0.25;
              const hzNote = v2 ? versHz(n.midiExact + cents / 100) : n.hz * Math.pow(2, cents / 1200);
              const hzCol = Math.min(4200, Math.max(110, hzNote * rapport));
              const midiCol = versMidi(hzCol);
              const forceBase = valDebut(item.params.force, 0.6);
              const tCol = Math.max(0, item.t + dt + delai);
              collisionsAInserer.push({
                t: tCol,
                tNominal: tCol,
                dur: 3.5,
                organe: 'verre',
                notes: [
                  {
                    nom: midiVersNom(midiCol),
                    midi: midiCol,
                    hz: hzCol,
                    cents: 0,
                    dt: 0,
                    devie: true,
                  },
                ],
                texte: null,
                syllabes: null,
                params: {
                  force: Math.max(0.08, forceBase * 0.5),
                  resonance: 0.9,
                  pan: (2 * rng.next() - 1) * 0.75,
                  reverbe: item.params.reverbe ?? 0.55,
                },
                ecart: { cents: 0, dt: 0, devie: true, collision: true, parent: id },
                espace: espaceA(tCol),
                ligne: item.ligne,
                section: item.section,
                id: v2 ? `${id}.collision.${indexNote}` : `e${compteurId++}`,
              });
            }
          }

          const midiTotal = n.midiExact + cents / 100;
          return {
            nom: n.nom,
            ...(n.degre !== undefined && { degre: n.degre }),
            midi: midiTotal,
            hz: versHz(midiTotal),
            cents: Math.round(cents * 10) / 10,
            dt,
            devie,
          };
        });

        item.notes = notesCompilees;
        if (nbNotesDeviees > 0) {
          nbDevies++;
          ecartPrincipal = {
            cents: Math.round((sommeCents / nbNotesDeviees) * 10) / 10,
            dt: premierDt,
            devie: true,
            collision: false,
            parent: null,
          };
        }
      } else if (
        p > 0 &&
        (item.organe === 'spectre' || item.organe === 'chimere') &&
        item.params.fondamentale !== undefined &&
        rng.next() < p
      ) {
        const cents = (2 * rng.next() - 1) * 45 * p;
        const mult = deux(cents / 1200);
        const fOrig = item.params.fondamentale;
        item.params.fondamentale =
          typeof fOrig === 'object' && 'de' in fOrig
            ? { de: fOrig.de * mult, a: fOrig.a * mult }
            : fOrig * mult;
        const dt = (2 * rng.next() - 1) * 0.06 * p;
        ecartPrincipal = { cents: Math.round(cents * 10) / 10, dt, devie: true, collision: false, parent: null };
        nbDevies++;

        // Collision spectrale (au nombre d'or φ si l'étirement approche φ)
        if (rng.next() < 0.45 * p * p) {
          const et = valDebut(item.params.etirement, 1);
          const rapport = Math.abs(et - PHI) < 0.25 ? PHI : rng.choix(RAPPORTS_COLLISION);
          const fBase = valDebut(item.params.fondamentale, 220);
          const hzCol = Math.min(3600, Math.max(180, fBase * rapport * 2));
          const midiCol = versMidi(hzCol);
          const tCol = Math.max(0, item.t + dt + 0.08 + rng.next() * 0.28);
          collisionsAInserer.push({
            t: tCol,
            tNominal: tCol,
            dur: 3.2,
            organe: 'verre',
            notes: [{ nom: midiVersNom(midiCol), midi: midiCol, hz: hzCol, cents: 0, dt: 0, devie: true }],
            texte: null,
            syllabes: null,
            params: {
              force: Math.max(0.08, valDebut(item.params.force, 0.55) * 0.48),
              resonance: 1.0,
              pan: (2 * rng.next() - 1) * 0.72,
              reverbe: item.params.reverbe ?? 0.55,
            },
            ecart: { cents: 0, dt: 0, devie: true, collision: true, parent: id },
            espace: espaceA(tCol),
            ligne: item.ligne,
            section: item.section,
            id: v2 ? `${id}.collision.spectre` : `e${compteurId++}`,
            preecho: 0,
          });
        }
      } else if (
        p > 0 &&
        (item.organe === 'batterie' || item.organe === 'porte' || item.organe === 'soupir') &&
        rng.next() < p
      ) {
        const dt = (2 * rng.next() - 1) * 0.06 * p;
        ecartPrincipal = { cents: 0, dt, devie: true, collision: false, parent: null };
        nbDevies++;
      }

      // Double écoute : la mémoire à chiffrer devient une suite de bits, 8 par élément
      // (0 : silence ; 1 suivi de 7 bits : le degré du tempérament, ou à défaut la hauteur MIDI).
      // Une mémoire captée est chiffrée telle qu'elle existe quand la ligne du spectre commence : ce qui a réellement sonné
      // (ses notes n'ont pas de degré : hauteur MIDI). Si elle n'est pas encore captée, le spectre reste nu.
      // Le message n'est posé — et annoncé au journal — que si le spectre le porte en entier et que le décodeur
      // publié peut l'y relire ; sinon le spectre reste nu, et un avertissement le dit.
      let annonce = null;
      if (v2 && item.organe === 'spectre' && item.params.chiffre) {
        const pp = item.params;
        const motif = ctxNoyau.memoires.get(pp.chiffre);
        const temperament = ast.meta.temperament;
        if (!motif) {
          avertir(item.ligne, `la mémoire « ${pp.chiffre} » n’est pas encore captée quand la ligne de ce spectre commence : il n’est pas chiffré`);
        } else if (pp.fondamentale === undefined && item.notes.length > 1) {
          avertir(item.ligne, 'ce spectre joue un accord, « chiffre » demande une seule hauteur : il n’est pas chiffré');
        } else {
          const valeurs = motif.map((n) => {
            if (!n) return null;
            if (temperament && n.degre !== undefined && temperament.n <= 128) return ((n.degre % temperament.n) + temperament.n) % temperament.n;
            return Math.max(0, Math.min(127, Math.round(n.midiExact ?? n.midi)));
          });
          const bits = valeurs.map((v) => (v === null ? '00000000' : '1' + v.toString(2).padStart(7, '0'))).join('');
          // Ce que le journal déclare est ce que le synthétiseur joue : mêmes bornes que lui, hauteur déviée comprise.
          const joue = {
            dur: Math.min(180, item.dur),
            fondamentale: pp.fondamentale !== undefined ? valDebut(pp.fondamentale, 110) : (item.notes[0]?.hz ?? 110),
            partiels: Math.max(1, Math.min(96, Math.ceil(valDebut(pp.partiels, 32)))),
            etirement: bornerEtirement(valDebut(pp.etirement, 1)),
            delta: valDebut(pp.delta, 0.5),
            trame: pp.trame ?? 1,
          };
          const porteurs = porteursLisibles(joue);
          const portes = bitsPortes(joue, porteurs, bits.length);
          const obstacle = portes === bits.length ? obstacleDeLecture(joue, porteurs) : null;
          if (!(joue.fondamentale >= 24)) {
            avertir(item.ligne, 'fondamentale sous 24 Hz, que le spectre ne joue pas telle quelle : il n’est pas chiffré');
          } else if (portes < bits.length) {
            avertir(item.ligne, `ce spectre ne porte que ${portes} des ${bits.length} bits de la mémoire « ${pp.chiffre} » (durée, trame, partiels) : il n’est pas chiffré`);
          } else if (obstacle) {
            avertir(item.ligne, `ce spectre ne se relirait pas (${obstacle}) : il n’est pas chiffré`);
          } else {
            pp.message = { bits, delta: joue.delta, trame: joue.trame };
            annonce = { dur: joue.dur, memoire: pp.chiffre, fondamentale: joue.fondamentale, partiels: joue.partiels, etirement: joue.etirement, delta: joue.delta, trame: joue.trame, bits };
          }
        }
      }

      const tFinal = Math.max(0, item.t + ecartPrincipal.dt);
      const espCourant = espaceA(tFinal);
      let preechoEff = 0;
      const acceptePreEcho =
        ORGANES_PREECHO.has(item.organe) || (item.organe === 'foule' && item.params.preecho !== undefined);
      if (acceptePreEcho && !item.params.renverse) {
        const durTampon = dureeTamponPreEcho(item);
        let durPre = 0;
        if (item.params.preecho !== undefined) {
          durPre = Math.max(0, Math.min(3.5, valDebut(item.params.preecho, 0)));
        } else if (espCourant === 'anti-cathedrale' && tFinal >= 0.4) {
          durPre = 1.8;
        }
        const eff = Math.min(tFinal, durTampon, durPre);
        preechoEff = eff >= 0.2 ? eff : 0;
      }

      const evtFinal = {
        t: tFinal,
        tNominal: item.t,
        dur: item.dur,
        organe: item.organe,
        notes: item.notes.map((n) => ({
          nom: n.nom,
          ...(n.degre !== undefined && { degre: n.degre }),
          midi: n.midi,
          hz: n.hz,
          cents: n.cents ?? 0,
          dt: n.dt ?? 0,
          devie: Boolean(n.devie),
        })),
        texte: item.texte,
        syllabes,
        params: item.params,
        ecart: ecartPrincipal,
        espace: espCourant,
        preecho: preechoEff,
        ligne: item.ligne,
        section: item.section,
        ...(item.rappel && { rappel: item.rappel }),
        ...(item.condition && { condition: item.condition }),
        ...(item._meta && item._meta),
        id,
      };

      resultat.push(evtFinal);
      if (annonce) messages.push({ id, ligne: item.ligne, t: tFinal, ...annonce });
      for (const col of collisionsAInserer) {
        nbCollisions++;
        resultat.push(col);
      }
    }
  }

  // Première langue : départage des ex æquo par numéro d'identifiant. Langue 2 : à instant égal, l'ordre des lignes
  // dans le texte, puis celui du dépliage (le tri est stable) — la liste ne dépend pas de l'ordre de déroulement.
  if (v2) resultat.sort((a, b) => a.t - b.t || a.ligne - b.ligne);
  else resultat.sort((a, b) => a.t - b.t || (parseInt(a.id.slice(1), 10) - parseInt(b.id.slice(1), 10)));

  // Langue 2 : surprise de chaque événement à hauteurs, pour qui a entendu la pièce jusque-là (bits).
  // C'est une mesure de contexte, pas une propriété de l'événement : elle est rendue à part, par identifiant.
  const surprise = v2 ? mesurerSurprise(resultat, ast.meta.temperament) : null;
  const surprises = v2
    ? resultat.filter((e) => surprise.mesures.has(e.id)).map((e) => ({ id: e.id, t: e.t, bits: surprise.mesures.get(e.id) }))
    : null;

  let maxFin = 0;
  for (const e of resultat) {
    const fin = e.t + (e.dur || 0);
    if (fin > maxFin) maxFin = fin;
  }
  // Langue 2 : une ligne « tire » occupe tous ses pas, même tirés silencieux ; une ligne « décharge », toute sa fenêtre.
  if (v2 && ctxNoyau.finDesTirages > maxFin) maxFin = ctxNoyau.finDesTirages;
  const duree = ast.meta.duree ?? Math.max(1, maxFin + 2);

  return {
    ok: true,
    ...(v2 && { choix, tirages, rappels, captures, messages, surprises }),
    ...(v2 && { interrogations: journalInterrogations(ctxNoyau), tours: journalTours(ctxNoyau), reseaux: journalReseaux(ctxNoyau), ecoutes: journalEcoutes(ctxNoyau) }),
    ...(v2 && { decharges: journalDecharges(ctxNoyau) }),
    meta: ast.meta,
    evenements: resultat,
    erreurs: [],
    avertissements: v2 ? [...ast.avertissements, ...avertis, ...(ctxNoyau.avertissementsEcoute ?? [])] : ast.avertissements,
    duree,
    clinamenA,
    modeA,
    espaceA,
    stats: {
      nbEvenements: resultat.length,
      nbDevies,
      nbCollisions,
      ...(v2 && tirages.length > 0 && {
        nbTirages: tirages.length,
        entropieTiree: tirages.reduce((somme, tirage) => somme + tirage.entropie, 0),
      }),
      ...(v2 && surprise.nombre > 0 && { surpriseMoyenne: surprise.moyenne }),
    },
  };
}

// Options de compilation (langue 2) : la même partition, compilée à une adresse. Sans options, rien ne change.
//   graine        remplace celle de l'en-tête : écarts, tirages, choix non imposés (meta.graineEcrite garde l'autre)
//   choixImposes  { nom: option } — un choix déclaré n'est plus tiré, il est imposé (les lignes « … si nom option »)
//   variables     { nom: nombre } — employables là où un nombre est attendu (variables.js)
//   naissances    { nom de possibles: graine } — la lignée de « génération » se tire de cette graine, non de celle
//                 de la compilation : graine de naissance pour la lignée, graine de page pour ses gestes
const OPTIONS_CONNUES = ['graine', 'choixImposes', 'variables', 'naissances'];

function compilerAvecOptions(source, options) {
  const refus = [];
  const estObjet = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  if (!estObjet(options)) refus.push('options de compilation : attendu un objet { graine, choixImposes, variables, naissances }');
  else {
    for (const cle of Object.keys(options)) {
      if (!OPTIONS_CONNUES.includes(cle)) refus.push(`option de compilation inconnue « ${cle} »`);
    }
  }
  if (typeof source !== 'string') refus.push('les options de compilation demandent le texte de la partition');
  const echec = (ast) => ({
    ok: false,
    meta: ast?.meta ?? {},
    evenements: [],
    erreurs: [...refus.map((message) => ({ ligne: null, message })), ...(ast?.erreurs ?? [])],
    avertissements: ast?.avertissements ?? [],
    duree: 0,
    stats: { nbEvenements: 0, nbDevies: 0, nbCollisions: 0 },
  });
  if (refus.length > 0) return echec(null);

  const ast = parser(source, { variables: options.variables });
  if (ast.meta.langue !== 2) {
    refus.push('les options de compilation demandent « langue 2 » en première instruction');
    return echec(ast);
  }
  const meta = { ...ast.meta };
  if (options.graine !== undefined) {
    if (!Number.isSafeInteger(options.graine)) refus.push('option « graine » : entier attendu');
    else {
      meta.graineEcrite = ast.meta.graine;
      meta.graine = options.graine;
    }
  }
  let choixImposes = null;
  if (options.choixImposes !== undefined) {
    if (!estObjet(options.choixImposes)) refus.push('option « choixImposes » : attendu un objet { nom: option }');
    else {
      const declares = new Map(ast.choix);
      choixImposes = {};
      for (const [brut, option] of Object.entries(options.choixImposes)) {
        const nom = brut.normalize('NFC');
        const voulue = typeof option === 'string' ? option.normalize('NFC') : option;
        if (!declares.has(nom)) refus.push(`option « choixImposes » : choix inconnu « ${nom} »`);
        // Un Symbol ou un objet sans prototype ne se disent pas en texte : on ne les interpole pas, on les refuse.
        else if (typeof voulue !== 'string') refus.push(`option « choixImposes » : texte attendu pour « ${nom} »`);
        else if (!declares.get(nom).some(([valeur]) => valeur === voulue)) refus.push(`option « choixImposes » : option inconnue « ${voulue} » dans « ${nom} »`);
        else choixImposes[nom] = voulue;
      }
    }
  }
  let naissances = null;
  if (options.naissances !== undefined) {
    if (!estObjet(options.naissances)) refus.push('option « naissances » : attendu un objet { nom de possibles: graine }');
    else {
      const declares = new Map(ast.possibles);
      naissances = new Map();
      for (const [brut, graine] of Object.entries(options.naissances)) {
        const nom = brut.normalize('NFC');
        if (!declares.has(nom)) refus.push(`option « naissances » : possibles inconnus « ${nom} »`);
        else if (!Number.isSafeInteger(graine)) refus.push(`option « naissances » : graine entière attendue pour « ${nom} »`);
        else naissances.set(nom, graine);
      }
    }
  }
  if (!ast.ok || refus.length > 0) return echec(ast);

  // L'analyse n'est pas modifiée : la compilation lit une copie, qui porte la graine et les options.
  const adresse = { ...ast, meta, ...(choixImposes && { choixImposes }), ...(naissances && { naissances }) };
  if (meta.mondes === 2) return fusionnerMondes(compilerUnMonde(adresse, ''), compilerUnMonde(adresse, 'B'));
  return compilerUnMonde(adresse, '');
}
