#!/usr/bin/env node
// Composer par la graine : sur combien de graines la forme d'un Livre tombe-t-elle ?
//
// Une partition en langue 2 est une loi ; chaque Livre publié en est un tirage retenu. Cet outil recompile un Livre
// graine après graine, sans rien changer d'autre à son texte, et compte les graines où sa forme tombe — avec le
// critère, dit en une phrase. La graine publiée est une de celles-là : la retenir parmi elles reste une écriture.
//
// Usage : node tools/graines.mjs <livre : 2, 3, 5 ou 6> [première graine] [dernière graine] [--liste]
//         (sans plage : celle où la graine du Livre a été cherchée ; une seule graine : celle-là ; --liste : chaque
//         graine retenue, et pour une plage de trente graines au plus, chaque refus avec sa première raison)
// En module : LIVRES[rang] → { fichier, plage, critere, partition(source, graine), forme(compilation, source) } ;
//             lireLivre(rang) → son texte ; eprouver(rang, graine) → { ok, raisons } ; compter(rang, g0, g1).
//
// Les Livres I et IV n'ont pas de critère : leur graine (53, comme les degrés ; 739, comme le vers) a été choisie
// parmi d'autres, sans compte.
// Coût : quelques millisecondes par graine pour les Livres II, III et VI ; quelques secondes pour le Livre V, dont
// chaque graine fait apprendre deux réseaux depuis zéro.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { parserNote } from '../src/solfege.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOSSIER = path.join(RACINE, 'oeuvres', 'livres');
const GRAINE = /^graine\s+\d+/m;

const avecGraine = (source, graine) => source.replace(GRAINE, `graine ${graine}`);
const verdict = (raisons) => ({ ok: raisons.length === 0, raisons });

// ------------------------------------------------------------------------------------------------ Livre II
// Les deux mondes doivent se séparer dans la section « L'écart », et le choix « parole » leur donner deux mots.
const ECART = [88, 99];

function formeLivreII(c) {
  if (!c.ok) return verdict(['la partition ne compile pas']);
  const raisons = [];
  const b = c.bifurcation;
  if (!b) raisons.push('les deux mondes ne se séparent jamais');
  else if (b.t < ECART[0] || b.t > ECART[1]) raisons.push(`les mondes se séparent à ${b.t} s, hors de ${ECART[0]}–${ECART[1]} s`);
  const mots = c.evenements.filter((e) => e.organe === 'choeur' && e.monde);
  if (mots.length !== 2) raisons.push('les deux mondes chantent le même mot');
  return verdict(raisons);
}

// ------------------------------------------------------------------------------------------------ Livre III
// Ce que chaque rappel par ressemblance rend du chant : ses notes, posées sur les pas du chant.
function rappelsDuLivreIII(c, source) {
  const ecrit = /^mémoire\s+chant\s*=\s*(.+)$/m.exec(source);
  const chant = ecrit[1].trim().split(/\s+/).map((x) => (x === '_' ? null : parserNote(x).midi));
  const pas = 0.5 * (60 / c.meta.tempo); // chaque rappel du Livre s'écrit « toutes 0.5t »
  return c.rappels.map((r) => {
    const rendu = new Array(chant.length).fill(null);
    for (const e of c.evenements) {
      if (e.ligne !== r.ligne || e.notes.length === 0 || e.ecart?.collision) continue;
      const j = Math.round((e.t - r.t) / pas);
      if (j >= 0 && j < rendu.length) rendu[j] = Math.round(e.notes[0].midi);
    }
    const derniereCapture = c.captures.filter((x) => x.t <= r.t).at(-1)?.nom ?? 'chant';
    return {
      notes: rendu.filter((m) => m !== null).length,
      justes: rendu.filter((m, j) => m !== null && m === chant[j]).length,
      entier: chant.filter((m) => m !== null).length,
      enChaine: r.dominant === derniereCapture,
    };
  });
}

function formeLivreIII(c, source) {
  if (!c.ok) return verdict(['la partition ne compile pas']);
  const raisons = [];
  const r = rappelsDuLivreIII(c, source);
  if (r.length < 6) return verdict([`${r.length} rappels par ressemblance : six au moins attendus`]);
  if (r.at(-1).notes !== 0) raisons.push('le dernier rappel rend encore quelque chose');
  if (r.at(-2).notes < 1) raisons.push('l’avant-dernier rappel est déjà vide');
  if (!r.every((x) => x.enChaine)) raisons.push('un rappel ne retrouve pas d’abord la dernière capture');
  if (r[0].justes !== r[0].entier) raisons.push('le premier rappel ne rend pas le chant entier');
  for (let i = 1; i < r.length; i++) {
    if (r[i].justes > r[i - 1].justes || r[i].notes > r[i - 1].notes) { raisons.push('rebond : un rappel rend plus que le précédent'); break; }
  }
  for (let i = 1; i <= 4; i++) {
    if (!(r[i].justes < r[i - 1].justes)) { raisons.push('un des quatre rappels qui suivent le premier ne perd rien du chant'); break; }
  }
  if (r[1].justes < 9) raisons.push('le deuxième rappel a déjà perdu plus de deux notes du chant');
  if (r[4].justes < 5) raisons.push('au cinquième rappel il reste moins de cinq notes du chant');
  return verdict(raisons);
}

// ------------------------------------------------------------------------------------------------ Livre V
// Ne lit que les journaux de la compilation : reseaux, tours, interrogations, ecoutes, avertissements, événements.
function formeLivreV(c) {
  if (!c.ok) return verdict(['la partition ne compile pas']);
  const raisons = [];
  const non = (texte) => raisons.push(texte);
  if (c.avertissements.length > 0) non(`avertissement : ${c.avertissements[0].message}`);
  if (!c.evenements.every((e) => e.t >= 0 && e.t <= c.duree)) non('un événement sonne hors de la durée déclarée');
  if ((c.ecoutes ?? []).some((x) => x.repli)) non('une écoute n’a rien entendu (valeur de repli)');

  const tours = c.tours ?? [];
  const nomCorps = tours[0]?.reseau;
  const corps = (c.reseaux ?? []).find((r) => r.nom === nomCorps);
  const epilogue = (c.reseaux ?? []).find((r) => r.nom !== nomCorps);
  if (tours.length !== 3 || !corps) {
    non(`trois tours attendus, ${tours.length} trouvés`);
    return verdict(raisons);
  }
  const [un, deux, trois] = tours;
  if (!tours.every((x) => x.reseau === nomCorps && x.depart[0] === un.depart[0] && x.depart[1] === un.depart[1])) non('les trois tours ne partent pas du même couple');
  if (!tours.every((x) => x.temperature === 0)) non('un tour ne se lit pas à température nulle');
  if (!(un.epoque < deux.epoque && deux.epoque < trois.epoque && un.t < deux.t && deux.t < trois.t)) non('les trois tours ne vont pas du plus jeune au plus vieux');

  // La classe : les réponses des deux oreilles, dans l'ordre du temps
  const reponses = (c.interrogations ?? []).filter((x) => x.role === 'réponse');
  const classe = reponses.filter((x) => x.reseau === nomCorps);
  const parAge = [...classe, ...tours.map((x) => ({ instant: x.t, epoque: x.epoque }))].sort((a, b) => a.instant - b.instant);
  if (!parAge.every((x, i) => i === 0 || x.epoque >= parAge[i - 1].epoque)) non('l’élève rajeunit en cours de pièce');
  // Elle ne boite pas : à chaque oreille, d'une mesure à la suivante (hors des tours, qui l'interrompent), l'écart
  // est celui de la mesure, à un vingtième près — les lignes écrites à heure fixe tombent sur le pouls écouté.
  boite: for (const nom of new Set(reponses.map((x) => x.reseau))) {
    for (const ensemble of ['vues', 'inédites']) {
      const oreille = reponses.filter((x) => x.reseau === nom && x.ensemble === ensemble).sort((a, b) => a.instant - b.instant);
      if (oreille.some((x, i) => i > 0 && x.instant - oreille[i - 1].instant < 2 * x.pas && Math.abs(x.instant - oreille[i - 1].instant - x.pas) > x.pas / 20)) {
        non('la classe boite : une ligne ne tombe pas sur le pouls écouté');
        break boite;
      }
    }
  }
  for (const x of tours) {
    const debut = x.t - 2 * x.toutes;
    const fin = x.t + x.pas * x.toutes;
    if ((c.interrogations ?? []).some((q) => q.instant > debut - 1e-6 && q.instant < fin - 1e-6)) non(`la classe recouvre le tour de ${x.t.toFixed(1)} s`);
  }

  // Par cœur, puis le premier tour
  if (corps.tParCoeur === null || !(corps.tParCoeur < un.t)) non('l’élève ne sait pas par cœur avant le premier tour');
  if (un.justes !== 0) non(`premier tour : ${un.justes} pas justes (zéro attendu)`);
  // Le plateau : de « par cœur » au premier tour, la droite est nette et fausse, la gauche nette et juste
  const plateau = classe.filter((x) => corps.tParCoeur !== null && x.t >= corps.tParCoeur - 1e-6 && x.t < un.t);
  const part = (liste, f) => (liste.length ? liste.reduce((s, x) => s + f(x), 0) / liste.length : NaN);
  const justesse = (liste) => part(liste, (x) => (x.juste ? 1 : 0));
  const bits = (liste) => part(liste, (x) => x.entropie);
  const droite = plateau.filter((x) => x.ensemble === 'inédites');
  const gauche = plateau.filter((x) => x.ensemble === 'vues');
  if (!(droite.length >= 8)) non(`le plateau ne compte que ${droite.length} mesures`);
  if (!(bits(droite) < 0.5 && justesse(droite) < 0.2)) non('sur le plateau, la droite n’est pas nette et fausse');
  if (!(bits(gauche) < 0.5 && justesse(gauche) > 0.9)) non('sur le plateau, la gauche n’est pas nette et juste');
  if (!(bits(classe.filter((x) => x.epoque === 0)) > 3)) non('à l’époque 0, la classe n’est pas un nuage');

  // Deuxième tour : quelques pas, avant d'avoir compris
  if (!(deux.justes >= 3 && deux.justes <= deux.pas / 2)) non(`deuxième tour : ${deux.justes} pas justes sur ${deux.pas} joués`);
  if (corps.comprend === null) non('l’élève ne comprend jamais');
  else {
    if (!(deux.epoque < corps.comprend)) non('au deuxième tour l’élève a déjà compris');
    if (!(corps.tComprend < trois.t) || tours.some((x) => x.t === corps.tComprend)) non('la classe ne voit pas l’élève comprendre avant le troisième tour');
    if (!(trois.epoque >= corps.comprend + 50)) non('le troisième tour vient moins de cinquante époques après « comprend »');
  }
  // Troisième tour : le tour entier, et la première note revient
  if (!(trois.pas === trois.tour && trois.justes === trois.tour && trois.ferme)) non(`troisième tour : ${trois.justes} pas justes sur ${trois.tour}, cercle ${trois.ferme ? 'fermé' : 'ouvert'}`);

  // Épilogue : par cœur, pas plus ; dernière mesure juste à gauche, fausse à droite
  if (!epilogue) non('pas de second réseau pour l’épilogue');
  else {
    const fin = reponses.filter((x) => x.reseau === epilogue.nom);
    const derniere = (ensemble) => fin.filter((x) => x.ensemble === ensemble).at(-1);
    if (epilogue.parCoeur === null) non('l’élève de l’épilogue ne sait pas par cœur');
    if (epilogue.comprend !== null) non('l’élève de l’épilogue a compris');
    if (!(derniere('vues')?.juste === true && derniere('inédites')?.juste === false)) non('dernière mesure de l’épilogue : gauche juste et droite fausse attendues');
    if (!fin.every((x) => x.t > trois.t)) non('l’épilogue commence avant le troisième tour');
  }
  return verdict(raisons);
}

// ------------------------------------------------------------------------------------------------ Livre VI
// La forme du Livre VI est celle d'une lignée : la loi « ciel », qui n'apprend plus que d'elle-même. Une lignée ne
// dépend que de la graine, du nom de la loi et de l'échantillon ; on l'éprouve donc sur une partition-sonde — la loi
// du Livre, seule, usée sur soixante-dix générations, plus loin que le Livre ne la joue.
const GENERATIONS = 70;
const FIXATION = [24, 36];
const FINALES = ['mi4', 'si4', 'mi5', 'mi3 sol3 si3'];

function sondeDuLivreVI(source, graine) {
  const loi = /^possibles\s+ciel\s*=.*$/m.exec(source)[0];
  const echantillon = /\séchantillon\s+(\d+)/.exec(source)[1];
  return `langue 2\ngraine ${graine}\nclinamen 0\n${loi}\nà 0s verre tire ciel toutes 1s répète ${GENERATIONS + 1} température 1 génération 0→${GENERATIONS} échantillon ${echantillon}\n`;
}

function formeLivreVI(c) {
  if (!c.ok) return verdict(['la sonde ne compile pas']);
  const raisons = [];
  const bits = c.tirages.map((t) => t.entropie);
  const fixation = bits.findIndex((h) => h === 0);
  if (fixation < 0) raisons.push(`la loi n’est pas réduite à un possible en ${GENERATIONS} générations`);
  else if (fixation < FIXATION[0] || fixation > FIXATION[1]) raisons.push(`il ne reste qu’un possible à la génération ${fixation}, hors de ${FIXATION[0]}–${FIXATION[1]}`);
  if (!FINALES.includes(c.tirages.at(-1).valeur)) raisons.push(`le possible qui reste est « ${c.tirages.at(-1).valeur} »`);
  if (!(bits[6] >= 2.2 && bits[12] >= 1.2)) raisons.push('la loi s’appauvrit trop vite (moins de 2,2 bits à la sixième génération, ou de 1,2 à la douzième)');
  return verdict(raisons);
}

// ------------------------------------------------------------------------------------------------ les Livres
export const LIVRES = {
  2: {
    fichier: '2-',
    plage: [1, 6000],
    critere: 'les deux mondes se séparent entre 1:28 et 1:39, dans la section « L’écart », et chacun a ensuite son mot — le choix « parole » ne tombe pas du même côté dans les deux.',
    partition: avecGraine,
    forme: formeLivreII,
  },
  3: {
    fichier: '3-',
    plage: [1, 150000],
    critere: 'le premier rappel rend le chant entier ; chaque rappel retrouve d’abord la dernière capture, plus que tout autre souvenir ; d’un rappel au suivant il ne revient jamais plus de notes, ni plus de notes du chant ; chacun des quatre rappels qui suivent le premier en perd au moins une — il en reste neuf au moins au deuxième, cinq au moins au cinquième ; l’avant-dernier rappel rend encore quelque chose, le dernier plus rien.',
    partition: avecGraine,
    forme: formeLivreIII,
  },
  5: {
    fichier: '5-',
    plage: [1, 120],
    critere: 'l’oiseau est entendu sans repli ; l’élève sait par cœur avant le premier tour, où il déraille dès le premier pas ; entre « par cœur » et ce tour, sur huit mesures au moins, l’oreille droite est nette et fausse (moins de 0,5 bit, moins d’une réponse juste sur cinq) et la gauche nette et juste, alors qu’à l’époque 0 la classe était un nuage (plus de 3 bits) ; au deuxième tour il fait quelques pas (trois au moins, la moitié des réponses jouées au plus) avant d’avoir compris ; la classe le voit comprendre avant le troisième tour, joué cinquante époques au moins plus tard, qui fait le tour entier et retombe sur sa première note ; les trois tours partent du même couple, à température nulle, du plus jeune au plus vieux, l’élève ne rajeunit jamais, et aucune mesure de classe ne recouvre un tour ; la classe ne boite pas (elle tombe sur le pouls écouté) ; l’élève de l’épilogue, interrogé après le troisième tour, sait par cœur, ne comprend pas, et sa dernière mesure est juste à gauche, fausse à droite ; rien ne sonne hors de la durée, aucun avertissement.',
    partition: avecGraine,
    forme: formeLivreV,
  },
  6: {
    fichier: '6-',
    plage: [1, 4000],
    critere: 'la loi « ciel », nourrie d’elle-même, n’a plus qu’un possible entre la vingt-quatrième et la trente-sixième génération ; ce possible est mi4, si4, mi5 ou l’accord mi3 sol3 si3 ; et elle ne s’appauvrit pas trop vite — 2,2 bits au moins à la sixième génération, 1,2 au moins à la douzième. (Éprouvé sur la loi seule, usée sur soixante-dix générations : sa lignée ne dépend que de la graine, de son nom et de l’échantillon.)',
    partition: sondeDuLivreVI,
    forme: formeLivreVI,
  },
};

export function lireLivre(rang) {
  const livre = LIVRES[rang];
  if (!livre) throw new Error(`pas de critère pour le Livre « ${rang} » (Livres comptés : ${Object.keys(LIVRES).join(', ')})`);
  return fs.readFileSync(path.join(DOSSIER, fs.readdirSync(DOSSIER).find((f) => f.startsWith(livre.fichier))), 'utf8');
}

export const graineEcrite = (source) => Number(/^graine\s+(\d+)/m.exec(source)[1]);

// La forme tombe-t-elle à cette graine ? (sans graine : à celle que le Livre publie)
export function eprouver(rang, graine, source = lireLivre(rang)) {
  const livre = LIVRES[rang];
  return livre.forme(compiler(livre.partition(source, graine ?? graineEcrite(source))), source);
}

export function compter(rang, g0, g1, chaque = () => {}) {
  const source = lireLivre(rang);
  const retenues = [];
  for (let g = g0; g <= g1; g++) {
    const forme = eprouver(rang, g, source);
    if (forme.ok) retenues.push(g);
    chaque(g, forme);
  }
  return { essayees: g1 - g0 + 1, retenues, publiee: graineEcrite(source) };
}

const estLeScript = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (estLeScript) {
  const arguments_ = process.argv.slice(2);
  const liste = arguments_.includes('--liste');
  const [rang, premiere, derniere] = arguments_.filter((a) => !a.startsWith('--'));
  const livre = LIVRES[rang];
  if (!livre) {
    console.error('Usage : node tools/graines.mjs <livre : 2, 3, 5 ou 6> [première graine] [dernière graine] [--liste]');
    process.exit(1);
  }
  const g0 = premiere === undefined ? livre.plage[0] : Number(premiere);
  const g1 = derniere === undefined ? (premiere === undefined ? livre.plage[1] : g0) : Number(derniere);
  if (!Number.isSafeInteger(g0) || !Number.isSafeInteger(g1) || g0 < 0 || g1 < g0) {
    console.error('graines : deux entiers attendus, la première graine puis la dernière');
    process.exit(1);
  }
  const titre = /^titre\s+«\s*(.+?)\s*»/m.exec(lireLivre(rang))?.[1] ?? '';
  console.log(`Livre ${['', 'I', 'II', 'III', 'IV', 'V', 'VI'][rang]} — ${titre} · graines ${g0} à ${g1}`);
  console.log(`Critère : ${livre.critere}`);
  const detail = liste && g1 - g0 < 30;
  const { essayees, retenues, publiee } = compter(Number(rang), g0, g1, (g, forme) => {
    if (detail) console.log(`  graine ${g} : ${forme.ok ? 'la forme tombe' : forme.raisons[0]}`);
  });
  console.log(`La forme tombe sur ${retenues.length} graine${retenues.length > 1 ? 's' : ''} sur ${essayees}.`);
  if (liste || retenues.length <= 40) console.log(`Graines retenues : ${retenues.join(', ') || 'aucune'}`);
  if (publiee >= g0 && publiee <= g1) console.log(`Graine publiée : ${publiee} — ${retenues.includes(publiee) ? 'elle en est' : 'ELLE N’EN EST PAS'}.`);
  else console.log(`Graine publiée : ${publiee} (hors de cette plage).`);
}
