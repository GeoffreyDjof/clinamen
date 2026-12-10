// Réseau de la langue 2 : un réseau de neurones qui apprend réellement pendant la pièce, et que l'on interroge.
//
//   tempérament 53 sur la3
//   réseau élève = prolonge                        il apprend à finir la phrase : deux degrés a, b, et le troisième
//                                                  qui continue le geste du même intervalle, (2b − a) mod 53
//   réseau élève = transpose                       il apprend la transposition, (a + b) mod 53
//   réseau élève = prolonge neurones 112 vues 0.3  112 neurones cachés ; il ne voit que 30 % des paires (a, b)
//
// Les deux leçons sont une seule forme, (α·a + β·b) mod p : « transpose » est α = β = 1, « prolonge » α = −1, β = 2.
// Modulo un nombre premier, a ↦ −a et b ↦ 2b sont des bijections : « prolonge » est le même problème que
// « transpose » à une permutation près des entrées, et s'apprend au même train.
//
//   à 1:00 corde  interroge élève vues question toutes 1.8s répète 40 époques 0→600 octave -1
//   à 1:00 verre  interroge élève vues réponse  toutes 1.8s répète 40 époques 0→600 halo 0.4
//   à 1:00 cloche interroge élève vues vérité   toutes 1.8s répète 40 époques 0→600 octave 1
//
// Une ligne « interroge » pose une question par pas. Une mesure a trois temps égaux : « question » joue le degré a
// puis le degré b ; au troisième temps, « réponse » joue un tirage dans la sortie du réseau et « vérité » le degré
// que la leçon attend. La question d'un pas ne dépend que du réseau, de l'ensemble (« vues » : les paires de
// l'entraînement ; « inédites » : les autres) et de l'instant : trois lignes de rôles différents posées aux mêmes
// instants parlent donc de la même paire. Le pas r interroge le réseau tel qu'il était à l'époque E_r (la rampe
// « époques », arrondie) : la pièce avance, le réseau apprend.
//
// Le tour sans maître :
//
//   à 2:00 verre interroge élève seul depuis 0° 3° toutes 0.5s époques 400 température 0
//
// L'élève reçoit deux degrés, d1 et d2, et joue la suite ; puis sa réponse devient la moitié de la question
// suivante : (d2, r), puis (r, r′)… Une note par pas, « répète » fois (sans « répète » : p − 1 fois, le tour).
// Un élève qui a compris « prolonge » marche à intervalle constant d2 − d1 ; le nombre de degrés étant premier,
// il passe par tous et sa (p − 1)-ième réponse retombe sur d1 : le cercle se ferme — p pas en tout, dont le
// premier, de d1 à d2, lui est donné. Un élève qui récite déraille au premier couple qu'il n'a jamais vu.
// Le tour se lit à température nulle : à T = 1, une justesse de 99,5 % par pas ne le referme que trois fois sur quatre.
//
// Échelle de lecture (elle fait partie du mot). La sortie f_q du réseau vaut à peu près 1 sur la bonne réponse et
// 0 ailleurs : lue telle quelle, à T = 1, la bonne réponse n'aurait que quelques chances sur cent. Les poids des
// possibles sont donc w_q = exp((f_q − max f) / 0,1), puis la ligne tire comme toute ligne « tire » :
// boltzmann(w, T), T = « température » de la ligne ou clinamen(t) / étalon, puis « noyau » et « halo ».
// Rapporter les poids à la plus grande sortie interdit tout débordement, même si le réseau n'a rien appris.
//
// Le réseau : une couche cachée à activation quadratique, f = W·(U[a] + V[b])², perte quadratique sur une cible
// « un parmi p », AdamW par lot complet. Tout l'apprentissage n'emploie que + − × ÷ et la racine carrée :
// pour une graine donnée, les poids sont les mêmes au bit dans tous les moteurs.

import { creerPRNG, hashChaine } from '../hasard.js';
import { exp } from './exact.js';
import { contenu, deroulerTirage, identifiant } from './noyau.js';
import { midiDuDegre, noteDuDegre } from './temperament.js';

// --------------------------------------------------------------------------------------------- entraîneur

// Fabrique de l'entraîneur. AUTONOME : cette fonction ne lit rien hors d'elle-même — ni import, ni constante du
// module — parce que son texte sert aussi de corps au Web Worker qui apprend hors du fil principal. La voie
// synchrone, la voie par tranches et le worker exécutent ainsi exactement le même code, donc les mêmes opérations
// dans le même ordre. La description d'un réseau (germe, tailles, hyperparamètres) lui est passée en entier.
export function fabriqueReseau() {
  const compteurs = { gradients: 0, evaluations: 0, lectures: 0 };

  // mulberry32, le générateur de hasard.js (les deux suites sont comparées par un test).
  function suite(germe) {
    let etat = germe >>> 0;
    return function () {
      etat = (etat + 0x6d2b79f5) >>> 0;
      let t = Math.imul(etat ^ (etat >>> 15), 1 | etat);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Une entrée porte tout l'état d'un réseau : ses paires, ses poids de départ, le front de l'entraînement
  // (poids, moments de l'optimiseur, gradient de l'époque entamée), les instantanés des époques demandées
  // et les époques qu'il reste à atteindre.
  function creerEntree(desc) {
    const p = desc.p;
    const N = desc.neurones;
    const taille = N * p;
    const tirer = suite(desc.germe);
    // Toutes les paires (a, b), numérotées a·p + b, mélangées par le germe, puis coupées : les premières sont
    // vues à l'entraînement, les autres ne le seront jamais.
    const ordre = new Uint16Array(p * p);
    for (let i = 0; i < ordre.length; i++) ordre[i] = i;
    for (let i = ordre.length - 1; i > 0; i--) {
      const j = Math.floor(tirer() * (i + 1));
      const x = ordre[i];
      ordre[i] = ordre[j];
      ordre[j] = x;
    }
    // Trois matrices N × p rangées bout à bout : U (degré a → neurone), V (degré b → neurone), W (neurone → sortie).
    const initiaux = new Float64Array(3 * taille);
    const amplitude = desc.initialisation / Math.sqrt(N);
    for (let i = 0; i < initiaux.length; i++) initiaux[i] = (2 * tirer() - 1) * amplitude;
    return {
      desc,
      p,
      N,
      taille,
      ordre,
      // La leçon : la cible de la paire (a, b) est (α·a + β·b) mod p. Sans mention, la transposition.
      alpha: desc.alpha === undefined ? 1 : desc.alpha,
      beta: desc.beta === undefined ? 1 : desc.beta,
      nVues: Math.round(desc.vues * ordre.length),
      initiaux,
      front: null,
      mesure: null,
      cibles: [],
      instantanes: new Map(),
      h: new Float64Array(N),
      z: new Float64Array(N),
      f: new Float64Array(p),
    };
  }

  function nouveauFront(e) {
    const n = 3 * e.taille;
    return {
      epoque: 0,
      poids: e.initiaux.slice(),
      m1: new Float64Array(n),
      m2: new Float64Array(n),
      gradient: new Float64Array(n),
      c1: 1,
      c2: 1,
      paire: 0,
    };
  }

  // Ce que la leçon attend pour la paire (a, b) : un degré entre 0 et p − 1.
  function cible(e, a, b) {
    return (((e.alpha * a + e.beta * b) % e.p) + e.p) % e.p;
  }

  // Sortie du réseau pour la paire (a, b), avec les poids donnés : f_q = Σ_k W[k, q] · (U[k, a] + V[k, b])².
  function passeAvant(e, poids, a, b) {
    const p = e.p;
    const N = e.N;
    const T = e.taille;
    const f = e.f;
    const h = e.h;
    const z = e.z;
    for (let q = 0; q < p; q++) f[q] = 0;
    for (let k = 0; k < N; k++) {
      const base = k * p;
      const zk = poids[base + a] + poids[T + base + b];
      z[k] = zk;
      const hk = zk * zk;
      h[k] = hk;
      const sortie = 2 * T + base;
      for (let q = 0; q < p; q++) f[q] += poids[sortie + q] * hk;
    }
    return f;
  }

  // Fait avancer l'époque entamée, paire après paire, jusqu'à l'échéance. Tant que le gradient n'est pas complet,
  // les poids ne bougent pas : on peut s'arrêter entre deux paires et reprendre sans rien changer au résultat.
  // Rend true quand l'époque est finie (poids mis à jour).
  function avancerEpoque(e, echeance) {
    const fr = e.front;
    const d = e.desc;
    const p = e.p;
    const N = e.N;
    const T = e.taille;
    const poids = fr.poids;
    const gradient = fr.gradient;
    const h = e.h;
    const z = e.z;
    const n = e.nVues;
    const inv = 1 / n;
    const borne = echeance !== Infinity;
    let i = fr.paire;
    if (i === 0) gradient.fill(0);
    while (i < n) {
      const paire = e.ordre[i];
      const b = paire % p;
      const a = (paire - b) / p;
      const f = passeAvant(e, poids, a, b);
      const but = cible(e, a, b);
      for (let q = 0; q < p; q++) f[q] = (f[q] - (q === but ? 1 : 0)) * inv;
      for (let k = 0; k < N; k++) {
        const base = k * p;
        const sortie = 2 * T + base;
        const hk = h[k];
        let g = 0;
        for (let q = 0; q < p; q++) {
          const ecart = f[q];
          g += poids[sortie + q] * ecart;
          gradient[sortie + q] += ecart * hk;
        }
        const dz = g * 2 * z[k];
        gradient[base + a] += dz;
        gradient[T + base + b] += dz;
      }
      i++;
      compteurs.gradients++;
      if (borne && (i & 3) === 0 && performance.now() >= echeance) break;
    }
    fr.paire = i;
    if (i < n) return false;
    // AdamW ; les puissances β^t sont tenues à jour par produit.
    fr.epoque++;
    fr.c1 *= d.beta1;
    fr.c2 *= d.beta2;
    const corr1 = 1 - fr.c1;
    const corr2 = 1 - fr.c2;
    const m1 = fr.m1;
    const m2 = fr.m2;
    for (let j = 0; j < poids.length; j++) {
      const g = gradient[j];
      m1[j] = d.beta1 * m1[j] + (1 - d.beta1) * g;
      m2[j] = d.beta2 * m2[j] + (1 - d.beta2) * g * g;
      poids[j] -= d.pas * ((m1[j] / corr1) / (Math.sqrt(m2[j] / corr2) + d.epsilon) + d.decroissance * poids[j]);
    }
    fr.paire = 0;
    return true;
  }

  // Empreinte des poids : deux hachages FNV-1a de 32 bits sur leurs octets.
  function empreinte(poids) {
    const octets = new Uint8Array(poids.buffer, poids.byteOffset, poids.byteLength);
    let h1 = 2166136261;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < octets.length; i++) {
      h1 = Math.imul(h1 ^ octets[i], 16777619) >>> 0;
      h2 = Math.imul(h2 ^ octets[i], 0x01000193) >>> 0;
      h2 = (h2 ^ (h2 >>> 13)) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  // Mesure d'un instantané : justesse (réponse préférée = bonne réponse) sur les paires vues, puis sur les inédites.
  // Elle aussi s'interrompt entre deux paires.
  function avancerMesure(e, echeance) {
    const m = e.mesure;
    const p = e.p;
    const total = e.ordre.length;
    const borne = echeance !== Infinity;
    let i = m.paire;
    while (i < total) {
      const paire = e.ordre[i];
      const b = paire % p;
      const a = (paire - b) / p;
      const f = passeAvant(e, m.poids, a, b);
      let prefere = 0;
      for (let q = 1; q < p; q++) if (f[q] > f[prefere]) prefere = q;
      if (prefere === cible(e, a, b)) {
        if (i < e.nVues) m.justesVues++;
        else m.justesInedites++;
      }
      i++;
      compteurs.evaluations++;
      if (borne && (i & 7) === 0 && performance.now() >= echeance) break;
    }
    m.paire = i;
    if (i < total) return false;
    const instantane = {
      poids: m.poids,
      justesse: { vues: m.justesVues / e.nVues, inedites: m.justesInedites / (total - e.nVues) },
      empreinte: empreinte(m.poids),
    };
    e.instantanes.set(m.epoque, instantane);
    const rang = e.cibles.indexOf(m.epoque);
    if (rang >= 0) e.cibles.splice(rang, 1);
    e.mesure = null;
    if (e.surInstantane) e.surInstantane(m.epoque, instantane);
    return true;
  }

  // Demande des époques : celles qui ne sont pas mémorisées deviennent LES cibles. Une demande remplace la
  // précédente : ce qu'une demande abandonnée attendait encore n'est plus dû à personne (sans quoi la compilation
  // suivante finirait, sur le fil principal, l'apprentissage qu'on vient d'abandonner). Si le réseau devait
  // garder plus d'instantanés que son plafond, on ne garde que ce qui est demandé maintenant.
  function demander(e, epoques, plafond) {
    const demandees = new Set(epoques);
    if (plafond) {
      const tout = new Set(epoques);
      e.instantanes.forEach((_, k) => tout.add(k));
      if (tout.size > plafond) {
        Array.from(e.instantanes.keys()).forEach((k) => {
          if (!demandees.has(k)) e.instantanes.delete(k);
        });
      }
    }
    e.cibles = Array.from(demandees).filter((k) => !e.instantanes.has(k)).sort((x, y) => x - y);
    if (e.mesure && !demandees.has(e.mesure.epoque)) e.mesure = null;
  }

  // L'automate : il avance vers la plus petite époque demandée, jusqu'à l'échéance (en millisecondes de
  // performance.now() ; sans échéance, jusqu'au bout). Une époque déjà dépassée par le front et non mémorisée
  // se recalcule depuis zéro. Rend true quand il ne reste rien à apprendre.
  function avancer(e, echeance) {
    if (echeance === undefined) echeance = Infinity;
    for (;;) {
      if (e.mesure) {
        if (!avancerMesure(e, echeance)) return false;
        continue;
      }
      if (e.cibles.length === 0) return true;
      const cible = e.cibles[0];
      if (!e.front || cible < e.front.epoque) e.front = nouveauFront(e);
      if (e.front.epoque === cible) {
        e.mesure = { epoque: cible, poids: e.front.poids.slice(), paire: 0, justesVues: 0, justesInedites: 0 };
        continue;
      }
      if (!avancerEpoque(e, echeance)) return false;
      // Entre deux époques aussi : une époque de quatre paires ou moins ne regarde jamais l'heure.
      if (echeance !== Infinity && performance.now() >= echeance) return false;
    }
  }

  // Sortie du réseau tel qu'il était à une époque mémorisée (copie : le tampon de travail est réemployé).
  function sortie(e, epoque, a, b) {
    compteurs.lectures++;
    return Float64Array.from(passeAvant(e, e.instantanes.get(epoque).poids, a, b));
  }

  return { creerEntree, demander, avancer, sortie, cible, empreinte, suite, compteurs };
}

// --------------------------------------------------------------------------------------------- réglages et cache

// Régime par défaut, mesuré sur trente graines à 53 degrés : avec 112 neurones et 30 % de paires vues, le réseau
// sait par cœur vers l'époque 20 (justesse sur les paires vues), puis comprend entre les époques 195 et 285
// (justesse sur les paires jamais vues). À 64 neurones la seconde transition est fragile et la sortie trop molle
// pour l'échelle de lecture. Ces valeurs entrent dans l'identité d'un réseau : les changer change tous les poids.
export const HYPER = Object.freeze({ beta1: 0.9, beta2: 0.98, epsilon: 1e-8, pas: 0.02, decroissance: 0.3, initialisation: 0.5 });
export const ECHELLE_LECTURE = 0.1;
export const BORNES = Object.freeze({
  degres: [5, 97],
  neurones: [8, 256],
  neuronesDefaut: 112,
  vues: [0.1, 0.9],
  vuesDefaut: 0.3,
  epoque: 5000,
  reseaux: 3,
});

// Nombre d'époques distinctes qu'une partition peut interroger sur un réseau : ses instantanés (trois matrices
// de N × p nombres chacun) tiennent dans 32 Mio — 235 époques à la taille par défaut, 56 à la plus grande —,
// entre 32 et 512.
export function plafondEpoques(neurones, p) {
  return Math.max(32, Math.min(512, Math.floor((32 * 1048576) / (24 * neurones * p))));
}

const machine = fabriqueReseau();
// Les réseaux appris, par description complète ; l'ordre d'insertion est l'ordre d'usage.
const cache = new Map();

export const compteurs = machine.compteurs;

// Les leçons : la cible de la paire (a, b) est (α·a + β·b) mod p. La langue n'ouvre pas d'autres coefficients.
export const LECONS = Object.freeze({ transpose: Object.freeze([1, 1]), prolonge: Object.freeze([-1, 2]) });

// Description complète d'un réseau. Le germe ne dépend que de la graine et du nom : deux leçons données au même
// élève partent des mêmes poids et voient les mêmes paires.
export function decrire(graine, nom, { tache = 'transpose', neurones, vues }, p) {
  const [alpha, beta] = LECONS[tache];
  return { graine, nom, germe: hashChaine(graine, 'réseau', nom), p, tache, alpha, beta, neurones, vues, ...HYPER };
}

function cleDe(d) {
  return JSON.stringify([d.graine, d.nom, d.alpha, d.beta, d.p, d.neurones, d.vues, d.beta1, d.beta2, d.epsilon, d.pas, d.decroissance, d.initialisation]);
}

// L'entrée du cache pour cette description, créée au besoin. Le cache garde autant de réseaux qu'une partition
// peut en déclarer ; au-delà, le moins récemment employé s'en va.
export function obtenir(desc) {
  const cle = cleDe(desc);
  let entree = cache.get(cle);
  if (entree) cache.delete(cle);
  else entree = machine.creerEntree(desc);
  cache.set(cle, entree);
  while (cache.size > BORNES.reseaux) cache.delete(cache.keys().next().value);
  return entree;
}

// L'entrée du cache pour cette description, si elle existe — sans la créer ni rien déplacer : une simple sonde
// (« reste-t-il à apprendre ? ») ne doit chasser aucun réseau du cache.
export function consulter(desc) {
  return cache.get(cleDe(desc)) ?? null;
}

export function viderReseaux() {
  cache.clear();
}

// Demande des époques à un réseau ; rend l'entrée, qu'il reste à faire avancer.
export function demander(desc, epoques) {
  const entree = obtenir(desc);
  machine.demander(entree, epoques, plafondEpoques(desc.neurones, desc.p));
  return entree;
}

export function avancer(entree, echeance) {
  return machine.avancer(entree, echeance);
}

// Range dans le cache un instantané appris ailleurs (par le worker) ; rien à faire s'il y est déjà. Une mesure de la
// même époque entamée ici (des tranches arrêtées) n'a plus d'objet : sans quoi la compilation suivante la finirait.
export function ranger(desc, epoque, instantane) {
  const entree = obtenir(desc);
  if (!entree.instantanes.has(epoque)) entree.instantanes.set(epoque, instantane);
  entree.cibles = entree.cibles.filter((e) => e !== epoque);
  if (entree.mesure && entree.mesure.epoque === epoque) entree.mesure = null;
}

// Adopte un front appris ailleurs s'il est allé plus loin que le nôtre : une époque plus tardive le prolongera.
export function adopter(desc, front) {
  const entree = obtenir(desc);
  if (front && (!entree.front || front.epoque > entree.front.epoque)) entree.front = front;
}

// Sortie du réseau tel qu'il était à une époque mémorisée, pour la paire (a, b).
export function sortie(entree, epoque, a, b) {
  return machine.sortie(entree, epoque, a, b);
}

// Ce que la leçon de ce réseau attend pour la paire (a, b).
export function cible(entree, a, b) {
  return machine.cible(entree, a, b);
}

// Les réseaux qu'une liste de lignes interroge, avec toutes les époques qu'elles demanderont. La compilation et
// l'apprentissage préalable passent tous deux par ici : ce qui est appris d'avance est ce qui sera demandé.
export function reseauxInterroges(evenements, graine, temperament) {
  const reseaux = new Map();
  for (const evt of evenements) {
    if (!evt.interroge || !temperament) continue;
    const { nom } = evt.interroge;
    if (!reseaux.has(nom)) reseaux.set(nom, { desc: decrire(graine, nom, evt.interroge.reseau, temperament.n), epoques: new Set() });
    for (const epoque of epoquesDeLigne(evt)) reseaux.get(nom).epoques.add(epoque);
  }
  for (const r of reseaux.values()) r.epoques = [...r.epoques].sort((a, b) => a - b);
  return reseaux;
}

// --------------------------------------------------------------------------------------------- lecture

const SEUL = 'seul';
const ENSEMBLES = { vues: 'vues', inédites: 'inédites', inedites: 'inédites' };
const ROLES = { question: 'question', réponse: 'réponse', reponse: 'réponse', vérité: 'vérité', verite: 'vérité' };

function entier(token, min, max) {
  const v = token?.type === 'mot' && /^[+-]?\d+$/.test(token.valeur) ? parseInt(token.valeur, 10) : null;
  return v !== null && v >= min && v <= max ? v : null;
}

// réseau <nom> = prolonge|transpose [neurones N] [vues f]
export function lireReseau(tokens, etat, meta, lireNote, estParametre, parserNombre) {
  const nom = identifiant(tokens[1]);
  if (lireNote(nom) || estParametre(tokens[1])) throw new SyntaxError("le nom d'un réseau doit être distinct des notes et des paramètres");
  if (etat.nomPris(nom)) throw new SyntaxError(`nom déjà déclaré « ${nom} »`);
  if (meta.mondes === 2) throw new SyntaxError('un réseau ne s’emploie pas avec « mondes 2 » : il n’y a qu’un apprentissage');
  if (!meta.temperament) throw new SyntaxError('un réseau se déclare après un tempérament (exemple : tempérament 53 sur la3)');
  const p = meta.temperament.n;
  if (p < BORNES.degres[0] || p > BORNES.degres[1]) {
    throw new SyntaxError(`un réseau apprend sur ${BORNES.degres[0]} à ${BORNES.degres[1]} degrés (ce tempérament en compte ${p})`);
  }
  const tache = tokens[3]?.type === 'mot' ? tokens[3].valeur.toLowerCase() : '';
  if (tokens[2]?.type !== 'mot' || tokens[2].valeur !== '=' || !Object.hasOwn(LECONS, tache)) {
    throw new SyntaxError(`réseau « ${nom} » : attendu « réseau ${nom} = transpose » ou « réseau ${nom} = prolonge » (les deux leçons connues)`);
  }
  let neurones = BORNES.neuronesDefaut;
  let vues = BORNES.vuesDefaut;
  for (let i = 4; i < tokens.length; i += 2) {
    const mot = tokens[i].type === 'mot' ? tokens[i].valeur.toLowerCase() : null;
    if (mot === 'neurones') {
      neurones = entier(tokens[i + 1], BORNES.neurones[0], BORNES.neurones[1]);
      if (neurones === null) throw new SyntaxError(`nombre entier de neurones attendu entre ${BORNES.neurones[0]} et ${BORNES.neurones[1]}`);
    } else if (mot === 'vues') {
      vues = tokens[i + 1]?.type === 'mot' ? parserNombre(tokens[i + 1].valeur) : null;
      if (vues === null || !(vues >= BORNES.vues[0] && vues <= BORNES.vues[1])) {
        throw new SyntaxError(`part des paires vues attendue entre ${BORNES.vues[0]} et ${BORNES.vues[1]} (exemple : vues 0.3)`);
      }
    } else {
      throw new SyntaxError(`« ${tokens[i].valeur} » inattendu dans le réseau « ${nom} »`);
    }
  }
  if (etat.reseaux.size >= BORNES.reseaux) throw new SyntaxError(`${BORNES.reseaux} réseaux au plus par partition`);
  const declaration = { tache, neurones, vues };
  etat.reseaux.set(nom, { ...declaration, epoques: new Set() });
  // La déclaration voyage avec l'en-tête, comme le tempérament.
  meta.reseaux = [...(meta.reseaux || []), [nom, declaration]];
}

function retirer(tokens, depuis, mots) {
  const i = tokens.findIndex((tok, k) => k >= depuis && tok.type === 'mot' && mots.includes(tok.valeur.toLowerCase()));
  if (i < 0) return undefined;
  const [, valeur] = tokens.splice(i, 2);
  return valeur ?? null;
}

// <organe> interroge <nom> vues|inédites question|réponse|vérité … époques E|E0→E1 [octave k]
// <organe> interroge <nom> seul depuis <d1> <d2> … époques E [octave k]
// Lu juste après l'organe. « époques » et « octave », propres à ce mot, sont retirés de la ligne ; le reste
// (toutes, répète, température, noyau, halo, force, pan…) est lu comme sur toute autre ligne.
export function lireInterroge(tokens, curseur, etat, organeAHauteurs, dejaSource, lireNote, parserRampe) {
  if (!organeAHauteurs) throw new SyntaxError('une interrogation se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)');
  if (dejaSource) throw new SyntaxError('choisir une seule source de notes : « tire » ou « interroge »');
  const nom = identifiant(tokens[curseur + 1]);
  const reseau = etat.reseaux.get(nom);
  if (!reseau) throw new SyntaxError(`réseau inconnu « ${nom} »`);
  const mot = (i) => (tokens[i]?.type === 'mot' ? tokens[i].valeur.toLowerCase() : '');
  const p = etat.temperament().n;
  const seul = mot(curseur + 2) === SEUL;
  let ensemble = SEUL;
  let role = SEUL;
  let depart = null;
  if (seul) {
    // Le tour sans maître : deux degrés de départ, ramenés sur l'horloge des p degrés.
    const degre = (i) => (tokens[i]?.type === 'mot' ? lireNote(tokens[i].valeur)?.degre : undefined);
    depart = [degre(curseur + 4), degre(curseur + 5)];
    if (mot(curseur + 3) !== 'depuis' || depart.some((d) => d === undefined)) {
      throw new SyntaxError(`attendu « interroge ${nom} seul depuis <d1> <d2> », deux degrés (exemple : interroge ${nom} seul depuis 0° 3° époques 400)`);
    }
    depart = depart.map((d) => ((d % p) + p) % p);
    // Un départ que la leçon laisse sur place (sous « prolonge » : deux fois le même degré, l'intervalle nul).
    const [alpha, beta] = LECONS[reseau.tache];
    const [d1, d2] = depart;
    if (d1 === d2 && ((((alpha + beta) * d1) % p) + p) % p === d1) {
      throw new SyntaxError(`« seul » depuis ${d1}° ${d2}° : la leçon y répond toujours ${d1}°, le tour ne serait qu’une note répétée (partir de deux degrés différents)`);
    }
  } else {
    ensemble = Object.hasOwn(ENSEMBLES, mot(curseur + 2)) ? ENSEMBLES[mot(curseur + 2)] : undefined;
    role = Object.hasOwn(ROLES, mot(curseur + 3)) ? ROLES[mot(curseur + 3)] : undefined;
    if (!ensemble || !role) {
      throw new SyntaxError(`attendu « interroge ${nom} vues|inédites question|réponse|vérité » ou « interroge ${nom} seul depuis <d1> <d2> » (exemple : interroge ${nom} inédites réponse époques 0→600)`);
    }
  }
  const fin = curseur + (seul ? 6 : 4);
  for (let i = fin; i < tokens.length; i++) {
    const m = mot(i);
    if (['motif', 'sur', 'tire', 'rappelle', 'interroge'].includes(m) || (tokens[i].type === 'mot' && lireNote(tokens[i].valeur))) {
      throw new SyntaxError('une interrogation est sa seule source de notes (placer « interroge nom » juste après l’organe)');
    }
    if (['génération', 'generation', 'échantillon', 'echantillon', 'surprise'].includes(m)) {
      throw new SyntaxError(`« ${tokens[i].valeur} » ne s’emploie qu’avec « tire »`);
    }
    if (m === 'fondamentale') {
      throw new SyntaxError('« fondamentale » fixerait la hauteur du spectre : une interrogation est sa seule source de notes');
    }
    if ((m === 'dévie' || m === 'devie') && parserRampe(tokens[i + 1]?.valeur) !== 0) {
      throw new SyntaxError('« dévie » n’a pas cours sur une ligne « interroge » : les degrés y sont tenus exacts');
    }
  }
  const brutEpoques = retirer(tokens, fin, ['époques', 'epoques']);
  const epoques = brutEpoques?.type === 'mot' ? parserRampe(brutEpoques.valeur) : null;
  const bornes = epoques !== null && typeof epoques === 'object' ? [epoques.de, epoques.a] : [epoques];
  if (epoques === null || bornes.some((e) => !(e >= 0 && e <= BORNES.epoque))) {
    throw new SyntaxError(`« interroge » attend « époques E » ou « époques E0→E1 », entre 0 et ${BORNES.epoque} (exemple : époques 0→600)`);
  }
  if (seul && bornes.length > 1) {
    throw new SyntaxError('« seul » se fait à un seul âge du réseau : « époques E », sans rampe (l’élève ne change pas en cours de tour)');
  }
  let octave = 0;
  const brutOctave = retirer(tokens, fin, ['octave']);
  if (brutOctave !== undefined) {
    octave = entier(brutOctave, -3, 3);
    if (octave === null) throw new SyntaxError('« octave » attend un entier entre -3 et 3');
  }
  // La ligne joue les degrés 0 à p − 1, décalés de son octave : comme un degré écrit, ils sonnent dans la tessiture
  // MIDI 0–127, ou la ligne le dit (on nomme le plus aigu qui dépasse, sinon le plus grave).
  const grave = octave * p;
  const aigu = grave + p - 1;
  const hors = midiDuDegre(aigu, etat.temperament()) > 127 ? aigu : midiDuDegre(grave, etat.temperament()) < 0 ? grave : null;
  if (hors !== null) throw new SyntaxError(`degré « ${hors}° » hors de la tessiture MIDI 0–127 : « interroge ${nom} » le jouerait à l’octave ${octave}`);
  const interroge = {
    nom, ensemble, role, ...(seul && { depart }), epoques: seul ? Math.round(bornes[0]) : epoques, octave,
    reseau: { tache: reseau.tache, neurones: reseau.neurones, vues: reseau.vues },
  };
  // Plafond d'époques distinctes : il borne la mémoire des instantanés, et se dit ici plutôt qu'à l'écoute.
  // (Écrit deux fois, « répète » garde sa dernière valeur : c'est elle qui compte ici aussi.)
  let iRepete = -1;
  for (let i = fin; i < tokens.length; i++) if (['répète', 'repete'].includes(mot(i))) iRepete = i;
  const repete = iRepete >= 0 ? parserRampe(tokens[iRepete + 1]?.valeur) : 1;
  for (const e of epoquesDeLigne({ interroge, params: { repete: repete ?? 1 } })) reseau.epoques.add(e);
  const plafond = plafondEpoques(reseau.neurones, p);
  if (reseau.epoques.size > plafond) {
    throw new SyntaxError(`trop d’époques distinctes interrogées sur « ${nom} » (${plafond} au plus pour un réseau de cette taille)`);
  }
  return { interroge, fin };
}

// --------------------------------------------------------------------------------------------- interrogation

function debut(v, defaut) {
  if (v === undefined || v === null) return defaut;
  return typeof v === 'object' && 'de' in v ? v.de : v;
}

function nombreDePas(evt, defaut = 1) {
  return Math.max(1, Math.min(256, Math.round(debut(evt.params.repete, defaut))));
}

// L'époque du pas r d'une ligne de n pas. La rampe se calcule sur des entiers (de·(n − 1 − r) + à·r, puis la
// division) : montante ou descendante, elle passe par les mêmes époques.
function epoqueDuPas(epoques, r, n) {
  const e = typeof epoques === 'object' && n > 1 ? (epoques.de * (n - 1 - r) + epoques.a * r) / (n - 1) : typeof epoques === 'object' ? epoques.de : epoques;
  return Math.max(0, Math.min(BORNES.epoque, Math.round(e)));
}

// Les époques qu'une ligne « interroge » demandera, une par pas.
export function epoquesDeLigne(evt) {
  const n = nombreDePas(evt);
  return Array.from({ length: n }, (_, r) => epoqueDuPas(evt.interroge.epoques, r, n));
}

// Échelle de lecture : w_q = exp((f_q − max f) / 0,1). La plus grande sortie pèse 1, les autres moins : rien ne
// peut déborder. Une sortie qui ne serait pas un nombre fini pèse 0 ; si aucune ne l'est, tout se vaut.
export function poidsDeLecture(sortie) {
  let max = -Infinity;
  for (const v of sortie) if (Number.isFinite(v) && v > max) max = v;
  if (max === -Infinity) return Array.from(sortie, () => 1);
  return Array.from(sortie, (v) => (Number.isFinite(v) ? exp((v - max) / ECHELLE_LECTURE) : 0));
}

// Prépare les réseaux d'une compilation : toutes les époques que la partition interrogera sont demandées d'un
// coup, et apprises ici si elles ne le sont pas déjà (synchrone : c'est « apprendre » qui évite l'attente).
export function preparerReseaux(partition, ctx) {
  ctx.interrogations = [];
  ctx.tours = [];
  ctx.reseaux = reseauxInterroges(partition, ctx.graine, ctx.temperament);
  for (const r of ctx.reseaux.values()) {
    r.entree = demander(r.desc, r.epoques);
    avancer(r.entree);
    r.interrogees = new Map();
  }
}

// Paramètres sonores d'un pas. Comme pour « tire » : une ligne de plusieurs pas est un processus, ses rampes
// s'étalent sur toute sa durée. « dévie 0 » est imposé : un degré de 53 vaut 22,6 cents, un écart de clinamen le
// rendrait illisible.
function parametresDuPas(brut, ctx, repete, frac) {
  const figer = (v) => (repete > 1 && v && typeof v === 'object' && 'de' in v && typeof v.de === 'number' ? ctx.evalRampe(v, frac, 0) : v);
  const params = {};
  for (const [k, v] of Object.entries(brut.params)) {
    if (['repete', 'toutes', 'noyau', 'halo', 'temperature'].includes(k)) continue;
    params[k] = k === 'filtre' && v ? { ...v, freq: figer(v.freq) } : figer(v && typeof v === 'object' ? { ...v } : v);
  }
  params.devie = 0;
  return params;
}

// La réponse du réseau à la paire (a, b) est un tirage : le réseau écrit ses possibles, et la ligne en tire un —
// par la machinerie de « tire » elle-même (température, noyau, halo, journal des tirages). Générateur : il donne
// les événements (la réponse et ses fantômes) et rend le tirage, avec la loi réellement tirée.
// Identité du tirage : la ligne « interroge » telle qu'elle est écrite (octave comprise, et sans les valeurs
// écoutées qu'elle emploie), et le numéro du pas. Deux lignes différentes ne s'échangent jamais leurs réponses.
function* repondre(brut, ctx, { entree, epoque, a, b, t, dur, params, frac, pas, ecrit, note, interrogation }) {
  const { nom, ensemble } = brut.interroge;
  const options = poidsDeLecture(sortie(entree, epoque, a, b)).map((w, q) => ({ notes: [note(q)], silence: false, poids: w }));
  const ligneTirage = {
    ...brut,
    interroge: undefined,
    tire: { nom, ensemble, epoque, a, b },
    _ecrit: `${ecrit}|${pas}`,
    t,
    dur,
    params: {
      ...params,
      ...(brut.params.temperature !== undefined && { temperature: Math.max(0, ctx.evalRampe(brut.params.temperature, frac, 1)) }),
      ...(brut.params.noyau !== undefined && { noyau: ctx.evalRampe(brut.params.noyau, frac, 1) }),
      ...(brut.params.halo !== undefined && { halo: ctx.evalRampe(brut.params.halo, frac, 0) }),
    },
  };
  const ctxPas = Object.create(ctx);
  ctxPas.possibles = new Map([[nom, options]]);
  let loi = null;
  for (const evt of deroulerTirage(ligneTirage, ctxPas)) {
    if (evt._meta.tirage) loi = evt._meta.tirage.loi;
    yield { ...evt, _meta: { ...evt._meta, interrogation } };
  }
  return { tirage: ctx.journal[ctx.journal.length - 1], loi };
}

// Déroule une ligne « interroge » : une mesure à trois temps par pas.
function* deroulerInterroge(brut, ctx) {
  const { nom, ensemble, role, epoques, octave } = brut.interroge;
  const r = ctx.reseaux.get(nom);
  const e = r.entree;
  const p = e.p;
  const { ligne, ...musique } = brut;
  const ecrit = contenu(musique);
  const signature = hashChaine('interroge', ecrit).toString(36);
  const rang = ctx.occurrencesTirage.get(`i${signature}`) ?? 0;
  ctx.occurrencesTirage.set(`i${signature}`, rang + 1);
  const ancre = `i${signature}.${rang}`;

  const repete = nombreDePas(brut);
  // Sans « toutes » : trois temps du tempo, calculés comme la langue calcule « 3t » (au bit près, la clé de la
  // question en dépend).
  const pas = brut.params.toutes || 3 * (60 / (brut.tempo || 72));
  const temps = pas / 3;
  const dur = brut.dur ?? Math.max(0.25, temps * 0.95);
  const note = (q) => noteDuDegre(q + octave * p, ctx.temperament, ctx.versHz);

  for (let k = 0; k < repete; k++) {
    const frac = repete > 1 ? k / (repete - 1) : 0;
    const t = brut.t + k * pas;
    const epoque = epoqueDuPas(epoques, k, repete);
    // La question ne dépend que du réseau, de l'ensemble et de l'instant : les trois rôles tirent la même paire.
    const u = creerPRNG(hashChaine(ctx.graine, 'question', nom, ensemble, Math.round(t * 1000))).next();
    const taille = ensemble === 'vues' ? e.nVues : e.ordre.length - e.nVues;
    const paire = e.ordre[(ensemble === 'vues' ? 0 : e.nVues) + Math.floor(u * taille)];
    const b = paire % p;
    const a = (paire - b) / p;
    const attendu = cible(e, a, b);
    const params = parametresDuPas(brut, ctx, repete, frac);
    const interrogation = { reseau: nom, ensemble, role, epoque, a, b, attendu };
    const releve = { t, ligne: brut.ligne, ...interrogation, pas, octave };
    if (!r.interrogees.has(epoque) || t < r.interrogees.get(epoque)) r.interrogees.set(epoque, t);
    const sonne = (instant, q, suffixe) => ({
      ...brut,
      interroge: undefined,
      t: instant,
      dur,
      notes: [note(q)],
      motif: null,
      params: { ...params },
      _ancre: `${ancre}.${k}${suffixe}`,
      _meta: { interrogation },
    });

    if (role === 'question') {
      yield sonne(t, a, '.a');
      yield sonne(t + temps, b, '.b');
      ctx.interrogations.push({ ...releve, instant: t, id: `${ancre}.${k}.a.0`, hz: [note(a).hz, note(b).hz] });
    } else if (role === 'vérité') {
      yield sonne(t + 2 * temps, attendu, '');
      ctx.interrogations.push({ ...releve, instant: t + 2 * temps, id: `${ancre}.${k}.0`, hz: note(attendu).hz });
    } else {
      const { tirage, loi } = yield* repondre(brut, ctx, { entree: e, epoque, a, b, t: t + 2 * temps, dur, params, frac, pas: k, ecrit, note, interrogation });
      ctx.interrogations.push({
        ...releve,
        instant: t + 2 * temps,
        id: `${tirage.cle}.0`,
        repondu: tirage.choisi,
        juste: tirage.choisi === attendu,
        probabiliteJuste: loi[attendu],
        entropie: tirage.entropie,
        temperature: tirage.temperature,
        hz: note(tirage.choisi).hz,
      });
    }
  }
}

// Déroule une ligne « interroge … seul » : le tour sans maître. Une note par pas ; chaque réponse devient la
// moitié de la question suivante.
function* deroulerSeul(brut, ctx) {
  const { nom, depart, epoques: epoque, octave } = brut.interroge;
  const r = ctx.reseaux.get(nom);
  const e = r.entree;
  const p = e.p;
  const { ligne, ...musique } = brut;
  const ecrit = contenu(musique);
  // Le tour : p − 1 réponses, dont la dernière retombe sur le premier degré donné.
  const tour = p - 1;
  const repete = nombreDePas(brut, tour);
  const pas = brut.params.toutes || 60 / (brut.tempo || 72);
  const dur = brut.dur ?? Math.max(0.25, pas * 0.95);
  const note = (q) => noteDuDegre(q + octave * p, ctx.temperament, ctx.versHz);
  const vues = new Set(e.ordre.subarray(0, e.nVues));
  if (!r.interrogees.has(epoque) || brut.t < r.interrogees.get(epoque)) r.interrogees.set(epoque, brut.t);

  const degres = [];
  const attendus = [];
  const ids = [];
  let premierInedit = null;
  let chaud = 0;
  let [a, b] = depart;
  for (let k = 0; k < repete; k++) {
    const frac = repete > 1 ? k / (repete - 1) : 0;
    const attendu = cible(e, a, b);
    const interrogation = { reseau: nom, ensemble: SEUL, role: SEUL, epoque, a, b, attendu, pas: k };
    const params = parametresDuPas(brut, ctx, repete, frac);
    const { tirage } = yield* repondre(brut, ctx, { entree: e, epoque, a, b, t: brut.t + k * pas, dur, params, frac, pas: k, ecrit, note, interrogation });
    if (premierInedit === null && !vues.has(a * p + b)) premierInedit = k;
    if (tirage.temperature > chaud) chaud = tirage.temperature;
    degres.push(tirage.choisi);
    attendus.push(attendu);
    ids.push(`${tirage.cle}.0`);
    a = b;
    b = tirage.choisi;
  }
  let justes = 0;
  while (justes < repete && degres[justes] === attendus[justes]) justes++;
  ctx.tours.push({
    t: brut.t,
    ligne: brut.ligne,
    reseau: nom,
    tache: r.desc.tache,
    epoque,
    depart: [...depart],
    // Nombre de réponses jouées ; « tour » : combien il en faut pour fermer le cercle.
    pas: repete,
    tour,
    // Réponses justes d'affilée depuis le départ (juste : la cible de la leçon pour les deux notes qui précèdent).
    justes,
    // Le cercle se ferme si les p − 1 premières réponses sont justes et que la dernière d'entre elles est d1.
    ferme: justes >= tour && degres[tour - 1] === depart[0],
    degres,
    attendus,
    // Rang du premier pas dont le couple n'a jamais été vu à l'entraînement (nul : tous l'ont été).
    premierInedit,
    visites: new Set([...depart, ...degres]).size,
    // La plus haute température des tirages du tour (0 : le destin, la réponse préférée à chaque pas).
    temperature: chaud,
    toutes: pas,
    octave,
    ids,
  });
}

// Traverse la partition : les lignes « interroge » deviennent leurs événements, les autres passent telles quelles.
export function* avecInterrogations(partition, ctx) {
  for (const brut of partition) {
    if (brut.interroge) yield* (brut.interroge.role === SEUL ? deroulerSeul(brut, ctx) : deroulerInterroge(brut, ctx));
    else yield brut;
  }
}

// --------------------------------------------------------------------------------------------- journaux

const SEUIL = 0.99;

// Journal des réseaux interrogés. « parCoeur » et « comprend » sont les premières époques interrogées où la
// justesse (réponse préférée = bonne réponse) atteint 99 % sur les paires vues, puis sur les inédites ;
// tParCoeur et tComprend, les premiers instants de la pièce où le réseau interrogé en est là.
export function journalReseaux(ctx) {
  const journal = [];
  for (const [nom, r] of ctx.reseaux || []) {
    const courbe = [...r.interrogees.keys()].sort((a, b) => a - b).map((epoque) => {
      const { justesse } = r.entree.instantanes.get(epoque);
      return { epoque, t: r.interrogees.get(epoque), vues: justesse.vues, inedites: justesse.inedites };
    });
    if (courbe.length === 0) continue;
    const premiere = (cle) => courbe.find((c) => c[cle] >= SEUIL)?.epoque ?? null;
    const instant = (cle) => {
      const atteints = courbe.filter((c) => c[cle] >= SEUIL).map((c) => c.t);
      return atteints.length ? Math.min(...atteints) : null;
    };
    const epoqueMax = courbe[courbe.length - 1].epoque;
    journal.push({
      nom,
      tache: r.desc.tache,
      p: r.desc.p,
      neurones: r.desc.neurones,
      vues: r.desc.vues,
      epoqueMax,
      parCoeur: premiere('vues'),
      comprend: premiere('inedites'),
      tParCoeur: instant('vues'),
      tComprend: instant('inedites'),
      empreinte: r.entree.instantanes.get(epoqueMax).empreinte,
      courbe,
    });
  }
  return journal;
}

// Journal des interrogations, par instant. La fréquence dite est celle de l'événement qui sonne : sous « gamme
// selon spectre », un spectre étiré lit ses degrés à sa façon, et le journal ne doit pas dire autre chose que le son.
// Journal des tours sans maître, par instant de départ.
export function journalTours(ctx) {
  return [...(ctx.tours || [])].sort((x, y) => x.t - y.t);
}

export function journalInterrogations(ctx) {
  const sonnes = new Map();
  for (const e of ctx.joues || []) if (e.interrogation) sonnes.set(e.id, e.notes[0]?.hz);
  const hz = (id, defaut) => sonnes.get(id) ?? defaut;
  return [...(ctx.interrogations || [])]
    .sort((x, y) => x.t - y.t)
    .map((x) => ({ ...x, hz: x.role === 'question' ? [hz(x.id, x.hz[0]), hz(x.id.replace(/\.a\.0$/, '.b.0'), x.hz[1])] : hz(x.id, x.hz) }));
}
