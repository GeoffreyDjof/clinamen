// Les relèves : la vraie année. Aucun modèle n'est rappelé : tout se recalcule depuis le journal. Chaque test
// affirme d'abord que l'année est entière — un journal vide ou coupé ne passe pas.
//
// L'année ne se fige qu'après relecture (chaque relève relue dans l'écrit, dans la voix seule de la mourante et dans
// le mélange). Jusque-là, le journal calculé attend dans oeuvres/monde/releves/a-relire/, que la construction ne
// lit pas : les tests 1 à 4 l'éprouvent là, et le test 7 vérifie que rien n'en est passé dans la page. Figée, l'année
// est oeuvres/monde/releves/2027.jsonl : les mêmes tests l'éprouvent, et le test 7 recalcule ce que la page en dit.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compilerPage } from '../src/monde/loi.js';
import { PLACES } from '../src/monde/horloge.js';
import {
  lireReleves, lireJsonl, normaliser, consigne, empreinteDuTexte, instantDeLaReleve, familleDuRang, graineDeLAppel,
  RELEVES, ESSAIS, ORGANE,
} from '../src/monde/releves.js';
import { entendre } from '../tools/releves/entendre.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(RACINE, 'oeuvres', 'monde', 'releves.clinamen'), 'utf8');
const FIGEE = path.join(RACINE, 'oeuvres', 'monde', 'releves', '2027.jsonl');
const A_RELIRE = path.join(RACINE, 'oeuvres', 'monde', 'releves', 'a-relire', '2027.jsonl');
const ANNEE_FIGEE = fs.existsSync(FIGEE);
const FICHIER = ANNEE_FIGEE ? FIGEE : A_RELIRE;
const LIGNES = fs.existsSync(FICHIER) ? lireJsonl(fs.readFileSync(FICHIER, 'utf8')) : [];
const LOI = lireReleves(SOURCE, LIGNES);
const pageDe = (ms) => Math.floor(ms / 60000);

function exigerLAnnee() {
  assert.equal(LOI.releves, RELEVES, `l’année figée a ${LOI.releves} relèves sur ${RELEVES}`);
  for (let r = 0; r < RELEVES; r++) assert.ok(LOI.ecrite(r), `la relève ${r} n’est pas close`);
}

test('le journal : une ligne par réponse, à la famille du planning, à sa graine ; trois essais au plus ; rien après une naissance', () => {
  exigerLAnnee();
  for (let r = 0; r < RELEVES; r++) {
    const e = LOI.ecrite(r);
    assert.equal(e.famille, familleDuRang(r));
    assert.ok(e.essais.length >= 1 && e.essais.length <= ESSAIS);
    e.essais.forEach((x, i) => {
      assert.equal(x.essai, i);
      if (i < e.essais.length - 1) assert.equal(x.ok, false, `rang ${r} : un essai après une naissance`);
    });
  }
  for (const l of LIGNES) assert.equal(l.graine, graineDeLAppel(6018, l.rang, l.essai));
});

test('2. mot pour mot : sur toute l’année, la normalisation publiée redonne le verdict figé et la loi que la page compile', () => {
  exigerLAnnee();
  for (const l of LIGNES) {
    const n = normaliser(l.texte, l.rang);
    assert.equal(n.ok ? 'née' : n.cause, l.verdict, `rang ${l.rang}, essai ${l.essai}`);
  }
  for (let r = 0; r < RELEVES; r += 1) {
    const e = LOI.ecrite(r);
    if (!e.nee) continue;
    const { etat } = compilerPage(LOI, pageDe(instantDeLaReleve(r)) + 1);
    const lignes = etat.texte.split('\n');
    for (const l of e.retenu.bloc) assert.ok(lignes.includes(l), `rang ${r} : « ${l} »`);
  }
});

test('3. la consigne recalculée depuis la lignée de rang − 2 a l’empreinte figée (les 24 premiers rangs ; les 730 : tools/releves/verifier.mjs)', () => {
  exigerLAnnee();
  for (let r = 0; r < 24; r++) {
    const { entendue } = entendre(LOI, r);
    const texte = consigne(entendue);
    for (const x of LOI.ecrite(r).essais) {
      const l = LIGNES.find((y) => y.rang === r && y.essai === x.essai);
      assert.equal(l.entendue, entendue, `rang ${r} : la loi entendue a changé`);
      assert.equal(l.consigne, empreinteDuTexte(texte), `rang ${r} : la consigne a changé`);
    }
  }
});

test('4. les 730 veilles, relèves et pages suivantes compilent sans avertissement ; rien ne commence après 60 s ; tout geste tient dans la fenêtre de la cadette', () => {
  exigerLAnnee();
  for (let r = 0; r < RELEVES; r++) {
    const releve = pageDe(instantDeLaReleve(r));
    for (const page of [releve - 1, releve, releve + 1]) {
      const { etat, compile } = compilerPage(LOI, page);
      assert.ok(compile.ok, `page ${page} : ${compile.erreurs.map((e) => e.message).join(' ; ')}`);
      assert.equal(compile.avertissements.length, 0, `page ${page} : ${compile.avertissements.map((e) => e.message).join(' ; ')}`);
      for (const e of compile.evenements) assert.ok(e.ecart?.collision || (e.tNominal ?? e.t) < 60, `page ${page} : un événement à ${e.t} s`);
      for (const l of etat.lignees.filter((x) => x.ecrite?.nee)) {
        const decalage = PLACES.indexOf(l.place) * 2;
        for (const e of compile.evenements.filter((x) => x.organe === ORGANE[l.place] && x.tirage && x.notes?.length)) {
          const t = (e.tNominal ?? e.t) - decalage;
          assert.ok(t - 6 * Math.floor(t / 6) < 2 - 1e-9, `page ${page} : un geste de ${l.ecrite.id} sort de la fenêtre de la cadette (${t} s)`);
        }
      }
    }
  }
});

test('7. avant relecture, rien de l’année n’est dans la page ; figée, chaque nombre que la pièce écrit est recalculé : le bilan, le registre, la phrase', async () => {
  exigerLAnnee();
  const { RELEVES: GENERE } = await import('../src/generated/releves.js');
  if (!ANNEE_FIGEE) {
    assert.deepEqual(GENERE.lignes, [], 'une année non relue est passée dans la page : reconstruire (npm run build)');
    assert.equal(GENERE.reglages, null);
    assert.equal(GENERE.bilan.total.releves, 0);
    return;
  }
  const { bilan, FAMILLES, PHRASES, SEUIL_DE_PERMUTATION } = await import('../src/monde/releves.js');
  const { teteDuRegistre } = await import('../src/ecran/registre.js');
  // Le bilan de la construction est celui du journal, et la page lit bien le journal figé.
  assert.deepEqual(GENERE.bilan, JSON.parse(JSON.stringify(bilan(LOI))), 'reconstruire : npm run build');
  assert.equal(GENERE.lignes.length, LIGNES.length);
  // Recompte direct, sans la normalisation : les verdicts figés.
  const nees = new Set(LIGNES.filter((l) => l.verdict === 'née').map((l) => l.rang));
  assert.equal(GENERE.bilan.total.nees, nees.size);
  assert.equal(GENERE.bilan.total.mortNees, RELEVES - nees.size);
  for (const f of FAMILLES) {
    const siennes = LIGNES.filter((l) => l.famille === f);
    assert.equal(GENERE.bilan.familles[f].essais, siennes.length);
    assert.equal(GENERE.bilan.familles[f].nees, siennes.filter((l) => l.verdict === 'née').length);
    assert.equal(GENERE.bilan.familles[f].releves, new Set(siennes.map((l) => l.rang)).size);
  }
  // La phrase suit le test de permutation, au seuil fixé avant le calcul.
  assert.equal(GENERE.bilan.phrase, GENERE.bilan.permutation.p < SEUIL_DE_PERMUTATION ? PHRASES.separees : PHRASES.confondues);
  // Le registre écrit ces nombres-là, et la phrase.
  const tete = teteDuRegistre(GENERE.bilan, GENERE.reglages, RELEVES).map((x) => x.texte).join('\n');
  assert.ok(tete.includes(`${nees.size} nées sur ${RELEVES} relèves écrites, ${RELEVES - nees.size} mort-nées.`));
  assert.ok(tete.includes(`« ${GENERE.bilan.phrase} »`));
  assert.ok(tete.includes(`p = ${GENERE.bilan.permutation.p.toFixed(4).replace('.', ',')}`));
});
