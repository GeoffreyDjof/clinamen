// Noyau de la langue 2 : une partition n'est plus une liste de sons, c'est une loi sur des suites de sons.
//
//   possibles éveil = ré5 ×5 | fa5 ×3 | la5 | _          écrire les possibles (poids ; « _ » : le silence)
//   possibles phrase = thème ×6 | thème rétrograde ×2    un possible peut être une mémoire entière, transformée ou non
//   à 0:12 cloche tire éveil                              en tirer un, à la température du moment
//   à 0:12 verre tire éveil toutes 0.5t répète 16         un tirage par pas : la ligne est un processus
//   … noyau 0.8      on écarte la queue de la distribution (noyau de probabilité, « top-p »)
//   … halo 0.3       les possibles non tirés murmurent, à proportion de leur probabilité
//   … température 1  température propre à la ligne ; sinon T = clinamen(t) / étalon
//   … surprise 0.5→3.5   on favorise les possibles dont la surprise (en bits, pour qui a entendu la pièce
//                    jusqu'au début de la ligne, puis les tirages de la ligne elle-même) est proche de la cible :
//                    composer la courbe d'attente plutôt que les notes
//   … génération 8 échantillon 12   la loi est réapprise huit fois de suite sur douze de ses propres tirages :
//                    les possibles rares disparaissent les premiers, puis tout se fige sur un seul (la peste)
//
// Tout est résolu à la compilation, par graine : aucun coût en temps réel, et le concert comme l'export
// jouent la même liste d'événements. (En concert, la main du spectateur peut encore dévier une note qui passe ;
// une ligne écrite « dévie 0 » lui échappe — ordonnanceur.js.) Les probabilités passent par exact.js (mêmes bits
// dans tous les moteurs).

import { creerPRNG, hashChaine } from '../hasard.js';
import { boltzmann, entropie, exp, ln } from './exact.js';
import { creerModele, symboleDeNote } from './surprise.js';
import { estEtendue, bornesEtendue } from './temperament.js';

// --------------------------------------------------------------------------------------------- lecture

// Identité par contenu : on ne hache que ce qui est écrit. Les fréquences en Hz, calculées par le moteur,
// peuvent différer du dernier bit d'un moteur à l'autre ; elles n'entrent jamais dans une identité.
export function contenu(evenement) {
  // Une ligne qui emploie des valeurs écoutées garde l'identité de ce qui est écrit (ecoute.js).
  if (evenement._ecrit !== undefined) return evenement._ecrit;
  return JSON.stringify(evenement, (cle, valeur) => (cle === 'hz' ? undefined : valeur));
}

export function identifiant(token) {
  const nom = token?.valeur?.normalize('NFC');
  if (token?.type !== 'mot' || !/^[\p{L}][\p{L}\p{M}\d_-]*$/u.test(nom)) {
    throw new SyntaxError('identifiant attendu (exemple : éveil)');
  }
  return nom;
}

// possibles <nom> = <valeur> [×]<poids> | <valeur> [×]<poids> | …
// Une valeur est une note, un accord (plusieurs notes), le silence « _ », ou une mémoire déclarée plus haut
// (suivie au besoin de « rétrograde » et de « transpose N »). Le poids, facultatif, vaut 1.
export function lirePossibles(tokens, etat, lireNote, parserNombre) {
  const nom = identifiant(tokens[1]);
  if (etat.nomPris(nom)) throw new SyntaxError(`nom déjà déclaré « ${nom} »`);
  if (lireNote(tokens[1].valeur)) throw new SyntaxError('le nom des possibles doit être distinct des notes');
  if (tokens[2]?.type !== 'mot' || tokens[2].valeur !== '=' || tokens.length <= 3) {
    throw new SyntaxError(`déclaration incomplète de « ${nom} » après le signe =`);
  }
  const options = [];
  const dansLaTessiture = (note) => Boolean(note) && note.midiExact >= 0 && note.midiExact <= 127;
  const vide = () => ({ notes: [], silence: false, memoire: null, motif: null, etendue: null, poids: null });
  let courant = vide();
  const clore = () => {
    if (courant.etendue) {
      // « 0°..52° » : autant de possibles que de degrés dans l'étendue, chacun au poids donné. On compte les pas
      // (312 au plus) : la boucle finit quelles que soient les bornes.
      const [a, b] = courant.etendue;
      const sens = a <= b ? 1 : -1;
      for (let i = 0; i <= Math.abs(b - a); i++) {
        const note = lireNote(`${a + sens * i}°`);
        if (!dansLaTessiture(note)) throw new SyntaxError(`degré « ${a + sens * i}° » hors de la tessiture MIDI 0–127 dans « ${nom} »`);
        options.push({ notes: [note], silence: false, poids: courant.poids ?? 1 });
      }
      courant = vide();
      return;
    }
    if (!courant.silence && !courant.memoire && courant.notes.length === 0) {
      throw new SyntaxError(`option vide dans « ${nom} » (une note, un accord, une mémoire ou « _ »)`);
    }
    // Un possible doit pouvoir sonner tel qu'il est écrit, comme les notes d'une mémoire.
    const injouable = courant.notes.find((n) => n.degre !== undefined && !dansLaTessiture(n));
    if (injouable) throw new SyntaxError(`degré « ${injouable.nom} » hors de la tessiture MIDI 0–127 dans « ${nom} »`);
    options.push({
      notes: courant.notes,
      silence: courant.silence,
      ...(courant.memoire && { memoire: courant.memoire, motif: courant.motif }),
      poids: courant.poids ?? 1,
    });
    courant = vide();
  };
  for (let i = 3; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type !== 'mot') throw new SyntaxError(`valeur inattendue dans « ${nom} »`);
    const brut = tok.valeur;
    if (brut === '|') {
      clore();
      continue;
    }
    if (courant.poids !== null) throw new SyntaxError(`séparer les options de « ${nom} » par |`);
    // Une mémoire comme possible : son nom, puis ses transformations éventuelles
    const nomMemoire = brut.normalize('NFC');
    // Une étendue est une option entière : ce qui la suit sans « | » serait oublié en silence.
    if (courant.etendue && etat.memoires?.has(nomMemoire)) throw new SyntaxError(`une mémoire ne se mêle pas à une étendue dans « ${nom} »`);
    if (courant.etendue && (brut === '_' || brut === '.')) throw new SyntaxError(`le silence ne se mêle pas à une étendue dans « ${nom} »`);
    if (etat.memoires?.has(nomMemoire) && !courant.silence && courant.notes.length === 0 && !courant.memoire) {
      // Lue dans la ligne même (le lecteur de rappel attend le nom au rang qui suit son curseur) : recopier la fin de la
      // ligne à chaque option rendait la lecture d'une longue loi quadratique.
      const { motif, fin } = etat.lireRappel(tokens, i - 1);
      courant.memoire = nomMemoire;
      courant.motif = motif;
      i = fin - 1;
      continue;
    }
    if (estEtendue(brut) && !courant.silence && !courant.memoire && courant.notes.length === 0 && !courant.etendue) {
      if (!etat.temperament?.()) throw new SyntaxError(`une étendue de degrés demande un tempérament (« ${nom} »)`);
      const [a, b] = bornesEtendue(brut);
      if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) throw new SyntaxError(`degrés trop grands dans l’étendue de « ${nom} »`);
      if (Math.abs(b - a) > 311) throw new SyntaxError(`étendue trop large dans « ${nom} »`);
      courant.etendue = [a, b];
      continue;
    }
    const poids = parserNombre(brut.replace(/^[×x]/i, ''));
    if (poids !== null && (/^[×x]/i.test(brut) || courant.silence || courant.memoire || courant.etendue || courant.notes.length > 0)) {
      if (!(poids > 0)) throw new SyntaxError(`poids strictement positif attendu dans « ${nom} »`);
      courant.poids = poids;
      continue;
    }
    if (brut === '_' || brut === '.') {
      if (courant.notes.length > 0) throw new SyntaxError(`le silence ne se mêle pas à un accord dans « ${nom} »`);
      if (courant.memoire) throw new SyntaxError(`le silence ne se mêle pas à une mémoire dans « ${nom} »`);
      courant.silence = true;
      continue;
    }
    if (etat.captees?.has(nomMemoire)) {
      throw new SyntaxError(`une mémoire captée ne peut pas être un possible (« ${nomMemoire} » dans « ${nom} ») : seule une mémoire écrite se tire`);
    }
    const note = lireNote(brut);
    if (!note || courant.silence || courant.memoire || courant.etendue) throw new SyntaxError(`note inconnue « ${brut} » dans « ${nom} »`);
    courant.notes.push(note);
  }
  clore();
  if (options.length < 2) throw new SyntaxError(`deux possibles au moins sont attendus dans « ${nom} »`);
  etat.possibles.set(nom, options);
}

// <organe> tire <nom> … : lu juste après l'organe, comme « rappelle ».
export function lireTire(tokens, curseur, etat) {
  const nom = identifiant(tokens[curseur + 1]);
  if (!etat.possibles.has(nom)) throw new SyntaxError(`possibles inconnus « ${nom} »`);
  return { tire: { nom }, fin: curseur + 2 };
}

// --------------------------------------------------------------------------------------------- tirage

function echelle(v, facteur) {
  if (v && typeof v === 'object' && 'de' in v) return { de: v.de * facteur, a: v.a * facteur };
  return (v ?? 0.6) * facteur;
}

// Noyau de probabilité : on garde les options les plus probables jusqu'à atteindre la masse demandée, puis on renormalise.
// La masse est atteinte à 1e-12 près : les probabilités sortent d'exponentielles, et 6 sur 8 y vaut 0,7499999999999999
// — sans cette marge, « noyau 0.75 » laisserait passer un possible de trop, justement aux seuils ronds, ceux qu'on écrit.
const MARGE_NOYAU = 1e-12;
export function appliquerNoyau(p, masse) {
  if (!(masse > 0) || masse >= 1) return p;
  const ordre = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const garde = new Array(p.length).fill(0);
  let cumul = 0;
  for (const [v, i] of ordre) {
    garde[i] = v;
    cumul += v;
    if (cumul >= masse - MARGE_NOYAU) break;
  }
  return garde.map((v) => v / cumul);
}

export function tirerIndice(p, u) {
  let cumul = 0;
  let dernier = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] <= 0) continue;
    cumul += p[i];
    dernier = i;
    if (u < cumul) return i;
  }
  return dernier;
}

// Lignée d'une loi nourrie de ses propres sorties : la génération i+1 ne connaît de la génération i que n tirages.
// C'est la dérive d'une population finie (Wright-Fisher) et l'effondrement d'un modèle entraîné sur lui-même :
// un possible perdu ne revient jamais, et l'entropie finit à zéro.
export function lignee(ctx, nom, poids, taille, generation) {
  const cle = `${nom}|${taille}`;
  if (!ctx.lignees.has(cle)) ctx.lignees.set(cle, [poids.slice()]);
  const generations = ctx.lignees.get(cle);
  while (generations.length <= generation) {
    const i = generations.length;
    const p = boltzmann(generations[i - 1], 1);
    // Graine de naissance pour la lignée (option « naissances » de compiler), graine de la compilation pour ses gestes.
    const rng = creerPRNG(hashChaine(ctx.naissances?.get(nom) ?? ctx.graine, 'génération', nom, taille, i));
    const comptes = new Array(p.length).fill(0);
    for (let k = 0; k < taille; k++) comptes[tirerIndice(p, rng.next())]++;
    generations.push(comptes);
  }
  return generations[generation];
}

// Déroule une ligne « tire » en événements concrets, un par tirage. Générateur : chaque tirage n'est calculé
// qu'au moment où le compilateur le demande, donc après la compilation de tout ce qui commence avant la ligne
// (ordre du temps ; à instant égal, ordre du texte).
export function* deroulerTirage(brut, ctx) {
  const { valDebut, evalRampe, dureeDefaut } = ctx;
  const options = ctx.possibles.get(brut.tire.nom);
  const { ligne, ...musique } = brut;
  const signature = hashChaine('tirage', contenu(musique)).toString(36);
  const rang = ctx.occurrencesTirage.get(signature) ?? 0;
  ctx.occurrencesTirage.set(signature, rang + 1);
  const ancreLigne = `t${signature}.${rang}`;

  const repete = Math.max(1, Math.min(256, Math.round(valDebut(brut.params.repete, 1))));
  const pas = brut.params.toutes || brut.dur || dureeDefaut(brut.organe);
  const durNote = brut.dur ?? (brut.params.toutes ? Math.max(0.25, pas * 0.95) : dureeDefaut(brut.organe));
  const poids = options.map((o) => o.poids);

  const paramsLigne = {};
  for (const [k, v] of Object.entries(brut.params)) {
    if (['repete', 'toutes', 'noyau', 'halo', 'temperature', 'generation', 'echantillon', 'surprise'].includes(k)) continue;
    paramsLigne[k] = v && typeof v === 'object' ? { ...v } : v;
  }
  // Une ligne qui tire plusieurs fois est un processus : ses rampes (force 0.2→0.6, pan -0.5→0.5…) s'étalent
  // sur toute sa durée, chaque tirage en prenant la valeur du moment. Un tirage unique garde ses rampes telles quelles.
  const figer = (v, frac) => (v && typeof v === 'object' && 'de' in v && typeof v.de === 'number' ? evalRampe(v, frac, 0) : v);
  const paramsA = (frac) => {
    if (repete === 1) return { ...paramsLigne };
    const p = {};
    for (const [k, v] of Object.entries(paramsLigne)) {
      p[k] = k === 'filtre' && v ? { ...v, freq: figer(v.freq, frac) } : figer(v, frac);
    }
    return p;
  };

  // Cible de surprise : la ligne se fait un modèle de ce qui a sonné avant elle, puis de ses propres tirages.
  // Les notes d'un accord y entrent rangées par symbole, comme dans la mesure (surprise.js) : le même son, la même lecture.
  const symbolesDe = (notes) => notes.map((n) => symboleDeNote(n, ctx.temperament)).sort((a, b) => a - b);
  let modele = null;
  if (brut.params.surprise !== undefined) {
    modele = creerModele({ alphabet: ctx.temperament ? ctx.temperament.n : 12 });
    const passe = ctx.joues
      // Le passé du tirage, rangé comme la mesure le range : avant lui, ou au même instant sur une ligne écrite plus haut.
      .filter((e) => e.notes?.length > 0 && !e.halo && !e.ecart?.collision && (e.t < brut.t || (e.t === brut.t && e.ligne < brut.ligne)))
      .sort((a, b) => a.t - b.t || a.ligne - b.ligne);
    for (const e of passe) for (const s of symbolesDe(e.notes)) modele.observer(s);
  }
  const notesDe = (option) => (option.memoire ? option.motif.filter(Boolean) : option.notes);

  let t = brut.t;
  for (let r = 0; r < repete; r++) {
    const frac = repete > 1 ? r / (repete - 1) : 0;
    const T =
      brut.params.temperature !== undefined
        ? Math.max(0, evalRampe(brut.params.temperature, frac, 1))
        : Math.max(0, ctx.clinamenA(t)) / ctx.etalon;
    const generation = Math.max(0, Math.min(512, Math.floor(evalRampe(brut.params.generation, frac, 0) + 1e-9)));
    const taille = Math.max(2, Math.min(4096, Math.round(valDebut(brut.params.echantillon, 12))));
    const poidsCourants = generation > 0 ? lignee(ctx, brut.tire.nom, poids, taille, generation) : poids;
    let loi = appliquerNoyau(boltzmann(poidsCourants, T), evalRampe(brut.params.noyau, frac, 1));
    let cible;
    if (modele) {
      // P'(v) ∝ P(v) · exp(−(surprise(v) − cible)² / 2) ; le silence est neutre, une mémoire sans note aussi.
      cible = Math.max(0, evalRampe(brut.params.surprise, frac, 1));
      const ecarts = loi.map((p, i) => {
        const notes = notesDe(options[i]);
        if (p <= 0 || options[i].silence || notes.length === 0) return 0;
        const s = notes.reduce((somme, n) => somme + modele.surprise(symboleDeNote(n, ctx.temperament)), 0) / notes.length;
        return -0.5 * (s - cible) * (s - cible);
      });
      let ponderee = loi.map((p, i) => p * exp(ecarts[i]));
      let somme = ponderee.reduce((a, b) => a + b, 0);
      if (!(somme > 0)) {
        // Cible hors d'atteinte : tous les poids se sont effondrés à zéro. La même loi, en logarithmes, le plus lourd
        // ramené à 1 — le possible le plus proche de la cible l'emporte, au lieu que la cible ne fasse plus rien.
        const logs = loi.map((p, i) => (p > 0 ? ln(p) + ecarts[i] : -Infinity));
        const lMax = Math.max(...logs);
        ponderee = logs.map((l) => exp(l - lMax));
        somme = ponderee.reduce((a, b) => a + b, 0);
      }
      if (somme > 0) loi = ponderee.map((p) => p / somme);
    }
    const params = paramsA(frac);
    const u = creerPRNG(hashChaine(ctx.graine, ctx.monde, 'tire', ancreLigne, r)).next();
    const choisi = tirerIndice(loi, u);
    const option = options[choisi];
    const h = entropie(loi);
    let surpriseTiree;
    if (modele && !option.silence && notesDe(option).length > 0) {
      const notes = notesDe(option);
      surpriseTiree = notes.reduce((somme, n) => somme + modele.surprise(symboleDeNote(n, ctx.temperament)), 0) / notes.length;
      for (const s of symbolesDe(notes)) modele.observer(s);
    }

    ctx.journal.push({
      cle: `${ancreLigne}.${r}`,
      t,
      nom: brut.tire.nom,
      ligne: brut.ligne,
      temperature: T,
      ...(generation > 0 && { generation }),
      ...(modele && { cible, surprise: surpriseTiree }),
      entropie: h,
      choisi,
      valeur: option.silence ? '_' : option.memoire ?? option.notes.map((n) => n.nom).join(' '),
      ...(ctx.monde && { monde: ctx.monde }),
    });

    const meta = { tirage: { nom: brut.tire.nom, temperature: T, entropie: h, choisi, loi } };
    if (option.memoire) {
      // Une mémoire tirée se joue au pas de la ligne et occupe toute sa longueur.
      yield {
        ...brut,
        t,
        dur: brut.dur ?? null,
        notes: [],
        motif: option.motif.map((n) => (n ? { ...n } : null)),
        tire: undefined,
        rappel: option.memoire,
        params: { ...params, toutes: pas },
        _ancre: `${ancreLigne}.${r}`,
        _meta: meta,
      };
    } else if (!option.silence) {
      yield {
        ...brut,
        t,
        dur: durNote,
        notes: option.notes.map((n) => ({ ...n })),
        motif: null,
        tire: undefined,
        params: { ...params },
        _ancre: `${ancreLigne}.${r}`,
        _meta: meta,
      };
    }

    // Halo : ce que la machine a failli jouer. Jamais plus de cinq fantômes, jamais sous 3 % de probabilité.
    const halo = evalRampe(brut.params.halo, frac, 0);
    if (halo > 0) {
      const fantomes = loi
        .map((v, i) => [v, i])
        .filter(([v, i]) => i !== choisi && v >= 0.03 && !options[i].silence)
        .sort((a, b) => b[0] - a[0] || a[1] - b[1])
        .slice(0, 5);
      for (const [v, i] of fantomes) {
        const fantome = options[i];
        const force = echelle(params.force, Math.min(1, halo) * Math.sqrt(v));
        yield {
          ...brut,
          t,
          // Une mémoire non tirée murmure tout entière, au même pas : la phrase que la machine a failli jouer.
          dur: fantome.memoire ? (brut.dur ?? null) : durNote * 0.7,
          notes: fantome.memoire ? [] : fantome.notes.map((n) => ({ ...n })),
          motif: fantome.memoire ? fantome.motif.map((n) => (n ? { ...n } : null)) : null,
          tire: undefined,
          ...(fantome.memoire && { rappel: fantome.memoire }),
          params: { ...params, ...(fantome.memoire && { toutes: pas }), force, devie: 0 },
          _ancre: `${ancreLigne}.${r}.h${i}`,
          _meta: { halo: { nom: brut.tire.nom, probabilite: v } },
        };
      }
    }
    t += option.memoire ? option.motif.length * pas : pas;
  }
  // La ligne occupe tous ses pas, même tirés silencieux : la durée de la pièce en tient compte.
  ctx.finDesTirages = Math.max(ctx.finDesTirages ?? 0, t);
}

// --------------------------------------------------------------------------------------------- mondes

// Ce qui fait qu'un événement s'entend pareil dans les deux mondes — l'espace acoustique où il sonne compris.
function projection(e) {
  return JSON.stringify([e.t, e.dur, e.organe, e.texte, e.notes, e.params, e.syllabes, e.preecho, e.espace]);
}

// Deux mondes tirés de la même loi : ce qui coïncide reste au centre ; ce qui diverge se range à gauche (monde A)
// et à droite (monde B). Tant que rien n'est tiré autrement — ni tirage, ni choix, ni rappel par ressemblance —
// il n'y a qu'un monde ; à température nulle, les tirages sont toujours les mêmes.
export function fusionnerMondes(a, b) {
  const parIdB = new Map(b.evenements.map((e) => [e.id, e]));
  const pareil = (e) => {
    const jumeau = parIdB.get(e.id);
    return Boolean(jumeau) && projection(e) === projection(jumeau);
  };
  // Les événements écrits d'abord ; puis les collisions, qui ne sont communes que si la note dont elles naissent l'est.
  const communs = new Set();
  for (const e of a.evenements) if (!e.ecart?.collision && pareil(e)) communs.add(e.id);
  for (const e of a.evenements) if (e.ecart?.collision && pareil(e) && communs.has(e.ecart.parent)) communs.add(e.id);
  const sortie = a.evenements.map((e) => (communs.has(e.id) ? e : { ...e, params: { ...e.params, pan: -0.85 }, monde: 'A' }));
  for (const e of b.evenements) {
    if (communs.has(e.id)) continue;
    const ecart = e.ecart?.parent ? { ...e.ecart, parent: communs.has(e.ecart.parent) ? e.ecart.parent : `${e.ecart.parent}~B` } : e.ecart;
    sortie.push({ ...e, id: `${e.id}~B`, ecart, params: { ...e.params, pan: 0.85 }, monde: 'B' });
  }
  sortie.sort((x, y) => x.t - y.t);

  // La bifurcation se lit d'abord sur les tirages : le plus ancien instant où les deux mondes n'ont pas tiré
  // la même chose. Les tirages sont appariés par leur clé (ligne et rang), jamais par leur ordre d'écriture.
  let bifurcation = null;
  const tiragesB = new Map(b.tirages.map((x) => [x.cle, x]));
  for (const x of a.tirages) {
    const y = tiragesB.get(x.cle);
    if (!y || x.choisi === y.choisi) continue;
    const t = Math.min(x.t, y.t);
    if (!bifurcation || t < bifurcation.t) {
      bifurcation = { t, nom: x.nom, ligne: x.ligne, mondeA: x.valeur, mondeB: y.valeur };
    }
  }
  // Les mondes peuvent aussi se séparer sans qu'un tirage diffère, ou avant : par un « choix » tiré autrement — la
  // bifurcation porte alors son nom et l'option de chaque monde —, ou, à défaut de toute autre cause lisible, par un
  // rappel par ressemblance : le premier événement divergent la date, même si un tirage diffère plus tard.
  for (const e of sortie) {
    if (!e.monde) continue;
    const t = e.tNominal ?? e.t;
    const nom = e.condition && a.choix[e.condition.nom] !== b.choix[e.condition.nom] ? e.condition.nom : null;
    if (bifurcation && t >= bifurcation.t) continue;
    const joue = (monde) => sortie.filter((x) => x.monde === monde && x.ligne === e.ligne && (x.tNominal ?? x.t) === t).map((x) => x.notes.map((n) => n.nom).join(' ')).join(' ') || '—';
    bifurcation = { t, nom, ligne: e.ligne, mondeA: nom ? a.choix[nom] : joue('A'), mondeB: nom ? b.choix[nom] : joue('B') };
  }
  const sonores = sortie.filter((e) => e.notes?.length > 0 || ['pluie', 'porte', 'soupir', 'foule', 'batterie', 'choeur', 'spectre', 'chimere'].includes(e.organe));

  // Journaux : ceux des deux mondes, dans l'ordre du temps, chaque entrée marquée du sien. Une mesure de surprise
  // désigne un événement : dans le monde B elle prend le nom que cet événement porte en sortie (« ~B » s'il diverge).
  // Un événement commun est donc mesuré deux fois, une par monde : le même son n'y surprend pas autant.
  const idB = (id) => (communs.has(id) ? id : `${id}~B`);
  const reunir = (journal, deB = (x) => x) =>
    [...a[journal].map((x) => ({ ...x, monde: 'A' })), ...b[journal].map((x) => ({ ...deB(x), monde: 'B' }))].sort((x, y) => x.t - y.t);
  const tirages = reunir('tirages');
  const surprises = reunir('surprises', (s) => ({ ...s, id: idB(s.id) }));

  // Un avertissement né à la compilation peut ne concerner qu'un monde (ligne sous condition) : on les dit tous, une fois.
  const avertissements = [...a.avertissements, ...b.avertissements.filter((x) => !a.avertissements.some((y) => y.message === x.message))];
  // Messages : le journal n'annonce que ce que le décodeur relit, et il lit le canal gauche. Un spectre chiffré commun
  // aux deux mondes reste au centre : annoncé une fois. S'il diverge, il est rangé à une oreille — à gauche, le canal
  // droit (celui des micro-battements) se mêle au gauche ; à droite, le canal gauche s'efface : il n'est pas annoncé.
  for (const e of [...a.evenements, ...b.evenements]) {
    if (!e.params?.message || communs.has(e.id)) continue;
    const message = `ligne ${e.ligne} : sous « mondes 2 », ce spectre chiffré diverge d’un monde à l’autre : rangé à une oreille, son message ne se relit plus et n’est pas annoncé`;
    if (!avertissements.some((x) => x.message === message)) avertissements.push({ ligne: e.ligne, message });
  }

  return {
    ...a,
    choix: { A: a.choix, B: b.choix },
    evenements: sortie,
    tirages,
    rappels: reunir('rappels'),
    captures: reunir('captures'),
    messages: a.messages.filter((m) => communs.has(m.id)),
    surprises,
    avertissements,
    ...(a.ecoutes && b.ecoutes && { ecoutes: reunir('ecoutes') }),
    ...(a.decharges && b.decharges && { decharges: reunir('decharges', (x) => ({ ...x, id: idB(x.id) })) }),
    bifurcation,
    duree: Math.max(a.duree, b.duree),
    // Les statistiques sont celles des journaux rendus : les deux mondes.
    stats: {
      ...a.stats,
      nbEvenements: sortie.length,
      nbDevies: sortie.filter((e) => e.ecart?.devie && !e.ecart?.collision).length,
      nbCollisions: sortie.filter((e) => e.ecart?.collision).length,
      ...(tirages.length > 0 && { nbTirages: tirages.length, entropieTiree: tirages.reduce((somme, x) => somme + x.entropie, 0) }),
      ...(surprises.length > 0 && { surpriseMoyenne: surprises.reduce((somme, x) => somme + x.bits, 0) / surprises.length }),
      nbCommuns: sonores.filter((e) => !e.monde).length,
      nbDivergents: sonores.filter((e) => e.monde).length,
    },
  };
}
