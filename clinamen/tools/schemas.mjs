#!/usr/bin/env node
// Les schémas de la documentation, calculés.
//
// Chaque figure chiffrée de docs/ sort du compilateur, de l'horloge du monde ou de la règle même qu'elle montre (loi
// de Boltzmann, oubli, poids de l'attention) : aucune valeur n'y est recopiée à la main. Une figure ne peut donc pas
// dire autre chose que la langue : tests/docs.test.mjs refait le calcul et exige les fichiers écrits, au caractère
// près. Après une retouche d'une pièce ou d'un mot, relancer l'outil.
//
// Usage : node tools/schemas.mjs   (écrit docs/schemas/*.svg, et retire ceux que l'outil ne calcule plus)
// En module : schemas() → [{ nom, svg }], deux fichiers par figure
//
// La charte : fond sombre, celui de l'instrument (nom.svg), et fond clair (nom-clair.svg) ; une page les montre par
// <picture>, selon le thème du lecteur. Chaque fichier porte son propre fond et reste lisible seul. Ni feuille de
// style ni script : des attributs de présentation. Texte à empattements, code et nombres en chasse fixe, jamais sous
// 14 unités. L'or et le corail pour ce que la figure montre ; une note nommée prend la teinte que lui donne
// l'instrument (src/lumiere/synesthesie.js). Aucune information n'est portée par la couleur seule : chaque
// distinction a aussi une forme (plein, évidé, tirets, disque, carré, triangle) et un nom écrit.
// Coût : quelques secondes (le Livre V fait apprendre ses deux réseaux).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { boltzmann, entropie } from '../src/langue/exact.js';
import { lireLoi } from '../src/monde/loi.js';
import { etatDuMonde } from '../src/monde/horloge.js';
import { teinteMidi } from '../src/lumiere/synesthesie.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DOSSIER = path.join(RACINE, 'docs', 'schemas');
const lire = (chemin) => fs.readFileSync(path.join(RACINE, chemin), 'utf8');

// ------------------------------------------------------------------------------------------------------------------
// Écriture
// ------------------------------------------------------------------------------------------------------------------

export const PALETTES = {
  sombre: { fond: '#050508', encre: '#ede6d6', sourdine: '#a8a192', ligne: '#56524a', surface: '#15151b', or: '#e5c687', corail: '#f39a86', note: [62, 66] },
  clair: { fond: '#f7f2e7', encre: '#1b1915', sourdine: '#5f594c', ligne: '#b3ab99', surface: '#eae3d2', or: '#7d5c12', corail: '#a8402b', note: [58, 30] },
};
const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif";
const MONO = "'SF Mono',SFMono-Regular,Menlo,Consolas,monospace";
// Les figures se dessinent sur 720 unités et se publient sur 960 : le contenu est mis à l'échelle 4/3.
export const ECHELLE = 4 / 3;

// Chaque classe du dessin devient des attributs, selon le thème.
const attributs = (p) => ({
  fond: { fill: p.fond }, sur: { fill: p.fond },
  e: { fill: p.encre }, d: { fill: p.sourdine }, se: { stroke: p.encre }, sd: { stroke: p.sourdine }, sg: { stroke: p.ligne },
  ch: { fill: p.or }, sch: { stroke: p.or }, fr: { fill: p.corail }, sfr: { stroke: p.corail },
  gr: { fill: p.ligne }, sgr: { stroke: p.ligne }, zone: { fill: p.surface },
});
function resoudre(svg, theme) {
  const p = PALETTES[theme];
  const table = attributs(p);
  return svg
    .replace(/<(text|line|rect|circle|polyline|path|polygon)\b([^>]*?) class="([^"]*)"([^>]*?)(\/?)>/g, (m, balise, avant, classes, apres, seule) => {
      const cl = classes.split(/\s+/);
      const o = {};
      if (balise === 'text') {
        o['font-family'] = cl.includes('m') ? MONO : SERIF;
        if (cl.includes('d') && !cl.includes('m') && !/font-style=/.test(avant + apres)) o['font-style'] = 'italic';
      }
      for (const c of cl) Object.assign(o, table[c] || {});
      return `<${balise}${avant}${apres}${Object.entries(o).map(([k, v]) => ` ${k}="${v}"`).join('')}${seule}>`;
    })
    .replace(/NOTE\(([\d.]+)\)/g, (m, h) => `hsl(${h},${p.note[0]}%,${p.note[1]}%)`);
}

const r = (x) => Math.round(x * 10) / 10;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const MOINS = '−';
// Un nombre à la française : virgule décimale, vrai signe moins.
const fr = (x, d = 0) => {
  const s = Math.abs(x).toFixed(d).replace('.', ',');
  return Number(s.replace(',', '.')) === 0 || x >= 0 ? s : MOINS + s;
};
const signe = (x, d) => (Number(Math.abs(x).toFixed(d)) === 0 ? fr(0, d) : (x > 0 ? '+' : MOINS) + fr(Math.abs(x), d));
const degre = (d) => (d < 0 ? MOINS + -d : String(d)) + '°';
const mmss = (s) => {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const NOMS = ['do', 'do♯', 'ré', 'ré♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'si'];
const nomMidi = (m) => `${NOMS[m % 12]}${Math.floor(m / 12) - 1}`;

const T = (x, y, contenu, { cls = 'e', taille = 13, ancre, poids, italique, extra = '' } = {}) =>
  `<text x="${r(x)}" y="${r(y)}" class="${cls}" font-size="${Math.max(taille, 10.5)}"${ancre ? ` text-anchor="${ancre}"` : ''}` +
  `${poids ? ` font-weight="${poids}"` : ''}${italique ? ' font-style="italic"' : ''}${extra}>${esc(contenu)}</text>`;
const L = (x1, y1, x2, y2, cls, ep = 1, extra = '') =>
  `<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}" class="${cls}" stroke-width="${ep}"${extra}/>`;
const R = (x, y, l, h, cls, extra = '') =>
  `<rect x="${r(x)}" y="${r(y)}" width="${r(l)}" height="${r(h)}" class="${cls}"${extra}/>`;
const C = (x, y, rayon, cls, extra = '') => `<circle cx="${r(x)}" cy="${r(y)}" r="${r(rayon)}" class="${cls}"${extra}/>`;
const P = (points, cls, ep = 1.5, extra = '') =>
  `<polyline points="${points.map(([x, y]) => `${r(x)},${r(y)}`).join(' ')}" class="${cls}" stroke-width="${ep}" fill="none" stroke-linejoin="round"${extra}/>`;
const TIRETS = ' stroke-dasharray="6 4.5"';
const POINTS = ' stroke-dasharray="1.5 4.5" stroke-linecap="round"';
const VIDE = ' fill="none"';

// Une figure : son titre et sa description pour qui ne la voit pas, son fond, son numéro et son titre visibles ; deux
// fichiers, l'un sur le fond sombre de l'instrument, l'autre sur fond clair.
function figure(nom, { largeur, hauteur, titre, desc, numero, echelle = ECHELLE }, corps) {
  const elements = corps.flat(Infinity).filter(Boolean);
  const tete = elements.find((x) => typeof x === 'object' && x.entete);
  const dessin = elements.filter((x) => typeof x === 'string');
  const L960 = Math.round(largeur * echelle);
  const H960 = Math.ceil(hauteur * echelle);
  const entete = tete ? [
    numero ? `<text x="40" y="48" class="m ch" font-size="14" letter-spacing="1">${numero}</text>` : null,
    `<text x="${numero ? 80 : 40}" y="48" class="e" font-size="22">${esc(tete.titre)}</text>`,
    tete.sousTitre ? `<text x="40" y="76" class="d" font-size="14">${esc(tete.sousTitre)}</text>` : null,
  ].filter(Boolean) : [];
  const brut = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${L960}" height="${H960}" viewBox="0 0 ${L960} ${H960}" role="img" aria-labelledby="titre desc">`,
    `<title id="titre">${esc(titre)}</title>`,
    `<desc id="desc">${esc(desc)}</desc>`,
    `<rect x="0" y="0" width="${L960}" height="${H960}" rx="16" class="fond"/>`,
    ...entete,
    echelle === 1 ? null : `<g transform="scale(${echelle.toFixed(7)})">`,
    ...dessin,
    echelle === 1 ? null : '</g>',
    '</svg>',
    '',
  ].filter((x) => x !== null).join('\n');
  return [{ nom, svg: resoudre(brut, 'sombre') }, { nom: `${nom}-clair`, svg: resoudre(brut, 'clair') }];
}

const entete = (titre, sousTitre) => ({ entete: true, titre, sousTitre });

// Une forme : celle qui distingue, avec la couleur, une série d'une autre.
function forme(x, y, t, quoi, cls) {
  const s = cls.startsWith('s') ? cls : `s${cls}`;
  const f = cls.startsWith('s') ? cls.slice(1) : cls;
  switch (quoi) {
    case 'disque': return C(x, y, t / 2, f);
    case 'anneau': return C(x, y, t / 2 - 0.6, s, ' fill="none" stroke-width="1.3"');
    case 'carre': return R(x - t / 2, y - t / 2, t, t, f, ' rx="1"');
    case 'triangle': return `<polygon points="${r(x)},${r(y - t / 2 - 0.6)} ${r(x + t / 2 + 0.4)},${r(y + t / 2 - 0.2)} ${r(x - t / 2 - 0.4)},${r(y + t / 2 - 0.2)}" class="${f}"/>`;
    case 'losange': return `<polygon points="${r(x)},${r(y - t / 2 - 0.8)} ${r(x + t / 2 + 0.8)},${r(y)} ${r(x)},${r(y + t / 2 + 0.8)} ${r(x - t / 2 - 0.8)},${r(y)}" class="${f}"/>`;
    case 'plein': return R(x - t / 2, y - t / 2, t, t, f, ' rx="2"');
    case 'evide': return R(x - t / 2 + 0.6, y - t / 2 + 0.6, t - 1.2, t - 1.2, s, ' fill="none" stroke-width="1.2" rx="2"');
    case 'tirets': return R(x - t / 2 + 0.6, y - t / 2 + 0.6, t - 1.2, t - 1.2, s, ' fill="none" stroke-width="1.2" rx="2" stroke-dasharray="2.5 2"');
    case 'trait': return L(x - t, y, x + t, y, s, 2.2, ' stroke-linecap="round"');
    case 'trait-tirets': return L(x - t, y, x + t, y, s, 2.2, TIRETS);
    case 'trait-points': return L(x - t, y, x + t, y, s, 2.2, POINTS);
    case 'tiret': return L(x - t / 2, y, x + t / 2, y, s, 2, ' stroke-linecap="round"');
    default: throw new Error(`forme inconnue « ${quoi} »`);
  }
}

// Une légende : la forme, puis son nom.
const legende = (x, y, cls, texte, { trait = false, quoi } = {}) => [
  forme(x + 7, y - 4, trait ? 7 : 10, quoi ?? (trait ? 'trait' : 'plein'), cls),
  T(x + 20, y, texte, { cls: 'd', taille: 11 }),
];

// ------------------------------------------------------------------------------------------------------------------
// Les pièces
// ------------------------------------------------------------------------------------------------------------------

const LIVRES = {
  2: 'oeuvres/livres/2-le-clinamen.clinamen',
  4: 'oeuvres/livres/4-les-simulacres.clinamen',
  5: 'oeuvres/livres/5-naissance-du-langage.clinamen',
  6: 'oeuvres/livres/6-les-meteores-et-la-peste.clinamen',
};
const RESEAU = 'oeuvres/hors-livres/1-ce-qu-un-reseau-attend.clinamen';
const RECUIT = 'oeuvres/hors-livres/2-le-recuit.clinamen';
const MONDE = 'oeuvres/monde/monde.clinamen';

const exemples = (fichier) => [...lire(fichier).matchAll(/```clinamen\n([\s\S]*?)```/g)].map((m) => m[1]);
const avecGraine = (source, graine) => source.replace(/^graine \d+$/m, `graine ${graine}`);

// Les exemples que la page des mécanismes écrit, et dont les figures sont tirées.
export const EXEMPLE_SURPRISE = [
  'langue 2',
  'graine 6',
  'clinamen 0',
  'à 0s corde motif do4 ré4 do4 ré4 do4 ré4 do4 ré4 do4 ré4 do4 ré4 sol4 ré4 do4 ré4 toutes 0.5s',
  '',
].join('\n');
export const EXEMPLE_TEMPERATURE = { poids: [5, 3, 1, 1], temperatures: [0, 0.5, 1, 2, 10] };

// ------------------------------------------------------------------------------------------------------------------
// Les figures
// ------------------------------------------------------------------------------------------------------------------

// Les trois souvenirs du Recuit, et le mélange capté : chacun sa forme, sa couleur et son trait.
const SOUVENIRS = {
  berceuse: { c: 'e', forme: 'disque', trait: 'trait-points', tirets: POINTS },
  appel: { c: 'ch', forme: 'carre', trait: 'trait', tirets: '' },
  carillon: { c: 'fr', forme: 'triangle', trait: 'trait-tirets', tirets: TIRETS },
  recuit: { c: 'd', forme: 'losange', trait: 'trait', tirets: '' },
};

// La pluie parallèle, et l'atome qui dévie d'un rien.
function pluie() {
  const largeur = 720;
  const hauteur = 170;
  let g = 53;
  const hasard = () => {
    g = (g * 1103515245 + 12345) % 2147483648;
    return g / 2147483648;
  };
  const DEVIE = 22;
  const x0 = 26 + DEVIE * 18;
  const choc = { x: x0 + 36, y: 116 };
  const atomes = [];
  for (let i = 0; i < 38; i++) {
    const x = 26 + i * 18;
    let y = 6 + hasard() * 30;
    while (y < 128) {
      const l = 10 + hasard() * 14;
      const cache = (i === DEVIE && y + l > 34) || (i === DEVIE + 2 && y + l > 96 && y < 132);
      if (!cache) atomes.push(L(x, y, x, Math.min(y + l, 136), 'sd', 1.3, ' stroke-linecap="round"'));
      y += l + 14 + hasard() * 26;
    }
  }
  return figure('pluie', {
    largeur,
    hauteur,
    titre: 'La pluie et l’écart',
    desc: 'Des atomes tombent en traits verticaux, parallèles. Un seul s’écarte d’un rien de sa verticale, rencontre son voisin, et un anneau marque le choc.',
  }, [
    atomes,
    `<path d="M${x0} 12 L${x0} 70 C${x0} 92 ${x0 + 14} 104 ${choc.x - 3} ${choc.y - 2}" class="sch" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    L(choc.x, choc.y + 4, choc.x, choc.y + 20, 'sch', 2, ' stroke-linecap="round"'),
    C(choc.x, choc.y, 9, 'sch', ' fill="none" stroke-width="1.5"'),
    L(choc.x + 12, choc.y - 8, choc.x + 19, choc.y - 13, 'sch', 1.5),
    L(choc.x + 13, choc.y + 3, choc.x + 21, choc.y + 4, 'sch', 1.5),
    L(choc.x - 12, choc.y - 9, choc.x - 18, choc.y - 15, 'sch', 1.5),
    T(largeur - 24, hauteur - 16, 'nec regione loci certa nec tempore certo', { cls: 'd', taille: 12, ancre: 'end', italique: true }),
  ]);
}

// L'ouverture du manifeste : une loi, et la suite qu'en tirent trois graines.
function cloche() {
  const source = exemples('MANIFESTE.md')[0];
  const graines = [9, 10, 11];
  const suites = graines.map((g) => compiler(avecGraine(source, g)).tirages.map((t) => t.valeur));
  const loi = compiler(source).evenements[0].tirage.loi;
  const valeurs = ['ré5', 'la4', '_'];
  const etiquette = { 'ré5': 'ré', 'la4': 'la' };
  const corps = [entete('Une loi, trois graines', 'possibles sort = ré5 ×2 | la4 | _ — la cloche tire huit fois, toutes les deux secondes')];
  // La loi
  const base = 196;
  valeurs.forEach((v, i) => {
    const x = 34 + i * 50;
    const h = loi[i] * 180;
    corps.push(v === '_' ? R(x + 0.6, base - h + 0.6, 32.8, h - 1.2, 'sd', VIDE + ' stroke-width="1.2" stroke-dasharray="3 3" rx="4"') : v === 'la4' ? R(x + 0.7, base - h + 0.7, 32.6, h - 1.4, 'sfr', VIDE + ' stroke-width="1.4" rx="4"') : R(x, base - h, 34, h, 'ch', ' rx="4"'));
    corps.push(T(x + 17, base - h - 6, `${fr(loi[i] * 100)} %`, { cls: 'm d', taille: 11, ancre: 'middle' }));
    corps.push(T(x + 17, base + 16, v === '_' ? 'silence' : v, { taille: 12, ancre: 'middle' }));
  });
  corps.push(T(34, 84, 'la loi', { cls: 'd', taille: 12 }));
  // Les tirages
  const x0 = 332;
  suites.forEach((suite, k) => {
    const y = 76 + k * 46;
    corps.push(T(x0 - 14, y + 22, `graine ${graines[k]}`, { cls: k === 0 ? 'e' : 'd', taille: 12, ancre: 'end' }));
    suite.forEach((v, j) => {
      const x = x0 + j * 46;
      if (v === '_') corps.push(L(x + 13, y + 17, x + 27, y + 17, 'sd', 2, ' stroke-linecap="round"'));
      else if (v === 'la4') corps.push(R(x + 0.7, y + 0.7, 38.6, 32.6, 'sfr', VIDE + ' stroke-width="1.4" rx="6"'), T(x + 20, y + 22, etiquette[v], { cls: 'fr', taille: 14, ancre: 'middle' }));
      else corps.push(R(x, y, 40, 34, 'ch', ' rx="6"'), T(x + 20, y + 22, etiquette[v], { cls: 'sur', taille: 14, ancre: 'middle' }));
    });
  });
  for (let j = 0; j < 8; j++) corps.push(T(x0 + j * 46 + 20, 228, `${j * 2} s`, { cls: 'm d', taille: 10.5, ancre: 'middle' }));
  corps.push(L(204, 140, 236, 140, 'sd', 1.5), `<path d="M230 135 L238 140 L230 145" class="sd" fill="none" stroke-width="1.5"/>`);
  corps.push(T(220, 130, 'tirer', { cls: 'd', taille: 11, ancre: 'middle' }));
  return figure('cloche', {
    numero: '02',
    largeur: 720,
    hauteur: 244,
    titre: 'Une loi, trois graines',
    desc: `La loi donne au ré5 la moitié des chances, au la4 un quart, au silence un quart. Tirée huit fois, elle donne à la graine 9 : ${suites[0].map((v) => (v === '_' ? 'silence' : v)).join(', ')} ; à la graine 10 et à la graine 11, deux autres suites de la même loi.`,
  }, corps);
}

// Ce que la température fait à une loi : la table de LANGUE.md, en barres.
function temperature() {
  const { poids, temperatures } = EXEMPLE_TEMPERATURE;
  const noms = ['ré5 ×5', 'fa5 ×3', 'accord ×1', 'silence ×1'];
  const styles = ['ch', 'sch', 'fr', 'sd'];
  const formes = ['plein', 'evide', 'plein', 'tirets'];
  const legendeT = { 0: 'le destin', 1: 'la loi écrite', 10: 'presque uniforme' };
  const corps = [entete('Une loi, cinq températures', 'possibles éveil = ré5 ×5 | fa5 ×3 | la4 do5 mi5 | _ — probabilité ∝ poids^(1/T)')];
  noms.forEach((n, i) => corps.push(legende(60 + i * 150, 84, styles[i], n, { quoi: formes[i] })));
  const base = 250;
  const lignesEntropie = [];
  temperatures.forEach((t, g) => {
    const p = boltzmann(poids, t);
    const gx = 56 + g * 132;
    p.forEach((v, i) => {
      const h = Math.max(v * 140, 0.5);
      if (formes[i] === 'plein') corps.push(R(gx + i * 27, base - h, 21, h, styles[i], ' rx="2"'));
      else if (h > 1.5) corps.push(R(gx + i * 27 + 0.6, base - h + 0.6, 19.8, h - 1.2, styles[i], VIDE + ` stroke-width="1.2" rx="2"${formes[i] === 'tirets' ? ' stroke-dasharray="2.5 2"' : ''}`));
      corps.push(T(gx + i * 27 + 10.5, base - h - 5, fr(v * 100), { cls: 'm d', taille: 10, ancre: 'middle' }));
    });
    const centre = gx + 51;
    const h = entropie(p);
    lignesEntropie.push(h);
    corps.push(T(centre, base + 20, `T = ${fr(t, t % 1 ? 1 : 0)}`, { cls: 'm e', taille: 13, ancre: 'middle' }));
    if (legendeT[t]) corps.push(T(centre, base + 37, legendeT[t], { cls: 'd', taille: 11.5, ancre: 'middle' }));
    corps.push(T(centre, base + 55, `${fr(h, 2)} ${Number(h.toFixed(2)) >= 2 ? 'bits' : 'bit'}`, { cls: 'm e', taille: 12, ancre: 'middle' }));
  });
  corps.push(L(40, base + 0.5, 690, base + 0.5, 'sd', 1));
  corps.push(T(24, base + 55, 'entropie', { cls: 'd', taille: 10.5 }));
  return figure('temperature', {
    numero: '03',
    largeur: 720,
    hauteur: 320,
    titre: 'Une loi, cinq températures',
    desc: `La loi éveil (poids 5, 3, 1 et 1) tirée à cinq températures. À T = 0, le ré5 seul ; à T = 1, la loi telle qu’elle est écrite (50, 30, 10 et 10 %) ; à T = 10, presque uniforme. L’entropie monte de 0 à ${fr(lignesEntropie.at(-1), 2)} bits. Les pourcentages sont au-dessus des barres.`,
  }, corps);
}

// La surprise d'une note, en bits : la répétition l'éteint, l'inattendu la rallume.
function surprise() {
  const c = compiler(EXEMPLE_SURPRISE);
  const notes = c.evenements.map((e, i) => ({ nom: e.notes[0].nom.replace(/\d$/, ''), bits: c.surprises[i].bits }));
  const max = 2 * Math.ceil(Math.max(...notes.map((n) => n.bits)) / 2);
  const base = 222;
  const echelle = 150 / max;
  const corps = [entete('La surprise d’une note, en bits', 'une corde joue do ré do ré… ; à la treizième note, un sol')];
  for (let b = 0; b <= max; b += 2) {
    corps.push(L(60, base - b * echelle, 690, base - b * echelle, 'sg', 1));
    corps.push(T(52, base - b * echelle + 4, String(b), { cls: 'm d', taille: 10.5, ancre: 'end' }));
  }
  corps.push(T(52, 66, 'bits', { cls: 'd', taille: 11, ancre: 'end' }));
  notes.forEach((n, i) => {
    const x = 72 + i * 38.5;
    const h = Math.max(n.bits * echelle, 1);
    const cls = n.nom === 'sol' ? 'ch' : 'fr';
    corps.push(R(x, base - h, 24, h, cls, ' rx="2"'));
    corps.push(T(x + 12, base - h - 5, fr(n.bits, 1), { cls: 'm d', taille: 10, ancre: 'middle' }));
    corps.push(T(x + 12, base + 16, n.nom, { taille: 11.5, ancre: 'middle' }));
  });
  return figure('surprise', {
    numero: '04',
    largeur: 720,
    hauteur: 250,
    titre: 'La surprise d’une note, en bits',
    desc: `Seize notes d’une corde. La surprise du premier do vaut ${fr(notes[0].bits, 1)} bits ; à mesure que l’alternance do-ré se répète, elle tombe presque à zéro ; le sol de la treizième note la fait remonter à ${fr(notes[12].bits, 1)} bits.`,
  }, corps);
}

// L'attention : les poids de trois souvenirs selon la netteté (Le recuit).
function attention() {
  const c = compiler(lire(RECUIT));
  const rappels = c.rappels.filter((x) => [88, 104, 119].includes(x.t));
  const ressemblances = rappels[0].poids.map((p) => p.ressemblance);
  const noms = rappels[0].poids.map((p) => p.memoire);
  const styles = SOUVENIRS;
  const x0 = 70;
  const x1 = 540;
  const y0 = 74;
  const y1 = 236;
  const X = (n) => x0 + ((Math.log10(n) + 1) / 3) * (x1 - x0);
  const Y = (p) => y1 - p * (y1 - y0);
  const poids = (n) => {
    const e = ressemblances.map((s) => Math.exp(n * s));
    const somme = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / somme);
  };
  const corps = [entete('Trois souvenirs, un indice, trois nettetés', 'indice 31° 39° 53° ; poids d’un souvenir = softmax(netteté × ressemblance)')];
  for (const p of [0, 0.5, 1]) {
    corps.push(L(x0, Y(p), x1, Y(p), 'sg', 1));
    corps.push(T(x0 - 8, Y(p) + 4, fr(p, p % 1 ? 1 : 0), { cls: 'm d', taille: 10.5, ancre: 'end' }));
  }
  for (const n of [0.1, 1, 10, 100]) corps.push(T(X(n), y1 + 18, fr(n, n < 1 ? 1 : 0), { cls: 'm d', taille: 10.5, ancre: 'middle' }));
  corps.push(T((x0 + x1) / 2, y1 + 36, 'netteté (l’inverse d’une température)', { cls: 'd', taille: 11.5, ancre: 'middle' }));
  corps.push(T(x0 + 6, Y(0.64), 'chaud : tout se mêle', { cls: 'd', taille: 11 }), T(x1 - 6, Y(0.56), 'net : un seul répond', { cls: 'd', taille: 11, ancre: 'end' }));
  noms.forEach((nom, i) => {
    const points = [];
    for (let k = 0; k <= 120; k++) {
      const n = 10 ** (-1 + (3 * k) / 120);
      points.push([X(n), Y(poids(n)[i])]);
    }
    corps.push(P(points, `s${styles[nom].c}`, 2, styles[nom].tirets));
  });
  for (const rap of rappels) {
    corps.push(L(X(rap.nettete), y0, X(rap.nettete), y1, 'sd', 1, TIRETS));
    for (const p of rap.poids) corps.push(forme(X(rap.nettete), Y(p.poids), 7, styles[p.memoire].forme, styles[p.memoire].c));
    corps.push(T(X(rap.nettete) + 4, y1 - 6, mmss(rap.t), { cls: 'm d', taille: 10.5 }));
  }
  noms.forEach((nom, i) => corps.push(legende(560, 110 + i * 28, `s${styles[nom].c}`, `${nom}, r = ${fr(ressemblances[i], 2)}`, { trait: true, quoi: styles[nom].trait }), forme(560 + 7, 110 + i * 28 - 4, 7, styles[nom].forme, styles[nom].c)));
  corps.push(T(560, 200, 'r : ressemblance à l’indice', { cls: 'd', taille: 11 }));
  const dit = rappels.map((rap) => `netteté ${fr(rap.nettete, rap.nettete % 1 ? 1 : 0)} : ${rap.poids.map((p) => `${p.memoire} ${fr(p.poids * 100)} %`).join(', ')}`).join(' ; ');
  return figure('attention', {
    numero: '05',
    largeur: 720,
    hauteur: 290,
    titre: 'Trois souvenirs, un indice, trois nettetés',
    desc: `Le poids de chaque souvenir en fonction de la netteté, pour l’indice du Recuit. Au rappel de ${mmss(rappels[0].t)}, de ${mmss(rappels[1].t)} et de ${mmss(rappels[2].t)} : ${dit}.`,
  }, corps);
}

// L'oubli : exp(−âge / fenêtre), et ce qui revient du chant du manifeste.
function oubli() {
  const source = exemples('MANIFESTE.md').find((s) => s.includes('oubli 20s'));
  const fenetres = [80, 20, 1];
  const styles = { 80: { c: 'fr', tirets: '' }, 20: { c: 'ch', tirets: TIRETS }, 1: { c: 'd', tirets: POINTS } };
  const age = 20;
  const graine = Number(source.match(/^graine (\d+)$/m)[1]);
  const retours = fenetres.map((f) => {
    const c = compiler(source.replace('oubli 20s', `oubli ${f}s`));
    const pas = new Set(c.evenements.filter((e) => e.organe === 'verre').map((e) => Math.round(((e.tNominal ?? e.t) - age) / 0.5)));
    return [...Array(8).keys()].map((j) => pas.has(j));
  });
  const x0 = 60;
  const x1 = 360;
  const y0 = 74;
  const y1 = 226;
  const X = (a) => x0 + (a / 60) * (x1 - x0);
  const Y = (p) => y1 - p * (y1 - y0);
  const corps = [entete('Un souvenir de vingt secondes, trois fenêtres d’oubli', 'chaque note revient avec la probabilité exp(−âge / fenêtre)')];
  for (const p of [0, 0.5, 1]) {
    corps.push(L(x0, Y(p), x1, Y(p), 'sg', 1));
    corps.push(T(x0 - 8, Y(p) + 4, fr(p, p % 1 ? 1 : 0), { cls: 'm d', taille: 10.5, ancre: 'end' }));
  }
  for (const a of [0, 20, 40, 60]) corps.push(T(X(a), y1 + 18, `${a} s`, { cls: 'm d', taille: 10.5, ancre: 'middle' }));
  corps.push(T((x0 + x1) / 2, y1 + 36, 'âge du souvenir', { cls: 'd', taille: 11.5, ancre: 'middle' }));
  corps.push(L(X(age), y0, X(age), y1, 'sd', 1, TIRETS));
  for (const f of fenetres) {
    const points = [];
    for (let k = 0; k <= 120; k++) points.push([X(k / 2), Y(Math.exp(-(k / 2) / f))]);
    corps.push(P(points, `s${styles[f].c}`, 2, styles[f].tirets));
    corps.push(C(X(age), Y(Math.exp(-age / f)), 4, styles[f].c));
    corps.push(T(X(age) - 8, Y(Math.exp(-age / f)) + (f === 1 ? -6 : -6), `${f} s`, { cls: 'm d', taille: 10.5, ancre: 'end' }));
  }
  // Ce qui revient
  const xc = 470;
  corps.push(T(xc, 84, `ce qui revient à la graine ${graine}`, { cls: 'd', taille: 11.5 }));
  fenetres.forEach((f, k) => {
    const y = 100 + k * 46;
    const p = Math.exp(-age / f);
    corps.push(T(xc - 12, y + 13, `oubli ${f}s`, { cls: 'm e', taille: 12, ancre: 'end' }));
    corps.push(T(xc - 12, y + 29, `p = ${fr(p, 2)}`, { cls: 'm d', taille: 11, ancre: 'end' }));
    retours[k].forEach((ok, j) => {
      const x = xc + j * 27;
      corps.push(ok ? R(x, y, 22, 28, styles[f].c, ' rx="4"') : L(x + 6, y + 14, x + 16, y + 14, 'sd', 2, ' stroke-linecap="round"'));
    });
    corps.push(T(xc + 8 * 27 + 4, y + 19, `${retours[k].filter(Boolean).length}/8`, { cls: 'm d', taille: 11 }));
  });
  corps.push(T(xc, 252, 'tiret : la note est oubliée, le pas reste', { cls: 'd', taille: 11 }));
  return figure('oubli', {
    numero: '06',
    largeur: 720,
    hauteur: 280,
    titre: 'Un souvenir de vingt secondes, trois fenêtres d’oubli',
    desc: `Courbes exp(−âge / fenêtre) pour des fenêtres de 80, 20 et 1 seconde. À vingt secondes, une note revient avec la probabilité ${fr(Math.exp(-age / 80), 2)}, ${fr(Math.exp(-1), 2)} ou presque zéro. À la graine ${graine}, le chant de huit notes revient avec ${retours.map((x) => x.filter(Boolean).length).join(', ')} notes.`,
  }, corps);
}

// Livre II : une loi, deux mondes, un par oreille.
function deuxMondes() {
  const source = lire(LIVRES[2]);
  const c = compiler(source);
  const [mn, sc] = source.match(/^durée (\d+):(\d+)$/m).slice(1).map(Number);
  const duree = mn * 60 + sc;
  const x0 = 110;
  const x1 = 696;
  const X = (t) => x0 + (t / duree) * (x1 - x0);
  const phrases = (monde) => c.tirages.filter((t) => t.nom === 'phrase' && t.monde === monde);
  const style = (v) => (v === 'chute' ? 'sd' : v === 'écart' ? 'ch' : v === 'remous' ? 'fr' : v === 'seuil' ? 'e' : 'gr');
  const corps = [entete('Livre II — une loi, deux mondes', 'la corde tire une phrase toutes les trois secondes ; à gauche le monde A, à droite le monde B')];
  // La température de la pièce : la courbe du clinamen, divisée par l'étalon
  const etalon = Number(source.match(/^étalon ([\d.]+)$/m)[1]);
  const rampes = [...source.matchAll(/^(?:de (\d+:\d+) à (\d+:\d+)|à (\d+:\d+)) clinamen ([\d.]+)(?:→([\d.]+))?$/gm)].map((m) => {
    const s = (x) => x && Number(x.split(':')[0]) * 60 + Number(x.split(':')[1]);
    return { t0: s(m[1] ?? m[3]), t1: s(m[2] ?? m[3]), a: Number(m[4]), b: Number(m[5] ?? m[4]) };
  });
  const tMax = 3.2;
  const Yt = (v) => 118 - (v / etalon / tMax) * 46;
  const points = [[X(0), Yt(0)]];
  for (const rp of rampes) points.push([X(rp.t0), Yt(rp.a)], [X(rp.t1), Yt(rp.b)]);
  points.push([X(duree), points.at(-1)[1]]);
  corps.push(L(x0, 118.5, x1, 118.5, 'sg', 1));
  corps.push(P(points, 'sch', 1.8));
  corps.push(T(x0 - 10, 104, 'température', { cls: 'd', taille: 11.5, ancre: 'end' }));
  // Les deux mondes
  const rangs = [{ monde: 'A', y: 136, nom: 'gauche · A' }, { monde: 'B', y: 170, nom: 'droite · B' }];
  for (const { monde, y, nom } of rangs) {
    corps.push(T(x0 - 10, y + 18, nom, { taille: 12.5, ancre: 'end' }));
    const liste = phrases(monde);
    liste.forEach((t, i) => {
      const fin = Math.min(liste[i + 1]?.t ?? t.t + 3, t.t + 3);
      const l = Math.max(X(fin) - X(t.t) - 1.2, 1);
      corps.push(t.valeur === 'chute' ? R(X(t.t) + 0.5, y + 0.5, l - 1, 25, 'sd', VIDE + ' stroke-width="0.9" rx="1.5"') : R(X(t.t), y, l, 26, style(t.valeur), ' rx="1.5"'));
    });
  }
  // Là où les deux mondes n'ont pas tiré la même phrase, un point entre les rangées
  const [pa, pb] = [phrases('A'), phrases('B')];
  pa.forEach((t, i) => {
    if (pb[i] && pb[i].valeur !== t.valeur) corps.push(C(X(t.t) + 3.5, 166, 1.7, 'e'));
  });
  const b = c.bifurcation;
  corps.push(L(X(b.t), 66, X(b.t), 204, 'se', 1.2, TIRETS));
  corps.push(T(X(b.t) + 6, 74, `${mmss(b.t)} : A tire « ${b.mondeA} », B « ${b.mondeB} »`, { taille: 12, poids: 600 }));
  // Les sections
  // Chaque section commence à la première ligne horodatée qui la suit
  const lues = [...source.matchAll(/^section « ([IVX]+)\.[^\n]*\n[\s\S]*?^(?:à|de) (\d+):(\d+)/gm)];
  const sections = lues.map((m) => m[1]);
  const debuts = lues.map((m) => Number(m[2]) * 60 + Number(m[3]));
  debuts.forEach((t, i) => {
    corps.push(L(X(t), 206, X(t), 214, 'sd', 1));
    corps.push(T(X(t) + 3, 226, sections[i], { cls: 'e', taille: 10.5 }), T(X(t) + 3, 240, mmss(t), { cls: 'm d', taille: 10.5 }));
  });
  const valeurs = [['chute', 'sd', 'evide'], ['écart', 'ch', 'plein'], ['remous', 'fr', 'plein'], ['seuil', 'e', 'plein'], ['chute transposée', 'gr', 'plein']];
  const tirees = new Set(c.tirages.filter((t) => t.nom === 'phrase').map((t) => style(t.valeur)));
  valeurs.filter(([, s]) => tirees.has(s)).forEach(([v, s, q], i) => corps.push(legende(x0 + i * 100, 272, s, v, { quoi: q })));
  corps.push(C(x0 + 407, 268, 1.7, 'e'), T(x0 + 420, 272, 'les mondes diffèrent', { cls: 'd', taille: 11 }));
  return figure('deux-mondes', {
    numero: '07',
    largeur: 720,
    hauteur: 290,
    titre: 'Livre II — une loi, deux mondes',
    desc: `Les phrases tirées par la corde du Livre II, monde A en haut (oreille gauche), monde B en bas (oreille droite), sous la courbe de température. À température nulle les deux rangées sont identiques ; à ${mmss(b.t)}, A tire « ${b.mondeA} » et B « ${b.mondeB} », puis les mondes divergent jusqu’à ce que la température retombe.`,
  }, corps);
}

// Livre VI : la loi de génération en génération, telle que le Livre la tire. Pour chaque génération, la première
// note qui y est tirée donne sa loi, à la température de sa ligne, et son instant dans la pièce.
export function lignee() {
  const source = lire(LIVRES[6]);
  const c = compiler(source);
  const possibles = source.match(/^possibles ciel = (.*)$/m)[1];
  const echantillon = Number(source.match(/échantillon (\d+)/)[1]);
  const evenements = new Map(c.evenements.filter((e) => e.tirage).map((e) => [`${e.ligne}:${(e.tNominal ?? e.t).toFixed(4)}`, e]));
  const lignes = new Set(c.tirages.filter((t) => t.generation).map((t) => t.ligne));
  const parGeneration = [];
  for (const t of c.tirages) {
    const g = t.generation ?? 0;
    const e = evenements.get(`${t.ligne}:${t.t.toFixed(4)}`);
    if (lignes.has(t.ligne) && e && g <= 28 && !parGeneration[g]) parGeneration[g] = { loi: e.tirage.loi, t: t.t, temperature: t.temperature };
  }
  if (parGeneration.length !== 29 || parGeneration.some((x) => !x)) throw new Error('le Livre VI ne tire plus chaque génération de 0 à 28');
  const options = possibles.split('|').map((o) => o.trim().replace(/^_/, 'silence'));
  return { options, lois: parGeneration.map((x) => x.loi), instants: parGeneration.map((x) => x.t), temperatures: parGeneration.map((x) => x.temperature), echantillon };
}

function peste() {
  const { options, lois, instants, echantillon } = lignee();
  const x0 = 136;
  const y0 = 86;
  const w = 19;
  const h = 16.5;
  const corps = [entete('Livre VI — une loi qui n’apprend plus que d’elle-même', `chaque génération ne connaît de la précédente que ${echantillon} tirages ; plus la case est pleine, plus le possible est probable`)];
  options.forEach((o, i) => corps.push(T(x0 - 8, y0 + i * h + 12, o, { cls: 'm e', taille: 11, ancre: 'end' })));
  const vivants = lois.map((loi) => loi.filter((p) => p > 0).length);
  lois.forEach((loi, g) => {
    const x = x0 + g * w;
    loi.forEach((p, i) => {
      const y = y0 + i * h;
      if (p > 0) corps.push(R(x + 0.5, y + 0.5, w - 1, h - 1, 'ch', ` fill-opacity="${Math.max(0.12, Math.sqrt(p)).toFixed(2)}"`));
      else corps.push(R(x + 0.5, y + 0.5, w - 1, h - 1, 'zone'));
    });
    if (g % 4 === 0 || g === 28) corps.push(T(x + w / 2, y0 - 6, String(g), { cls: 'm d', taille: 10.5, ancre: 'middle' }));
    corps.push(T(x + w / 2, y0 + options.length * h + 15, String(vivants[g]), { cls: 'm e', taille: 10, ancre: 'middle' }));
  });
  corps.push(T(x0 - 8, y0 - 6, 'génération', { cls: 'd', taille: 10.5, ancre: 'end' }));
  const yv = y0 + options.length * h + 15;
  corps.push(T(x0 - 8, yv, 'possibles vivants', { cls: 'd', taille: 10.5, ancre: 'end' }));
  // Les instants de la corde dans le Livre
  const repere = [0, 6, 17, 28].map((g) => [g, mmss(instants[g])]);
  const yr = yv + 26;
  for (const [g, t] of repere) {
    corps.push(L(x0 + g * w + w / 2, yr - 12, x0 + g * w + w / 2, yr - 6, 'sd', 1));
    corps.push(T(x0 + g * w + w / 2, yr + 6, t, { cls: 'm d', taille: 10.5, ancre: 'middle' }));
  }
  corps.push(T(x0 - 8, yr + 6, 'dans le Livre', { cls: 'd', taille: 10.5, ancre: 'end' }));
  const premiere = vivants.indexOf(1);
  const dernier = options[lois[28].findIndex((p) => p > 0)];
  return figure('peste', {
    numero: '08',
    largeur: 720,
    hauteur: yr + 24,
    titre: 'Livre VI — une loi qui n’apprend plus que d’elle-même',
    desc: `Treize possibles en lignes, vingt-neuf générations en colonnes, chacune avec la loi que le Livre VI y tire, à la température de sa ligne. Les possibles rares s’éteignent les premiers ; le nombre de possibles vivants passe de ${vivants[0]} à ${vivants[premiere]} à la génération ${premiere} ; il ne reste que ${dernier}.`,
  }, corps);
}

// Livre V : par cœur, puis compris.
function parCoeur() {
  const c = compiler(lire(LIVRES[5]));
  const reseau = c.reseaux[0];
  const x0 = 70;
  const x1 = 680;
  const y0 = 90;
  const y1 = 230;
  const eMax = reseau.epoqueMax;
  const X = (e) => x0 + (e / eMax) * (x1 - x0);
  const Y = (p) => y1 - p * (y1 - y0);
  const corps = [entete('Livre V — par cœur, puis compris', `un réseau de ${reseau.neurones} neurones apprend « ${reseau.tache} » sur ${reseau.p} degrés ; justesse de sa réponse préférée`)];
  for (const p of [0, 0.5, 1]) {
    corps.push(L(x0, Y(p), x1, Y(p), 'sg', 1));
    corps.push(T(x0 - 8, Y(p) + 4, `${fr(p * 100)} %`, { cls: 'm d', taille: 10.5, ancre: 'end' }));
  }
  for (let e = 0; e <= eMax; e += 100) corps.push(T(X(e), y1 + 18, String(e), { cls: 'm d', taille: 10.5, ancre: 'middle' }));
  corps.push(T(x1, y1 + 18, 'époques', { cls: 'd', taille: 11, ancre: 'end' }));
  const marque = (e, t, texte) => [L(X(e), y0 - 4, X(e), y1, 'sd', 1, TIRETS), T(X(e) + 5, y0 - 8, `${texte} : époque ${e} · ${mmss(t)}`, { taille: 11.5 })];
  corps.push(marque(reseau.parCoeur, reseau.tParCoeur, 'par cœur'), marque(reseau.comprend, reseau.tComprend, 'compris'));
  const courbe = (cle) => reseau.courbe.map((p) => [X(p.epoque), Y(p[cle])]);
  corps.push(P(courbe('vues'), 'sch', 2.2), P(courbe('inedites'), 'sfr', 2.2, TIRETS));
  corps.push(legende(x0, 312, 'sch', 'paires vues pendant l’apprentissage', { trait: true }));
  corps.push(legende(x0 + 290, 312, 'sfr', 'paires jamais vues', { trait: true, quoi: 'trait-tirets' }));
  // Les trois tours seuls
  c.tours.forEach((tour, i) => {
    const x = X(tour.epoque);
    corps.push(`<path d="M${r(x)} ${y1 + 44} l-5 8 h10 z" class="e"/>`);
    corps.push(T(x + (i === 2 ? -8 : 8), y1 + 53, `tour ${i + 1} : ${tour.justes} ${tour.justes > 1 ? 'pas justes' : 'pas juste'}`, { cls: 'd', taille: 10.5, ancre: i === 2 ? 'end' : undefined }));
  });
  return figure('par-coeur', {
    numero: '09',
    largeur: 720,
    hauteur: 330,
    titre: 'Livre V — par cœur, puis compris',
    desc: `Justesse du réseau du Livre V au fil de son apprentissage. Sur les paires vues, il est juste dès l’époque ${reseau.parCoeur} (par cœur) ; sur les paires jamais vues, il reste perdu, puis devient juste à l’époque ${reseau.comprend} (compris). Ses trois tours seuls, aux époques ${c.tours.map((t) => t.epoque).join(', ')}, font ${c.tours.map((t) => t.justes).join(', ')} pas justes.`,
  }, corps);
}

// Livre V : les trois tours sans maître sur le cercle des cinquante-trois degrés.
function tours() {
  const c = compiler(lire(LIVRES[5]));
  const p = c.reseaux[0].p;
  const rayon = 92;
  const centres = [125, 360, 595];
  const yc = 172;
  const pos = (cx, d) => [cx + rayon * Math.sin((2 * Math.PI * d) / p), yc - rayon * Math.cos((2 * Math.PI * d) / p)];
  const intervalle = (c.tours[0].depart[1] - c.tours[0].depart[0] + p) % p;
  const dits = ['il récite', 'il commence', 'il a compris'];
  const corps = [entete(`Livre V — trois fois seul, du même départ (${degre(c.tours[0].depart[0])}, ${degre(c.tours[0].depart[1])})`, `chaque trait va d’une note à la réponse suivante ; trait plein : le pas juste, ${intervalle} degrés ; tirets : un autre pas`)];
  c.tours.forEach((tour, k) => {
    const cx = centres[k];
    for (let d = 0; d < p; d++) corps.push(C(...pos(cx, d), 1.5, 'd'));
    const suite = [...tour.depart, ...tour.degres];
    for (let i = 0; i + 1 < suite.length; i++) {
      const pas = (suite[i + 1] - suite[i] + p) % p;
      const [xa, ya] = pos(cx, suite[i]);
      const [xb, yb] = pos(cx, suite[i + 1]);
      corps.push(L(xa, ya, xb, yb, i === 0 ? 'se' : pas === intervalle ? 'sch' : 'sfr', i === 0 ? 1.4 : 1.1, i === 0 ? POINTS : pas === intervalle ? '' : ' stroke-dasharray="3 2.5"'));
    }
    const [x0, y0] = pos(cx, tour.depart[0]);
    corps.push(C(x0, y0, 5, 'se', ' fill="none" stroke-width="1.5"'));
    corps.push(T(x0, y0 - 10, degre(tour.depart[0]), { cls: 'm d', taille: 10.5, ancre: 'middle' }));
    corps.push(T(cx, yc + rayon + 30, `époque ${tour.epoque} · ${mmss(tour.t)}`, { cls: 'm d', taille: 10.5, ancre: 'middle' }));
    corps.push(T(cx, yc + rayon + 50, `${dits[k]} : ${tour.justes} ${tour.justes > 1 ? 'pas justes' : 'pas juste'}`, { taille: 12, ancre: 'middle' }));
  });
  const [t1, t2, t3] = c.tours;
  return figure('tours', {
    numero: '11',
    largeur: 720,
    hauteur: yc + rayon + 66,
    titre: 'Livre V — trois fois seul, du même départ',
    desc: `Trois cercles de ${p} degrés. Chaque trait relie une note à la réponse suivante de l’élève. Au premier tour (époque ${t1.epoque}), ${t1.justes} pas juste : les traits se croisent au hasard. Au deuxième (époque ${t2.epoque}), ${t2.justes} pas de ${intervalle} degrés, puis un autre intervalle répété. Au troisième (époque ${t3.epoque}), ${t3.justes} pas égaux dessinent une étoile qui passe par tous les degrés et revient au départ.`,
  }, corps);
}

// Le tempérament à cinquante-trois degrés et les rapports simples.
function cercle53() {
  const N = 53;
  const RAPPORTS = [[1, 1], [9, 8], [5, 4], [4, 3], [3, 2], [5, 3], [7, 4], [15, 8]];
  const pas = 1200 / N;
  const lignes = RAPPORTS.map(([a, b]) => {
    const cents = 1200 * Math.log2(a / b);
    const d = Math.round(cents / pas);
    return { rapport: `${a}/${b}`, cents, d, e53: d * pas - cents, e12: Math.round(cents / 100) * 100 - cents };
  });
  const cx = 186;
  const cy = 204;
  const rayon = 112;
  const pt = (k, n, rr) => [cx + rr * Math.sin((2 * Math.PI * k) / n), cy - rr * Math.cos((2 * Math.PI * k) / n)];
  const corps = [entete('Cinquante-trois degrés serrent les rapports simples', `un degré vaut ${fr(pas, 2)} cents ; un demi-ton du piano, 100`)];
  corps.push(C(cx, cy, rayon, 'sg', VIDE));
  for (let k = 0; k < N; k++) corps.push(L(...pt(k, N, rayon - 5), ...pt(k, N, rayon + 5), 'sd', 1));
  for (let k = 0; k < 12; k++) corps.push(C(...pt(k, 12, rayon - 16), 2.4, 'sd', ' fill="none" stroke-width="1.2"'));
  for (const l of lignes) {
    const [x, y] = pt(l.d, N, rayon);
    corps.push(C(x, y, 4, 'ch'));
    const [xt, yt] = pt(l.d, N, rayon + 22);
    corps.push(T(xt, yt + 4, l.rapport, { cls: 'm e', taille: 11, ancre: 'middle' }));
    const [xd, yd] = pt(l.d, N, rayon - 32);
    corps.push(T(xd, yd + 4, degre(l.d), { cls: 'm d', taille: 10, ancre: 'middle' }));
  }
  corps.push(T(cx, cy - 4, '53 degrés', { taille: 12, ancre: 'middle' }));
  corps.push(C(cx - 46, cy + 12, 2.4, 'sd', ' fill="none" stroke-width="1.2"'), T(cx - 38, cy + 16, 'les 12 du piano', { cls: 'd', taille: 10.5 }));
  // La table
  const xt = 392;
  const cols = [xt, xt + 70, xt + 150, xt + 250];
  const tete = ['rapport', 'degré', 'écart en 53', 'écart en 12'];
  tete.forEach((t, i) => corps.push(T(cols[i] + (i ? 40 : 0), 96, t, { cls: 'd', taille: 11, ancre: i ? 'end' : undefined })));
  corps.push(L(xt, 103, 690, 103, 'sg', 1));
  lignes.forEach((l, i) => {
    const y = 122 + i * 22;
    corps.push(T(cols[0], y, l.rapport, { cls: 'm e', taille: 12 }));
    corps.push(T(cols[1] + 40, y, degre(l.d), { cls: 'm e', taille: 12, ancre: 'end' }));
    corps.push(T(cols[2] + 40, y, signe(l.e53, 2), { cls: `m ${Math.abs(l.e53) < 2 ? 'e' : 'd'}`, taille: 12, ancre: 'end' }));
    corps.push(T(cols[3] + 40, y, signe(l.e12, 2), { cls: `m ${Math.abs(l.e12) < 2 ? 'e' : 'd'}`, taille: 12, ancre: 'end' }));
  });
  corps.push(T(xt, 122 + lignes.length * 22 + 8, 'écarts en cents, entre le degré et le rapport pur', { cls: 'd', taille: 11 }));
  const quinte = lignes.find((l) => l.rapport === '3/2');
  const tierce = lignes.find((l) => l.rapport === '5/4');
  return figure('cercle-53', {
    numero: '10',
    largeur: 720,
    hauteur: 360,
    titre: 'Cinquante-trois degrés serrent les rapports simples',
    desc: `Un cercle de 53 degrés par octave, les 12 demi-tons du piano en regard, et les rapports simples placés sur leur degré. La quinte 3/2 tombe sur le degré ${quinte.d} à ${fr(Math.abs(quinte.e53), 2)} cent près (${fr(Math.abs(quinte.e12), 2)} au piano) ; la tierce 5/4 sur le degré ${tierce.d} à ${fr(Math.abs(tierce.e53), 2)} cent près (${fr(Math.abs(tierce.e12), 2)} au piano).`,
  }, corps);
}

// Livre IV : la double écoute.
function doubleEcoute() {
  const c = compiler(lire(LIVRES[4]));
  const m = c.messages[0];
  const parTrame = m.partiels - 1;
  const trames = 12;
  const y0 = 84;
  const h = 8;
  const corps = [entete('Livre IV — un timbre pour l’oreille, une mélodie à un demi-cent', `${m.partiels} partiels sur ${fr(m.fondamentale, 2)} Hz ; au-dessus du premier, chacun monte ou descend d’un demi-cent, une seconde à la fois`)];
  // L'amplitude des partiels
  corps.push(T(24, y0 - 10, 'partiel', { cls: 'd', taille: 10.5 }));
  for (let k = 1; k <= m.partiels; k++) {
    const y = y0 + (k - 1) * h;
    if (k === 1 || k % 4 === 0) corps.push(T(46, y + 7, String(k), { cls: 'm d', taille: 10.5, ancre: 'end' }));
    corps.push(R(52, y + 1.5, 110 / k, h - 3, k === 1 ? 'e' : 'd', ' rx="1"'));
  }
  corps.push(T(52 + 116, y0 + 7, 'diapason', { cls: 'd', taille: 10.5 }));
  // La grille des bits
  const x0 = 226;
  const w = 36;
  for (let t = 0; t < trames; t++) {
    if (t % 2 === 0) corps.push(T(x0 + t * w + w / 2, y0 - 10, mmss(m.t + t * m.trame), { cls: 'm d', taille: 10.5, ancre: 'middle' }));
    for (let k = 2; k <= m.partiels; k++) {
      const bit = m.bits[(t * parTrame + (k - 2)) % m.bits.length];
      corps.push(bit === '1' ? R(x0 + t * w + 0.6, y0 + (k - 1) * h + 0.6, w - 1.2, h - 1.2, 'ch', ' rx="1"') : R(x0 + t * w + 1, y0 + (k - 1) * h + 1, w - 2, h - 2, 'sfr', VIDE + ' stroke-width="0.8" rx="1"'));
    }
  }
  corps.push(legende(x0, y0 + m.partiels * h + 18, 'ch', `+${fr(m.delta, 1)} cent : 1`));
  corps.push(legende(x0 + 110, y0 + m.partiels * h + 18, 'fr', `${MOINS}${fr(m.delta, 1)} cent : 0`, { quoi: 'evide' }));
  corps.push(T(x0 + 226, y0 + m.partiels * h + 18, `à 1 000 Hz, un demi-cent vaut ${fr(1000 * (2 ** (0.5 / 1200) - 1), 2)} Hz`, { cls: 'd', taille: 11 }));
  // Les premiers octets
  const yo = y0 + m.partiels * h + 46;
  corps.push(T(24, yo, 'huit bits par note du chant :', { cls: 'd', taille: 11.5 }));
  for (let i = 0; i < 5; i++) {
    const octet = m.bits.slice(i * 8, i * 8 + 8);
    const note = octet[0] === '0' ? 'silence' : nomMidi(parseInt(octet.slice(1), 2));
    const x = 24 + i * 136;
    corps.push(T(x, yo + 22, octet, { cls: 'm e', taille: 12.5 }));
    corps.push(T(x, yo + 40, `→ ${note}`, { taille: 12.5 }));
  }
  const notes = [];
  for (let i = 0; i + 8 <= m.bits.length; i += 8) notes.push(m.bits[i] === '0' ? 'silence' : nomMidi(parseInt(m.bits.slice(i + 1, i + 8), 2)));
  return figure('double-ecoute', {
    numero: '12',
    largeur: 720,
    hauteur: yo + 58,
    titre: 'Livre IV — un timbre pour l’oreille, une mélodie à un demi-cent',
    desc: `À gauche, les ${m.partiels} partiels du spectre tenu, du plus fort au plus faible. À droite, ses ${trames} premières secondes : chaque case dit si un partiel monte (1) ou descend (0) d’un demi-cent. Huit bits font une note ; le message épelle le chant du Livre III : ${notes.join(', ')}.`,
  }, corps);
}

// Le monde : six régions de quatre heures, deux relèves par jour, des lignées de vingt-quatre heures.
function horlogeDuMonde() {
  const loi = lireLoi(lire(MONDE));
  const H = 3600000;
  const jour = Date.UTC(2027, 0, 1);
  const heures = [...Array(24).keys()].map((h) => etatDuMonde(jour + h * H, loi));
  const releves = heures.map((e, h) => (e.heure === 'relève' ? h : null)).filter((h) => h !== null);
  const regions = [];
  heures.forEach((e, h) => {
    if (!regions.length || regions.at(-1).nom !== e.region.nom) regions.push({ nom: e.region.nom, debut: h, fin: h + 1 });
    else regions.at(-1).fin = h + 1;
  });
  const NOMS_REGIONS = { atomes: 'les atomes', clinamen: 'le clinamen', mémoire: 'la mémoire', simulacres: 'les simulacres', langage: 'le langage', peste: 'la peste' };
  const ROMAINS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const cx = 180;
  const cy = 214;
  const rayon = 122;
  const pt = (h, rr) => [cx + rr * Math.sin((2 * Math.PI * h) / 24), cy - rr * Math.cos((2 * Math.PI * h) / 24)];
  const secteur = (h0, h1) => {
    const [xa, ya] = pt(h0, rayon);
    const [xb, yb] = pt(h1, rayon);
    return `<path d="M${cx} ${cy} L${r(xa)} ${r(ya)} A${rayon} ${rayon} 0 0 1 ${r(xb)} ${r(yb)} Z" class="zone"/>`;
  };
  const corps = [entete('Le monde — l’heure universelle est une adresse', 'une page par minute, 1 440 pages par jour ; heures en temps universel (UTC)')];
  regions.forEach((rg, i) => {
    if (i % 2 === 0) corps.push(secteur(rg.debut, rg.fin));
    const milieu = (rg.debut + rg.fin) / 2;
    const [x, y] = pt(milieu, 82);
    corps.push(T(x, y - 2, ROMAINS[i], { taille: 12.5, ancre: 'middle' }));
    corps.push(T(x, y + 13, NOMS_REGIONS[rg.nom], { cls: 'd', taille: 11, ancre: 'middle' }));
  });
  corps.push(C(cx, cy, rayon, 'sd', VIDE + ' stroke-width="1"'));
  for (let h = 0; h < 24; h++) {
    corps.push(L(...pt(h, rayon - (h % 6 ? 4 : 8)), ...pt(h, rayon), 'sd', 1));
    if (h % 3 === 0) corps.push(T(...(([x, y]) => [x, y + 4])(pt(h, rayon + (h % 12 === 6 ? 24 : 14))), `${h} h`, { cls: 'm d', taille: 10.5, ancre: 'middle' }));
  }
  for (const h of releves) {
    corps.push(C(...pt(h, rayon), 5.5, 'ch'));
    const [x, y] = pt(h, rayon + 24);
    corps.push(T(x, y + 22, 'relève', { taille: 11.5, ancre: 'middle' }));
  }
  corps.push(T(cx, cy + 4, 'UTC', { cls: 'm d', taille: 11, ancre: 'middle' }));
  // Les lignées sur deux jours
  const vues = new Map();
  for (let h = -24; h <= 48; h++) {
    for (const l of etatDuMonde(jour + h * H, loi).lignees) vues.set(l.naissance, l);
  }
  const x0 = 384;
  const x1 = 700;
  const X = (ms) => x0 + ((ms - jour) / (48 * H)) * (x1 - x0);
  const lignees = [...vues.values()].sort((a, b) => a.naissance - b.naissance).filter((l) => l.naissance + 24 * H > jour && l.naissance < jour + 48 * H);
  const yl = 112;
  corps.push(T(x0, 80, 'chaque lignée vit vingt-quatre heures :', { cls: 'd', taille: 11.5 }), T(x0, 96, 'cadette (estompée), puis aînée (pleine)', { cls: 'd', taille: 11.5 }));
  for (let k = 0; k <= 4; k++) {
    const ms = jour + releves[0] * H + k * 12 * H;
    if (ms > jour + 48 * H) break;
    corps.push(L(X(ms), yl - 6, X(ms), yl + lignees.length * 30, 'sch', 1, TIRETS));
    corps.push(T(X(ms), yl + lignees.length * 30 + 14, `${new Date(ms).getUTCHours()} h`, { cls: 'm d', taille: 10.5, ancre: 'middle' }));
  }
  lignees.forEach((l, i) => {
    const y = yl + i * 30;
    const matin = new Date(l.naissance).getUTCHours() === releves[0];
    const cls = matin ? 'ch' : 'fr';
    const a = Math.max(l.naissance, jour);
    const milieu = l.naissance + 12 * H;
    const fin = Math.min(l.naissance + 24 * H, jour + 48 * H);
    if (milieu > a) corps.push(R(X(a), y, X(Math.min(milieu, fin)) - X(a), 16, cls, ' fill-opacity="0.4"'));
    if (fin > milieu) corps.push(R(X(Math.max(milieu, a)), y, X(fin) - X(Math.max(milieu, a)), 16, cls));
    if (l.naissance >= jour) corps.push(C(X(l.naissance), y + 8, 3.5, 'e'));
    corps.push(T(x0 - 6, y + 12, matin ? 'matin' : 'soir', { cls: 'd', taille: 10.5, ancre: 'end' }));
    if (l.naissance + 24 * H <= jour + 48 * H) corps.push(L(X(l.naissance + 24 * H) - 4, y + 4, X(l.naissance + 24 * H) + 4, y + 12, 'se', 1.6), L(X(l.naissance + 24 * H) - 4, y + 12, X(l.naissance + 24 * H) + 4, y + 4, 'se', 1.6));
  });
  const yb = yl + lignees.length * 30 + 40;
  corps.push(L(x0, yb - 26, x0, yb - 20, 'sd', 1), T(x0, yb - 8, '1er jour, 0 h', { cls: 'd', taille: 10.5, ancre: 'middle' }));
  corps.push(L(X(jour + 24 * H), yb - 26, X(jour + 24 * H), yb - 20, 'sd', 1), T(X(jour + 24 * H), yb - 8, '2e jour, 0 h', { cls: 'd', taille: 10.5, ancre: 'middle' }));
  corps.push(R(x0, yb + 8, 14, 10, 'ch', ' fill-opacity="0.4"'), R(x0 + 14, yb + 8, 14, 10, 'ch'), T(x0 + 34, yb + 17, 'née à 6 h : place du matin, une corde', { cls: 'd', taille: 11 }));
  corps.push(R(x0, yb + 26, 14, 10, 'fr', ' fill-opacity="0.4"'), R(x0 + 14, yb + 26, 14, 10, 'fr'), T(x0 + 34, yb + 35, 'née à 18 h : place du soir, un verre', { cls: 'd', taille: 11 }));
  corps.push(C(x0 + 7, yb + 49, 3.5, 'e'), T(x0 + 34, yb + 53, 'un nom de trois notes', { cls: 'd', taille: 11 }));
  corps.push(L(x0 + 3, yb + 63, x0 + 11, yb + 71, 'se', 1.6), L(x0 + 3, yb + 71, x0 + 11, yb + 63, 'se', 1.6), T(x0 + 34, yb + 71, 'l’aînée meurt ; la place reste vide', { cls: 'd', taille: 11 }));
  return figure('horloge-du-monde', {
    numero: '13',
    largeur: 720,
    hauteur: Math.max(yb + 88, 360),
    titre: 'Le monde — l’heure universelle est une adresse',
    desc: `Une horloge de vingt-quatre heures en temps universel, partagée en six régions de quatre heures, une par Livre : ${regions.map((rg, i) => `${ROMAINS[i]} ${NOMS_REGIONS[rg.nom]} de ${rg.debut} h à ${rg.fin} h`).join(', ')}. Deux relèves, à ${releves.join(' h et à ')} h. À droite, sur deux jours, les lignées : chacune vit vingt-quatre heures, cadette puis aînée ; à chaque relève l’aînée meurt et une autre naît.`,
  }, corps);
}

// Le recuit : trois souvenirs, le mélange chauffé, capté, puis rappelé tout entier.
function recuit() {
  const source = lire(RECUIT);
  const c = compiler(source);
  const memoires = {};
  for (const m of source.matchAll(/^mémoire (\S+)\s+= ((?:-?\d+°|_)(?: (?:-?\d+°|_))*)$/gm)) memoires[m[1]] = m[2].split(' ').map((x) => (x === '_' ? null : parseInt(x, 10)));
  const noms = Object.keys(memoires);
  const styles = SOUVENIRS;
  const ARTICLE = { berceuse: 'la berceuse', appel: 'l’appel', carillon: 'le carillon' };
  const capture = source.match(/^mémoire (\S+)\s+= écoute verre de (\d+):(\d+) à/m);
  const tChaud = Number(capture[2]) * 60 + Number(capture[3]);
  const pas = 60 / Number(source.match(/^tempo (\d+)$/m)[1]) / 2;
  const melange = Array(16).fill(null);
  for (const e of c.evenements) {
    const t = e.tNominal ?? e.t;
    if (e.organe === 'verre' && t >= tChaud - 1e-9 && t < tChaud + 16 * pas - 1e-9) melange[Math.round((t - tChaud) / pas)] = e.notes[0].degre;
  }
  const source2 = (j) => noms.filter((n) => memoires[n][j] === melange[j]);
  const indice = source.match(/rappelle ~ (\S+ \S+ \S+) netteté 0\.5/)[1].split(' ').map((x) => parseInt(x, 10));
  const debutIndice = melange.findIndex((_, j) => indice.every((d, k) => melange[j + k] === d));
  const Y = (d) => 250 - ((d + 60) / 150) * 170;
  const corps = [entete('Le recuit — chauffer, laisser se lier, refroidir', `trois souvenirs écrits ; l’indice ${indice.map(degre).join(' ')} n’est dans aucun`)];
  const panneau = (x0, titre, rangs, lien) => {
    corps.push(T(x0, 76, titre, { cls: 'd', taille: 11.5 }));
    for (const { notes, cls, origine } of rangs) {
      let prec = null;
      notes.forEach((d, j) => {
        if (d === null) {
          prec = null;
          return;
        }
        const x = x0 + 8 + j * 17;
        const s = origine ? origine(j) : cls;
        if (prec) corps.push(L(prec[0], prec[1], x, Y(d), lien ?? `s${prec[2].c}`, 1, ' stroke-opacity="0.6"'));
        corps.push(forme(x, Y(d), 7.2, s.forme, s.c));
        prec = [x, Y(d), s];
      });
    }
  };
  panneau(70, 'trois souvenirs écrits', noms.map((n) => ({ notes: memoires[n], cls: styles[n] })));
  panneau(410, `le mélange, chauffé à ${mmss(tChaud)} et capté`, [{ notes: melange, origine: (j) => (source2(j).length === 1 ? styles[source2(j)[0]] : { c: 'd', forme: 'anneau' }) }], 'sd');
  for (const d of [-53, 0, 53]) {
    corps.push(T(62, Y(d) + 4, degre(d), { cls: 'm d', taille: 10.5, ancre: 'end' }));
    corps.push(L(66, Y(d), 352, Y(d), 'sg', 1), L(406, Y(d), 692, Y(d), 'sg', 1));
  }
  if (debutIndice >= 0) {
    const xa = 410 + 8 + debutIndice * 17 - 9;
    const ys = indice.map(Y);
    corps.push(R(xa, Math.min(...ys) - 10, 2 * 17 + 18, Math.max(...ys) - Math.min(...ys) + 20, 'se', VIDE + TIRETS + ' rx="5" stroke-width="1.2"'));
    corps.push(T(xa + 26, Math.min(...ys) - 16, `l’indice ${indice.map(degre).join(' ')}`, { cls: 'd', taille: 11, ancre: 'middle' }));
  }
  noms.forEach((n, i) => corps.push(legende(70 + i * 100, 278, styles[n].c, n, { quoi: styles[n].forme })));
  corps.push(legende(410, 278, styles.recuit.c, 'le mélange capté, devenu souvenir', { quoi: styles.recuit.forme }));
  // Les poids de l'attention, à chaque rappel de l'indice
  const rappels = c.rappels.filter((x) => x.t >= tChaud - 32);
  const yb = 392;
  rappels.forEach((rap, g) => {
    const gx = 70 + g * 160;
    corps.push(T(gx, 316, `${mmss(rap.t)} · netteté ${fr(rap.nettete, rap.nettete % 1 ? 1 : 0)}`, { cls: 'm e', taille: 11 }));
    rap.poids.forEach((p, i) => corps.push(R(gx + i * 26, yb - Math.max(p.poids * 56, 0.8), 20, Math.max(p.poids * 56, 0.8), styles[p.memoire].c, ' rx="2"'), forme(gx + i * 26 + 10, yb + 9, 7, styles[p.memoire].forme, styles[p.memoire].c)));
    corps.push(T(gx, yb + 30, `revient : ${rap.dominant === 'recuit' ? 'le mélange, entier' : rap.fidelite === 1 ? `${ARTICLE[rap.dominant]}, entier` : rap.fidelite >= 0.5 ? `${ARTICLE[rap.dominant]}, à ${fr(rap.fidelite * 100)} %` : 'les trois, mêlés'}`, { cls: 'd', taille: 11 }));
  });
  corps.push(L(60, yb + 0.5, 690, yb + 0.5, 'sd', 1));
  return figure('recuit', {
    numero: '15',
    largeur: 720,
    hauteur: yb + 44,
    titre: 'Le recuit — chauffer, laisser se lier, refroidir',
    desc: `Trois souvenirs écrits, chacun dans son registre : berceuse grave, appel au médium, carillon aigu. L’indice ${indice.map(degre).join(' ')} n’est dans aucun. Chauffée (netteté 0,5), la mémoire rend un mélange dont chaque note vient d’un des trois souvenirs, et l’indice s’y trouve. Les poids, rappel après rappel : ${rappels.map((rap) => `${mmss(rap.t)}, ${rap.poids.map((p) => `${p.memoire} ${fr(p.poids * 100)} %`).join(', ')}`).join(' ; ')}.`,
  }, corps);
}

// Ce qu'un réseau attend : ce que le dé a tiré dans la loi du réseau, net puis relâché.
function reseauAttend() {
  const c = compiler(lire(RESEAU));
  const groupes = [
    { prefixe: 'net', titre: 'le réseau net', cle: 0 },
    { prefixe: 'relâché', titre: 'le même réseau, huit têtes d’attention tues', cle: 33 },
  ];
  const x0 = 96;
  const x1 = 690;
  const corps = [entete('Ce qu’un réseau attend — ce que le dé a tiré', 'chaque point : un degré tiré par le dé de la langue dans la loi que le réseau a donnée')];
  const resume = [];
  groupes.forEach((gr, k) => {
    const tirages = c.tirages.filter((t) => new RegExp(`^${gr.prefixe}\\d+$`).test(t.nom));
    const t0 = tirages[0].t;
    const t1 = tirages.at(-1).t;
    const y0 = 92 + k * 132;
    const Y = (d) => y0 + 88 - (d / 52) * 88;
    const X = (t) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
    corps.push(T(x0, y0 - 12, `${gr.titre} · ${mmss(t0)} → ${mmss(t1)}`, { taille: 12 }));
    for (const d of [0, 33, 52]) {
      corps.push(L(x0, Y(d), x1, Y(d), 'sg', 1));
      corps.push(T(x0 - 8, Y(d) + 4, degre(d), { cls: 'm d', taille: 10.5, ancre: 'end' }));
    }
    const comptes = { 0: 0, 33: 0 };
    for (const t of tirages) {
      const d = parseInt(t.valeur, 10);
      if (d in comptes) comptes[d]++;
      corps.push(d === 0 ? C(X(t.t), Y(d), 2.4, 'ch') : d === 33 ? forme(X(t.t), Y(d), 5, 'carre', 'fr') : C(X(t.t), Y(d), 1.9, 'd'));
    }
    resume.push({ titre: gr.titre, n: tirages.length, ...comptes });
    corps.push(T(x1, y0 + 108, `${tirages.length} tirages : 0° ${comptes[0]} fois, 33° ${comptes[33]} fois`, { cls: 'd', taille: 11, ancre: 'end' }));
  });
  corps.push(legende(x0, 372, 'ch', '0° : la première note qu’on lui a dite', { quoi: 'disque' }));
  corps.push(legende(x0 + 290, 372, 'fr', '33° : un degré que personne ne lui a joué', { quoi: 'carre' }));
  return figure('reseau-attend', {
    numero: '14',
    largeur: 720,
    hauteur: 392,
    titre: 'Ce qu’un réseau attend — ce que le dé a tiré',
    desc: `Deux nuages de points, un par degré tiré. ${resume.map((x) => `${x.titre} : ${x.n} tirages, 0° ${x[0]} fois, 33° ${x[33]} fois`).join('. ')}. Net, le réseau revient sans cesse à la première note ; relâché, il la perd et tourne autour de 33°.`,
  }, corps);
}

// Décharges : cinq neurones qui fuient et se font taire ; le pouls qu'ils trouvent, aucune ligne ne l'écrit.
export function dechargesDonnees() {
  const source = lire('oeuvres/hors-livres/3-decharges.clinamen');
  const c = compiler(source);
  const degres = source.match(/^neurones \S+ = (.*?) fuite/m)[1].split(' ').map((x) => parseInt(x, 10));
  const fuite = Number(source.match(/^neurones .* fuite ([\d.]+)s/m)[1]);
  const refraction = Number(source.match(/^neurones .* réfraction ([\d.]+)s/m)[1]);
  return { c, degres, fuite, refraction, liste: c.decharges.map((d) => ({ ...d, degre: degres[d.neurone] })) };
}

function decharges() {
  const { degres, liste } = dechargesDonnees();
  const rangs = [...degres].sort((a, b) => b - a);
  const x0 = 70;
  const x1 = 690;
  const duree = 210;
  const X = (t) => x0 + (t / duree) * (x1 - x0);
  const yR = 84;
  const hR = 17;
  const Y = (d) => yR + rangs.indexOf(d) * hR;
  const corps = [entete('Décharges — un pouls que personne n’écrit', 'cinq neurones à intégration et fuite ; chaque trait est une décharge, la note de son neurone')];
  rangs.forEach((d) => corps.push(T(x0 - 8, Y(d) + 12, degre(d), { cls: 'm d', taille: 10.5, ancre: 'end' }), L(x0, Y(d) + hR - 0.5, x1, Y(d) + hR - 0.5, 'sg', 0.6)));
  for (const e of liste) corps.push(L(X(e.t), Y(e.degre) + 3, X(e.t), Y(e.degre) + hR - 3, 'sch', 1));
  // Chaque section commence à la première ligne horodatée qui la suit
  const source = lire('oeuvres/hors-livres/3-decharges.clinamen');
  const sections = [...source.matchAll(/^section « (.+?) »\n[\s\S]*?^(?:à|de) (\d+):(\d+)/gm)].map((m) => [Number(m[2]) * 60 + Number(m[3]), m[1]]);
  const yS = yR + rangs.length * hR;
  for (const [t, nom] of sections) {
    corps.push(L(X(t), yR - 4, X(t), yS + 6, 'sd', 1, TIRETS));
    corps.push(T(X(t) + 4, yS + 18, nom, { cls: 'e', taille: 10.5 }), T(X(t) + 4, yS + 32, mmss(t), { cls: 'm d', taille: 10.5 }));
  }
  // Le courant et l'inhibition, en seuils, tels que chaque décharge les a reçus
  const yC0 = yS + 92;
  const Yc = (v) => yC0 - (v / 2) * 46;
  corps.push(L(x0, Yc(1), x1, Yc(1), 'sd', 1, POINTS), T(x0 - 8, Yc(1) + 4, 'seuil', { cls: 'd', taille: 10.5, ancre: 'end' }));
  corps.push(L(x0, yC0 + 0.5, x1, yC0 + 0.5, 'sg', 1));
  corps.push(P(liste.map((e) => [X(e.t), Yc(e.courant)]), 'sch', 1.8), P(liste.map((e) => [X(e.t), Yc(e.inhibition)]), 'sfr', 1.8, TIRETS));
  corps.push(legende(x0, yC0 + 22, 'sch', 'courant', { trait: true }), legende(x0 + 110, yC0 + 22, 'sfr', 'inhibition', { trait: true, quoi: 'trait-tirets' }));
  // Le pouls, de près : trois secondes de la deuxième section
  const z0 = 100;
  const z1 = 103;
  const yZ = yC0 + 66;
  const Xz = (t) => x0 + ((t - z0) / (z1 - z0)) * (x1 - x0);
  const Yz = (d) => yZ + rangs.indexOf(d) * hR;
  const zoom = liste.filter((e) => e.t >= z0 && e.t < z1);
  corps.push(T(x0, yZ - 10, `de ${mmss(z0)} à ${mmss(z1)}, de près`, { cls: 'd', taille: 11 }));
  rangs.forEach((d) => corps.push(T(x0 - 8, Yz(d) + 12, degre(d), { cls: 'm d', taille: 10.5, ancre: 'end' }), L(x0, Yz(d) + hR - 0.5, x1, Yz(d) + hR - 0.5, 'sg', 0.6)));
  for (const e of zoom) corps.push(L(Xz(e.t), Yz(e.degre) + 2, Xz(e.t), Yz(e.degre) + hR - 2, 'sch', 2));
  const [a, b] = zoom;
  const ecart = b.t - a.t;
  const yB = yZ + rangs.length * hR + 12;
  corps.push(L(Xz(a.t), yB, Xz(b.t), yB, 'se', 1), L(Xz(a.t), yB - 4, Xz(a.t), yB + 4, 'se', 1), L(Xz(b.t), yB - 4, Xz(b.t), yB + 4, 'se', 1));
  const tour = zoom.slice(0, 5).map((e) => e.degre);
  const ordre = [...tour.slice(tour.indexOf(Math.min(...tour))), ...tour.slice(0, tour.indexOf(Math.min(...tour)))];
  corps.push(T(Xz(b.t) + 8, yB + 4, `${fr(ecart, 3)} s entre deux décharges ; ordre : ${ordre.map(degre).join(' ')}, en boucle`, { cls: 'd', taille: 11 }));
  return figure('decharges', {
    numero: '16',
    largeur: 720,
    hauteur: yB + 22,
    titre: 'Décharges — un pouls que personne n’écrit',
    desc: `Les ${liste.length} décharges de la pièce, une rangée par neurone (${rangs.map(degre).join(', ')}), sous le courant et l’inhibition qu’elles ont reçus. D’abord rares et irrégulières ; puis, le courant au-dessus du seuil, un pouls régulier de ${fr(ecart, 3)} s où les cinq notes passent à tour de rôle ; puis l’inhibition passe le seuil et un neurone prend tout ; puis la chaleur rend la main à chacun, et le courant retombe. En bas, trois secondes de près.`,
  }, corps);
}

// ------------------------------------------------------------------------------------------------------------------

// La bannière : le nom, la thèse, et la pluie du Livre I — ses 480 notes tirées de 1:54 à 2:54, chacune à sa hauteur et
// de la teinte que l'instrument lui donne. La température descend de gauche à droite : la pluie se range.
function banniere() {
  const source = lire('oeuvres/livres/1-les-atomes-et-le-vide.clinamen');
  const c = compiler(source);
  const notes = c.evenements.filter((e) => e.tirage && e.tirage.nom === 'penchés');
  const t0 = notes[0].t;
  const t1 = notes.at(-1).t;
  const midis = notes.map((e) => e.notes[0].midi);
  const [bas, haut] = [Math.min(...midis), Math.max(...midis)];
  const X = (t) => 660 + ((t - t0) / (t1 - t0)) * 572;
  const Y = (m) => 352 - ((m - bas) / (haut - bas)) * 290;
  let g = 480;
  const hasard = () => {
    g = (g * 1103515245 + 12345) % 2147483648;
    return g / 2147483648;
  };
  const teintes = new Set();
  const atomes = notes.map((e) => {
    const h = Math.round(teinteMidi(e.notes[0].midi) / 5) * 5 % 360;
    teintes.add(h);
    const x = X(e.t);
    const y = Y(e.notes[0].midi);
    const l = 14 + hasard() * 46;
    return [
      `<rect x="${r(x - 0.7)}" y="${r(y - l)}" width="1.4" height="${r(l)}" fill="url(#t${h})"/>`,
      `<circle cx="${r(x)}" cy="${r(y)}" r="6" fill="NOTE(${h})" fill-opacity="0.16"/>`,
      `<circle cx="${r(x)}" cy="${r(y)}" r="2.3" fill="NOTE(${h})"/>`,
    ];
  });
  const degres = [...new Set(notes.slice(-80).map((e) => e.notes[0].degre))].length;
  return figure('banniere', {
    largeur: 1280,
    hauteur: 400,
    echelle: 1,
    titre: 'CLINAMEN',
    desc: `Le nom CLINAMEN et la phrase « Une partition est une loi, pas une liste. ». À droite, les ${notes.length} notes que la pluie du Livre I tire de ${mmss(t0)} à ${mmss(t1)}, chacune à sa hauteur et de la couleur que l’instrument lui donne. La température baisse de gauche à droite : la pluie, d’abord éparse, se range sur quelques degrés (${degres} dans ses quatre-vingts dernières notes).`,
  }, [
    '<defs>',
    ...[...teintes].sort((a, b) => a - b).map((h) => `<linearGradient id="t${h}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="NOTE(${h})" stop-opacity="0"/><stop offset="1" stop-color="NOTE(${h})" stop-opacity="0.7"/></linearGradient>`),
    '</defs>',
    atomes,
    T(72, 214, 'CLINAMEN', { taille: 76, extra: ' letter-spacing="14"' }),
    T(76, 262, 'Une partition est une loi, pas une liste.', { cls: 'd', taille: 26 }),
  ]);
}

// L'instrument : de la partition à la salle, et la main qui revient dévier ce qui peut dévier.
function instrument() {
  const boite = (x, y, l, h, titre, sous, { fort = false } = {}) => [
    R(x, y, l, h, fort ? 'se' : 'sd', ` fill="none" stroke-width="${fort ? 1.6 : 1.1}" rx="10"`),
    T(x + l / 2, y + (sous ? h / 2 - 2 : h / 2 + 5), titre, { taille: 13, ancre: 'middle' }),
    sous ? T(x + l / 2, y + h / 2 + 15, sous, { cls: sous.startsWith('Web') ? 'm d' : 'd', taille: 10.5, ancre: 'middle' }) : null,
  ];
  const fleche = (x1, y1, x2, y2, cls = 'sd', extra = '') => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const p = (d, da) => [x2 - d * Math.cos(a + da), y2 - d * Math.sin(a + da)];
    return [L(x1, y1, x2 - 5 * Math.cos(a), y2 - 5 * Math.sin(a), cls, 1.3, extra + ' stroke-linecap="round"'),
      `<polygon points="${r(x2)},${r(y2)} ${p(7, 0.4).map(r).join(',')} ${p(7, -0.4).map(r).join(',')}" class="${cls.slice(1)}"/>`];
  };
  return figure('instrument', {
    numero: '01',
    largeur: 720,
    hauteur: 322,
    titre: 'L’instrument, de la partition à la salle',
    desc: 'Dans un seul fichier, hors ligne : la partition, texte, est compilée par une graine — et, pour Le monde, par l’heure universelle — en une liste d’événements, la même en concert et à l’export. Cette liste devient du son, synthétisé par Web Audio, et de la lumière, calculée par WebGL2, qui vont à la salle. La main du public revient dévier ce qui peut dévier, jamais ce que la partition écrit « dévie 0 ».',
  }, [
    entete('L’instrument, de la partition à la salle', 'tout est calculé dans le navigateur, au moment où on l’entend'),
    R(24, 76, 520, 190, 'sd', ' fill="none" stroke-width="1" stroke-dasharray="5 4" rx="14"'),
    T(40, 96, 'un seul fichier, hors ligne', { cls: 'd', taille: 11 }),
    boite(40, 132, 110, 56, 'La partition', 'une loi, en texte'),
    boite(214, 132, 130, 56, 'Les événements', 'tirés avant le son'),
    boite(400, 104, 126, 50, 'Le son', 'Web Audio'),
    boite(400, 184, 126, 50, 'La lumière', 'WebGL2'),
    boite(590, 140, 104, 52, 'La salle', null, { fort: true }),
    boite(574, 246, 136, 46, 'La main du public', null),
    fleche(150, 160, 212, 160, 'sch'),
    T(181, 150, 'la graine', { cls: 'd', taille: 10.5, ancre: 'middle' }),
    fleche(108, 230, 214, 176, 'sch', ' stroke-dasharray="4 3"'),
    T(48, 252, 'l’heure universelle, pour Le monde', { cls: 'd', taille: 10.5 }),
    fleche(344, 152, 398, 132),
    fleche(344, 168, 398, 206),
    fleche(526, 130, 588, 156),
    fleche(526, 208, 588, 178),
    fleche(642, 194, 642, 244),
    fleche(574, 270, 528, 226, 'sfr'),
    C(108, 230, 2.2, 'ch'),
    T(566, 290, 'dévie ce qui peut dévier,', { cls: 'fr', taille: 11, ancre: 'end' }),
    T(566, 306, 'jamais ce que la partition écrit « dévie 0 »', { cls: 'd', taille: 11, ancre: 'end' }),
  ]);
}

// ------------------------------------------------------------------------------------------------------------------

export function schemas() {
  return [banniere(), instrument(), pluie(), cloche(), temperature(), surprise(), attention(), oubli(), deuxMondes(), peste(), parCoeur(), tours(), cercle53(), doubleEcoute(), horlogeDuMonde(), recuit(), reseauAttend(), decharges()].flat();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(DOSSIER, { recursive: true });
  const figures = schemas();
  const noms = new Set(figures.map((f) => `${f.nom}.svg`));
  for (const f of fs.readdirSync(DOSSIER).filter((x) => x.endsWith('.svg') && !noms.has(x))) {
    fs.unlinkSync(path.join(DOSSIER, f));
    console.log(`docs/schemas/${f} retiré : l’outil ne le calcule plus`);
  }
  for (const { nom, svg } of figures) {
    fs.writeFileSync(path.join(DOSSIER, `${nom}.svg`), svg);
    console.log(`docs/schemas/${nom}.svg`);
  }
}
