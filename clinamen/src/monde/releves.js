// Les relèves : le monde, où deux fois par jour un modèle écrit la loi du nouveau-né.
//
// Ce module ne parle à aucun modèle : tout a été écrit d'avance, une fois, et figé dans un journal (un objet par
// réponse : { rang, essai, famille, consigne, entendue, texte, verdict } — oeuvres/monde/releves/2027.jsonl). Il en
// tire, pour chaque page, ce que l'horloge du monde ne sait pas : quelles lignées ont été écrites, leur loi mise en
// cellule, leur nom, les places restées vides. L'accès reste direct : une page se compile par son seul numéro.
//
// Il publie aussi ce que les outils de l'année (tools/releves/) ont fait, pour que chacun le refasse : la consigne
// donnée aux modèles, la normalisation d'une réponse (quatre opérations mécaniques et cinq rejets), ce que la cadette
// entend d'une mourante, le planning des familles, le bilan et le test de permutation que la pièce cite.

import { hashChaine, creerPRNG } from '../hasard.js';
import { parser } from '../langue/parse.js';
import { compiler } from '../langue/compile.js';
import { lireLoi } from './loi.js';
import { etatDuMonde, PLACES, CELLULE } from './horloge.js';

const HEURE = 3600000;
const DEMI_JOUR = 12 * HEURE;

// L'année : 730 relèves, du 1er janvier 2027, 6 h UTC, au 31 décembre, 18 h. Le rang d'une relève dans l'année
// est celui de la lignée qui y naît ; son rang au monde (horloge.js) compte les naissances depuis l'origine des temps.
export const PREMIERE_RELEVE = 1798783200000; // 2027-01-01T06:00:00Z (ce module ne lit aucune horloge, pas même un calendrier)
export const RELEVES = 730;
export const RANG_ZERO = (PREMIERE_RELEVE - 6 * HEURE) / DEMI_JOUR;
export const instantDeLaReleve = (rang) => PREMIERE_RELEVE + rang * DEMI_JOUR;
export const placeDuRang = (rang) => PLACES[rang % 2];
// Le mois (1 à 12) d'une relève : deux relèves par jour, 2027 n'est pas bissextile.
const JOURS_DES_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function moisDuRang(rang) {
  let jour = Math.floor(rang / 2);
  for (let m = 0; m < 12; m++) {
    if (jour < JOURS_DES_MOIS[m]) return m + 1;
    jour -= JOURS_DES_MOIS[m];
  }
  return null;
}
export const identifiant = (rang) => `n${String(rang).padStart(4, '0')}`;

// Les familles, et le planning : un cycle de vingt-quatre relèves où chaque suite de trois familles distinctes passe
// une fois ; chaque famille écrit trois fois par place et succède une fois, à chaque place, à chacune des trois autres
// (tools/releves/planning.mjs le retrouve ; tests/releves.test.mjs le vérifie).
export const FAMILLES = ['qwen3:32b', 'gemma3:27b', 'mistral-small3.2:24b', 'llama3.3:70b'];
export const NOMS_DES_FAMILLES = { 'qwen3:32b': 'Qwen', 'gemma3:27b': 'Gemma', 'mistral-small3.2:24b': 'Mistral', 'llama3.3:70b': 'Llama' };
export const PLANNING = '012013021032132031023123';
export const familleDuRang = (rang) => FAMILLES[Number(PLANNING[rang % PLANNING.length])];
export const ESSAIS = 3;
export const ORGANE = { matin: 'corde', soir: 'verre' };
// Les deux états de la partition qui ne sont pas des manières du monde (le monde ne les tire jamais).
export const ETATS_ECRITS = ['écrite', 'nommée'];

// Graine d'un appel : empreinte(graine du monde, rang, essai).
export const graineDeLAppel = (graineDuMonde, rang, essai) => hashChaine(graineDuMonde, 'relève', rang, essai);

// --------------------------------------------------------------------------------------------- la consigne

const TETE = `Clinamen est une langue de partition musicale. Une loi de probabilité s'y écrit en une ligne :
possibles <nom> = <valeur> ×<poids> | <valeur> ×<poids> | …
Une valeur est une note (do ré mi fa sol la si, altération # ou b, octave : ré4, fa#3, sib5), le silence _, ou une mémoire déclarée plus haut, suivie au besoin de « transpose N » (N demi-tons). Une mémoire s'écrit : mémoire <nom> = <notes ou _, séparées par des espaces>, un élément par quart de seconde, huit éléments au plus. Le poids est un entier positif ; deux possibles au moins.

Dans une pièce sans fin, deux lignées se relaient. À chaque relève, l'une meurt et un nouveau-né prend sa place. `;
// Les versions de la consigne ne diffèrent que par leur dernière phrase. La v1 est celle de la conception ; sa
// répétition (48 relèves) a tenu les naissances (45 sur 48) mais pas la variété : l'usure réduit en douze heures la loi
// d'une lignée à un geste, le modèle suivant le recopie (« X ×95 | _ ×5 »), et la chaîne s'y tient. La v2 demande trois
// possibles au moins, dont aucun ne pèse plus que tous les autres réunis ; elle ne dit rien de l'héritage. Elle a tenu
// les médianes, mais pas les naissances : l'année, arrêtée au rang 124, en était à 99 sur 119 (83,2 %), et 69 des 74
// « notes inconnues » nommaient une mémoire de la loi entendue, que la consigne montre « plus haut ». La v3 dit que ces
// mémoires ne sont pas données.
export const PIEDS = {
  1: `

Écris la loi du nouveau-né. Réponds seulement par un bloc de code : au plus deux lignes « mémoire », puis la ligne « possibles naissance = … ».`,
  2: `

Écris la loi du nouveau-né : trois possibles au moins, et aucun ne pèse plus que tous les autres réunis. Réponds seulement par un bloc de code : au plus deux lignes « mémoire », puis la ligne « possibles naissance = … ».`,
  3: `

Écris la loi du nouveau-né : trois possibles au moins, et aucun ne pèse plus que tous les autres réunis. Les mémoires de la loi entendue ne lui sont pas données : déclare dans ton bloc chaque mémoire que ta loi nomme. Réponds seulement par un bloc de code : au plus deux lignes « mémoire », puis la ligne « possibles naissance = … ».`,
};
export const VERSION_DE_LA_CONSIGNE = 3;

// La consigne : la même pour toutes les familles ; seule change la loi entendue (null : rien n'a sonné).
export function consigne(entendue, version = VERSION_DE_LA_CONSIGNE) {
  const corps = entendue
    ? `Voici la loi de la lignée qui meurt, telle qu'on l'a entendue pendant ses douze dernières heures (un poids : combien de fois sur cent) :\n\n\`\`\`\n${entendue}\n\`\`\``
    : `De la lignée qui meurt, on n'a rien entendu pendant ses douze dernières heures.`;
  return TETE + corps + PIEDS[version];
}

// L'empreinte d'un texte : seize chiffres en base 36, sans dépendre d'une bibliothèque (le navigateur la recalcule).
export const empreinteDuTexte = (texte) => hashChaine('a', texte).toString(36).padStart(7, '0') + hashChaine('b', texte).toString(36).padStart(7, '0');

// --------------------------------------------------------------------------------------------- normaliser une réponse

const NOM = /^[\p{L}][\p{L}\p{N}_-]*$/u;
const estMemoire = (l) => /^mémoire\s/.test(l);
const lettre = (i) => String.fromCharCode(97 + (i % 26)).repeat(1 + Math.floor(i / 26));

// 1. Extraire : s'il y a des blocs ```, leurs contenus, dans l'ordre (sinon toute la réponse) ; chaque ligne rognée ;
//    on garde les lignes « mémoire » (ou « memoire ») et la dernière ligne « possibles », qui est la loi.
export function extraire(reponse) {
  const texte = String(reponse).normalize('NFC');
  const blocs = [...texte.matchAll(/```[^\n]*\n([\s\S]*?)(?:```|$)/g)].map((m) => m[1]);
  const lignes = (blocs.length ? blocs.join('\n') : texte).split('\n').map((l) => l.trim().replace(/^memoire\s/, 'mémoire '))
    .filter((l) => /^(mémoire|possibles)\s/.test(l));
  const loi = lignes.filter((l) => l.startsWith('possibles')).pop() ?? null;
  return { memoires: lignes.filter(estMemoire), loi };
}

// 2. Recoller le poids : « × 2 », « A×2 » deviennent « A ×2 ».
const recoller = (l) => l.replace(/\s*×\s*(\d+)/g, ' ×$1');

// 3. Renommer : les mémoires, dans l'ordre où elles sont déclarées, deviennent nNNNNa, nNNNNb… ; la loi, loi-nNNNN.
//    Un nom est remplacé là où il est déclaré et là où la loi le nomme, mot pour mot.
function renommer(memoires, loi, id) {
  const noms = new Map();
  for (const l of memoires) {
    const nom = l.slice('mémoire'.length).trim().split(/\s|=/)[0];
    if (nom && !noms.has(nom)) noms.set(nom, `${id}${lettre(noms.size)}`);
  }
  const memoiresRenommees = memoires.map((l) => l.replace(/^mémoire\s+([^\s=]+)/, (m, nom) => `mémoire ${noms.get(nom) ?? nom}`));
  const egal = loi.indexOf('=');
  const droite = egal < 0 ? '' : loi.slice(egal + 1);
  const loiRenommee = `possibles loi-${id} =${droite.split('|').map((o) => o.replace(/^(\s*)(\S+)/, (m, blanc, mot) => `${blanc}${noms.get(mot) ?? mot}`)).join('|')}`;
  return { memoires: memoiresRenommees, loi: egal < 0 ? loi : loiRenommee, noms: [...noms.keys()] };
}

const entropie = (poids) => {
  const total = poids.reduce((s, x) => s + x, 0);
  return -poids.reduce((s, x) => s + (x > 0 ? (x / total) * Math.log2(x / total) : 0), 0);
};

// La normalisation d'une réponse, pour le rang « rang » : rend { ok, cause, operations, ecrit, renomme, gestes,
// bloc, nom, hauteurs, bits, nomDonne }. Les gestes sont ceux de la loi, huit pas chacun, rangés dans l'ordre où la
// loi les écrit, un geste écrit deux fois comptant une fois avec la somme de ses poids. Rejets : erreur ou
// avertissement du compilateur ; mémoire de plus de huit éléments ; accord ; loi muette ; moins de deux gestes.
export function normaliser(reponse, rang) {
  const id = identifiant(rang);
  const organe = ORGANE[placeDuRang(rang)];
  const x = extraire(reponse);
  const operations = ['extraire'];
  const echec = (cause, extra = {}) => ({ ok: false, cause, operations, ecrit: x.loi ? [...x.memoires, x.loi] : x.memoires, ...extra });
  if (!x.loi) return echec('aucune ligne « possibles »');
  const recollees = { memoires: x.memoires.map(recoller), loi: recoller(x.loi) };
  if ([...recollees.memoires, recollees.loi].join('\n') !== [...x.memoires, x.loi].join('\n')) operations.push('recoller le poids');
  const r = renommer(recollees.memoires, recollees.loi, id);
  operations.push('renommer');
  const renomme = [...r.memoires, r.loi];
  const source = `langue 2\ngraine 1\nclinamen 0.15\n${renomme.join('\n')}\nà 0s ${organe} tire loi-${id} toutes 0.25s répète 4 dévie 0\n`;
  const c = compiler(source);
  if (!c.ok) return echec(c.erreurs[0].message.replace(/^ligne \d+ : /, ''), { renomme });
  if (c.avertissements.length) return echec(`avertissement : ${c.avertissements[0].message.replace(/^ligne \d+ : /, '')}`, { renomme });
  for (const l of r.memoires) {
    const n = l.split('=').slice(1).join('=').trim().split(/\s+/).length;
    if (n > 8) return echec(`mémoire de ${n} éléments (huit au plus)`, { renomme });
  }
  const options = new Map(parser(source).possibles).get(`loi-${id}`);
  const gestes = [];
  for (const o of options) {
    let pas;
    if (o.silence) pas = [];
    else if (o.memoire) pas = o.motif.map((n) => (n ? n.nom : '_'));
    else if (o.notes.length === 1) pas = [o.notes[0].nom];
    else return echec('accord (plusieurs notes hors d’une mémoire)', { renomme });
    while (pas.length < 8) pas.push('_');
    const cle = pas.join(' ');
    const deja = gestes.find((g) => g.geste === cle);
    if (deja) deja.poids += o.poids;
    else gestes.push({ geste: cle, poids: o.poids });
  }
  for (const g of gestes) g.sonore = g.geste.split(' ').some((p) => p !== '_');
  if (!gestes.some((g) => g.sonore)) return echec('loi muette', { renomme });
  if (gestes.length < 2) return echec('un seul geste distinct', { renomme });
  operations.push('mettre en cellule');
  const hauteurs = new Set();
  for (const o of options) {
    for (const n of o.notes ?? []) hauteurs.add(n.midi);
    for (const n of o.motif ?? []) if (n) hauteurs.add(n.midi);
  }
  // Le nom : la première note de chacun des trois gestes sonores les plus lourds (à poids égal, le premier écrit).
  const nom = gestes.filter((g) => g.sonore).map((g, i) => ({ g, i })).sort((a, b) => b.g.poids - a.g.poids || a.i - b.i)
    .slice(0, 3).map(({ g }) => g.geste.split(' ').find((p) => p !== '_'));
  // 4. Mettre en cellule : chaque geste devient une mémoire de vingt-quatre pas, le geste dans les huit premiers.
  const bloc = [
    ...gestes.map((g, i) => `mémoire ${id}g${i + 1} = ${g.geste} ${Array(16).fill('_').join(' ')}`),
    `possibles loi-${id} = ${gestes.map((g, i) => `${id}g${i + 1} ×${g.poids}`).join(' | ')}`,
  ];
  const donne = r.noms[0] ? r.noms[0].normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '') : '';
  return {
    ok: true,
    operations,
    ecrit: [...x.memoires, x.loi],
    renomme,
    gestes,
    bloc,
    nom,
    hauteurs: [...hauteurs].sort((a, b) => a - b),
    bits: entropie(gestes.map((g) => g.poids)),
    nomDonne: /^\p{L}/u.test(donne) ? donne : null,
  };
}

// --------------------------------------------------------------------------------------------- ce que la cadette entend

// Les gestes d'une place dans une page compilée : pour chaque cellule où elle sonne, ses huit premiers pas (un
// quart de seconde chacun, à l'instant écrit), comme les écoute la cadette ; d'une note à plusieurs voix, la première.
export function gestesDeLaPage(compile, place) {
  const decalage = PLACES.indexOf(place) * 2;
  const cellules = new Map();
  for (const e of compile.evenements) {
    if (e.organe !== ORGANE[place] || !e.rappel || !e.tirage || !e.notes?.length) continue;
    const t = (e.tNominal ?? e.t) - decalage;
    const k = Math.floor(t / CELLULE);
    const i = Math.round((t - CELLULE * k) / 0.25);
    if (i < 0 || i >= 8) continue;
    if (!cellules.has(k)) cellules.set(k, Array(8).fill('_'));
    cellules.get(k)[i] = e.notes[0].nom;
  }
  return [...cellules.values()].map((pas) => pas.join(' '));
}

const midiDuGeste = (geste) => new Map(parser(`langue 2\nmémoire z = ${geste}\n`).memoires).get('z').map((n) => (n ? n.midi : null));

// La loi entendue : les comptes deviennent des poids sur cent (un au moins) ; le geste le plus fréquent devient une
// mémoire au nom de la lignée, les gestes qui n'en sont qu'une transposition s'écrivent « transpose N », une note
// seule au premier pas s'écrit seule, tout autre geste est une mémoire de plus (nom2, nom3…). À compte égal, l'ordre
// où ils ont été entendus. Une loi a deux possibles au moins : s'il n'en reste qu'un, le second est le silence.
export function ecrireLoiEntendue(nom, comptes) {
  const tries = [...comptes].sort((a, b) => b[1] - a[1]);
  const total = tries.reduce((s, [, c]) => s + c, 0);
  if (!total) return null;
  const memoires = [{ nom, geste: tries[0][0], midi: midiDuGeste(tries[0][0]) }];
  const options = [];
  for (const [geste, c] of tries) {
    const poids = Math.max(1, Math.round((100 * c) / total));
    const m = midiDuGeste(geste);
    let ecrit = null;
    for (const mem of memoires) {
      if (mem.midi.length !== m.length || !mem.midi.every((v, i) => (v === null) === (m[i] === null))) continue;
      const d = m.map((v, i) => (v === null ? null : v - mem.midi[i])).filter((v) => v !== null);
      if (d.every((v) => v === d[0])) {
        ecrit = d[0] === 0 ? mem.nom : `${mem.nom} transpose ${d[0]}`;
        break;
      }
    }
    if (!ecrit && m.filter((v) => v !== null).length === 1 && m[0] !== null) ecrit = geste.split(' ')[0];
    if (!ecrit) {
      const mem = { nom: `${nom}${memoires.length + 1}`, geste, midi: m };
      memoires.push(mem);
      ecrit = mem.nom;
    }
    options.push(`${ecrit} ×${poids}`);
  }
  if (options.length < 2) options.push('_ ×1');
  return [...memoires.map((mm) => `mémoire ${mm.nom} = ${mm.geste}`), `possibles loi-${nom} = ${options.join(' | ')}`].join('\n');
}

// Une loi entendue se lit : elle compile seule, sans avertissement.
export function loiEntendueLisible(texte, nom) {
  const c = compiler(`langue 2\ngraine 1\nclinamen 0.15\n${texte}\nà 0s corde tire loi-${nom} toutes 0.25s répète 4 dévie 0\n`);
  return c.ok && c.avertissements.length === 0;
}

// Les hauteurs (MIDI) qu'une loi entendue fait sonner.
export function hauteursEntendues(texte) {
  if (!texte) return [];
  const ast = parser(`langue 2\n${texte}\n`);
  const h = new Set();
  for (const [, options] of ast.possibles ?? []) {
    for (const o of options) {
      for (const n of o.notes ?? []) h.add(n.midi);
      for (const n of o.motif ?? []) if (n) h.add(n.midi);
    }
  }
  return [...h].sort((a, b) => a - b);
}

// --------------------------------------------------------------------------------------------- le journal de l'année

// Les lignes du journal (des objets), regroupées par rang. Une relève est écrite quand un essai est né, ou que ses
// trois essais sont rejetés ; les rangs écrits forment le début de l'année, sans trou.
export function lireAnnee(lignes) {
  const parRang = [];
  for (const l of lignes) {
    if (!Number.isInteger(l.rang) || l.rang < 0 || l.rang >= RELEVES) throw new Error(`journal de l’année : rang invalide ${l.rang}`);
    (parRang[l.rang] ??= { rang: l.rang, famille: l.famille, entendue: l.entendue ?? null, essais: [] }).essais.push(l);
  }
  for (let r = 0; r < parRang.length; r++) {
    const e = parRang[r];
    if (!e) throw new Error(`journal de l’année : le rang ${r} manque`);
    e.essais.sort((a, b) => a.essai - b.essai);
    if (!e.essais.every((x, i) => x.essai === i)) throw new Error(`journal de l’année : essais du rang ${r} non contigus`);
  }
  return parRang;
}

export const lireJsonl = (texte) => texte.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));

// Une relève écrite, normalisée une fois : née (sa loi, son nom) ou mort-née (ses rejets). Les essais sont relus
// dans l'ordre ; le premier qui passe la normalisation est retenu.
export function releveEcrite(annee, rang, cache = null) {
  if (cache?.has(rang)) return cache.get(rang);
  const e = annee[rang];
  if (!e) return null;
  const essais = e.essais.map((x) => ({ essai: x.essai, texte: x.texte, verdictFige: x.verdict, ...normaliser(x.texte, rang) }));
  const retenu = essais.find((x) => x.ok) ?? null;
  const complete = Boolean(retenu) || essais.length >= ESSAIS;
  const r = complete ? { rang, id: identifiant(rang), place: placeDuRang(rang), famille: e.famille, entendue: e.entendue, essais, retenu, nee: Boolean(retenu) } : null;
  if (cache) cache.set(rang, r);
  return r;
}

// Le nom qu'aura la lignée dans la consigne suivante : celui de sa première mémoire (lettres et chiffres), s'il se lit.
export function nomDeLaLignee(ecrite) {
  if (!ecrite?.nee) return null;
  return ecrite.retenu.nomDonne ?? ecrite.id;
}

// --------------------------------------------------------------------------------------------- la loi des relèves

// lireReleves(source, lignesDuJournal) : la loi des relèves, au sens de lireLoi() (src/monde/loi.js), et de quoi
// compiler chaque page : etat(ms) rend l'état du monde à cet instant, retouché là où vit une lignée écrite, avec le
// texte de la page (« texte »). compilerPage et le jeu sans fin le lisent quand la loi le donne.
export function lireReleves(source, lignes = []) {
  const base = lireLoi(source);
  const manieres = Object.fromEntries(PLACES.map((p) => [p, base.manieres[p].filter((m) => !ETATS_ECRITS.includes(m))]));
  const annee = lireAnnee(lignes);
  const cache = new Map();
  const texte = source.split('\n');
  const emplacements = {};
  for (const place of PLACES) {
    const ligne = (debut) => {
      const i = texte.findIndex((l) => l.startsWith(debut));
      if (i < 0) throw new Error(`les relèves : l’emplacement « ${debut} » manque`);
      return i;
    };
    emplacements[place] = { memoire: ligne(`mémoire écrite-${place} =`), loi: ligne(`possibles loi-écrite-${place} =`), nom: ligne(`mémoire nom-écrite-${place} =`) };
    if (emplacements[place].loi !== emplacements[place].memoire + 1 || emplacements[place].nom !== emplacements[place].loi + 1) throw new Error(`les relèves : l’emplacement de « ${place} » tient en trois lignes qui se suivent`);
  }
  const loi = {
    ...base,
    manieres,
    annee,
    releves: annee.length,
    empreinte: hashChaine(source, empreinteDuTexte(JSON.stringify(lignes))).toString(36),
    ecrite: (rang) => releveEcrite(annee, rang, cache),
  };
  // Le texte d'une page : les emplacements des places où vit une lignée née reçoivent sa loi et son nom.
  const texteDeLaPage = (posees) => {
    const lignesDeLaPage = texte.slice();
    // Du bas vers le haut : les numéros des emplacements restent justes.
    for (const place of [...PLACES].reverse()) {
      const e = posees[place];
      if (!e) continue;
      const ou = emplacements[place];
      lignesDeLaPage.splice(ou.memoire, 3, ...e.retenu.bloc, `mémoire nom-écrite-${place} = ${e.retenu.nom.join(' ')}`);
    }
    let t = lignesDeLaPage.join('\n');
    for (const place of PLACES) if (posees[place]) t = t.split(`tire loi-écrite-${place} `).join(`tire loi-${posees[place].id} `);
    return t;
  };
  loi.etat = (ms) => {
    const etat = etatDuMonde(ms, loi);
    const ecrites = etat.lignees.map((l) => ({ l, e: loi.ecrite(l.rang - RANG_ZERO) })).filter((x) => x.e);
    if (ecrites.length === 0) return etat;
    const o = etat.optionsDeCompilation;
    const choixImposes = { ...o.choixImposes };
    const naissances = { ...o.naissances };
    const posees = {};
    const lignees = etat.lignees.map((l) => ({ ...l }));
    for (const { l, e } of ecrites) {
      delete naissances[`loi-${l.maniere}`];
      const x = lignees.find((y) => y.rang === l.rang);
      x.ecrite = { rang: e.rang, id: e.id, famille: e.famille, nee: e.nee, nom: e.nee ? e.retenu.nom : null };
      if (e.nee) {
        const muette = etat.heure === 'relève' && l.role === 'cadette';
        choixImposes[l.place] = muette ? 'nommée' : 'écrite';
        if (!muette) naissances[`loi-${e.id}`] = l.graine;
        x.maniere = 'écrite';
        posees[l.place] = e;
      } else {
        choixImposes[l.place] = 'absente';
        x.maniere = 'absente';
      }
    }
    // Personne ne répond depuis une place vide : l'autre place « répond » à une place où rien n'est capté.
    if (choixImposes[choixImposes.répond] === 'absente') choixImposes.répond = PLACES.find((p) => p !== choixImposes.répond);
    return { ...etat, lignees, optionsDeCompilation: { ...o, choixImposes, naissances }, texte: texteDeLaPage(posees) };
  };
  return loi;
}

// --------------------------------------------------------------------------------------------- bilan et permutation

// La part d'héritage d'une naissance : la part de ses hauteurs qu'on entendait de la morte (null : rien entendu).
export function partDHeritage(ecrite) {
  if (!ecrite?.nee || !ecrite.entendue) return null;
  const entendues = new Set(hauteursEntendues(ecrite.entendue));
  const h = ecrite.retenu.hauteurs;
  return h.filter((m) => entendues.has(m)).length / h.length;
}

const mediane = (liste) => {
  if (!liste.length) return null;
  const s = [...liste].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

// Le test de permutation des familles, à place égale : la statistique est la dispersion des parts d'héritage moyennes
// des familles (somme sur les familles de n·(moyenne − moyenne générale)²), sur les naissances dont la mère a été
// entendue ; les familles sont permutées à l'intérieur de chaque place. p = (1 + #{permutées ≥ observée}) / (1 + N).
export const PERMUTATIONS = 10000;
export const SEUIL_DE_PERMUTATION = 0.01;
export const PHRASES = {
  separees: 'certaines familles recopient, d’autres déplacent : la part d’héritage les sépare',
  confondues: 'rien d’audible ne sépare les familles',
};
export function permutation(points, { n = PERMUTATIONS, graine = hashChaine(6018, 'permutation') } = {}) {
  const stat = (familles) => {
    const total = points.reduce((s, p) => s + p.part, 0) / points.length;
    const parFamille = new Map();
    points.forEach((p, i) => {
      const f = parFamille.get(familles[i]) ?? { n: 0, s: 0 };
      f.n++;
      f.s += p.part;
      parFamille.set(familles[i], f);
    });
    let s = 0;
    for (const f of parFamille.values()) s += f.n * (f.s / f.n - total) ** 2;
    return s;
  };
  const observee = stat(points.map((p) => p.famille));
  const hasard = creerPRNG(graine);
  const strates = PLACES.map((place) => points.map((p, i) => (p.place === place ? i : -1)).filter((i) => i >= 0));
  let auMoins = 0;
  const familles = points.map((p) => p.famille);
  for (let k = 0; k < n; k++) {
    for (const idx of strates) {
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(hasard.next() * (i + 1));
        [familles[idx[i]], familles[idx[j]]] = [familles[idx[j]], familles[idx[i]]];
      }
    }
    if (stat(familles) >= observee - 1e-12) auMoins++;
  }
  return { observee, p: (1 + auMoins) / (1 + n), n, points: points.length };
}

// Le bilan de ce qui est écrit : par famille et en tout, les relèves, les naissances, les essais, les mort-nées ; à la
// naissance, les médianes des gestes et des bits ; la part d'héritage moyenne ; le test de permutation et sa phrase.
export function bilan(loi) {
  const ecrites = [];
  for (let r = 0; r < loi.releves; r++) {
    const e = loi.ecrite(r);
    if (e) ecrites.push(e);
  }
  const compte = (liste) => {
    const nees = liste.filter((e) => e.nee);
    const parts = nees.map(partDHeritage).filter((x) => x !== null);
    return {
      releves: liste.length,
      nees: nees.length,
      mortNees: liste.length - nees.length,
      essais: liste.reduce((s, e) => s + e.essais.length, 0),
      gestes: mediane(nees.map((e) => e.retenu.gestes.length)),
      bits: mediane(nees.map((e) => e.retenu.bits)),
      heritage: parts.length ? parts.reduce((s, x) => s + x, 0) / parts.length : null,
      heritages: parts.length,
    };
  };
  const familles = Object.fromEntries(FAMILLES.map((f) => [f, compte(ecrites.filter((e) => e.famille === f))]));
  const points = ecrites.filter((e) => partDHeritage(e) !== null).map((e) => ({ famille: e.famille, place: e.place, part: partDHeritage(e) }));
  const test = points.length >= 2 ? permutation(points) : null;
  return {
    total: compte(ecrites),
    familles,
    permutation: test,
    phrase: test && test.p < SEUIL_DE_PERMUTATION ? PHRASES.separees : PHRASES.confondues,
  };
}

// Les seuils fixés avant le calcul : une naissance dans plus de 85 % des relèves ; par place et par mois, une
// médiane d'au moins trois gestes et 1,2 bit à la naissance. Un mois ne compte que lorsqu'il est complet.
export const SEUILS = { naissances: 0.85, gestes: 3, bits: 1.2 };
export function seuils(loi, { moisIncomplets = false } = {}) {
  const ecrites = [];
  for (let r = 0; r < loi.releves; r++) if (loi.ecrite(r)) ecrites.push(loi.ecrite(r));
  const nees = ecrites.filter((e) => e.nee);
  const groupes = new Map();
  for (const e of ecrites) {
    const mois = moisDuRang(e.rang);
    const cle = `${e.place} ${String(mois).padStart(2, '0')}`;
    if (!groupes.has(cle)) groupes.set(cle, { place: e.place, mois, releves: [] });
    groupes.get(cle).releves.push(e);
  }
  const relevesDuMois = (mois) => JOURS_DES_MOIS[mois - 1];
  const mois = [...groupes.values()].filter((g) => moisIncomplets || g.releves.length === relevesDuMois(g.mois)).map((g) => {
    const n = g.releves.filter((e) => e.nee);
    const gestes = mediane(n.map((e) => e.retenu.gestes.length));
    const bits = mediane(n.map((e) => e.retenu.bits));
    return { place: g.place, mois: g.mois, releves: g.releves.length, nees: n.length, gestes, bits, tenu: gestes !== null && gestes >= SEUILS.gestes && bits >= SEUILS.bits };
  });
  const partDesNaissances = ecrites.length ? nees.length / ecrites.length : null;
  return {
    releves: ecrites.length,
    nees: nees.length,
    partDesNaissances,
    naissancesTenues: partDesNaissances !== null && partDesNaissances > SEUILS.naissances,
    mois,
    tenus: partDesNaissances !== null && partDesNaissances > SEUILS.naissances && mois.every((m) => m.tenu),
  };
}
