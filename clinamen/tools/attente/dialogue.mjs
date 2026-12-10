#!/usr/bin/env node
// Ce qu'un réseau attend — le dialogue du dé et de l'attente.
//
// Un réseau de neurones à poids ouverts (reseau.py, sur MLX) entend une suite de degrés du tempérament écrits comme
// des nombres, et rend sa loi du degré suivant. Cette loi devient une ligne « possibles » de la partition ; la ligne
// suivante la tire. On compile la partition partielle avec compiler() du dépôt pour lire ce tirage (journal
// « tirages ») : c'est le dé de Clinamen, sa graine et la clé de la ligne, qui l'a donné. On le rend au réseau, qui
// rend la loi du pas d'après. Chaque loi est écrite par le réseau, chaque tirage par la langue.
//
// La partition finale ne contient plus de réseau : compilée seule, elle redonne les mêmes tirages (tests/attente.test.mjs).
// Cet outil n'est pas nécessaire pour la jouer ; il sert à refaire le dialogue.
//
// Le gabarit est une partition où une ligne « #= attente <partie> » marque la place de chaque dialogue ; le plan
// (JSON) dit, pour chaque partie, le relâchement du réseau, son début, sa fin et la ligne qui tire. Avant chaque note,
// le réseau attend `rythme.base + rythme.parPossible × 2^H` secondes, H l'entropie (bits) de la loi écrite : 2^H est
// le nombre de possibles également probables qui hésiteraient autant (la perplexité) — un instant par possible.
//
// Usage :
//   node tools/attente/dialogue.mjs --plan tools/attente/plan.json --gabarit tools/attente/gabarit.clinamen \
//        [--graine N] [--sortie <partition>] [--journal <json>] [--python <interpréteur>]
//   node tools/attente/dialogue.mjs … --graines 1-24 --dossier <dossier> [--rapide]   (un dialogue par graine)
// Le réseau demande Apple Silicon, mlx-lm et huggingface_hub (voir reseau.py).

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compiler } from '../../src/langue/compile.js';
import { boltzmann, entropie } from '../../src/langue/exact.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
export const MARQUE = /^#= attente (\S+)\s*$/u;

// ------------------------------------------------------------------------------------------ écrire une loi

// « 1:05.30 » : l'instant d'un pas, au centième.
export function instant(s) {
  const c = Math.round(s * 100);
  const m = Math.floor(c / 6000);
  const r = c - m * 6000;
  return `${m}:${String(Math.floor(r / 100)).padStart(2, '0')}.${String(r % 100).padStart(2, '0')}`;
}

// La loi du réseau, écrite : chaque degré et son poids en dix-millièmes, le plus attendu d'abord. Un degré dont le
// poids s'arrondit à zéro n'est pas écrit (sa masse est dite au journal : « écartée »).
export function ecrireLoi(loi, unite = 10000) {
  const options = loi
    .map((p, degre) => ({ degre, p, poids: Math.round(p * unite) }))
    .filter((o) => o.poids > 0)
    .sort((a, b) => b.p - a.p || a.degre - b.degre);
  const ecartee = loi.reduce((s, p, degre) => (options.some((o) => o.degre === degre) ? s : s + p), 0);
  return { options, ecartee, texte: options.map((o) => `${o.degre}° ×${o.poids}`).join(' | ') };
}

// Une enveloppe [[fraction, valeur], …] lue à la fraction x de la partie (interpolation linéaire), au centième.
export function enveloppe(points, x) {
  if (!points?.length) return null;
  let v = points[points.length - 1][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, v0] = points[i - 1];
    const [x1, v1] = points[i];
    if (x <= x1) {
      v = x <= x0 ? v0 : v0 + ((v1 - v0) * (x - x0)) / (x1 - x0);
      break;
    }
  }
  return Math.round(100 * v) / 100;
}

// Ce que le réseau attend avant de jouer une note dont la loi a l'entropie h (bits), au centième de seconde.
export function attente(rythme, h) {
  return Math.round(100 * (rythme.base + rythme.parPossible * 2 ** h)) / 100;
}

// L'entropie (bits) d'une loi écrite, tirée à la température 1 : le calcul même du compilateur (noyau.js), au bit près.
export function entropieBits(poids) {
  return entropie(boltzmann(poids, 1));
}

// Le gabarit, chaque marque remplacée par le bloc de sa partie (vide si la partie n'est pas encore écrite).
export function assembler(gabarit, blocs) {
  return gabarit
    .split('\n')
    .flatMap((ligne) => {
      const m = MARQUE.exec(ligne);
      if (!m) return [ligne];
      return [ligne, ...(blocs[m[1]] ?? [])];
    })
    .join('\n');
}

export function avecGraine(gabarit, graine) {
  if (graine === undefined || graine === null) return gabarit;
  if (!/^graine \d+\s*$/mu.test(gabarit)) throw new Error('le gabarit n’a pas de ligne « graine N »');
  return gabarit.replace(/^graine \d+\s*$/mu, `graine ${graine}`);
}

// ------------------------------------------------------------------------------------------ le réseau

export async function ouvrirReseau({ python = 'python3', depot, revision }) {
  const args = [path.join(ICI, 'reseau.py'), '--depot', depot, '--revision', revision];
  const enfant = spawn(python, args, { cwd: ICI, stdio: ['pipe', 'pipe', 'inherit'] });
  const lignes = readline.createInterface({ input: enfant.stdout })[Symbol.asyncIterator]();
  const lire = async () => {
    const { value, done } = await lignes.next();
    if (done) throw new Error('le réseau s’est tu (voir sa sortie d’erreur)');
    const r = JSON.parse(value);
    if (r.erreur) throw new Error(`réseau : ${r.erreur}`);
    return r;
  };
  const fiche = await lire();
  return {
    fiche,
    async loi(contexte, p, relache) {
      enfant.stdin.write(`${JSON.stringify({ contexte, p, relache })}\n`);
      return lire();
    },
    fermer() {
      enfant.stdin.end();
    },
  };
}

// ------------------------------------------------------------------------------------------ le dialogue

// En-tête du gabarit : tout ce qui précède la première section (titre, graine, tempérament…), puis la ligne de la
// section où se trouve la marque de la partie (un événement porte le nom de sa section, et son tirage en dépend).
export function entete(source, partie = null) {
  const lignes = source.split('\n');
  const i = lignes.findIndex((l) => /^section /u.test(l));
  const tete = lignes.slice(0, i < 0 ? lignes.length : i);
  if (partie !== null) {
    const marque = lignes.findIndex((l) => MARQUE.exec(l)?.[1] === partie);
    const section = lignes.slice(0, marque).reverse().find((l) => /^section /u.test(l));
    if (section) tete.push(section);
  }
  return tete.join('\n');
}

// « rapide » (pour chercher une graine) : chaque pas est compilé avec l'en-tête et sa section seuls, non avec toute
// la partition partielle. Le tirage d'une ligne ne dépend que de la graine et du contenu de la ligne, section comprise
// (noyau.js, deroulerTirage) ; la partition entière est compilée à la fin, et chaque tirage y est vérifié.
export async function dialoguer({ plan, gabarit, graine, reseau, journalLois = null, rapide = false }) {
  const source = avecGraine(gabarit, graine);
  const blocs = {};
  const parties = [];
  for (const partie of plan.parties) {
    blocs[partie.nom] = [`# ${partie.nom} — écrit par tools/attente/dialogue.mjs : chaque loi est celle du réseau, chaque tirage celui du dé.`];
    const contexte = [...plan.depart];
    const pas = [];
    const tete = rapide ? entete(source, partie.nom) : null;
    let t = partie.debut;
    for (let k = 1; ; k++) {
      const r = await reseau.loi(contexte, plan.p, partie.relache);
      const ecrite = ecrireLoi(r.loi, plan.unite ?? 10000);
      const total = ecrite.options.reduce((s, o) => s + o.poids, 0);
      const hEcrite = entropieBits(ecrite.options.map((o) => o.poids));
      // Le réseau attend avant de jouer : la note vient d'autant plus tard qu'il hésite. Au centième, sans dérive.
      t = Math.round(100 * (t + attente(plan.rythme, hEcrite))) / 100;
      if (t >= partie.fin - 1e-9) break;
      const nom = `${partie.prefixe}${k}`;
      const ligne = partie.ligne
        .replaceAll('{loi}', nom)
        .replaceAll('{force}', String(enveloppe(partie.force, (t - partie.debut) / (partie.fin - partie.debut))));
      blocs[partie.nom].push(`possibles ${nom} = ${ecrite.texte}`, `à ${instant(t)} ${ligne}`);
      const c = compiler(rapide ? [tete, ...blocs[partie.nom].slice(-2)].join('\n') : assembler(source, blocs));
      if (!c.ok) throw new Error(`${nom} : ${JSON.stringify(c.erreurs.slice(0, 3))}`);
      const tirage = c.tirages.find((x) => x.nom === nom);
      if (!tirage) throw new Error(`${nom} : aucun tirage au journal`);
      const option = ecrite.options[tirage.choisi];
      if (tirage.valeur !== `${option.degre}°`) throw new Error(`${nom} : le journal dit ${tirage.valeur}, la loi écrite ${option.degre}°`);
      if (tirage.entropie !== hEcrite) throw new Error(`${nom} : entropie ${tirage.entropie} au journal, ${hEcrite} dans l’outil`);
      pas.push({
        t,
        nom,
        tire: option.degre,
        entropie: +r.entropie.toFixed(4),
        entropieEcrite: tirage.entropie,
        surprise: +(-Math.log2(option.poids / total)).toFixed(4),
        masse: +r.masse.toFixed(4),
        ecartee: +ecrite.ecartee.toFixed(6),
        options: ecrite.options.length,
      });
      journalLois?.push({ nom, contexte: [...contexte], loi: r.loi });
      contexte.push(option.degre);
    }
    parties.push({ nom: partie.nom, relache: partie.relache, debut: partie.debut, fin: partie.fin, pas });
  }
  const partition = assembler(source, blocs);
  if (rapide) {
    const tirages = new Map(compiler(partition).tirages.map((x) => [x.nom, x.valeur]));
    for (const p of parties) for (const x of p.pas) {
      if (tirages.get(x.nom) !== `${x.tire}°`) throw new Error(`${x.nom} : la partition entière tire ${tirages.get(x.nom)}, le pas seul ${x.tire}°`);
    }
  }
  return { partition, parties };
}

export function resumer(parties) {
  const moy = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
  return parties.map((p) => {
    const n = p.pas.length;
    const moitie = Math.floor(n / 2);
    return {
      nom: p.nom,
      pas: n,
      entropie: +moy(p.pas.map((x) => x.entropieEcrite)).toFixed(3),
      entropieDebut: +moy(p.pas.slice(0, moitie).map((x) => x.entropieEcrite)).toFixed(3),
      entropieFin: +moy(p.pas.slice(moitie).map((x) => x.entropieEcrite)).toFixed(3),
      surprise: +moy(p.pas.map((x) => x.surprise)).toFixed(3),
      distincts: new Set(p.pas.map((x) => x.tire)).size,
      masse: +moy(p.pas.map((x) => x.masse)).toFixed(3),
      ecarteeMax: Math.max(...p.pas.map((x) => x.ecartee)),
      suite: p.pas.map((x) => x.tire).join(' '),
    };
  });
}

// ------------------------------------------------------------------------------------------ ligne de commande

function lireArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
  return a;
}

async function principal() {
  const a = lireArgs(process.argv.slice(2));
  const plan = JSON.parse(fs.readFileSync(a.plan ?? path.join(ICI, 'plan.json'), 'utf8'));
  const gabarit = fs.readFileSync(a.gabarit ?? path.join(ICI, 'gabarit.clinamen'), 'utf8');
  const reseau = await ouvrirReseau({ python: a.python ?? process.env.ATTENTE_PYTHON ?? 'python3', ...plan.modele });
  console.error(`réseau : ${reseau.fiche.depot} @ ${reseau.fiche.revision} (${reseau.fiche.licence}, ${reseau.fiche.parametres} paramètres)`);
  try {
    if (a.graines) {
      const [de, a2] = String(a.graines).split('-').map(Number);
      fs.mkdirSync(a.dossier, { recursive: true });
      for (let g = de; g <= (a2 ?? de); g++) {
        const d = await dialoguer({ plan, gabarit, graine: g, reseau, rapide: Boolean(a.rapide) });
        const resume = resumer(d.parties);
        fs.writeFileSync(path.join(a.dossier, `graine-${g}.json`), JSON.stringify({ graine: g, resume, parties: d.parties }, null, 1));
        console.log(JSON.stringify({ graine: g, resume: resume.map(({ suite, ...r }) => r) }));
      }
      return;
    }
    const lois = a.lois ? [] : null;
    const d = await dialoguer({ plan, gabarit, graine: a.graine === undefined ? undefined : Number(a.graine), reseau, journalLois: lois });
    const graine = compiler(d.partition).meta.graine;
    if (a.sortie) fs.writeFileSync(a.sortie, d.partition);
    const journal = { modele: reseau.fiche, graine, p: plan.p, depart: plan.depart, rythme: plan.rythme, parties: d.parties };
    if (a.journal) fs.writeFileSync(a.journal, `${JSON.stringify(journal, null, 1)}\n`);
    if (lois) fs.writeFileSync(a.lois, JSON.stringify(lois));
    console.log(JSON.stringify({ graine, resume: resumer(d.parties) }, null, 1));
  } finally {
    reseau.fermer();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
