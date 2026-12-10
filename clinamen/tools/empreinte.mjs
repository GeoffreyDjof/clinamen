#!/usr/bin/env node
// Empreinte de ce qu'une partition donne à entendre : la durée et la liste des événements compilés, rien d'autre
// (ni journaux, ni statistiques). Deux compilations qui ont la même empreinte jouent le même son.
//
// Usage : node tools/empreinte.mjs [partition.clinamen …]   (sans argument : les Livres de oeuvres/livres/)
//         bun tools/empreinte.mjs …                           (une partition en langue 2 donne la même empreinte)
// En module : empreinteDuSon(compilation) → 16 chiffres hexadécimaux.
//
// tests/invariants.test.mjs fige l'empreinte de chaque Livre : la changer est un acte volontaire — réécouter le Livre,
// vérifier ses portes, puis recopier ici la ligne que cet outil imprime.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';

// Clés rangées, fonctions écartées, nombres non finis écrits en toutes lettres : la même valeur a toujours le même texte.
function stable(v) {
  if (v === null || typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? String(v) : v;
  if (Array.isArray(v)) return v.map(stable);
  const o = {};
  for (const k of Object.keys(v).sort()) if (typeof v[k] !== 'function') o[k] = stable(v[k]);
  return o;
}

export function empreinteDuSon(compilation) {
  const texte = JSON.stringify(stable({ duree: compilation.duree, evenements: compilation.evenements }));
  return createHash('sha256').update(texte).digest('hex').slice(0, 16);
}

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DOSSIER_LIVRES = path.join(RACINE, 'oeuvres', 'livres');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fichiers = process.argv.length > 2
    ? process.argv.slice(2)
    : fs.readdirSync(DOSSIER_LIVRES).filter((f) => f.endsWith('.clinamen')).sort().map((f) => path.join(DOSSIER_LIVRES, f));
  for (const f of fichiers) {
    const c = compiler(fs.readFileSync(f, 'utf8'));
    // Une partition refusée ne joue rien : elle n'a pas d'empreinte à recopier.
    if (!c.ok) {
      console.error(`${f} : partition refusée, pas d'empreinte\n${c.erreurs.map((e) => `  ${e.message}`).join('\n')}`);
      process.exitCode = 1;
      continue;
    }
    console.log(`  '${path.basename(f, '.clinamen')}': '${empreinteDuSon(c)}', // ${c.evenements.length} événements`);
  }
}
