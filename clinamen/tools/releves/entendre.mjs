#!/usr/bin/env node
// Ce que la cadette entend d'une mourante : à la relève de rang « rang », la lignée qui meurt est celle du rang − 2,
// à la même place. Pendant ses douze dernières heures (720 pages, les vraies pages des relèves, compilées), on compte
// ses gestes — huit pas d'un quart de seconde par cellule, à l'instant écrit, comme les écoute la cadette — et la
// langue écrit ces comptes en forme de loi (src/monde/releves.js, ecrireLoiEntendue). Rien de rendu : les
// événements compilés.
//
//   node tools/releves/entendre.mjs <rang> [journal.jsonl]
//        imprime la loi entendue et la consigne de ce rang (journal : oeuvres/monde/releves/2027.jsonl)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compilerPage } from '../../src/monde/loi.js';
import {
  gestesDeLaPage, ecrireLoiEntendue, loiEntendueLisible, nomDeLaLignee, consigne, identifiant, instantDeLaReleve, placeDuRang,
  lireReleves, lireJsonl,
} from '../../src/monde/releves.js';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FICHIER_PARTITION = path.join(RACINE, 'oeuvres', 'monde', 'releves.clinamen');
export const FICHIER_ANNEE = path.join(RACINE, 'oeuvres', 'monde', 'releves', '2027.jsonl');

export function lireLoiDesReleves(fichier = FICHIER_ANNEE) {
  const lignes = fs.existsSync(fichier) ? lireJsonl(fs.readFileSync(fichier, 'utf8')) : [];
  return lireReleves(fs.readFileSync(FICHIER_PARTITION, 'utf8'), lignes);
}

// Rend { place, nom, comptes (Map geste → cellules), entendue (texte, ou null si rien n'a sonné) }.
export function entendre(loi, rang) {
  const place = placeDuRang(rang);
  const releve = Math.floor(instantDeLaReleve(rang) / (loi.dureeDePage * 1000));
  const comptes = new Map();
  let mourante = null;
  for (let page = releve - 720; page < releve; page++) {
    const { etat, compile } = compilerPage(loi, page);
    if (!compile.ok) throw new Error(`entendre ${rang} : la page ${page} ne compile pas : ${compile.erreurs.map((e) => e.message).join(' ; ')}`);
    mourante ??= etat.lignees.find((l) => l.place === place);
    for (const geste of gestesDeLaPage(compile, place)) comptes.set(geste, (comptes.get(geste) ?? 0) + 1);
  }
  // Le nom de la mourante : sa manière, si c'est une lignée du monde ; le nom que le modèle lui a donné, si elle est
  // écrite et que sa loi entendue se lit sous ce nom ; sinon l'identifiant de son rang.
  const ecrite = rang >= 2 ? loi.ecrite(rang - 2) : null;
  let nom = ecrite ? nomDeLaLignee(ecrite) ?? identifiant(rang - 2) : mourante.maniere;
  let entendue = comptes.size ? ecrireLoiEntendue(nom, comptes) : null;
  if (entendue && !loiEntendueLisible(entendue, nom)) {
    nom = identifiant(rang - 2);
    entendue = ecrireLoiEntendue(nom, comptes);
    if (!loiEntendueLisible(entendue, nom)) throw new Error(`entendre ${rang} : la loi entendue ne se lit pas`);
  }
  return { place, nom, comptes, entendue };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rang = Number(process.argv[2]);
  if (!Number.isInteger(rang) || rang < 0) {
    console.error('Usage : node tools/releves/entendre.mjs <rang> [journal.jsonl]');
    process.exit(1);
  }
  const loi = lireLoiDesReleves(process.argv[3] ? path.resolve(process.argv[3]) : FICHIER_ANNEE);
  const e = entendre(loi, rang);
  console.log(`rang ${rang} (${new Date(instantDeLaReleve(rang)).toISOString().slice(0, 13)} h, ${e.place}) — la mourante : « ${e.nom} », ${[...e.comptes.values()].reduce((s, c) => s + c, 0)} cellules entendues, ${e.comptes.size} gestes`);
  console.log(consigne(e.entendue));
}
