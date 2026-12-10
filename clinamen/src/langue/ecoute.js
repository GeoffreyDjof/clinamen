// L'oreille intérieure de la langue 2 : la partition mesure ce qui vient de sonner, et s'en sert.
//
//   soit pouls = écoute pouls verre de 0:20 à 0:36     le pouls du verre : la médiane des intervalles entre ses attaques
//   soit ton   = écoute hauteur verre de 0:20 à 0:36   sa hauteur la plus fréquente (la plus grave en cas d'égalité)
//
//   à 0:36 corde rappelle ~ 0° 17° netteté 2 toutes pouls      une valeur écoutée s'emploie comme durée…
//   à 0:40 chœur « la la la » sur ton syllabe pouls/2
//   à 0:44 orgue ton durée pouls×4                              …ou comme note
//   à 0:44 pluie hauteur ton
//
// L'écoute mesure ce qui a réellement été compilé au-dessus d'elle dans la fenêtre [T1, T2[ — les écarts du
// clinamen compris, les fantômes du halo et les collisions exclus. Une attaque est le début d'un événement qui
// sonne ; deux attaques à moins de 30 ms n'en font qu'une. La hauteur est celle qui sonne : le degré du
// tempérament le plus proche (sans repli d'octave), ou à défaut de tempérament la note la plus proche.
// Une valeur n'existe qu'à la fin de son écoute : on ne l'emploie que plus bas dans la partition, et pas avant T2
// (un emploi écrit à T2 à un milliardième de seconde près est posé à T2).

import { contenu, identifiant } from './noyau.js';
import { noteDuDegre } from './temperament.js';

const MESURES = { pouls: 'pouls', hauteur: 'hauteur' };
const SONORES = new Set(['pluie', 'cloche', 'verre', 'choeur', 'corde', 'orgue', 'batterie', 'porte', 'soupir', 'foule', 'spectre', 'chimere']);
const DUREES = { toutes: 'toutes', durée: 'duree', duree: 'duree', syllabe: 'syllabe' };
const NOMS_AFFICHES = { choeur: 'chœur', chimere: 'chimère' };
const RESERVES = ['de', 'à', 'a', 'soit', 'écoute', 'ecoute', 'tire', 'rappelle', 'interroge', 'or', 'phi', 'transpose', 'rétrograde', 'retrograde'];
// Le nombre qui multiplie ou divise une valeur écoutée (« pouls×4 », « pouls/8 », « pouls×0,5 ») : de 1/64 à 64.
const FACTEUR_MAX = 64;
const FUSION_S = 0.03;
// Deux instants à moins d'un milliardième de seconde l'un de l'autre sont le même instant, écrit de deux façons.
const MEME_INSTANT_S = 1e-9;

// --------------------------------------------------------------------------------------------- lecture

// soit <nom> = écoute pouls|hauteur [<organe>] de <T1> à <T2>
export function lireEcoute(tokens, etat, organes, motFixe, lireNote, estParametre, parserTemps, tempo) {
  const nom = identifiant(tokens[1]);
  const bas = nom.toLowerCase();
  if (lireNote(nom) || estParametre(tokens[1]) || motFixe(bas) || RESERVES.includes(bas)) {
    throw new SyntaxError(`« ${nom} » ne peut pas nommer une valeur écoutée : le nom doit être distinct des notes, des paramètres et des mots de la langue`);
  }
  if (etat.nomPris(nom)) throw new SyntaxError(`nom déjà déclaré « ${nom} »`);
  const mot = (i) => (tokens[i]?.type === 'mot' ? tokens[i].valeur.toLowerCase() : '');
  const mesure = Object.hasOwn(MESURES, mot(4)) ? MESURES[mot(4)] : undefined;
  if (mot(2) !== '=' || (mot(3) !== 'écoute' && mot(3) !== 'ecoute') || !mesure) {
    throw new SyntaxError(`attendu « soit ${nom} = écoute pouls|hauteur [organe] de <T1> à <T2> »`);
  }
  let i = 5;
  let organe = null;
  if (mot(i) !== 'de') {
    organe = organes[mot(i)];
    if (!organe || !SONORES.has(organe)) throw new SyntaxError(`« ${tokens[i]?.valeur ?? ''} » n’est pas un organe qui sonne (exemple : soit ${nom} = écoute ${mesure} verre de 0:20 à 0:36)`);
    i++;
  }
  const t1 = mot(i) === 'de' ? parserTemps(tokens[i + 1]?.valeur, tempo) : null;
  const t2 = mot(i + 2) === 'à' || mot(i + 2) === 'a' ? parserTemps(tokens[i + 3]?.valeur, tempo) : null;
  if (t1 === null || t2 === null || !(t2 > t1)) throw new SyntaxError(`écoute « ${nom} » : attendu « de <T1> à <T2> », avec T2 après T1`);
  if (i + 4 !== tokens.length) throw new SyntaxError(`écoute « ${nom} » : « ${tokens[i + 4].valeur} » inattendu`);
  return { nom, mesure, organe, t1, t2 };
}

function mmss(t) {
  const minutes = Math.floor(t / 60);
  const secondes = Math.round((t - 60 * minutes) * 100) / 100;
  return `${minutes}:${secondes < 10 ? '0' : ''}${secondes}`;
}

// « pouls », « pouls×2 », « pouls/2 » : une valeur écoutée et son facteur. Rend null si ce n'en est pas une.
function lireExpression(brut, connues) {
  const m = /^(.+?)(?:([×*/])(\d+(?:[.,]\d+)?))?$/u.exec(brut.normalize('NFC'));
  if (!m || !connues(m[1])) return null;
  const nombre = m[3] === undefined ? 1 : parseFloat(m[3].replace(',', '.'));
  if (!(nombre >= 1 / FACTEUR_MAX && nombre <= FACTEUR_MAX)) {
    throw new SyntaxError(`« ${brut} » : une valeur écoutée se multiplie ou se divise par un nombre de 1/${FACTEUR_MAX} à ${FACTEUR_MAX}`);
  }
  return { nom: m[1], facteur: m[2] === '/' ? 1 / nombre : nombre, compose: m[2] !== undefined };
}

// Lit, sur une ligne d'événement, les emplois de valeurs écoutées. Les durées (« toutes pouls », « durée pouls×2 »,
// « syllabe pouls/2 ») sont retirées de la ligne et posées sur l'événement ; les hauteurs restent en place et
// seront lues comme des notes : la fonction rend leurs noms. Toute faute d'emploi est dite ici.
export function lireLiaisons(tokens, curseur, evt, etat) {
  const liees = new Set();
  const notes = new Set();
  const connues = (nom) => etat.variables.has(nom) || etat.annoncees.has(nom);
  for (let i = curseur; i < tokens.length; i++) {
    if (tokens[i].type !== 'mot') continue;
    const expression = lireExpression(tokens[i].valeur, connues);
    if (!expression) continue;
    const { nom, facteur, compose } = expression;
    const variable = etat.variables.get(nom);
    if (!variable) throw new SyntaxError(`« ${nom} » est employée avant d’être liée (son écoute est plus bas, ligne ${etat.annoncees.get(nom)})`);
    if (!SONORES.has(evt.organe)) throw new SyntaxError(`« ${nom} » : une valeur écoutée ne s’emploie que sur un organe qui sonne`);
    if (evt.t < variable.t2 - MEME_INSTANT_S) {
      throw new SyntaxError(`« ${nom} » n’est liée qu’à ${mmss(variable.t2)}, à la fin de son écoute : cette ligne commence avant`);
    }
    // Un instant écrit autrement que la fin de l'écoute (« 6t » pour « 3.6s ») peut tomber un cheveu dessous :
    // la ligne est alors posée à cette fin. Elle passe ainsi après son écoute dans l'ordre du texte comme dans
    // l'ordre du temps (à instant égal, l'écoute est écrite plus haut).
    if (evt.t < variable.t2) evt.t = variable.t2;
    const avant = i > curseur && tokens[i - 1].type === 'mot' ? tokens[i - 1].valeur.toLowerCase() : '';
    const cle = Object.hasOwn(DUREES, avant) ? DUREES[avant] : undefined;
    if (variable.mesure === 'pouls') {
      if (!cle) throw new SyntaxError(`« ${nom} » est une durée : elle s’écrit après « toutes », « durée » ou « syllabe »`);
      // Écrite deux fois sur la ligne, une durée garde sa dernière valeur, écoutée ou écrite, comme tout paramètre :
      // une écriture plus haut s'efface devant celle-ci, une plus bas l'emporte sur elle.
      const meme = (j) => tokens[j]?.type === 'mot' && Object.hasOwn(DUREES, tokens[j].valeur.toLowerCase()) && DUREES[tokens[j].valeur.toLowerCase()] === cle;
      const derniere = !tokens.some((_, j) => j > i && meme(j));
      for (let j = i - 3; j >= curseur; j--) {
        if (meme(j)) {
          tokens.splice(j, 2);
          i -= 2;
        }
      }
      if (derniere && cle === 'duree') evt.dur = { soit: nom, facteur };
      else if (derniere) evt.params[cle] = { soit: nom, facteur };
      tokens.splice(i - 1, 2);
      i -= 2;
    } else {
      if (cle || compose) throw new SyntaxError(`« ${nom} » est une hauteur, pas une durée`);
      if (evt.tire || evt.interroge || evt.rappel || evt.rappelAssocie || evt.rappelDiffere) {
        throw new SyntaxError(`« ${nom} » : cette ligne a déjà sa source de notes`);
      }
      notes.add(nom);
    }
    liees.add(nom);
  }
  if (liees.size > 0) evt.liees = [...liees];
  return notes;
}

// --------------------------------------------------------------------------------------------- mesure

function entendus(ecoute, ctx) {
  return ctx.joues.filter((e) => {
    if (e.halo || e.ecart?.collision || !SONORES.has(e.organe)) return false;
    if (ecoute.organe && e.organe !== ecoute.organe) return false;
    // La fenêtre [T1, T2[ ; un instant écrit autrement que ses bords (« 3t » pour « 1.2s ») est le même instant.
    return e.t >= ecoute.t1 - MEME_INSTANT_S && e.t < ecoute.t2 - MEME_INSTANT_S;
  });
}

// Le pouls : médiane des intervalles entre attaques successives. Moins de deux attaques : le temps du tempo.
export function mesurerPouls(instants, tempo) {
  const tries = [...instants].sort((a, b) => a - b);
  const attaques = [];
  // À trente millisecondes juste, deux attaques (2,03 − 2 vaut 0,02999… en virgule flottante : même instant).
  for (const t of tries) if (attaques.length === 0 || t - attaques[attaques.length - 1] >= FUSION_S - MEME_INSTANT_S) attaques.push(t);
  if (attaques.length < 2) return { valeur: 60 / tempo, attaques: attaques.length, repli: true };
  const intervalles = attaques.slice(1).map((t, i) => t - attaques[i]).sort((a, b) => a - b);
  const milieu = intervalles.length >> 1;
  const valeur = intervalles.length % 2 === 1 ? intervalles[milieu] : (intervalles[milieu - 1] + intervalles[milieu]) / 2;
  return { valeur, attaques: attaques.length, repli: false };
}

// La hauteur la plus fréquente, la plus grave en cas d'égalité : un degré s'il y a un tempérament, sinon une note.
export function mesurerHauteur(hauteursMidi, temperament) {
  const comptes = new Map();
  for (const midi of hauteursMidi) {
    const cle = temperament ? Math.round(((midi - temperament.reference.midiExact) * temperament.n) / (12 * temperament.etire)) : Math.round(midi);
    comptes.set(cle, (comptes.get(cle) ?? 0) + 1);
  }
  let valeur = null;
  for (const [cle, n] of comptes) {
    if (valeur === null || n > comptes.get(valeur) || (n === comptes.get(valeur) && cle < valeur)) valeur = cle;
  }
  return { valeur, attaques: hauteursMidi.length, repli: valeur === null };
}

// Avertissement né à la compilation : par le canal du compilateur s'il en offre un, sinon dans la liste de l'écoute.
function avertir(ctx, ligne, texte) {
  if (ctx.avertir) ctx.avertir(ligne, texte);
  else ctx.avertissementsEcoute.push({ ligne, message: `ligne ${ligne} : ${texte}` });
}

function mesurer(brut, ctx) {
  const ecoute = brut.ecoute;
  const sons = entendus(ecoute, ctx);
  const releve = { nom: ecoute.nom, mesure: ecoute.mesure, organe: ecoute.organe, t1: ecoute.t1, t2: ecoute.t2, ligne: brut.ligne };
  const fenetre = `entre ${ecoute.t1} s et ${ecoute.t2} s`;
  if (ecoute.mesure === 'pouls') {
    const m = mesurerPouls(sons.map((e) => e.t), brut.tempo || 72);
    if (m.repli) avertir(ctx, brut.ligne, `« ${ecoute.nom} » — moins de deux attaques ${fenetre} : le pouls est le temps du tempo`);
    ctx.liees.set(ecoute.nom, { mesure: 'pouls', valeur: m.valeur });
    ctx.ecoutes.push({ ...releve, valeur: m.valeur, unite: 's', attaques: m.attaques, ...(m.repli && { repli: true }), ...(ctx.monde && { monde: ctx.monde }) });
    return;
  }
  const m = mesurerHauteur(sons.flatMap((e) => (e.notes || []).map((n) => n.midi)), ctx.temperament);
  let note;
  if (ctx.temperament) {
    note = noteDuDegre(m.valeur ?? 0, ctx.temperament, ctx.versHz);
  } else {
    // Sans rien à entendre : le la du diapason.
    const midi = m.valeur ?? 69;
    note = { nom: ctx.nommer(midi), classe: ((midi % 12) + 12) % 12, octave: Math.floor(midi / 12) - 1, midi, midiExact: midi, cents: 0, hz: ctx.versHz(midi) };
  }
  if (m.repli) {
    // Un son sans note (un spectre à sa fondamentale, une cloche nue) a sonné, mais sa hauteur n'est pas lue : le dire.
    const muets = sons.filter((e) => !e.notes?.length);
    const organes = [...new Set(muets.map((e) => NOMS_AFFICHES[e.organe] ?? e.organe))].join(', ');
    const sansNote = muets.length === 0 ? '' : `, mais ${muets.length} son${muets.length > 1 ? 's' : ''} sans note (${organes}), dont l’écoute ne lit pas la hauteur`;
    avertir(ctx, brut.ligne, `« ${ecoute.nom} » — aucune note ${fenetre}${sansNote} : la hauteur est ${note.nom}`);
  }
  ctx.liees.set(ecoute.nom, { mesure: 'hauteur', note });
  ctx.ecoutes.push({
    ...releve,
    valeur: ctx.temperament ? note.degre : note.midi,
    unite: ctx.temperament ? '°' : 'midi',
    attaques: m.attaques,
    note: note.nom,
    hz: note.hz,
    ...(m.repli && { repli: true }),
    ...(ctx.monde && { monde: ctx.monde }),
  });
}

// --------------------------------------------------------------------------------------------- liaison

// Remplace, sur une ligne, les valeurs écoutées par ce qu'elles valent. L'identité de la ligne reste celle de ce
// qui est écrit (« _ecrit ») : la valeur mesurée change ce qui sonne, pas les tirages ni les écarts de la ligne.
function lier(brut, ctx) {
  // La lecture garantit que l'écoute précède ses emplois, dans le texte comme dans le temps. Si un arbre arrive
  // autrement fait, la ligne ne peut pas sonner — mais elle n'est jamais tue : on le dit, à sa ligne.
  const manquante = brut.liees.find((nom) => !ctx.liees.has(nom));
  if (manquante !== undefined) {
    avertir(ctx, brut.ligne, `« ${manquante} » n’est pas encore liée quand cette ligne est atteinte : la ligne n’est pas jouée`);
    return null;
  }
  const { ligne, ...ecrit } = brut;
  const duree = (v) => (v && typeof v === 'object' && v.soit !== undefined ? ctx.liees.get(v.soit).valeur * v.facteur : v);
  const note = (n) => (n && n.soit !== undefined ? { ...ctx.liees.get(n.soit).note } : n);
  const params = { ...brut.params };
  for (const cle of ['toutes', 'syllabe']) if (params[cle] !== undefined) params[cle] = duree(params[cle]);
  if (params.hauteur !== undefined) params.hauteur = note(params.hauteur);
  return {
    ...brut,
    dur: duree(brut.dur),
    notes: brut.notes.map(note),
    motif: Array.isArray(brut.motif) ? brut.motif.map(note) : brut.motif,
    params,
    liees: undefined,
    _ecrit: contenu(ecrit),
  };
}

// Traverse la partition : une écoute est consommée au moment où le compilateur l'atteint (tout ce qui est écrit
// au-dessus est alors compilé) ; une ligne qui emploie des valeurs écoutées repart avec ces valeurs.
export function* avecEcoutes(partition, ctx) {
  ctx.ecoutes = [];
  ctx.liees = new Map();
  ctx.avertissementsEcoute = [];
  for (const brut of partition) {
    if (brut.organe === 'ecoute') {
      mesurer(brut, ctx);
    } else if (brut.liees) {
      const liee = lier(brut, ctx);
      if (liee) yield liee;
    } else {
      yield brut;
    }
  }
}

export function journalEcoutes(ctx) {
  return ctx.ecoutes || [];
}
