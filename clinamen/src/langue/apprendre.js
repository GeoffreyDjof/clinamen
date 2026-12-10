// Apprendre sans bloquer : l'apprentissage d'un réseau (langue 2, « réseau ») dure des secondes, et « compiler »
// est synchrone. Avant de compiler une partition à réseau là où quelqu'un écoute ou regarde, on appelle donc
//
//   await apprendre(source, { onProgres, poursuivre })
//
// qui apprend tout ce que la partition demandera, puis rend la main : la compilation qui suit ne fait plus que
// lire le cache. Trois voies, les mêmes poids au bit :
//   - un Web Worker créé depuis un Blob (le fil principal ne fait que ranger les instantanés qu'il reçoit) ;
//   - à défaut de worker, des tranches de quelques millisecondes sur le fil principal, en rendant la main entre
//     deux tranches par un MessageChannel (setTimeout(0) attendrait 4 ms à chaque tour) ;
//   - et, sans « apprendre », la voie synchrone de « compiler » (outils en ligne de commande, tests).
// Sans réseau dans la partition, ou si tout est déjà appris, il n'y a rien à faire.

import { parser } from './parse.js';
import { tirerChoix } from './memoire.js';
import { adopter, avancer, consulter, demander, fabriqueReseau, ranger, reseauxInterroges } from './reseau.js';

const TRANCHE_MS = 8;
// Un worker qui ne dit plus rien pendant ce temps est tenu pour perdu : on se rabat sur les tranches.
const SILENCE_MS = 10000;
// L'automate regarde l'heure toutes les quelques paires : on lui donne un peu moins que la tranche.
const MARGE_MS = 2;

// Corps du worker. AUTONOME, comme la fabrique qu'il reçoit : son texte est envoyé tel quel dans un Blob.
// Il reçoit { desc, epoques, front }, renvoie chaque instantané dès qu'il existe, son avancement, puis son front.
export function ouvrierReseau(fabrique) {
  const machine = fabrique();
  self.onmessage = function (message) {
    const demande = message.data;
    const entree = machine.creerEntree(demande.desc);
    if (demande.front) entree.front = demande.front;
    entree.surInstantane = function (epoque, instantane) {
      self.postMessage({ epoque, instantane }, [instantane.poids.buffer]);
    };
    machine.demander(entree, demande.epoques, 0);
    let fini = false;
    while (!fini) {
      fini = machine.avancer(entree, performance.now() + 50);
      self.postMessage({ avancement: entree.front ? entree.front.epoque : 0 });
    }
    const front = entree.front;
    self.postMessage({ fini: true, front }, front ? [front.poids.buffer, front.m1.buffer, front.m2.buffer, front.gradient.buffer] : []);
  };
}

// Ce qu'il reste à apprendre pour cette partition : par réseau, les époques interrogées qui ne sont pas en cache.
// Seules comptent les lignes que la compilation retiendra : les choix de la partition sont fixés par sa graine,
// on les tire ici comme elle le fera. C'est une sonde : elle ne crée ni ne déplace rien dans le cache.
function planifier(sourceOuAst) {
  // Filtre rapide (sans retour arrière d'une ligne à l'autre) : pas de mot « réseau » en tête de ligne, rien à lire.
  if (typeof sourceOuAst === 'string' && !/(?:^|\n)[ \t\r]*r[ée]seau[ \t\r]/i.test(sourceOuAst)) return [];
  const ast = typeof sourceOuAst === 'string' ? parser(sourceOuAst) : sourceOuAst;
  if (!ast || !ast.ok || ast.meta.langue !== 2 || !ast.meta.reseaux) return [];
  const choix = tirerChoix(ast.choix, ast.meta.graine);
  const retenues = ast.evenements.filter(({ condition }) => !condition || choix[condition.nom] === condition.option);
  const plan = [];
  for (const { desc, epoques } of reseauxInterroges(retenues, ast.meta.graine, ast.meta.temperament).values()) {
    const acquis = consulter(desc)?.instantanes;
    const manquantes = epoques.filter((e) => !acquis?.has(e));
    if (manquantes.length > 0) plan.push({ desc, epoques, manquantes });
  }
  return plan;
}

// Vrai s'il faudrait attendre : la partition interroge un réseau dont des époques ne sont pas encore apprises.
export function resteAApprendre(sourceOuAst) {
  return planifier(sourceOuAst).length > 0;
}

function ceder() {
  return new Promise((resoudre) => {
    if (typeof MessageChannel === 'undefined') {
      setTimeout(resoudre, 0);
      return;
    }
    const canal = new MessageChannel();
    canal.port1.onmessage = () => {
      canal.port1.close();
      resoudre();
    };
    canal.port2.postMessage(null);
  });
}

function ouvrierDisponible() {
  return typeof window !== 'undefined' && typeof Worker === 'function' && typeof Blob === 'function' &&
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
}

let adresseOuvrier = null;

// Première voie : le worker. Rend true (appris), false (abandonné), ou null s'il n'y a pas de worker — ou s'il
// échoue : on se rabat alors sur les tranches, qui reprennent ce qui est déjà rangé.
function parOuvrier({ desc, epoques, manquantes }, avancement, actif, silence) {
  if (!ouvrierDisponible()) return Promise.resolve(null);
  return new Promise((resoudre) => {
    let ouvrier;
    try {
      adresseOuvrier ??= URL.createObjectURL(new Blob([`(${ouvrierReseau.toString()})(${fabriqueReseau.toString()});`], { type: 'text/javascript' }));
      ouvrier = new Worker(adresseOuvrier);
    } catch {
      resoudre(null);
      return;
    }
    let garde = null;
    const finir = (resultat) => {
      clearTimeout(garde);
      ouvrier.terminate();
      resoudre(resultat);
    };
    const veiller = () => {
      clearTimeout(garde);
      garde = setTimeout(() => finir(null), silence);
    };
    ouvrier.onerror = (erreur) => {
      erreur.preventDefault?.();
      finir(null);
    };
    ouvrier.onmessage = ({ data }) => {
      veiller();
      if (data.instantane) ranger(desc, data.epoque, data.instantane);
      if (data.fini) {
        adopter(desc, data.front);
        finir(true);
      } else if (!actif()) {
        // Abandonné : on ne dit plus rien de l'avancement (le statut de l'écran n'est plus à nous).
        finir(false);
      } else if (data.avancement !== undefined) {
        avancement(data.avancement);
      }
    };
    // Le worker repart de notre front s'il n'a pas dépassé la première époque manquante ; sinon, de zéro.
    const entree = demander(desc, epoques);
    const front = entree.front && entree.front.epoque <= manquantes[0] ? entree.front : null;
    try {
      ouvrier.postMessage({ desc, epoques: manquantes, front });
    } catch {
      // L'envoi lui-même peut échouer : comme pour toute panne du worker, les tranches prennent le relais.
      finir(null);
      return;
    }
    veiller();
  });
}

// Seconde voie : des tranches sur le fil principal. À chaque tour on redemande les époques (ce qu'un autre appel
// aurait écarté du cache redevient une cible), on avance un peu, on rend la main.
async function parTranches({ desc, epoques }, avancement, actif, tranche) {
  for (;;) {
    const entree = demander(desc, epoques);
    const fini = avancer(entree, performance.now() + Math.max(0, tranche - MARGE_MS));
    avancement(entree.front ? entree.front.epoque : 0);
    await ceder();
    // Abandonné pendant la cession : on ne dit plus « fini », même si la dernière tranche l'était.
    if (!actif()) return false;
    if (fini) return true;
  }
}

async function executer(sourceOuAst, { onProgres = null, poursuivre = null, tranche = TRANCHE_MS, silence = SILENCE_MS } = {}, reprises = 0) {
  const actif = () => !poursuivre || poursuivre() !== false;
  let dernierProgres = -Infinity;
  // Deux passes au plus : la seconde ne sert que si un autre appel a bousculé le cache entre-temps.
  for (let passe = 0; passe < 2; passe++) {
    const plan = planifier(sourceOuAst);
    if (plan.length === 0) break;
    if (!actif()) return false;
    if (onProgres && passe === 0) onProgres(0);
    for (let i = 0; i < plan.length; i++) {
      const etape = plan[i];
      const fin = etape.manquantes[etape.manquantes.length - 1];
      const front = consulter(etape.desc)?.front;
      const depart = front && front.epoque <= etape.manquantes[0] ? front.epoque : 0;
      const avancement = (epoque) => {
        if (!onProgres || performance.now() - dernierProgres < 80) return;
        dernierProgres = performance.now();
        const part = fin > depart ? Math.max(0, Math.min(1, (epoque - depart) / (fin - depart))) : 1;
        onProgres((i + part) / plan.length);
      };
      // Le repli sur les tranches ne part pas pour un apprentissage déjà abandonné (pendant le silence du worker).
      const parLeWorker = await parOuvrier(etape, avancement, actif, silence);
      const appris = parLeWorker ?? (actif() && (await parTranches(etape, avancement, actif, tranche)));
      if (!appris) return false;
    }
  }
  // Abandonné entre-temps (le dernier message du worker, la dernière cession) : plus un mot de l'avancement.
  if (!actif()) return false;
  if (onProgres) onProgres(1);
  // La suite (compilation, montage de l'écran) part dans une tâche neuve.
  await ceder();
  // Une autre compilation a pu bousculer le cache pendant cette cession : on ne dit « appris » que de ce qui l'est
  // encore, et l'on reprend sans rien republier (deux reprises au plus ; au-delà, la compilation apprendra).
  if (actif() && reprises < 2 && planifier(sourceOuAst).length > 0) return executer(sourceOuAst, { poursuivre, tranche, silence }, reprises + 1);
  return actif();
}

// Un seul apprentissage à la fois : les appels se suivent.
let file = Promise.resolve();

// Apprend tout ce que la partition demandera à ses réseaux. Options : onProgres(part entre 0 et 1),
// poursuivre() → false pour abandonner (écran quitté, autre lecture lancée) ; pour les essais : tranche (durée
// d'une tranche sans worker, en ms) et silence (délai après lequel un worker muet est abandonné, en ms).
// Rend true quand tout est appris, false si l'on a abandonné.
export async function apprendre(sourceOuAst, options = {}) {
  if (!resteAApprendre(sourceOuAst)) return true;
  const tour = file.then(() => executer(sourceOuAst, options));
  file = tour.catch(() => {});
  return tour;
}
