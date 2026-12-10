// Mémoire associative de la langue 2 : ce qui suit dépend de ce qui ressemble, dans la mémoire.
//
//   mémoire thème = ré4 fa4 la4 sol4                          une mémoire écrite (branche concert)
//   mémoire trace = écoute corde de 0:30 à 0:36 toutes 0.5t   une mémoire captée : ce qui a réellement été joué, écarts compris
//   à 1:10 corde rappelle ~ fa4 la4 netteté 8                 on présente un indice ; la mémoire répond par ressemblance
//   à 2:40 corde rappelle ~ fa4 la4 netteté 0.6               même indice, mémoire brouillée : une chimère de souvenirs
//   … oubli 40s      les souvenirs qu'on n'a pas ravivés depuis longtemps s'effacent (fenêtre de contexte) :
//                    ils répondent moins, et ce qu'ils rendent revient troué — puis plus rien ne revient
//   … résumé 0.5     il ne reste que le squelette du souvenir : premier, dernier, sommets — le reste devient silence
//
// Le poids de chaque souvenir vaut softmax(netteté · ressemblance) : c'est l'équation d'une tête d'attention
// et celle des mémoires de Hopfield modernes. « netteté » est l'inverse d'une température : rappeler, c'est tirer.

import { creerPRNG, hashChaine } from '../hasard.js';
import { exp, entropie } from './exact.js';
import { identifiant } from './noyau.js';

// --------------------------------------------------------------------------------------------- lecture

// <organe> rappelle ~ <notes de l'indice> … : lu juste après l'organe.
export function lireRappelAssocie(tokens, curseur, lireNote, estParametre) {
  const indice = [];
  let fin = curseur + 2;
  while (fin < tokens.length && tokens[fin].type === 'mot' && !estParametre(tokens[fin])) {
    const note = lireNote(tokens[fin].valeur);
    if (!note) break;
    indice.push(note);
    fin++;
  }
  if (indice.length === 0) throw new SyntaxError('« rappelle ~ » attend un indice : une ou plusieurs notes (exemple : rappelle ~ fa4 la4)');
  return { indice, fin };
}

// <organe> rappelle <mémoire captée> [rétrograde] [transpose N] : résolu à la compilation, quand la mémoire existe.
export function lireRappelDiffere(tokens, curseur) {
  const nom = identifiant(tokens[curseur + 1]);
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
  return { rappelDiffere: { nom, retrograde, intervalle: intervalle ?? 0 }, fin };
}

// mémoire <nom> = écoute [<organe>] de <T1> à <T2> [toutes <D>]
export function lireCapture(tokens, organes, parserTemps, tempo) {
  const nom = identifiant(tokens[1]);
  let i = 4;
  let organe = null;
  if (tokens[i]?.type === 'mot' && tokens[i].valeur.toLowerCase() in organes) {
    organe = organes[tokens[i].valeur.toLowerCase()];
    i++;
  }
  const t1 = tokens[i]?.valeur?.toLowerCase() === 'de' ? parserTemps(tokens[i + 1]?.valeur, tempo) : null;
  const motA = tokens[i + 2]?.valeur?.toLowerCase();
  const t2 = motA === 'à' || motA === 'a' ? parserTemps(tokens[i + 3]?.valeur, tempo) : null;
  // Des instants et un pas finis : sans quoi le nombre de pas n'est pas un nombre, et rien ne peut être capté.
  if (t1 === null || t2 === null || !Number.isFinite(t1) || !Number.isFinite(t2) || !(t2 > t1)) {
    throw new SyntaxError(`mémoire captée « ${nom} » : attendu « écoute [organe] de <T1> à <T2> »`);
  }
  i += 4;
  let pas = 0.5 * (60 / tempo);
  if (tokens[i]?.valeur?.toLowerCase() === 'toutes') {
    pas = parserTemps(tokens[i + 1]?.valeur, tempo);
    i += 2;
  }
  if (!(pas > 0) || !Number.isFinite(pas)) throw new SyntaxError(`mémoire captée « ${nom} » : pas invalide après « toutes »`);
  if (i !== tokens.length) throw new SyntaxError(`mémoire captée « ${nom} » : « ${tokens[i].valeur} » inattendu`);
  const nombre = Math.round((t2 - t1) / pas);
  if (!(nombre <= 64)) throw new SyntaxError(`mémoire captée « ${nom} » : 64 pas au plus (ici ${nombre})`);
  return { nom, organe, t1, t2, pas };
}

// --------------------------------------------------------------------------------------------- ressemblance

// Ressemblance d'un indice à un souvenir, entre 0 et 1 : meilleure superposition de l'indice sur les notes
// du souvenir (silences ignorés). Une note exacte vaut 1 ; à un demi-ton, 0,61 ; à un ton, 0,14.
export function ressemblance(indice, motif) {
  const a = indice.map((n) => n.midiExact ?? n.midi);
  const b = motif.filter(Boolean).map((n) => n.midiExact ?? n.midi);
  if (a.length === 0 || b.length === 0) return 0;
  const [court, long] = a.length <= b.length ? [a, b] : [b, a];
  let meilleur = 0;
  for (let o = 0; o + court.length <= long.length; o++) {
    let s = 0;
    for (let k = 0; k < court.length; k++) {
      const d = court[k] - long[o + k];
      s += exp(-0.5 * d * d);
    }
    if (s > meilleur) meilleur = s;
  }
  return meilleur / court.length;
}

// Résumé d'un motif : on garde la proportion demandée de ses notes — la première, la dernière, la plus haute,
// la plus basse, puis les autres à intervalles réguliers. Le rythme est conservé : ce qu'on oublie devient silence.
export function resumer(motif, proportion) {
  const indices = motif.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
  const garder = Math.max(1, Math.min(indices.length, Math.ceil(proportion * indices.length - 1e-9)));
  if (garder >= indices.length) return motif;
  const hauteur = (i) => motif[i].midiExact ?? motif[i].midi;
  let haut = indices[0];
  let bas = indices[0];
  for (const i of indices) {
    if (hauteur(i) > hauteur(haut)) haut = i;
    if (hauteur(i) < hauteur(bas)) bas = i;
  }
  const ordre = [indices[0], indices[indices.length - 1], haut, bas];
  // puis les notes restantes, par dichotomie de la position (milieu, quarts…)
  const pas = [0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875];
  for (const f of pas) ordre.push(indices[Math.round(f * (indices.length - 1))]);
  for (const i of indices) ordre.push(i);
  const retenus = new Set();
  for (const i of ordre) {
    if (retenus.size >= garder) break;
    retenus.add(i);
  }
  return motif.map((n, i) => (retenus.has(i) ? n : null));
}

// --------------------------------------------------------------------------------------------- compilation

// Les réveils des mémoires : chaque instant où l'une d'elles est rappelée, tirée ou captée. Ils ne s'inscrivent pas
// dans l'ordre du temps : une ligne « tire … répète » est développée d'un coup, à l'instant où elle commence, et
// inscrit donc aussi ses tirages à venir ; une ligne déroulée après elle peut en inscrire de plus anciens. L'âge
// d'une mémoire se lit sur le plus récent des réveils qui ne dépassent pas l'instant demandé — jamais sur un réveil
// futur ; à défaut, sur le début de la pièce.
export function creerReveils() {
  const instants = new Map();
  return {
    set(nom, t) {
      if (!instants.has(nom)) instants.set(nom, []);
      instants.get(nom).push(t);
    },
    dernier(nom, t) {
      let dernier = 0;
      for (const instant of instants.get(nom) ?? []) if (instant <= t && instant > dernier) dernier = instant;
      return dernier;
    },
  };
}

// Capte ce qui a réellement sonné dans une fenêtre (écarts tirés compris) et en fait une mémoire.
// L'écoute a lieu à la fin de la fenêtre (t2), dans l'ordre du temps : tout ce qui a commencé avant est déjà compilé.
// La fenêtre est celle qui est écrite, de t1 (compris) à t2 (exclu), et se lit sur l'instant écrit de chaque note :
// un écart de temps tiré par le clinamen ne fait ni sortir une note écrite dedans, ni entrer une note écrite dehors.
// Chaque note va au pas le plus proche de l'instant où elle sonne ; sur un pas, la plus proche est retenue, et à
// distance égale celle de la ligne écrite la première.
export function capturer(capture, ctx) {
  const n = Math.max(1, Math.round((capture.t2 - capture.t1) / capture.pas));
  const motif = new Array(n).fill(null);
  const distance = new Array(n).fill(Infinity);
  const ligne = new Array(n).fill(Infinity);
  for (const e of ctx.joues) {
    if (!e.notes || e.notes.length === 0 || e.halo || e.ecart?.collision) continue;
    if (capture.organe && e.organe !== capture.organe) continue;
    const ecrit = e.tNominal ?? e.t;
    if (ecrit < capture.t1 || ecrit >= capture.t2) continue;
    const j = Math.max(0, Math.min(n - 1, Math.round((e.t - capture.t1) / capture.pas)));
    const d = Math.abs(e.t - (capture.t1 + j * capture.pas));
    if (d < distance[j] || (d === distance[j] && e.ligne < ligne[j])) {
      distance[j] = d;
      ligne[j] = e.ligne;
      const note = e.notes[0];
      const midi = Math.round(note.midi);
      motif[j] = { nom: note.nom, classe: ((midi % 12) + 12) % 12, octave: Math.floor(midi / 12) - 1, midi, midiExact: note.midi, cents: (note.midi - midi) * 100, hz: note.hz };
    }
  }
  ctx.memoires.set(capture.nom, motif);
  ctx.ravive.set(capture.nom, capture.t2);
  ctx.captures.push({ nom: capture.nom, t: capture.t2, notes: motif.filter(Boolean).length, pas: n });
}

function transposer(motif, intervalle, ctx) {
  if (!intervalle) return motif;
  return motif.map((n) => {
    if (!n) return n;
    const midi = n.midi + intervalle;
    const midiExact = (n.midiExact ?? n.midi) + intervalle;
    return { ...n, nom: ctx.nommer(midi), midi, midiExact, classe: ((midi % 12) + 12) % 12, octave: Math.floor(midi / 12) - 1, hz: ctx.versHz(midiExact) };
  });
}

// Transforme une ligne de rappel (par nom différé, ou par ressemblance) en un motif concret.
// Retourne null si la mémoire n'existe pas encore à cet instant (la ligne sonne avant la fin de l'écoute qui la
// capte, ou avant toute mémoire) : la ligne se tait, et la compilation le dit par un avertissement. Retourne null
// aussi, sans avertissement, quand l'oubli a tout effacé d'un rappel par ressemblance : le journal « rappels » le dit.
export function resoudreRappel(brut, ctx) {
  const { valDebut } = ctx;
  let motif;
  let meta = {};
  let dominant;
  let entree = null;

  if (brut.rappelDiffere) {
    const { nom, retrograde, intervalle } = brut.rappelDiffere;
    const source = ctx.memoires.get(nom);
    if (!source) {
      ctx.avertir(brut.ligne, `la mémoire « ${nom} » n’est pas encore captée à cet instant : la ligne se tait`);
      return null;
    }
    motif = transposer(source, intervalle, ctx).map((n) => (n ? { ...n } : null));
    // Ce qui a été capté n'est connu qu'ici : c'est ici que la transposition peut sortir de la tessiture.
    if (motif.some((n) => n && !(n.midiExact >= 0 && n.midiExact <= 127))) {
      ctx.avertir(brut.ligne, `la transposition de « ${nom} » sort de la tessiture MIDI 0–127 : la ligne se tait`);
      return null;
    }
    if (retrograde) motif.reverse();
    dominant = nom;
  } else {
    const noms = [...ctx.memoires.keys()];
    if (noms.length === 0) {
      ctx.avertir(brut.ligne, 'aucune mémoire à cet instant : la ligne se tait');
      return null;
    }
    const nettete = Math.max(0, valDebut(brut.params.nettete, 4));
    const oubli = brut.params.oubli;
    const scores = noms.map((nom) => ressemblance(brut.rappelAssocie.indice, ctx.memoires.get(nom)));
    const sMax = Math.max(...scores);
    // Qui répond : softmax(netteté · ressemblance), pondéré par l'oubli — exp(−âge / oubli) — puis ramené à 1.
    // Ces poids sont relatifs : ils disent laquelle des mémoires l'emporte, pas s'il en reste quelque chose.
    const ages = noms.map((nom) => Math.max(0, brut.t - ctx.ravive.dernier(nom, brut.t)));
    let poids = noms.map((nom, i) => exp(nettete * (scores[i] - sMax)) * (oubli > 0 ? exp(-ages[i] / oubli) : 1));
    let somme = poids.reduce((a, b) => a + b, 0);
    if (!(somme > 0)) {
      // Oubli très court devant l'âge : tous les poids se sont effondrés à zéro. La même loi, en logarithmes,
      // le plus lourd ramené à 1 — sans quoi 0/0, et c'est la mémoire la moins ressemblante qui répondrait.
      const logs = noms.map((nom, i) => nettete * (scores[i] - sMax) - (oubli > 0 ? ages[i] / oubli : 0));
      const lMax = Math.max(...logs);
      poids = logs.map((l) => exp(l - lMax));
      somme = poids.reduce((a, b) => a + b, 0);
    }
    poids = poids.map((p) => p / somme);
    let iMax = 0;
    for (let i = 1; i < poids.length; i++) if (poids[i] > poids[iMax]) iMax = i;
    dominant = noms[iMax];

    // Chaque position du souvenir est tirée parmi les mémoires, selon leur poids : netteté haute, rappel exact ;
    // netteté moyenne, chimère de souvenirs voisins ; netteté nulle, patchwork de tout ce qu'on sait.
    const longueur = ctx.memoires.get(dominant).length;
    const rang = ctx.rangRappel(brut._signature);
    const rng = creerPRNG(hashChaine(ctx.graine, ctx.monde, 'rappel', brut._signature, rang));
    motif = [];
    const provenance = [];
    const origine = [];
    for (let j = 0; j < longueur; j++) {
      const u = rng.next();
      let cumul = 0;
      let choisi = poids.length - 1;
      for (let i = 0; i < poids.length; i++) {
        cumul += poids[i];
        if (u < cumul) {
          choisi = i;
          break;
        }
      }
      const source = ctx.memoires.get(noms[choisi]);
      const note = j < source.length ? source[j] : null;
      motif.push(note ? { ...note } : null);
      provenance.push(noms[choisi]);
      origine.push(choisi);
    }

    // Ce qu'il en reste : avec « oubli » sur la ligne, chaque position ne survit qu'avec la probabilité
    // exp(−âge / oubli) de la mémoire dont elle vient. C'est l'effet absolu de l'oubli : le souvenir revient troué
    // (le rythme est gardé, ce qui est effacé devient silence), puis vide. Le sort des positions est tiré par un
    // générateur à part, une valeur par position : les tirages de provenance gardent leurs bits, et le sort d'une
    // position ne dépend pas de ses voisines. Sans « oubli », rien de ceci n'a lieu.
    let oubliees;
    if (oubli > 0) {
      const survie = ages.map((age) => exp(-age / oubli));
      const sort = creerPRNG(hashChaine(ctx.graine, ctx.monde, 'oubli', brut._signature, rang));
      oubliees = 0;
      for (let j = 0; j < longueur; j++) {
        const u = sort.next();
        if (motif[j] && !(u < survie[origine[j]])) {
          motif[j] = null;
          oubliees++;
        }
      }
    }
    const attention = noms.map((nom, i) => ({ memoire: nom, poids: poids[i], ressemblance: scores[i] }));
    meta = { attention };
    entree = {
      t: brut.t,
      ligne: brut.ligne,
      nettete,
      dominant,
      poids: attention,
      entropie: entropie(poids),
      fidelite: provenance.filter((nom) => nom === dominant).length / longueur,
      ...(oubli > 0 && { oubliees, notes: 0 }),
      ...(ctx.monde && { monde: ctx.monde }),
    };
    ctx.rappels.push(entree);
  }

  const proportion = valDebut(brut.params.resume, 1);
  if (proportion < 1) motif = resumer(motif, proportion);
  if (entree && 'oubliees' in entree) {
    entree.notes = motif.filter(Boolean).length;
    // L'oubli a tout effacé : rien ne répond. La ligne ne joue rien et ne ravive rien — on ne ravive pas ce que
    // l'on n'a pas retrouvé. Ce n'est pas un défaut de la partition : pas d'avertissement, le journal le dit.
    if (entree.notes === 0) return null;
  }
  ctx.ravive.set(dominant, brut.t);

  const params = {};
  for (const [k, v] of Object.entries(brut.params)) {
    if (['nettete', 'oubli', 'resume'].includes(k)) continue;
    params[k] = v && typeof v === 'object' ? { ...v } : v;
  }
  return {
    ...brut,
    motif,
    notes: [],
    rappel: dominant,
    rappelAssocie: undefined,
    rappelDiffere: undefined,
    _signature: undefined,
    params,
    _meta: meta,
  };
}
