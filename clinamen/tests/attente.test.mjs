// « Ce qu'un réseau attend » (oeuvres/hors-livres) : la partition est le dialogue figé d'un réseau de neurones et du
// dé de Clinamen. Le réseau n'est plus là ; ces tests tiennent ce que la partition en garde.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { creerModele } from '../src/langue/surprise.js';
import { assembler, attente, ecrireLoi, enveloppe, instant, MARQUE } from '../tools/attente/dialogue.mjs';
import { analyser, rapporter } from '../tools/attente/prothese.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(RACINE, 'oeuvres', 'hors-livres', '1-ce-qu-un-reseau-attend.clinamen'), 'utf8');
const JOURNAL = JSON.parse(fs.readFileSync(path.join(RACINE, 'tools', 'attente', 'dialogue.json'), 'utf8'));
const PLAN = JSON.parse(fs.readFileSync(path.join(RACINE, 'tools', 'attente', 'plan.json'), 'utf8'));
const GABARIT = fs.readFileSync(path.join(RACINE, 'tools', 'attente', 'gabarit.clinamen'), 'utf8');
const C = compiler(SOURCE);

test('Ce qu’un réseau attend : langue 2, tempérament 53, de 3 à 4 minutes, compile sans erreur ni avertissement', () => {
  assert.equal(C.ok, true, JSON.stringify(C.erreurs));
  assert.deepEqual(C.avertissements, []);
  assert.equal(C.meta.langue, 2);
  assert.equal(C.meta.temperament.n, 53);
  assert.equal(C.meta.auteur, 'Fable');
  assert.ok(C.duree >= 180 && C.duree <= 240, `${C.duree} s`);
  assert.ok(C.evenements.every((e) => e.t >= 0 && e.t <= C.duree), 'un événement sonne hors de la durée');
  assert.equal(new Set(C.evenements.map((e) => e.id)).size, C.evenements.length, 'identifiants en double');
});

test('Ce qu’un réseau attend : compilée seule, la partition redonne les tirages du dialogue, pas pour pas', () => {
  assert.equal(C.meta.graine, JOURNAL.graine);
  assert.equal(JOURNAL.parties.length, 2);
  for (const partie of JOURNAL.parties) {
    const tirages = C.tirages.filter((x) => partie.pas.some((p) => p.nom === x.nom));
    assert.equal(tirages.length, partie.pas.length, partie.nom);
    for (const [k, p] of partie.pas.entries()) {
      const x = tirages.find((y) => y.nom === p.nom);
      assert.equal(x.valeur, `${p.tire}°`, `${p.nom} : le dialogue a tiré ${p.tire}°`);
      assert.ok(Math.abs(x.t - p.t) < 1e-9, `${p.nom} : instant`);
      assert.equal(x.temperature, 1, `${p.nom} : la loi est tirée telle que le réseau l’a donnée`);
      assert.equal(x.entropie, p.entropieEcrite, `${p.nom} : entropie de la loi écrite`);
      if (k > 0) assert.ok(p.t > partie.pas[k - 1].t, `${p.nom} : ordre`);
    }
  }
});

test('Ce qu’un réseau attend : les deux parties partent du même départ, et chaque note vient après l’attente que dit sa loi', () => {
  // Le départ est joué avant chaque partie, tel que le réseau l'a entendu.
  const cordes = C.evenements.filter((e) => e.organe === 'corde');
  const avant = (t) => cordes.filter((e) => e.t < t && e.t > t - 10).map((e) => e.notes[0].degre);
  for (const partie of JOURNAL.parties) {
    assert.deepEqual(avant(partie.pas[0].t), JOURNAL.depart, `${partie.nom} : le départ joué juste avant le premier tirage`);
    // Avant chaque note, le réseau attend un instant par possible : base + parPossible × 2^H, H l'entropie de sa loi.
    let avantNote = PLAN.parties.find((p) => p.nom === partie.nom).debut;
    for (const p of partie.pas) {
      const attendu = attente(JOURNAL.rythme, p.entropieEcrite);
      assert.ok(Math.abs(p.t - avantNote - attendu) < 0.0051, `${p.nom} : ${(p.t - avantNote).toFixed(3)} s d’attente au lieu de ${attendu}`);
      avantNote = p.t;
    }
  }
});

test('Ce qu’un réseau attend : la partition est le gabarit, et chaque bloc écrit par l’outil y est à sa place', () => {
  // On retire de la partition tout ce que l'outil a écrit sous chaque marque : il reste le gabarit, à la graine près.
  const lignes = SOURCE.split('\n');
  const reste = [];
  let dansBloc = false;
  for (const ligne of lignes) {
    if (MARQUE.test(ligne)) { reste.push(ligne); dansBloc = true; continue; }
    if (dansBloc && (ligne.startsWith('possibles ') || /^à \d+:\d\d\.\d\d /u.test(ligne) || ligne.startsWith('# ') && ligne.includes('tools/attente/dialogue.mjs'))) continue;
    dansBloc = false;
    reste.push(ligne);
  }
  assert.equal(reste.join('\n').replace(/^graine \d+$/mu, 'graine N'), GABARIT.replace(/^graine \d+$/mu, 'graine N'));
  assert.deepEqual(JOURNAL.parties.map((p) => p.nom), PLAN.parties.map((p) => p.nom));
});

test('Ce qu’un réseau attend : écrire une loi garde l’ordre des attentes et dit la masse écartée', () => {
  const loi = [0.5, 0.00002, 0.3, 0.19998];
  const e = ecrireLoi(loi);
  assert.equal(e.texte, '0° ×5000 | 2° ×3000 | 3° ×2000');
  assert.ok(Math.abs(e.ecartee - 0.00002) < 1e-12);
  assert.equal(instant(65.3), '1:05.30');
  assert.equal(instant(0.004), '0:00.00');
  assert.equal(enveloppe([[0, 0.2], [0.5, 0.6], [1, 0.2]], 0.25), 0.4);
  assert.equal(attente({ base: 0.12, parPossible: 0.022 }, 0), 0.14);
  assert.equal(attente({ base: 0.12, parPossible: 0.022 }, 5), 0.82);
  assert.equal(assembler('a\n#= attente x\nb', { x: ['c'] }), 'a\n#= attente x\nc\nb');
  for (const partie of JOURNAL.parties) assert.ok(partie.pas.every((p) => p.ecartee < 0.003), `${partie.nom} : masse écartée`);
});

// La prothèse sur un son muet : le son n'y relit rien, et ce qui ne vient que du journal s'y lit seul.
const MUET = { sampleRate: 8000, mono: new Float64Array(Math.ceil(C.duree * 8000)) };
let protheseMuette = null;
const prothese = () => (protheseMuette ??= analyser({ source: SOURCE, son: MUET, plan: PLAN }));

test('Ce qu’un réseau attend, prothèse : l’auditeur de hauteurs du journal a l’historique de celui du son — neuf à chaque partie, il n’entend que ses tirages', () => {
  const { parties } = prothese();
  assert.deepEqual(parties.map((x) => x.son.muets), parties.map((x) => x.tirages), 'un son muet ne relit rien');
  for (const [k, partie] of JOURNAL.parties.entries()) {
    const auditeur = creerModele({ alphabet: JOURNAL.p });
    const bits = partie.pas.map((p) => {
      const s = auditeur.surprise(p.tire);
      auditeur.observer(p.tire);
      return s;
    });
    assert.equal(parties[k].journal.surpriseAuditeur, bits.reduce((a, b) => a + b, 0) / bits.length, partie.nom);
  }
});

test('Ce qu’un réseau attend, prothèse : des « possibles » indentés, à tabulations, en fins de ligne Windows se lisent comme le parseur les lit', () => {
  const retouchee = SOURCE.replace(/^possibles /gmu, ' \tpossibles\t').replace(/\n/gu, '\r\n');
  const { parties } = analyser({ source: retouchee, son: MUET, plan: PLAN });
  // Sur un son muet, le compte des tirages qui murmurent ne dépend que de la lecture des possibles.
  assert.ok(prothese().parties.every((x) => x.son.halos > 0));
  assert.deepEqual(parties.map((x) => x.son.halos), prothese().parties.map((x) => x.son.halos));
});

test('Ce qu’un réseau attend, prothèse : une différence que le son ne donne pas est « non mesurable », non « SENS CONTRAIRE »', () => {
  const verdicts = (resultat) => rapporter(resultat).filter((l) => /\| (même sens|SENS CONTRAIRE|non mesurable) \|$/u.test(l)).map((l) => l.split('|').at(-2).trim());
  // Un son muet ne donne aucune des quatre différences.
  assert.deepEqual(verdicts(prothese()), Array(4).fill('non mesurable'));
  // Dans l'ordre : même sens, sens contraire, puis une partie que le son ne mesure pas, de chaque côté.
  const partie = (nom, journal, son) => ({
    nom,
    journal: { entropie: journal, hauteursTirees: journal, surpriseReseau: journal, surpriseAuditeur: journal },
    son: { entropieDuPas: son[0], hauteurs: son[1], surpriseReseau: son[2], surpriseAuditeur: son[3] },
  });
  const parties = [partie('a', 1, [1, 1, 1, NaN]), partie('b', 2, [2, 0, NaN, 2])];
  assert.deepEqual(verdicts({ parties }), ['même sens', 'SENS CONTRAIRE', 'non mesurable', 'non mesurable']);
});
