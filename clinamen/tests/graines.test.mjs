// tools/graines.mjs compte ce qu'il dit : la graine publiée d'un Livre passe le critère de sa forme, une graine
// voisine est refusée avec sa raison, et le texte du Livre n'est changé que par sa graine.
// (Le Livre V, dont chaque graine fait apprendre deux réseaux, est éprouvé dans tests/manifeste-doc.test.mjs.)

import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { LIVRES, lireLivre, graineEcrite, eprouver, compter } from '../tools/graines.mjs';

test('graines : quatre Livres ont un critère, dit en une phrase, et une plage qui contient la graine publiée', () => {
  assert.deepEqual(Object.keys(LIVRES), ['2', '3', '5', '6']);
  for (const [rang, livre] of Object.entries(LIVRES)) {
    const publiee = graineEcrite(lireLivre(rang));
    assert.ok(livre.critere.length > 60 && /[.)]$/.test(livre.critere), `Livre ${rang} : critère`);
    assert.ok(livre.plage[0] <= publiee && publiee <= livre.plage[1], `Livre ${rang} : la graine ${publiee} est hors de la plage ${livre.plage.join('–')}`);
  }
  assert.throws(() => lireLivre(1), /pas de critère/);
  assert.throws(() => lireLivre(4), /pas de critère/);
});

test('graines : aux graines publiées, la forme des Livres II, III et VI tombe', () => {
  for (const rang of [2, 3, 6]) {
    const forme = eprouver(rang);
    assert.deepEqual(forme, { ok: true, raisons: [] }, `Livre ${rang} : ${forme.raisons.join(' ; ')}`);
  }
});

test('graines : une graine refusée dit pourquoi, et le compte ne retient que celles qui passent', () => {
  // Livre II, graine 2 : les mondes se séparent avant « L'écart »
  assert.deepEqual(eprouver(2, 2).raisons, ['les mondes se séparent à 73 s, hors de 88–99 s']);
  // Livre III, graine 1 : la chaîne des rappels est rompue
  assert.ok(eprouver(3, 1).raisons.includes('un rappel ne retrouve pas d’abord la dernière capture'));
  // Livre VI : vingt et une graines autour de la publiée
  const vus = [];
  const { essayees, retenues, publiee } = compter(6, 700, 720, (g, forme) => vus.push([g, forme.ok]));
  assert.equal(essayees, 21);
  assert.equal(publiee, 713);
  assert.deepEqual(retenues, [713]);
  assert.deepEqual(vus.filter(([, ok]) => ok).map(([g]) => g), retenues);
  // Chaque refus du critère a sa graine : séparés dans « L'écart » mais sur le même mot ; figé trop tôt ; figé sur
  // une autre note ; appauvri trop vite
  assert.deepEqual(eprouver(2, 1).raisons, ['les deux mondes chantent le même mot']);
  assert.deepEqual(eprouver(6, 17).raisons, ['il ne reste qu’un possible à la génération 18, hors de 24–36']);
  assert.deepEqual(eprouver(6, 153).raisons, ['le possible qui reste est « sol4 »']);
  // Le critère nomme ses octaves : un si3, qui est dans la loi, est refusé comme le sol
  assert.deepEqual(eprouver(6, 154).raisons, ['le possible qui reste est « si3 »']);
  assert.ok(LIVRES[6].critere.includes('ce possible est mi4, si4, mi5 ou l’accord mi3 sol3 si3'));
  assert.deepEqual(eprouver(6, 22).raisons, ['la loi s’appauvrit trop vite (moins de 2,2 bits à la sixième génération, ou de 1,2 à la douzième)']);
});

test('graines : seule la graine change dans le texte compilé — et la sonde du Livre VI lit la lignée que le Livre joue', () => {
  for (const rang of [2, 3, 5]) {
    const source = lireLivre(rang);
    const autre = LIVRES[rang].partition(source, 12345).split('\n');
    const differentes = source.split('\n').filter((ligne, i) => ligne !== autre[i]);
    assert.deepEqual(differentes, [`graine ${graineEcrite(source)}`], `Livre ${rang}`);
  }
  // Livre VI : la loi « ciel » et l'échantillon de la sonde sont ceux du Livre
  const source = lireLivre(6);
  const sonde = LIVRES[6].partition(source, 713);
  const loi = source.split('\n').find((ligne) => ligne.startsWith('possibles ciel ='));
  assert.ok(loi && sonde.includes(`\n${loi}\n`));
  assert.ok(sonde.includes(' échantillon 14\n') && [...source.matchAll(/échantillon (\d+)/g)].every((m) => m[1] === '14'));
  // À chaque génération que le Livre joue, la loi usée est celle que la sonde donne à ce rang : mêmes possibles
  // encore vivants, mêmes poids une fois la température du Livre ramenée à 1 (p devient p^T, renormalisé)
  const memeLignee = (graine) => {
    const livre = compiler(source.replace(/^graine \d+$/m, `graine ${graine}`));
    const sondee = compiler(LIVRES[6].partition(source, graine));
    const loiDeLaSonde = new Map(sondee.evenements.filter((e) => e.tirage).map((e) => [sondee.tirages.find((t) => t.t === e.t).generation, e.tirage.loi]));
    const generations = new Set();
    for (const e of livre.evenements.filter((x) => x.tirage)) {
      const journal = livre.tirages.find((t) => t.ligne === e.ligne && t.t === (e.tNominal ?? e.t));
      const reference = loiDeLaSonde.get(journal?.generation);
      if (!reference) continue;
      generations.add(journal.generation);
      const poids = e.tirage.loi.map((p) => p ** journal.temperature);
      const somme = poids.reduce((a, b) => a + b, 0);
      reference.forEach((p, i) => {
        assert.equal(e.tirage.loi[i] > 0, p > 0, `graine ${graine}, génération ${journal.generation} : possible ${i}`);
        assert.ok(Math.abs(poids[i] / somme - p) < 1e-9, `graine ${graine}, génération ${journal.generation} : poids du possible ${i}`);
      });
    }
    return { generations: generations.size, fixationDuLivre: livre.tirages.find((t) => t.entropie === 0)?.generation, fixationDeLaSonde: sondee.tirages.findIndex((t) => t.entropie === 0) };
  };
  assert.deepEqual(memeLignee(713), { generations: 30, fixationDuLivre: 28, fixationDeLaSonde: 28 });
  for (const graine of [1, 3]) {
    const { generations, fixationDuLivre, fixationDeLaSonde } = memeLignee(graine);
    assert.ok(generations >= 20);
    if (fixationDeLaSonde >= 0 && fixationDeLaSonde <= 28) assert.equal(fixationDuLivre, fixationDeLaSonde);
  }
});
