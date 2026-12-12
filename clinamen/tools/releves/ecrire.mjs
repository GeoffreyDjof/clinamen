#!/usr/bin/env node
// L'année des relèves, écrite une fois, la nuit, sur cette machine (ollama local) — reprenable.
//
//   node tools/releves/ecrire.mjs [--jusqua 730] [--annee oeuvres/monde/releves/2027.jsonl] [--journal calcul.log]
//        [--seuils]
//
// Pour chaque relève, dans l'ordre : ce que la cadette a entendu de la mourante (tools/releves/entendre.mjs, sur les
// vraies pages, déjà écrites), la consigne (src/monde/releves.js), l'appel à la famille du planning, à sa graine, puis
// la normalisation de la réponse. Trois essais au plus, même modèle, même consigne, graine suivante ; puis mort-née.
// Chaque réponse est une ligne du journal de l'année, écrite aussitôt (le fichier est remplacé d'un coup : un lecteur
// ne voit jamais une ligne à moitié). Relancé, le calcul reprend où il en était : il recalcule la consigne des essais
// déjà écrits du rang en cours et s'arrête si elle a changé.
// Une erreur de transport (ollama injoignable, flux coupé) ne consomme pas d'essai : la même graine est rejouée ;
// après cinq de suite, le calcul s'arrête. Chaque modèle est déchargé après son tour.
// --seuils : chaque mois complet (par place) est jugé dès qu'il l'est ; sous les seuils, le calcul s'arrête (code 2).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  lireJsonl, normaliser, consigne, empreinteDuTexte, familleDuRang, graineDeLAppel, instantDeLaReleve, placeDuRang,
  identifiant, seuils, FAMILLES, ESSAIS, RELEVES, VERSION_DE_LA_CONSIGNE, lireReleves,
} from '../../src/monde/releves.js';
import { entendre, FICHIER_PARTITION, FICHIER_ANNEE } from './entendre.mjs';

export const API = process.env.OLLAMA ?? 'http://127.0.0.1:11434';
export const OPTIONS = { temperature: 0.7, num_ctx: 8192, num_predict: 1024 };
const DELAI_MS = 15 * 60 * 1000;

function lireArgs(argv) {
  const a = { jusqua: RELEVES, annee: FICHIER_ANNEE, journal: null, seuils: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--jusqua') a.jusqua = Number(argv[++i]);
    else if (argv[i] === '--annee') a.annee = path.resolve(argv[++i]);
    else if (argv[i] === '--journal') a.journal = path.resolve(argv[++i]);
    else if (argv[i] === '--seuils') a.seuils = true;
    else throw new Error(`option inconnue « ${argv[i]} »`);
  }
  if (!Number.isInteger(a.jusqua) || a.jusqua < 1 || a.jusqua > RELEVES) throw new Error(`--jusqua : un rang de 1 à ${RELEVES}`);
  return a;
}

// --- ollama ----------------------------------------------------------------------------------------------------
export async function appeler(modele, texte, seed) {
  const corps = { model: modele, stream: true, messages: [{ role: 'user', content: texte }], options: { ...OPTIONS, seed } };
  if (/^qwen3/.test(modele)) corps.think = false;
  const ctrl = new AbortController();
  const minuterie = setTimeout(() => ctrl.abort(), DELAI_MS);
  const debut = performance.now();
  try {
    const r = await fetch(`${API}/api/chat`, { method: 'POST', body: JSON.stringify(corps), headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${await r.text()}`);
    const dec = new TextDecoder();
    let tampon = '';
    let contenu = '';
    let fin = null;
    const lire = (ligne) => {
      if (!ligne) return;
      const o = JSON.parse(ligne);
      if (o.error) throw new Error(o.error);
      contenu += o.message?.content ?? '';
      if (o.done) fin = o;
    };
    for await (const morceau of r.body) {
      tampon += dec.decode(morceau, { stream: true });
      let i;
      while ((i = tampon.indexOf('\n')) >= 0) {
        lire(tampon.slice(0, i).trim());
        tampon = tampon.slice(i + 1);
      }
    }
    tampon += dec.decode();
    for (const ligne of tampon.split('\n')) lire(ligne.trim());
    if (!fin) throw new Error('flux interrompu');
    return { contenu, secondes: (performance.now() - debut) / 1000, fin: fin.done_reason ?? null, jetons: fin.eval_count ?? null };
  } finally {
    clearTimeout(minuterie);
  }
}

export async function liberer(modele) {
  await fetch(`${API}/api/generate`, { method: 'POST', body: JSON.stringify({ model: modele, keep_alive: 0 }) }).then((r) => r.text()).catch(() => {});
}

export async function reglagesDOllama() {
  const version = (await (await fetch(`${API}/api/version`)).json()).version;
  const tags = (await (await fetch(`${API}/api/tags`)).json()).models;
  const modeles = {};
  for (const f of FAMILLES) {
    const m = tags.find((t) => t.name === f);
    if (!m) throw new Error(`ollama n’a pas le modèle ${f}`);
    modeles[f] = m.digest;
  }
  return { ollama: version, modeles, options: OPTIONS, think: { 'qwen3:32b': false }, graine: 'empreinte(graine du monde, « relève », rang, essai) — src/monde/releves.js, graineDeLAppel', consigne: VERSION_DE_LA_CONSIGNE };
}

// --- le calcul ---------------------------------------------------------------------------------------------------
const lireLignes = (fichier) => (fs.existsSync(fichier) ? lireJsonl(fs.readFileSync(fichier, 'utf8')) : []);
function ecrireLignes(fichier, lignes) {
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  const tmp = `${fichier}.tmp`;
  fs.writeFileSync(tmp, lignes.map((l) => JSON.stringify(l)).join('\n') + '\n');
  fs.renameSync(tmp, fichier);
}

async function main() {
  const args = lireArgs(process.argv.slice(2));
  const ecrireJournal = (texte) => {
    const ligne = `${new Date().toISOString().slice(0, 19)}Z ${texte}`;
    console.log(ligne);
    if (args.journal) fs.appendFileSync(args.journal, ligne + '\n');
  };
  const source = fs.readFileSync(FICHIER_PARTITION, 'utf8');
  const fichierReglages = args.annee.replace(/\.jsonl$/, '.reglages.json');
  const reglages = await reglagesDOllama();
  if (fs.existsSync(fichierReglages)) {
    const figes = JSON.parse(fs.readFileSync(fichierReglages, 'utf8'));
    if (JSON.stringify(figes) !== JSON.stringify(reglages)) throw new Error(`les réglages ont changé depuis le début du calcul :\n${JSON.stringify(figes)}\n${JSON.stringify(reglages)}`);
  } else {
    fs.mkdirSync(path.dirname(fichierReglages), { recursive: true });
    fs.writeFileSync(fichierReglages, JSON.stringify(reglages, null, 1) + '\n');
  }
  let lignes = lireLignes(args.annee);
  let loi = lireReleves(source, lignes);
  let depart = 0;
  while (depart < loi.releves && loi.ecrite(depart)) depart++;
  ecrireJournal(`reprise au rang ${depart} (${lignes.length} réponses déjà écrites) ; jusqu’au rang ${args.jusqua - 1} · ollama ${reglages.ollama} · consigne v${VERSION_DE_LA_CONSIGNE}`);
  const moisJuges = new Set();
  for (let rang = depart; rang < args.jusqua; rang++) {
    const t0 = performance.now();
    const { nom, comptes, entendue } = entendre(loi, rang);
    const texte = consigne(entendue);
    const empreinte = empreinteDuTexte(texte);
    const deja = lignes.filter((l) => l.rang === rang);
    for (const l of deja) if (l.consigne !== empreinte || l.entendue !== entendue) throw new Error(`rang ${rang}, essai ${l.essai} : la consigne a changé depuis qu’il a été écrit`);
    const famille = familleDuRang(rang);
    const tEntendre = (performance.now() - t0) / 1000;
    let nee = deja.some((l) => l.verdict === 'née');
    for (let essai = deja.length; essai < ESSAIS && !nee; essai++) {
      const graine = graineDeLAppel(loi.graine, rang, essai);
      let rep = null;
      for (let panne = 0; !rep; panne++) {
        try {
          rep = await appeler(famille, texte, graine);
        } catch (err) {
          if (panne >= 4) throw new Error(`rang ${rang}, essai ${essai} : cinq erreurs de transport de suite — ${err.message}`);
          ecrireJournal(`  transport (${panne + 1}/5) : ${err.message} — la même graine sera rejouée`);
          await new Promise((r) => setTimeout(r, 10000));
        }
      }
      const n = normaliser(rep.contenu, rang);
      const verdict = n.ok ? 'née' : n.cause;
      lignes.push({ rang, essai, famille, graine, consigne: empreinte, entendue, texte: rep.contenu, verdict, secondes: +rep.secondes.toFixed(1), fin: rep.fin, jetons: rep.jetons });
      ecrireLignes(args.annee, lignes);
      nee = n.ok;
      const vu = rep.contenu.replace(/\s+/g, ' ').slice(0, 220);
      ecrireJournal(`  ${identifiant(rang)} essai ${essai} ${famille} ${rep.secondes.toFixed(1)} s → ${verdict}${n.ok ? ` · ${n.gestes.length} gestes, ${n.hauteurs.length} h., ${n.bits.toFixed(2)} bits, nom ${n.nom.join(' ')}` : ''} · « ${vu} »`);
    }
    await liberer(famille);
    loi = lireReleves(source, lignes);
    const e = loi.ecrite(rang);
    ecrireJournal(`${identifiant(rang)} ${new Date(instantDeLaReleve(rang)).toISOString().slice(0, 13)} ${placeDuRang(rang).padEnd(5)} ${famille.padEnd(21)} « ${nom} » entendue : ${comptes.size} gestes → ${e.nee ? `NÉE à l’essai ${e.retenu ? e.essais.indexOf(e.retenu) : '?'}` : 'MORT-NÉE'} · entendre ${tEntendre.toFixed(1)} s · total ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    if (args.seuils) {
      const s = seuils(loi);
      for (const m of s.mois) {
        const cle = `${m.place} ${m.mois}`;
        if (moisJuges.has(cle)) continue;
        moisJuges.add(cle);
        ecrireJournal(`SEUILS ${cle} : ${m.nees}/${m.releves} nées · médianes ${m.gestes} gestes, ${m.bits?.toFixed(2)} bits → ${m.tenu ? 'tenus' : 'NON TENUS'}`);
        if (!m.tenu) {
          ecrireJournal('ARRÊT : seuils non tenus — reprendre la consigne, pas le seuil');
          process.exit(2);
        }
      }
    }
  }
  const s = seuils(loi, { moisIncomplets: true });
  ecrireJournal(`FIN au rang ${args.jusqua - 1} · ${s.nees}/${s.releves} nées (${(100 * s.partDesNaissances).toFixed(1)} %) · ${s.mois.map((m) => `${m.place} ${m.mois} : ${m.gestes} g., ${m.bits?.toFixed(2)} b.${m.tenu ? '' : ' (sous le seuil)'}`).join(' · ')} → ${s.tenus ? 'SEUILS TENUS' : 'SEUILS NON TENUS'}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`${new Date().toISOString().slice(0, 19)}Z ERREUR ${err.stack ?? err}`);
    process.exit(1);
  });
}
