#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OEUVRES_DIR = path.join(ROOT, 'oeuvres');
const LIVRES_DIR = path.join(OEUVRES_DIR, 'livres');
const HORS_LIVRES_DIR = path.join(OEUVRES_DIR, 'hors-livres');
const GENERATED_DIR = path.join(ROOT, 'src', 'generated');
const DIST_DIR = path.join(ROOT, 'dist');
const EDITIONS_DIR = path.join(ROOT, 'editions');

function extraireMeta(source, fallbackId) {
  const titreMatch = source.match(/^\s*titre\s+(?:«([^»]*)»|"([^"]*)")/m);
  const sousTitreMatch = source.match(/^\s*sous-titre\s+(?:«([^»]*)»|"([^"]*)")/m);
  const auteurMatch = source.match(/^\s*auteur\s+(?:«([^»]*)»|"([^"]*)")/m);
  const dureeMatch = source.match(/^\s*dur[eé]e\s+(\S+)/m);
  return {
    id: fallbackId,
    titre: (titreMatch && (titreMatch[1] ?? titreMatch[2])) || fallbackId,
    sousTitre: (sousTitreMatch && (sousTitreMatch[1] ?? sousTitreMatch[2])) || '',
    auteur: (auteurMatch && (auteurMatch[1] ?? auteurMatch[2])) || 'CLINAMEN',
    dureeTexte: (dureeMatch && dureeMatch[1]) || '',
  };
}

function genererOeuvres() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const fichiers = fs.existsSync(OEUVRES_DIR)
    ? fs
        .readdirSync(OEUVRES_DIR, { withFileTypes: true })
        .filter((d) => d.isFile() && d.name.endsWith('.clinamen'))
        .map((d) => d.name)
        .sort()
    : [];

  const oeuvres = fichiers.map((nom) => {
    const id = nom.replace(/\.clinamen$/, '');
    const source = fs.readFileSync(path.join(OEUVRES_DIR, nom), 'utf8');
    const meta = extraireMeta(source, id);
    return { ...meta, fichier: nom, source };
  });

  const contenu = `// Généré automatiquement par tools/build.mjs — ne pas éditer à la main.\nexport const OEUVRES = ${JSON.stringify(oeuvres, null, 2)};\n`;
  fs.writeFileSync(path.join(GENERATED_DIR, 'oeuvres.js'), contenu, 'utf8');
  return oeuvres;
}

// Les Six Livres (langue 2) : un module à part, construit depuis oeuvres/livres/*.clinamen.
// Le rang d'un Livre chez Lucrèce est le nombre qui ouvre le nom de son fichier (« 2-le-clinamen » : Livre II).
// Ajouter un fichier suffit : aucune liste à tenir à la main.
function genererLivres() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const fichiers = fs.existsSync(LIVRES_DIR)
    ? fs
        .readdirSync(LIVRES_DIR, { withFileTypes: true })
        .filter((d) => d.isFile() && d.name.endsWith('.clinamen'))
        .map((d) => d.name)
        .sort()
    : [];

  const livres = fichiers
    .map((nom) => {
      const id = nom.replace(/\.clinamen$/, '');
      const rang = /^([1-6])-/.exec(id);
      if (!rang) {
        throw new Error(`oeuvres/livres/${nom} : le nom d'un Livre commence par son rang, de 1 à 6 (exemple : 5-naissance-du-langage.clinamen)`);
      }
      const source = fs.readFileSync(path.join(LIVRES_DIR, nom), 'utf8');
      const meta = extraireMeta(source, id);
      for (const cle of ['titre', 'sousTitre', 'auteur']) meta[cle] = meta[cle].trim();
      return { ...meta, rang: Number(rang[1]), fichier: `livres/${nom}`, source };
    })
    .sort((a, b) => a.rang - b.rang);
  const doublon = livres.find((l, i) => i > 0 && livres[i - 1].rang === l.rang);
  if (doublon) throw new Error(`oeuvres/livres : deux fichiers pour le Livre de rang ${doublon.rang}`);

  const contenu = `// Généré automatiquement par tools/build.mjs — ne pas éditer à la main.\nexport const LIVRES = ${JSON.stringify(livres, null, 2)};\n`;
  fs.writeFileSync(path.join(GENERATED_DIR, 'livres.js'), contenu, 'utf8');
  return livres;
}

// Hors des Livres (langue 2) : les pièces de oeuvres/hors-livres/*.clinamen, un module à part, comme les Livres.
// Leur ordre est le nombre qui ouvre le nom du fichier (« 1-ce-qu-un-reseau-attend ») ; ajouter un fichier suffit.
function genererHorsLivres() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const fichiers = fs.existsSync(HORS_LIVRES_DIR)
    ? fs
        .readdirSync(HORS_LIVRES_DIR, { withFileTypes: true })
        .filter((d) => d.isFile() && d.name.endsWith('.clinamen'))
        .map((d) => d.name)
        .sort()
    : [];

  const pieces = fichiers
    .map((nom) => {
      const id = nom.replace(/\.clinamen$/, '');
      const ordre = /^(\d+)-/.exec(id);
      if (!ordre) {
        throw new Error(`oeuvres/hors-livres/${nom} : le nom d'une pièce commence par son ordre (exemple : 1-ce-qu-un-reseau-attend.clinamen)`);
      }
      const source = fs.readFileSync(path.join(HORS_LIVRES_DIR, nom), 'utf8');
      const meta = extraireMeta(source, id);
      for (const cle of ['titre', 'sousTitre', 'auteur']) meta[cle] = meta[cle].trim();
      return { ...meta, ordre: Number(ordre[1]), fichier: `hors-livres/${nom}`, source };
    })
    .sort((a, b) => a.ordre - b.ordre);
  const doublon = pieces.find((p, i) => i > 0 && pieces[i - 1].ordre === p.ordre);
  if (doublon) throw new Error(`oeuvres/hors-livres : deux pièces pour l'ordre ${doublon.ordre}`);

  const contenu = `// Généré automatiquement par tools/build.mjs — ne pas éditer à la main.\nexport const HORS_LIVRES = ${JSON.stringify(pieces, null, 2)};\n`;
  fs.writeFileSync(path.join(GENERATED_DIR, 'hors-livres.js'), contenu, 'utf8');
  return pieces;
}

// Le monde (langue 2) : une seule partition, la loi d'une page — un module à part, comme les Livres.
function genererMonde() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const fichier = path.join(OEUVRES_DIR, 'monde', 'monde.clinamen');
  const source = fs.readFileSync(fichier, 'utf8');
  const meta = extraireMeta(source, 'monde');
  const contenu = `// Généré automatiquement par tools/build.mjs — ne pas éditer à la main.\nexport const MONDE = ${JSON.stringify({ ...meta, fichier: 'monde/monde.clinamen', source }, null, 2)};\n`;
  fs.writeFileSync(path.join(GENERATED_DIR, 'monde.js'), contenu, 'utf8');
}

// Les relèves : leur partition (la page du monde, plus les écrites), le journal figé de l'année réduit à ce que la
// page lit (pour chaque réponse : rang, essai, famille, texte ; la loi entendue une fois par relève), les réglages du
// calcul et le bilan que le registre cite (recalculé par tests/releves-annee.test.mjs).
async function genererReleves() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const dossier = path.join(OEUVRES_DIR, 'monde');
  const source = fs.readFileSync(path.join(dossier, 'releves.clinamen'), 'utf8');
  const fichier = path.join(dossier, 'releves', '2027.jsonl');
  const reglages = path.join(dossier, 'releves', '2027.reglages.json');
  const { lireJsonl, lireReleves, bilan } = await import('../src/monde/releves.js');
  const lignes = fs.existsSync(fichier) ? lireJsonl(fs.readFileSync(fichier, 'utf8')) : [];
  const compactes = lignes.map((l) => ({ rang: l.rang, essai: l.essai, famille: l.famille, ...(l.essai === 0 && { entendue: l.entendue }), texte: l.texte }));
  const b = bilan(lireReleves(source, compactes));
  const meta = extraireMeta(source, 'releves');
  const donnees = {
    ...meta,
    fichier: 'monde/releves.clinamen',
    source,
    reglages: fs.existsSync(reglages) ? JSON.parse(fs.readFileSync(reglages, 'utf8')) : null,
    bilan: b,
    lignes: compactes,
  };
  const contenu = `// Généré automatiquement par tools/build.mjs — ne pas éditer à la main.\nexport const RELEVES = ${JSON.stringify(donnees)};\n`;
  fs.writeFileSync(path.join(GENERATED_DIR, 'releves.js'), contenu, 'utf8');
  return compactes.length;
}

// Un fichier autonome : le gabarit HTML, où la feuille de style et le module d'entrée (chemins relatifs à la racine,
// tels que le gabarit les nomme) sont remplacés par leur contenu. Un gabarit qui ne les nomme pas est une erreur :
// la page publiée chargerait src/, qui n'est pas publié.
async function construirePage({ entree, gabarit, style, idStyle, sortie, version }) {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, entree)],
    bundle: true,
    format: 'iife',
    minify: true,
    target: ['es2022'],
    write: false,
    define: {
      __CLINAMEN_VERSION__: JSON.stringify(version),
    },
  });

  const jsCode = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const cssPath = path.join(ROOT, style);
  const cssCode = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
  const template = fs.readFileSync(path.join(ROOT, gabarit), 'utf8');
  const enUrl = (chemin) => chemin.split(path.sep).join('/');
  const litteral = (texte) => texte.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const lienStyle = new RegExp(`<link\\s+rel="stylesheet"\\s+href="${litteral(enUrl(style))}"\\s*\\/?>`);
  const baliseScript = new RegExp(`<script\\s+type="module"\\s+src="${litteral(enUrl(entree))}"><\\/script>`);
  for (const [quoi, motif] of [['sa feuille de style', lienStyle], ['son module d’entrée', baliseScript]]) {
    if (!motif.test(template)) throw new Error(`${gabarit} ne nomme pas ${quoi} (${motif.source})`);
  }

  const html = template
    .replace(lienStyle, () => `<style id="${idStyle}">\n${cssCode}\n</style>`)
    .replace(baliseScript, () => `<script>\n${jsCode}\n</script>`);

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const chemin = path.join(DIST_DIR, sortie);
  fs.writeFileSync(chemin, html, 'utf8');
  return { chemin, tailleKo: (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1) };
}

async function build() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const oeuvres = genererOeuvres();
  const livres = genererLivres();
  const horsLivres = genererHorsLivres();
  genererMonde();
  const reponses = await genererReleves();

  // L'instrument, puis « Un rien » : deux points d'entrée du même src/, deux fichiers autonomes.
  const instrument = await construirePage({
    entree: path.join('src', 'main.js'),
    gabarit: 'index.html',
    style: path.join('src', 'ecran', 'style.css'),
    idStyle: 'clinamen-style',
    sortie: 'clinamen.html',
    version: pkg.version,
  });
  const distPath = instrument.chemin;
  console.log(`Build OK : ${oeuvres.length} œuvre(s), ${livres.length} Livre(s), ${horsLivres.length} hors des Livres, ${reponses} réponse(s) des relèves → dist/clinamen.html (${instrument.tailleKo} Ko)`);

  const unRien = await construirePage({
    entree: path.join('src', 'un-rien', 'main.js'),
    gabarit: 'un-rien.html',
    style: path.join('src', 'un-rien', 'style.css'),
    idStyle: 'un-rien-style',
    sortie: 'un-rien.html',
    version: pkg.version,
  });
  console.log(`Build OK : « Un rien » → dist/un-rien.html (${unRien.tailleKo} Ko)`);

  const editionIdx = process.argv.indexOf('--edition');
  if (editionIdx !== -1 && process.argv[editionIdx + 1]) {
    const tag = process.argv[editionIdx + 1];
    fs.mkdirSync(EDITIONS_DIR, { recursive: true });
    const dest = path.join(EDITIONS_DIR, `clinamen-${tag}.html`);
    if (fs.existsSync(dest)) {
      throw new Error(`L'édition ${dest} existe déjà — refus d'écraser.`);
    }
    fs.copyFileSync(distPath, dest);
    console.log(`Édition archivée : editions/clinamen-${tag}.html`);
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
