#!/usr/bin/env node
// Vérifier l'année figée, sans rappeler aucun modèle :
//   — chaque réponse : sa famille (le planning), sa graine, son verdict (la normalisation publiée, refaite) ;
//   — chaque consigne : la loi entendue recalculée depuis la lignée de rang − 2 (les 720 vraies pages), et son empreinte ;
//   — les seuils fixés avant le calcul, le bilan par famille, le test de permutation et la phrase que la pièce dit.
//
//   node tools/releves/verifier.mjs [--annee oeuvres/monde/releves/2027.jsonl] [--consignes 730]
//        (--consignes N : ne recalcule que les N premières consignes — une seconde par relève)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normaliser, consigne, empreinteDuTexte, familleDuRang, graineDeLAppel, seuils, bilan, identifiant, NOMS_DES_FAMILLES, RELEVES,
} from '../../src/monde/releves.js';
import { entendre, lireLoiDesReleves, FICHIER_ANNEE } from './entendre.mjs';

export function verifier(loi, lignes, { consignes = RELEVES, journal = () => {} } = {}) {
  const fautes = [];
  for (const l of lignes) {
    if (l.famille !== familleDuRang(l.rang)) fautes.push(`${identifiant(l.rang)} essai ${l.essai} : famille ${l.famille}, le planning dit ${familleDuRang(l.rang)}`);
    if (l.graine !== graineDeLAppel(loi.graine, l.rang, l.essai)) fautes.push(`${identifiant(l.rang)} essai ${l.essai} : graine`);
    const n = normaliser(l.texte, l.rang);
    if ((n.ok ? 'née' : n.cause) !== l.verdict) fautes.push(`${identifiant(l.rang)} essai ${l.essai} : verdict figé « ${l.verdict} », refait « ${n.ok ? 'née' : n.cause} »`);
  }
  const n = Math.min(consignes, loi.releves);
  for (let r = 0; r < n; r++) {
    const { entendue } = entendre(loi, r);
    const empreinte = empreinteDuTexte(consigne(entendue));
    for (const l of lignes.filter((x) => x.rang === r)) {
      if (l.entendue !== entendue) fautes.push(`${identifiant(r)} essai ${l.essai} : loi entendue changée`);
      if (l.consigne !== empreinte) fautes.push(`${identifiant(r)} essai ${l.essai} : empreinte de la consigne changée`);
    }
    if (r % 50 === 49) journal(`  consignes : ${r + 1}/${n}`);
  }
  return { fautes, consignes: n };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  let fichier = FICHIER_ANNEE;
  let consignes = RELEVES;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--annee') fichier = path.resolve(argv[++i]);
    else if (argv[i] === '--consignes') consignes = Number(argv[++i]);
  }
  const loi = lireLoiDesReleves(fichier);
  const lignes = fs.readFileSync(fichier, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const t0 = performance.now();
  const { fautes, consignes: faites } = verifier(loi, lignes, { consignes, journal: console.log });
  const s = seuils(loi, { moisIncomplets: true });
  const b = bilan(loi);
  console.log(`${lignes.length} réponses, ${loi.releves} relèves écrites ; ${faites} consignes recalculées (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  console.log(`naissances : ${s.nees}/${s.releves} (${(100 * s.partDesNaissances).toFixed(1)} %, seuil > 85 %)`);
  for (const m of s.mois) console.log(`  ${m.place.padEnd(5)} mois ${String(m.mois).padStart(2)} : ${m.nees}/${m.releves} nées · médianes ${m.gestes} gestes, ${m.bits?.toFixed(2)} bits${m.tenu ? '' : '  ← sous le seuil'}`);
  for (const [f, c] of Object.entries(b.familles)) console.log(`  ${NOMS_DES_FAMILLES[f].padEnd(8)} ${c.nees}/${c.releves} nées, ${c.essais} essais · médianes ${c.gestes} gestes, ${c.bits?.toFixed(2)} bits · héritage moyen ${c.heritage === null ? '—' : (100 * c.heritage).toFixed(0) + ' %'} (${c.heritages})`);
  if (b.permutation) console.log(`permutation : statistique ${b.permutation.observee.toFixed(4)}, p = ${b.permutation.p.toFixed(4)} (${b.permutation.points} naissances, ${b.permutation.n} permutations)`);
  console.log(`la pièce dit : « ${b.phrase} »`);
  console.log(s.tenus ? 'SEUILS TENUS' : 'SEUILS NON TENUS');
  if (fautes.length) {
    console.log(`${fautes.length} FAUTE(S) :\n${fautes.join('\n')}`);
    process.exit(1);
  }
  console.log('aucune faute');
}
