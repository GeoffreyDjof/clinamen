// La documentation dit vrai : ses renvois et ses images mènent à des fichiers, ses schémas sont ceux que calcule
// tools/schemas.mjs, ses diagrammes Mermaid sont bien formés, ses exemples compilent, les durées et les nombres qu'elle
// avance se recalculent sur les partitions, et elle parle sans emphase.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { lireLoi } from '../src/monde/loi.js';
import { etatDuMonde } from '../src/monde/horloge.js';
import { schemas, DOSSIER, EXEMPLE_SURPRISE, lignee, PALETTES, dechargesDonnees } from '../tools/schemas.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const lire = (chemin) => fs.readFileSync(path.join(RACINE, chemin), 'utf8');
// Les pages, relatives à clinamen/ ; la vitrine est à la racine du dépôt.
const PAGES = ['../README.md', 'README.md', 'MANIFESTE.md', 'LANGUE.md', 'CONCEPTS-ET-DECISIONS.md', 'docs/mecanismes.md', 'docs/dossier.md'];
// Celles qui ont été écrites pour être lues d'un trait, et que l'on tient à la sobriété.
const PROSE = ['../README.md', 'MANIFESTE.md', 'docs/mecanismes.md', 'docs/dossier.md'];
const sansCode = (t) => t.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
const blocs = (t, langue) => [...t.matchAll(new RegExp('```' + langue + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
const mmss = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const minSec = (s) => `${Math.floor(s / 60)} min ${s % 60} s`;
const secondes = (d) => Number(d.split(':')[0]) * 60 + Number(d.split(':')[1]);

// L'ancre d'un titre, comme GitHub la calcule : en minuscules, sans ponctuation ni symbole, les espaces en tirets.
const ancre = (titre) => titre.replace(/`/g, '').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
const ancresDe = (texte) => {
  const vues = new Map();
  return new Set([...texte.replace(/```[\s\S]*?```/g, '').matchAll(/^#{1,6} (.+)$/gm)].map((m) => {
    const a = ancre(m[1]);
    const n = vues.get(a) ?? 0;
    vues.set(a, n + 1);
    return n ? `${a}-${n}` : a;
  }));
};

test('documentation : chaque renvoi et chaque image mènent à un fichier du dépôt, et chaque ancre à un titre', () => {
  let n = 0;
  for (const page of PAGES) {
    const texte = lire(page);
    const dossier = path.dirname(path.join(RACINE, page));
    for (const [, cible] of texte.replace(/```[\s\S]*?```/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(cible)) continue;
      n++;
      const [fichier, fragment] = cible.split('#');
      const chemin = fichier ? path.join(dossier, fichier) : path.join(RACINE, page);
      assert.ok(fs.existsSync(chemin), `${page} : renvoi sans fichier, ${cible}`);
      if (fragment) assert.ok(ancresDe(fs.readFileSync(chemin, 'utf8')).has(fragment), `${page} : ancre sans titre, ${cible}`);
    }
    for (const [, cible] of texte.matchAll(/(?:src|srcset)="([^"]+)"/g)) {
      n++;
      assert.ok(fs.existsSync(path.join(dossier, cible)), `${page} : image sans fichier, ${cible}`);
    }
  }
  assert.ok(n >= 60, `${n} renvois`);
});

const PICTURE = /<picture>\n  <source media="\(prefers-color-scheme: light\)" srcset="([^"]+)">\n  <img src="([^"]+)" alt="([^"]+)">\n<\/picture>/g;

test('documentation : chaque image montre un schéma dans ses deux thèmes, dit ce qu’elle montre, et chaque schéma est montré', () => {
  const montres = new Set();
  for (const page of PAGES) {
    const texte = lire(page);
    assert.doesNotMatch(texte, /!\[[^\]]*\]\([^)]*\.svg\)/, `${page} : un schéma s’insère par <picture>, avec son thème clair`);
    assert.equal((texte.match(/<picture>/g) || []).length, [...texte.matchAll(PICTURE)].length, `${page} : bloc <picture> mal formé`);
    for (const [, clair, sombre, alt] of texte.matchAll(PICTURE)) {
      assert.equal(clair, sombre.replace(/\.svg$/, '-clair.svg'), `${page} : ${sombre} et son thème clair`);
      assert.ok(alt.length >= 30, `${page} : texte alternatif trop court pour ${sombre}`);
      montres.add(path.basename(sombre)).add(path.basename(clair));
    }
  }
  const fichiers = fs.readdirSync(DOSSIER).filter((f) => f.endsWith('.svg'));
  assert.ok(fichiers.length >= 34, `${fichiers.length} fichiers`);
  for (const f of fichiers) assert.ok(montres.has(f), `schéma qu’aucune page ne montre : ${f}`);
});

test('documentation : chaque schéma suit la charte — autonome, accessible, bien formé, sur son propre fond, aux couleurs de son thème, jamais sous 14 unités', () => {
  for (const f of fs.readdirSync(DOSSIER).filter((x) => x.endsWith('.svg'))) {
    const svg = fs.readFileSync(path.join(DOSSIER, f), 'utf8');
    const p = PALETTES[f.endsWith('-clair.svg') ? 'clair' : 'sombre'];
    const m = svg.match(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="(\d+)" height="(\d+)" viewBox="0 0 \1 \2" role="img" aria-labelledby="titre desc">\n/);
    assert.ok(m, `${f} : en-tête`);
    assert.match(svg, /<title id="titre">[^<]{8,}<\/title>/, `${f} : titre`);
    assert.match(svg, /<desc id="desc">[^<]{60,}<\/desc>/, `${f} : description`);
    assert.ok(svg.includes(`<rect x="0" y="0" width="${m[1]}" height="${m[2]}" rx="16" fill="${p.fond}"/>`), `${f} : son propre fond`);
    // Ni feuille de style, ni script, rien qui se charge d'ailleurs
    assert.doesNotMatch(svg, /<style|<script|class=|href=|@import|url\((?!#)/, f);
    assert.equal(svg.match(/https?:\/\//g).length, 1, `${f} : une seule adresse, celle de l'espace de noms`);
    assert.doesNotMatch(svg, /&(?!amp;|lt;|gt;|quot;)/, `${f} : esperluette non échappée`);
    // Les couleurs de la palette, ou la teinte d'une note ; jamais le blanc pur
    const note = new RegExp(`^hsl\\(\\d+(\\.\\d+)?,${p.note[0]}%,${p.note[1]}%\\)$`);
    for (const [, c] of svg.matchAll(/(?:fill|stroke|stop-color)="([^"]+)"/g)) {
      assert.ok(c === 'none' || Object.values(p).includes(c) || /^url\(#t\d+\)$/.test(c) || note.test(c), `${f} : couleur hors charte ${c}`);
    }
    // Texte à empattements ou en chasse fixe, jamais sous 14 unités publiées
    const [tete, dessin = ''] = svg.split(/<g transform="scale\([\d.]+\)">/);
    const echelle = Number((svg.match(/<g transform="scale\(([\d.]+)\)">/) || [null, 1])[1]);
    for (const [morceau, k] of [[tete, 1], [dessin, echelle]]) {
      for (const [balise] of morceau.matchAll(/<text [^>]*>/g)) {
        const taille = Number(balise.match(/font-size="([\d.]+)"/)[1]);
        assert.ok(taille * k >= 13.99, `${f} : texte à ${taille * k} unités`);
        assert.match(balise, /font-family="'(Iowan Old Style|SF Mono)'/, `${f} : police hors charte`);
      }
    }
    // Chaque balise ouverte est fermée, dans l'ordre
    const pile = [];
    for (const [balise, fin, nom, seule] of svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)[^>]*?(\/?)>/g)) {
      const attributs = [...balise.matchAll(/\s([\w:-]+)="/g)].map((x) => x[1]);
      assert.equal(new Set(attributs).size, attributs.length, `${f} : attribut en double dans ${balise.slice(0, 60)}`);
      if (seule) continue;
      if (fin) assert.equal(pile.pop(), nom, `${f} : </${nom}> ne ferme rien`);
      else pile.push(nom);
    }
    assert.deepEqual(pile, [], `${f} : balises restées ouvertes`);
  }
});

test('documentation : les schémas sont ceux que calcule tools/schemas.mjs (sinon : npm run schemas)', () => {
  const calcules = schemas();
  assert.deepEqual(calcules.map((s) => `${s.nom}.svg`).sort(), fs.readdirSync(DOSSIER).filter((f) => f.endsWith('.svg')).sort());
  for (const { nom, svg } of calcules) assert.ok(fs.readFileSync(path.join(DOSSIER, `${nom}.svg`), 'utf8') === svg, `docs/schemas/${nom}.svg n’est plus ce que la langue calcule`);
});

test('documentation : chaque diagramme Mermaid est bien formé', () => {
  let n = 0;
  for (const page of PAGES) {
    for (const bloc of blocs(lire(page), 'mermaid')) {
      n++;
      const lignes = bloc.split('\n').filter((l) => l.trim());
      const type = lignes[0].trim();
      assert.match(type, /^(flowchart (LR|RL|TB|TD|BT)|sequenceDiagram)$/, `${page} : type inconnu « ${type} »`);
      for (const ligne of lignes.slice(1)) {
        assert.equal((ligne.match(/"/g) || []).length % 2, 0, `${page} : guillemets impairs dans « ${ligne.trim()} »`);
        const horsGuillemets = ligne.replace(/"[^"]*"/g, '""');
        for (const [a, b] of [['[', ']'], ['(', ')'], ['{', '}']]) {
          assert.equal(horsGuillemets.split(a).length, horsGuillemets.split(b).length, `${page} : ${a}${b} déséquilibrés dans « ${ligne.trim()} »`);
        }
      }
      if (type === 'sequenceDiagram') {
        const participants = new Set(lignes.filter((l) => /^\s*participant /.test(l)).map((l) => l.trim().split(/\s+/)[1]));
        for (const l of lignes.slice(1).filter((x) => !/^\s*participant /.test(x))) {
          const m = l.trim().match(/^(\w+)\s*-[->x)]+\s*(\w+)\s*:\s*\S/);
          assert.ok(m && participants.has(m[1]) && participants.has(m[2]), `${page} : message mal formé « ${l.trim()} »`);
        }
      } else {
        // Un nœud est déclaré avec son libellé entre guillemets ; une flèche relie deux nœuds déclarés.
        const noeuds = new Set([...bloc.matchAll(/\b([A-Z]\w*)\["/g)].map((m) => m[1]));
        for (const l of lignes.slice(1)) {
          const sans = l.replace(/"[^"]*"/g, '""');
          const ids = [...sans.matchAll(/(?:^|-->|-\.->|\|)\s*([A-Z]\w*)/g)].map((m) => m[1]);
          assert.ok(/-->|-\.->/.test(sans) || /^\s*[A-Z]\w*\[""\]\s*$/.test(sans), `${page} : ligne ni flèche ni nœud « ${l.trim()} »`);
          for (const id of ids) assert.ok(noeuds.has(id), `${page} : nœud sans libellé « ${id} »`);
          assert.doesNotMatch(sans, /(-->|-\.->)(\|[^|]*\|)?\s*$/, `${page} : flèche sans destination « ${l.trim()} »`);
        }
      }
    }
  }
  assert.ok(n >= 4, `${n} diagrammes`);
});

test('documentation : les exemples de la vitrine et des pages de docs/ compilent, sans erreur ni avertissement', () => {
  const sources = ['../README.md', 'docs/mecanismes.md', 'docs/dossier.md'].flatMap((p) => blocs(lire(p), 'clinamen').map((s) => [p, s]));
  assert.ok(sources.length >= 3);
  for (const [page, source] of sources) {
    assert.match(source, /^langue 2\n/, page);
    const c = compiler(source);
    assert.equal(c.ok, true, `${page} : ${JSON.stringify(c.erreurs.map((e) => e.message))}`);
    assert.deepEqual(c.avertissements.map((a) => a.message), [], page);
  }
  // L'exemple de la surprise est celui dont le schéma est tiré
  assert.ok(blocs(lire('docs/mecanismes.md'), 'clinamen').includes(EXEMPLE_SURPRISE));
  // L'ouverture de la vitrine et celle des mécanismes sont celle du manifeste, dont le schéma de la cloche est tiré
  const ouverture = blocs(lire('MANIFESTE.md'), 'clinamen')[0];
  assert.equal(blocs(lire('../README.md'), 'clinamen')[0], ouverture);
  assert.equal(blocs(lire('docs/mecanismes.md'), 'clinamen')[0], ouverture);
});

test('documentation : les durées citées sont celles des partitions, et les totaux se recomptent', () => {
  const dossier = path.join(RACINE, 'oeuvres');
  const fichiers = [
    ...fs.readdirSync(dossier).filter((f) => /^0[1-6]-.*\.clinamen$/.test(f)).map((f) => ['langue 1', f]),
    ...fs.readdirSync(path.join(dossier, 'livres')).map((f) => ['livres', `livres/${f}`]),
    ...fs.readdirSync(path.join(dossier, 'hors-livres')).filter((f) => f.endsWith('.clinamen')).map((f) => ['hors-livres', `hors-livres/${f}`]),
  ];
  const pieces = fichiers.map(([groupe, f]) => {
    const source = fs.readFileSync(path.join(dossier, f), 'utf8');
    return { groupe, titre: source.match(/^titre « (.+) »$/m)[1], duree: source.match(/^durée (\d+:\d\d)$/m)[1] };
  });
  assert.equal(pieces.length, 15);
  for (const page of ['../README.md', 'docs/dossier.md']) {
    const lignes = lire(page).split('\n').filter((l) => l.startsWith('|'));
    let vues = 0;
    let colonne = -1;
    for (const [i, ligne] of lignes.entries()) {
      const cellules = ligne.split('|').map((c) => c.trim());
      if (lignes[i + 1]?.startsWith('| ---')) colonne = cellules.indexOf('durée');
      const p = pieces.filter((x) => cellules.some((c) => c === x.titre || c.endsWith(`. ${x.titre}`))).sort((a, b) => b.titre.length - a.titre.length)[0];
      if (p) {
        vues++;
        assert.ok(colonne > 0 && cellules[colonne] === p.duree, `${page} : « ${p.titre} » dure ${p.duree}, dans la colonne « durée »`);
      }
      if (cellules.includes('Le monde')) assert.ok(cellules.includes('sans fin'), `${page} : le monde est sans fin`);
    }
    assert.ok(vues >= (page === 'docs/dossier.md' ? 9 : 15), `${page} : ${vues} pièces dans les tables`);
  }
  const total = (groupe) => minSec(pieces.filter((x) => x.groupe === groupe).reduce((s, x) => s + secondes(x.duree), 0));
  assert.ok(lire('../README.md').includes(`**Les Six Livres**, d’après le *De rerum natura* de Lucrèce, ${total('livres')} en tout`));
  assert.ok(lire('../README.md').includes(`${total('langue 1')} en tout`));
  assert.ok(lire('docs/dossier.md').includes(`en ${total('livres')} de musique`));
  assert.ok(lire('docs/dossier.md').includes(`${total('hors-livres')} de plus`));
});

test('documentation : ce que la page des mécanismes avance se recalcule sur les partitions', () => {
  const page = lire('docs/mecanismes.md');
  const dit = (phrase) => assert.ok(page.includes(phrase), `la page ne dit plus « ${phrase} »`);
  const livre = (rang) => fs.readFileSync(path.join(RACINE, 'oeuvres', 'livres', fs.readdirSync(path.join(RACINE, 'oeuvres', 'livres')).find((f) => f.startsWith(`${rang}-`))), 'utf8');
  const virgule = (x, d) => x.toFixed(d).replace('.', ',');
  // La surprise du sol
  const sol = compiler(EXEMPLE_SURPRISE).surprises[12].bits;
  dit(`la surprise monte à ${virgule(sol, 1)} bits`);
  // Livre II : à 1:28, la gauche joue l'écart, la droite la chute
  const b = compiler(livre(2)).bifurcation;
  assert.deepEqual([mmss(b.t), b.mondeA, b.mondeB], ['1:28', 'écart', 'chute']);
  dit('À 1:28, la gauche joue l’écart, la droite la chute');
  // Livre VI : à la génération 28, une seule note
  const { options, lois } = lignee();
  const survivants = lois[28].map((p, i) => (p > 0 ? options[i].split(' ')[0] : null)).filter(Boolean);
  assert.equal(survivants.length, 1);
  dit(`À la génération 28, une seule note : ${survivants[0]}.`);
  // Livre V : par cœur, compris, et les trois tours
  const cinq = compiler(livre(5));
  const r = cinq.reseaux[0];
  dit(`dès l’époque ${r.parCoeur}`);
  dit(`à l’époque ${r.comprend}`);
  dit(`L’élève sait par cœur à ${mmss(r.tParCoeur)}, comprend à ${mmss(r.tComprend)}`);
  assert.equal(r.vues, 0.3);
  dit('Il ne voit que 30 % des paires possibles');
  assert.deepEqual(cinq.tours.map((t) => t.justes), [0, 5, 52]);
  const [t1, t2, t3] = cinq.tours.map((t) => mmss(t.t));
  dit(`À ${t1}, il récite : zéro pas juste. À ${t2}, il commence : cinq pas. À ${t3}, il fait le tour.`);
  dit(`parti de 0° et 31°, il joue ${cinq.tours[2].degres.slice(0, 3).map((d) => `${d}°`).join(', ')}…`);
  // Les cinquante-trois degrés
  const pas = 1200 / 53;
  const ecart = (a, bb, n) => Math.abs(Math.round((1200 * Math.log2(a / bb)) / (1200 / n)) * (1200 / n) - 1200 * Math.log2(a / bb));
  dit(`égaux de ${virgule(pas, 2)} cents`);
  dit(`sur le degré 31, à ${virgule(ecart(3, 2, 53), 2)} cent près`);
  dit(`sur le degré 17, à ${virgule(ecart(5, 4, 53), 2)} cent près`);
  dit(`manquent cette tierce de ${virgule(ecart(5, 4, 12), 2)} cents`);
  // Le demi-cent
  dit(`un rapport de fréquences de ${virgule(2 ** (0.5 / 1200), 4)}`);
  dit(`à 1 000 Hz, ${virgule(1000 * (2 ** (0.5 / 1200) - 1), 2)} Hz`);
  // Ce qu'un réseau attend : net, la première note 194 fois ; relâché, jamais
  const attend = compiler(lire('oeuvres/hors-livres/1-ce-qu-un-reseau-attend.clinamen'));
  const tirs = (prefixe) => attend.tirages.filter((t) => new RegExp(`^${prefixe}\\d+$`).test(t.nom));
  const zero = (liste) => liste.filter((t) => t.valeur === '0°').length;
  dit(`${zero(tirs('net'))} fois sur ${tirs('net').length} tirages`);
  assert.equal(zero(tirs('relâché')), 0);
  dit('Relâché, il ne la tire plus une seule fois');
  // Le monde : les relèves à Paris, en hiver et en été
  const loi = lireLoi(lire('oeuvres/monde/monde.clinamen'));
  const heureDeParis = (ms) => Number(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).formatToParts(ms).find((x) => x.type === 'hour').value);
  for (const [mois, saison] of [[0, 'en hiver'], [6, 'en été']]) {
    const jour = Date.UTC(2027, mois, 15);
    const releves = [...Array(24).keys()].filter((h) => etatDuMonde(jour + h * 3600000, loi).heure === 'relève');
    assert.deepEqual(releves, [6, 18]);
    const [a, bb] = releves.map((h) => heureDeParis(jour + h * 3600000));
    for (const p of [page, lire('docs/dossier.md')]) assert.match(p, new RegExp(`${a} h et ${bb} h[^,;.]{0,12}${saison}`), `relèves à Paris ${saison} : ${a} h et ${bb} h`);
  }
});

test('documentation : la bannière montre la pluie du Livre I, et son texte alternatif le dit', () => {
  const un = compiler(lire('oeuvres/livres/1-les-atomes-et-le-vide.clinamen'));
  const notes = un.evenements.filter((e) => e.tirage && e.tirage.nom === 'penchés');
  assert.equal(Math.round(notes.at(-1).t - notes[0].t), 60);
  for (const page of ['../README.md', 'docs/dossier.md']) assert.ok(lire(page).includes(`les ${notes.length} notes que la pluie du Livre I tire en une minute`), page);
  const banniere = fs.readFileSync(path.join(DOSSIER, 'banniere.svg'), 'utf8');
  assert.equal((banniere.match(/ r="2\.3" /g) || []).length, notes.length);
});

test('documentation : le lexique explique chaque mot que les pages emploient, la température d’abord', () => {
  const page = lire('docs/mecanismes.md');
  const lexique = page.slice(page.indexOf('## Les mots viennent'), page.indexOf('## Une partition est une loi'));
  for (const mot of ['Loi', 'Poids', 'Tirer', 'Graine', 'Température', 'Bit', 'Entropie', 'Surprise', 'Attention', 'Réseau de neurones', 'Époque', 'Par cœur, comprendre', 'Génération, effondrement', 'Recuit', 'Tempérament, degré, cent']) {
    assert.match(lexique, new RegExp(`^- \\*\\*${mot}\\*\\*`, 'm'), `le lexique n’explique plus « ${mot} »`);
  }
  assert.ok(lexique.includes('rien à voir avec le climat'));
  // « ré5 ×2 | la4 donne au ré deux chances sur trois »
  const c = compiler('langue 2\npossibles p = ré5 ×2 | la4\nà 0s cloche tire p dévie 0\n');
  assert.deepEqual(c.evenements[0].tirage.loi.map((x) => Math.round(x * 3)), [2, 1]);
  for (const p of ['../README.md', 'docs/dossier.md']) assert.ok(lire(p).includes('n’est pas celle du climat'), p);
});

test('documentation : ce que la page des mécanismes dit des décharges se recompte sur la partition', () => {
  const page = lire('docs/mecanismes.md');
  const dit = (phrase) => assert.ok(page.includes(phrase), `la page ne dit plus « ${phrase} »`);
  const { liste, degres, fuite, refraction } = dechargesDonnees();
  const source = lire('oeuvres/hors-livres/3-decharges.clinamen');
  // Aucune ligne n'écrit de pas ni de tempo
  const lignes = source.split('\n').map((l) => l.replace(/#.*$/, '')).join('\n');
  assert.doesNotMatch(lignes, /\btoutes\b|\brépète\b|^tempo/m);
  dit('Aucune ligne de la pièce n’écrit `toutes`, `répète` ni de tempo.');
  // De 1:30 à 2:00, un pouls régulier, et l'ordre en boucle depuis la plus grave
  const pouls = liste.filter((e) => e.t >= 90 && e.t < 120);
  const ecarts = pouls.slice(1).map((e, i) => e.t - pouls[i].t);
  const p = ecarts.reduce((a, b) => a + b, 0) / ecarts.length;
  assert.ok(ecarts.every((x) => Math.abs(x - p) < 0.0015), 'un pouls régulier');
  const virgule = (x, d) => x.toFixed(d).replace('.', ',');
  dit(`la grappe trouve un pouls de ${virgule(p, 3)} s`);
  const tour = pouls.slice(0, 5).map((e) => e.degre);
  const k = tour.indexOf(Math.min(...tour));
  const ordre = [...tour.slice(k), ...tour.slice(0, k)];
  assert.deepEqual(ordre, [...degres].sort((a, b) => a - b));
  for (let i = 5; i < pouls.length; i++) assert.equal(pouls[i].degre, pouls[i - 5].degre, 'en boucle');
  dit(`l’ordre ${ordre.map((d) => `${d}°`).join(' ')}, en boucle`);
  // « alors qu'un neurone seul, sous le même courant, déchargerait toutes les … s » : fuite·ln(I / (I − 1)), réfraction en plus
  const I = pouls[0].courant;
  const seul = fuite * Math.log(I / (I - 1)) + refraction;
  dit(`déchargerait toutes les ${virgule(seul, 3)} s`);
  assert.ok(Math.abs(seul - p) > 0.1);
  // Avant 0:58, des décharges rares : moins de la moitié du débit du pouls
  const avant = liste.filter((e) => e.t < 58).length / 58;
  assert.ok(avant < pouls.length / 30 / 2, `${avant} décharges par seconde`);
  // Vers 2:20, la plus grave prend presque toutes les décharges
  const gagne = liste.filter((e) => e.t >= 140 && e.t < 150);
  const grave = Math.min(...degres);
  assert.ok(gagne.filter((e) => e.degre === grave).length >= 0.8 * gagne.length);
  dit(`Vers 2:20, la note la plus grave, ${grave}°, prend presque toutes les décharges`);
});

test('documentation : les pages écrites pour être lues parlent sans emphase ni question', () => {
  const INTERDITS = [/\?/, /\bpourquoi\b/i, /\bet si\b/i, /\bplongez\b/i, /\bvéritable/i, /révolutionnaire/i, /au cœur de/i, /bien plus qu/i, /dans un monde où/i, /(?![©®™])\p{Extended_Pictographic}/u];
  for (const page of PROSE) {
    const prose = sansCode(lire(page)).replace(/\]\([^)]*\)/g, ']');
    for (const motif of INTERDITS) {
      const m = prose.match(motif);
      assert.equal(m, null, `${page} : « ${m && prose.slice(Math.max(0, m.index - 40), m.index + 40)} »`);
    }
  }
});

test('documentation : aucun chemin local dans les pages ni dans les schémas', () => {
  for (const page of PAGES) assert.doesNotMatch(lire(page), /\/Users\/|\/home\/|\/private\//, page);
  for (const page of PROSE) assert.doesNotMatch(lire(page), /file:\/\//, page);
  for (const f of fs.readdirSync(DOSSIER)) assert.doesNotMatch(fs.readFileSync(path.join(DOSSIER, f), 'utf8'), /\/Users\/|\/home\/|\/private\/|file:\/\//, f);
});
