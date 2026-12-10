import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compiler } from '../src/langue/compile.js';
import { boltzmann } from '../src/langue/exact.js';
import { appliquerNoyau } from '../src/langue/noyau.js';

const v2 = (source) => compiler('langue 2\n' + source);
const LOI = 'possibles éveil = ré5 ×5 | fa5 ×3 | la5 | _';

function frequences(temperature, graines = 40) {
  const comptes = { 'ré5': 0, fa5: 0, la5: 0, _: 0 };
  let total = 0;
  for (let g = 1; g <= graines; g++) {
    const c = v2(`graine ${g * 7919}\nclinamen 0\n${LOI}\nà 0s verre tire éveil toutes 0.1s répète 256 température ${temperature}`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    for (const t of c.tirages) {
      comptes[t.valeur]++;
      total++;
    }
  }
  return { comptes, total };
}

test('tire : les fréquences observées suivent la loi de Boltzmann à chaque température', () => {
  for (const T of [0.5, 1, 2]) {
    const { comptes, total } = frequences(T);
    const attendu = boltzmann([5, 3, 1, 1], T);
    ['ré5', 'fa5', 'la5', '_'].forEach((nom, i) => {
      const f = comptes[nom] / total;
      const sigma = Math.sqrt((attendu[i] * (1 - attendu[i])) / total);
      assert.ok(Math.abs(f - attendu[i]) < 4 * sigma, `T=${T} ${nom} : ${f.toFixed(4)} contre ${attendu[i].toFixed(4)} (±${(4 * sigma).toFixed(4)})`);
    });
  }
});

test('tire : à température nulle le destin — toujours le possible le plus lourd, entropie nulle', () => {
  const { comptes, total } = frequences(0, 4);
  assert.equal(comptes['ré5'], total);
  const c = v2(`clinamen 0\n${LOI}\nà 0s verre tire éveil toutes 0.5s répète 8`);
  assert.ok(c.tirages.every((t) => t.temperature === 0 && t.entropie === 0 && t.valeur === 'ré5'));
  assert.equal(c.stats.entropieTiree, 0);
});

test('tire : sans « température », T = clinamen(t) / étalon (0,15 par défaut) et suit la courbe de clinamen', () => {
  const c = v2(`clinamen 0.15\n${LOI}\nde 0s à 10s clinamen 0.15→0.6\nà 0s verre tire éveil toutes 1s répète 11 dévie 0`);
  assert.ok(Math.abs(c.tirages[0].temperature - 1) < 1e-12);
  assert.ok(Math.abs(c.tirages[10].temperature - 4) < 1e-9);
  assert.ok(c.tirages[10].entropie > c.tirages[0].entropie);
  const d = v2(`clinamen 0.3\nétalon 0.3\n${LOI}\nà 0s verre tire éveil`);
  assert.ok(Math.abs(d.tirages[0].temperature - 1) < 1e-12);
  assert.ok(Math.abs(d.tirages[0].entropie - 1.6855) < 0.001);
});

test('tire : le silence est un possible comme un autre — il se tire et ne sonne pas', () => {
  const c = v2(`graine 3\nclinamen 0\n${LOI}\nà 0s verre tire éveil toutes 0.25s répète 64 température 1`);
  const silences = c.tirages.filter((t) => t.valeur === '_').length;
  assert.ok(silences > 0);
  assert.equal(c.evenements.length, 64 - silences);
  assert.ok(c.evenements.every((e) => e.tirage.nom === 'éveil' && e.notes.length === 1));
});

test('tire : un accord est un seul possible', () => {
  const c = v2(`clinamen 0\npossibles couleur = ré4 fa4 la4 ×2 | mi4 sol4 si4\nà 0s orgue tire couleur température 0`);
  assert.deepEqual(c.evenements[0].notes.map((n) => n.nom), ['ré4', 'fa4', 'la4']);
});

test('noyau : la queue de la distribution est écartée, le reste renormalisé', () => {
  let rares = 0;
  for (let g = 1; g <= 20; g++) {
    const c = v2(`graine ${g}\nclinamen 0\n${LOI}\nà 0s verre tire éveil toutes 0.1s répète 100 température 1 noyau 0.8`);
    rares += c.tirages.filter((t) => t.valeur === 'la5' || t.valeur === '_').length;
    assert.ok(c.evenements.every((e) => Math.abs(e.tirage.loi[0] - 0.625) < 1e-12 && e.tirage.loi[2] === 0));
  }
  assert.equal(rares, 0);
});

test('halo : les possibles non tirés murmurent à proportion de la racine de leur probabilité', () => {
  const c = v2(`graine 11\nclinamen 0\n${LOI}\nà 0s cloche tire éveil température 1 halo 0.5 force 0.8`);
  const tire = c.evenements.find((e) => e.tirage);
  const fantomes = c.evenements.filter((e) => e.halo);
  assert.ok(tire && fantomes.length >= 1 && fantomes.length <= 2);
  for (const f of fantomes) {
    assert.ok(Math.abs(f.params.force - 0.8 * 0.5 * Math.sqrt(f.halo.probabilite)) < 1e-12);
    assert.notEqual(f.notes[0].nom, tire.notes[0].nom);
    assert.equal(f.ecart.devie, false);
  }
  assert.equal(new Set(c.evenements.map((e) => e.id)).size, c.evenements.length);
});

test('identité : commentaires, lignes vides et autres voix ne changent aucun tirage', () => {
  const corps = `graine 99\nclinamen 0.3\n${LOI}\nà 2s verre tire éveil toutes 0.5s répète 24`;
  const a = v2(corps);
  const b = v2(corps.replace('à 2s', '# un commentaire\n\nà 0s cloche la3\nà 2s') + '   # et un autre');
  assert.deepEqual(a.tirages.map((t) => t.valeur), b.tirages.map((t) => t.valeur));
  const nettoyer = (c) => c.evenements.filter((e) => e.tirage).map(({ ligne, ...e }) => e);
  assert.deepEqual(nettoyer(a), nettoyer(b));
});

test('mondes 2 : à température nulle un seul monde ; sinon ce qui diverge se range par oreille', () => {
  const partition = (clinamen) => `mondes 2\ngraine 5\nclinamen ${clinamen}\n${LOI}\nà 0s verre tire éveil toutes 0.5s répète 32 dévie 0\nà 0s orgue ré3 la3 durée 16s`;
  const froid = v2(partition(0));
  assert.equal(froid.ok, true, JSON.stringify(froid.erreurs));
  assert.equal(froid.bifurcation, null);
  assert.ok(froid.evenements.every((e) => !e.monde));
  assert.equal(froid.evenements.length, 33);

  const chaud = v2(partition(0.3));
  assert.ok(chaud.bifurcation && chaud.bifurcation.mondeA !== chaud.bifurcation.mondeB);
  const divergents = chaud.evenements.filter((e) => e.monde);
  assert.ok(divergents.length > 0);
  assert.ok(divergents.every((e) => e.params.pan === (e.monde === 'A' ? -0.85 : 0.85)));
  assert.ok(chaud.evenements.find((e) => e.organe === 'orgue' && !e.monde), 'ce qui est écrit sans tirage reste commun');
  assert.ok(chaud.evenements.filter((e) => e.t < chaud.bifurcation.t).every((e) => !e.monde), 'avant le premier écart, un seul monde');
  assert.equal(new Set(chaud.evenements.map((e) => e.id)).size, chaud.evenements.length);
  assert.equal(chaud.stats.nbCommuns + chaud.stats.nbDivergents, chaud.evenements.length);
});

test('noyau : erreurs dites à la ligne, en français', () => {
  const cas = [
    ['possibles éveil = ré5', 2, /deux possibles/],
    ['possibles éveil = ré5 ×0 | fa5', 2, /poids strictement/],
    ['possibles éveil = ré5 | | fa5', 2, /option vide/],
    ['possibles éveil = ré5 rê5 | fa5', 2, /note inconnue/],
    ['possibles éveil = ré5 | fa5\npossibles éveil = la5 | si5', 3, /déjà déclaré/],
    ['mémoire vol = si ré\npossibles vol = la5 | si5', 3, /déjà déclaré/],
    ['possibles la = ré5 | fa5', 2, /distinct des notes/],
    ['à 0s verre tire absent', 2, /possibles inconnus/],
    ['possibles éveil = ré5 | fa5\nà 0s batterie tire éveil', 3, /tirage se joue/],
    ['possibles éveil = ré5 | fa5\nà 0s verre tire éveil la4', 3, /seule source de notes/],
    ['étalon 0', 2, /étalon attendu/],
    ['mondes 3', 2, /deux mondes/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
  }
});

test('première langue : aucun mot du noyau n’y est reconnu', () => {
  assert.equal(compiler(`${LOI}\nà 0s verre la4`).ok, false);
  assert.equal(compiler('mondes 2\nà 0s verre la4').ok, false);
  const c = compiler('à 0s verre la4 noyau 0.8 halo 0.3');
  assert.equal(c.ok, true);
  assert.equal(c.avertissements.length, 2);
  assert.equal(c.evenements[0].params.noyau, undefined);
  assert.equal(c.tirages, undefined);
});

test('tire : une mémoire peut être un possible — elle se joue entière, au pas de la ligne, puis le tirage suivant enchaîne', () => {
  const c = v2(`graine 2\nclinamen 0\nmémoire thème = ré4 fa4 la4 sol4\nmémoire appel = la4 _ ré5\npossibles phrase = thème ×3 | thème rétrograde transpose 12 ×2 | appel | _\nà 0s corde tire phrase toutes 0.5s répète 6 température 1.5`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.equal(c.tirages.length, 6);
  // Les instants des tirages s'enchaînent selon la longueur de ce qui a été tiré (4 pas, 3 pas, ou 1 pas pour le silence)
  let t = 0;
  for (const tirage of c.tirages) {
    assert.ok(Math.abs(tirage.t - t) < 1e-9, `tirage à ${tirage.t}, attendu ${t}`);
    t += (tirage.valeur === 'thème' ? 4 : tirage.valeur === 'appel' ? 3 : 1) * 0.5;
  }
  const premierTheme = c.tirages.find((x) => x.valeur === 'thème');
  if (premierTheme) {
    const notes = c.evenements.filter((e) => e.t >= premierTheme.t - 1e-9 && e.t < premierTheme.t + 2 - 1e-9).map((e) => e.notes[0].midi);
    assert.ok([[62, 65, 69, 67], [79, 81, 77, 74]].some((m) => JSON.stringify(m) === JSON.stringify(notes)));
  }
  assert.ok(c.evenements.every((e) => e.rappel === 'thème' || e.rappel === 'appel'));
  assert.equal(new Set(c.evenements.map((e) => e.id)).size, c.evenements.length);
  // À température nulle : toujours la mémoire la plus lourde, telle quelle
  const destin = v2(`clinamen 0\nmémoire thème = ré4 fa4 la4 sol4\npossibles phrase = thème ×3 | thème rétrograde ×2\nà 0s corde tire phrase toutes 0.5s répète 2`);
  assert.deepEqual(destin.evenements.map((e) => e.notes[0].midi), [62, 65, 69, 67, 62, 65, 69, 67]);
});

test('mondes 2 : les choix de la partition sont tirés à part dans chaque monde', () => {
  let differents = 0;
  for (let g = 1; g <= 40; g++) {
    const c = v2(`mondes 2\ngraine ${g}\nclinamen 0\nchoix clarté = aube 1 | nuit 1\nà 0s cloche la4 si clarté aube\nà 0s verre ré5 si clarté nuit`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    const organes = c.evenements.map((e) => `${e.organe}${e.monde ?? ''}`).sort().join(',');
    assert.ok(['cloche', 'verre', 'clocheA,verreB', 'clocheB,verreA'].includes(organes), organes);
    if (c.evenements.length === 2) differents++;
  }
  assert.ok(differents >= 10 && differents <= 30, `${differents} partitions sur 40 ont deux mondes différents`);
});

test('mondes 2 : un fondu ne se conditionne pas — son gain est commun aux deux mondes, un monde ne peut pas faire taire l’autre', () => {
  const FONDUS = 'choix volume = muet 1 | fort 1\nà 0s fondu 0 si volume muet\nde 0s à 2s fondu 0→1 si volume fort\nà 1s corde do4 durée 4s';
  const refus = /sous « mondes 2 », un fondu ne se conditionne pas/;
  // Refusé à la ligne de chaque fondu conditionné, que les deux mondes tirent ou non la même option (toute graine)…
  for (let g = 1; g <= 8; g++) {
    const c = v2(`mondes 2\ngraine ${g}\nclinamen 0\n${FONDUS}`);
    assert.equal(c.ok, false, `graine ${g}`);
    assert.deepEqual(c.erreurs.map((e) => e.ligne), [6, 7], `graine ${g}`);
    for (const e of c.erreurs) assert.match(e.message, refus);
    assert.match(c.erreurs[0].message, /^ligne 6 : /);
    assert.equal(c.evenements.length, 0);
  }
  // … et encore quand « mondes 2 » est écrit plus bas que les fondus : la directive n'a pas de place imposée.
  const plusBas = v2(`graine 1\nclinamen 0\n${FONDUS}\nmondes 2`);
  assert.equal(plusBas.ok, false);
  assert.deepEqual(plusBas.erreurs.map((e) => e.ligne), [5, 6]);
  for (const e of plusBas.erreurs) assert.match(e.message, refus);
  // Les erreurs restent dites dans l'ordre des lignes, même si ce refus n'est connu qu'à la fin de l'analyse.
  const deuxFautes = v2(`graine 1\nclinamen 0\n${FONDUS}\nà 9s verre tire absent\nmondes 2`);
  assert.deepEqual(deuxFautes.erreurs.map((e) => e.ligne), [5, 6, 8]);

  // Un seul monde : le fondu conditionné reste permis, et seul celui de l'option tirée joue.
  for (const mondes of ['', 'mondes 1\n']) {
    const seul = v2(`${mondes}graine 1\nclinamen 0\n${FONDUS}`);
    assert.equal(seul.ok, true, JSON.stringify(seul.erreurs));
    const fondus = seul.evenements.filter((e) => e.organe === 'fondu');
    assert.equal(fondus.length, 1);
    assert.equal(fondus[0].condition.option, seul.choix.volume);
  }

  // Sous « mondes 2 », un fondu sans condition reste permis : un seul événement, au centre, quand bien même un choix
  // sépare les mondes ; et les autres lignes conditionnées ne sont pas refusées.
  let separes = 0;
  for (let g = 1; g <= 8; g++) {
    const c = v2(`mondes 2\ngraine ${g}\nclinamen 0\nchoix volume = muet 1 | fort 1\nde 0s à 2s fondu 0→1\nà 1s corde do4 durée 4s si volume fort\nà 1s verre do5 si volume muet`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    const fondus = c.evenements.filter((e) => e.organe === 'fondu');
    assert.equal(fondus.length, 1, `graine ${g}`);
    assert.equal(fondus[0].monde, undefined);
    assert.equal(fondus[0].params.pan, undefined);
    if (c.evenements.some((e) => e.monde)) separes++;
  }
  assert.ok(separes >= 1, 'aucune des huit graines ne sépare les mondes');
});

test('tire : les rampes d’une ligne-processus s’étalent sur ses tirages ; un tirage unique garde les siennes', () => {
  const c = v2(`clinamen 0\npossibles point = la4 | si4\nà 0s verre tire point toutes 1s répète 5 force 0.2→0.6 pan -1→1\nà 9s verre tire point force 0.2→0.6`);
  const forces = c.evenements.slice(0, 5).map((e) => e.params.force);
  assert.deepEqual(forces.map((f) => Math.round(f * 100) / 100), [0.2, 0.3, 0.4, 0.5, 0.6]);
  assert.deepEqual(c.evenements.slice(0, 5).map((e) => e.params.pan), [-1, -0.5, 0, 0.5, 1]);
  assert.deepEqual(c.evenements[5].params.force, { de: 0.2, a: 0.6 });
});

test('génération : une loi nourrie de ses propres tirages perd ses possibles rares, puis se fige', () => {
  const loi = 'possibles monde = do4 ×6 | ré4 ×5 | mi4 ×4 | fa4 ×3 | sol4 ×3 | la4 ×2 | si4 ×2 | do5 | ré5 | mi5';
  const entropieA = (g, graine) => v2(`graine ${graine}\nclinamen 0\n${loi}\nà 0s verre tire monde température 1 génération ${g} échantillon 12`).tirages[0];
  // Génération 0 : la loi telle qu'écrite
  assert.ok(Math.abs(entropieA(0, 1).entropie - 3.0706) < 0.001);
  assert.equal(entropieA(0, 1).generation, undefined);
  let fixees = 0;
  let sommeDebut = 0;
  let sommeMilieu = 0;
  for (let graine = 1; graine <= 60; graine++) {
    const c = v2(`graine ${graine}\nclinamen 0\n${loi}\nà 0s verre tire monde toutes 1s répète 61 température 1 génération 0→60 échantillon 12`);
    const h = c.tirages.map((t) => t.entropie);
    // Un possible perdu ne revient jamais : le nombre de possibles encore vivants ne remonte pas
    const vivants = c.evenements.map((e) => e.tirage.loi.filter((p) => p > 0).length);
    for (let i = 1; i < vivants.length; i++) assert.ok(vivants[i] <= vivants[i - 1]);
    sommeDebut += h[1];
    sommeMilieu += h[12];
    if (h[60] === 0) fixees++;
    assert.equal(c.tirages[30].generation, 30);
  }
  assert.ok(sommeMilieu < sommeDebut, 'l’entropie décroît en moyenne');
  assert.ok(fixees >= 50, `${fixees} lignées sur 60 sont figées sur un seul possible à la 60e génération`);
  // Même graine, même lignée ; une lignée ne dépend pas de la ligne qui la consulte
  const a = v2(`graine 9\nclinamen 0\n${loi}\nà 0s verre tire monde température 1 génération 7\nà 5s cloche tire monde température 1 génération 7`);
  assert.deepEqual(a.evenements[0].tirage.loi, a.evenements[1].tirage.loi);
});

test('noyau : quand la masse cumulée vaut le seuil écrit, la queue est écartée — aux seuils ronds aussi', () => {
  // do4 ×6 | ré4 ×2 : la loi vaut 0,75 / 0,25, mais l'arithmétique rend 0,7499999999999999 pour le premier.
  // « noyau 0.75 » doit s'arrêter à do4 : ré4 n'est jamais tiré.
  const cas = [
    ['do4 ×6 | ré4 ×2', 0.75, 'ré4', [1, 0]],
    ['do4 ×9 | ré4', 0.9, 'ré4', [1, 0]],
    ['do4 ×3 | ré4', 0.75, 'ré4', [1, 0]],
    // la loi n'est pas écrite dans l'ordre des poids : le noyau garde le plus probable, non le premier écrit
    ['ré4 ×2 | do4 ×6', 0.75, 'ré4', [0, 1]],
    ['mi4 | do4 ×6 | ré4 ×2 | fa4', 0.6, 'ré4', [0, 1, 0, 0]],
  ];
  for (const [loi, seuil, ecarte, attendue] of cas) {
    let tires = 0;
    for (let g = 1; g <= 50; g++) {
      const c = v2(`graine ${g}\nclinamen 0\npossibles p = ${loi}\nà 0s verre tire p toutes 0.1s répète 40 température 1 noyau ${seuil}`);
      assert.equal(c.ok, true, JSON.stringify(c.erreurs));
      tires += c.tirages.filter((t) => t.valeur === ecarte).length;
      if (g === 1) assert.deepEqual(c.evenements[0].tirage.loi, attendue, `${loi} sous noyau ${seuil}`);
    }
    assert.equal(tires, 0, `${loi} sous noyau ${seuil} : ${ecarte} tiré ${tires} fois sur 2000`);
  }
  // Juste au-dessus du seuil, le possible suivant reste ; la loi gardée est renormalisée
  assert.deepEqual(appliquerNoyau(boltzmann([6, 2], 1), 0.75), [1, 0]);
  const large = appliquerNoyau(boltzmann([6, 2], 1), 0.76);
  assert.ok(Math.abs(large[0] - 0.75) < 1e-12 && Math.abs(large[1] - 0.25) < 1e-12);
  const trois = appliquerNoyau(boltzmann([5, 3, 1, 1], 1), 0.8);
  assert.ok(Math.abs(trois[0] - 0.625) < 1e-12 && Math.abs(trois[1] - 0.375) < 1e-12 && trois[2] === 0 && trois[3] === 0);
  // Sans noyau, ou à 1 : la loi entière
  assert.deepEqual(appliquerNoyau([0.75, 0.25], 1), [0.75, 0.25]);
});

// Événements « dits » : ceux que mesure la surprise (des hauteurs, ni fantôme du halo ni collision)
const dits = (c) => c.evenements.filter((e) => e.notes.length > 0 && !e.halo && !e.ecart.collision);
const sansMonde = (liste) => liste.map(({ monde, ...reste }) => reste);

test('mondes 2 : journaux et statistiques décrivent les deux mondes, chaque entrée marquée de son monde', () => {
  const corps = `graine 12
clinamen 0
choix clarté = aube 1 | nuit 1
mémoire thème = ré4 fa4 la4
mémoire ombre = ré4 mib4 lab4
possibles p = _ | do4 | ré4 | mi4
à 0s verre tire p toutes 1s répète 6 température 1
à 0s orgue la2 durée 8s
mémoire trace = écoute verre de 0s à 6s toutes 1s
à 7s corde rappelle ~ ré4 fa4 netteté 1 toutes 0.5s
à 10s cloche rappelle trace toutes 0.5s`;
  const c = v2('mondes 2\n' + corps);
  const seul = v2('# la même pièce, un seul monde\n' + corps);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.ok(c.bifurcation, 'les deux mondes ont tiré autre chose');
  const de = (liste, monde) => liste.filter((x) => x.monde === monde);

  // Tirages, rappels, captures : ceux des deux mondes, chacun marqué ; le monde A est la pièce jouée seule
  for (const journal of ['tirages', 'rappels', 'captures', 'surprises']) {
    assert.ok(c[journal].every((x) => x.monde === 'A' || x.monde === 'B'), `${journal} : chaque entrée porte son monde`);
    assert.deepEqual(c[journal].map((x) => x.t), [...c[journal]].map((x) => x.t).sort((x, y) => x - y), `${journal} : dans l’ordre du temps`);
    assert.deepEqual(sansMonde(de(c[journal], 'A')), seul[journal], `${journal} du monde A`);
  }
  assert.equal(de(c.tirages, 'B').length, 6);
  assert.equal(de(c.rappels, 'B').length, 1);
  assert.equal(de(c.captures, 'B').length, 1);
  assert.notDeepEqual(de(c.tirages, 'B').map((x) => x.valeur), de(c.tirages, 'A').map((x) => x.valeur));
  // Chaque monde a capté ce qu'il a lui-même joué
  for (const monde of ['A', 'B']) {
    const verre = c.evenements.filter((e) => e.organe === 'verre' && (!e.monde || e.monde === monde));
    assert.equal(de(c.captures, monde)[0].notes, verre.length, `capture du monde ${monde}`);
    assert.equal(de(c.tirages, monde).filter((x) => x.valeur !== '_').length, verre.length);
  }
  assert.deepEqual(c.choix, { A: seul.choix, B: c.choix.B });
  assert.ok(['aube', 'nuit'].includes(c.choix.B.clarté));

  // Surprises : chaque identifiant désigne un événement ; un événement commun est mesuré dans chaque monde,
  // un événement divergent dans le sien — aucun événement dit ne reste sans mesure
  const parId = new Map(c.evenements.map((e) => [e.id, e]));
  for (const s of c.surprises) {
    const e = parId.get(s.id);
    assert.ok(e, `surprise sans événement : ${s.id}`);
    assert.ok(!e.monde || e.monde === s.monde, `${s.id} mesuré dans le monde ${s.monde}`);
  }
  for (const e of dits(c)) {
    const mondes = c.surprises.filter((s) => s.id === e.id).map((s) => s.monde).sort().join('');
    assert.equal(mondes, e.monde ?? 'AB', `mesures de ${e.id}`);
  }
  assert.ok(c.evenements.some((e) => e.monde === 'B' && e.id.endsWith('~B') && e.notes.length > 0));

  // Statistiques : celles des journaux rendus
  assert.equal(c.stats.nbTirages, c.tirages.length);
  assert.equal(c.stats.nbTirages, 12);
  assert.equal(c.stats.entropieTiree, c.tirages.reduce((somme, x) => somme + x.entropie, 0));
  assert.equal(c.stats.surpriseMoyenne, c.surprises.reduce((somme, x) => somme + x.bits, 0) / c.surprises.length);

  // Un seul monde : rien ne change — aucune entrée ne porte de monde
  for (const journal of ['tirages', 'rappels', 'captures', 'surprises']) assert.ok(seul[journal].every((x) => x.monde === undefined));
  assert.equal(seul.choix.clarté === 'aube' || seul.choix.clarté === 'nuit', true);

  // Le Livre II, tel que livré : chacun de ses événements dits a sa mesure
  const livre = compiler(fs.readFileSync(new URL('../oeuvres/livres/2-le-clinamen.clinamen', import.meta.url), 'utf8'));
  const mesures = new Set(livre.surprises.map((s) => `${s.id}|${s.monde}`));
  const sansMesure = dits(livre).filter((e) => !(e.monde ? mesures.has(`${e.id}|${e.monde}`) : mesures.has(`${e.id}|A`) && mesures.has(`${e.id}|B`)));
  assert.equal(sansMesure.length, 0, `${sansMesure.length} événements du Livre II sans mesure de surprise`);
  assert.equal(livre.stats.nbTirages, livre.tirages.length);
});

test('mondes 2 : un spectre chiffré commun aux deux mondes est annoncé une fois ; s’il diverge, il n’est pas annoncé, et c’est dit', () => {
  let communs = 0;
  let divergents = 0;
  for (let graine = 1; graine <= 24; graine++) {
    const c = v2(`mondes 2
graine ${graine}
clinamen 0
mémoire m = la4 do5
possibles p = do4 | ré4
de 0s à 12s spectre fondamentale 97Hz partiels 16 chiffre m
à 14s spectre tire p durée 12s partiels 16 température 1 chiffre m`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    const spectres = c.evenements.filter((e) => e.organe === 'spectre');
    const diverge = spectres.some((e) => e.monde);
    // Chaque message annoncé désigne un événement resté au centre : c'est là que le décodeur le relit
    for (const m of c.messages) {
      const e = c.evenements.find((x) => x.id === m.id);
      assert.ok(e && !e.monde && e.params.message.bits === m.bits, `message ${m.id}`);
      assert.equal(m.monde, undefined);
    }
    assert.equal(new Set(c.messages.map((m) => m.id)).size, c.messages.length, 'un message par spectre');
    if (diverge) {
      divergents++;
      assert.equal(spectres.length, 3);
      assert.deepEqual(c.messages.map((m) => m.t), [0]);
      assert.deepEqual(c.avertissements.map((a) => [a.ligne, /mondes 2.*diverge/.test(a.message)]), [[8, true]]);
    } else {
      communs++;
      assert.equal(spectres.length, 2);
      assert.deepEqual(c.messages.map((m) => m.t), [0, 14]);
      assert.deepEqual(c.avertissements, []);
    }
  }
  assert.ok(communs >= 4 && divergents >= 4, `${communs} graines sans divergence, ${divergents} avec`);
});

test('tire : la durée d’une pièce sans « durée » compte les derniers pas d’un tirage, même tirés silencieux', () => {
  // Graine choisie pour que les derniers tirages soient des silences : la pièce ne s'arrête pas avant eux
  let vu = false;
  for (let graine = 1; graine <= 40 && !vu; graine++) {
    const c = v2(`graine ${graine}\nclinamen 0\npossibles p = do4 | _ ×3\nà 0s verre tire p toutes 1s répète 8 température 1`);
    if (c.tirages[7].valeur !== '_' || c.tirages[6].valeur !== '_') continue;
    vu = true;
    assert.ok(c.duree >= 8 + 2, `durée ${c.duree} s pour huit pas d'une seconde`);
  }
  assert.ok(vu, 'aucune graine ne finit par deux silences');
  // Une durée écrite reste la durée écrite
  assert.equal(v2('durée 5s\nclinamen 0\npossibles p = do4 | _\nà 0s verre tire p toutes 1s répète 8').duree, 5);
});

test('langue 2 : des formes qui passaient sans rien dire sont refusées à la ligne, en français', () => {
  const tete = 'mémoire air = ré4 fa4\npossibles p = do4 | ré4\n';
  const cas = [
    // une seule source de notes par ligne
    [tete + 'à 0s corde tire p rappelle air', 4, /seule source de notes/],
    // une option est une mémoire, ou un silence, pas les deux
    ['mémoire air = ré4 fa4\npossibles q = air _ | ré4', 3, /le silence ne se mêle pas à une mémoire/],
    // une mémoire captée ne se tire pas : le dire, plutôt que « note inconnue »
    ['mémoire trace = écoute de 0s à 2s\npossibles q = trace | ré4', 3, /mémoire captée.*possible/],
    // le rappel d'une mémoire captée lit ses transformations comme celui d'une mémoire écrite
    ['mémoire trace = écoute de 0s à 2s\nà 3s corde rappelle trace transpose 3 transpose 7', 3, /un seul intervalle/],
    ['mémoire trace = écoute de 0s à 2s\nà 3s corde rappelle trace transpose 9007199254740993', 3, /trop grand/],
    // un nom de mémoire n'est pas une note (« si » est aussi le mot des conditions)
    ['mémoire si = ré4 fa4', 2, /nom d’une mémoire.*distinct des notes/],
    ['mémoire la4 = ré4 fa4', 2, /distinct des notes/],
    // un nom écrit en Unicode décomposé (e + accent combinant) reste le même nom
    ['choix ré = aube 1 | nuit 1', 2, /distinct des notes/],
    // rien ne suit « mondes 2 »
    ['mondes 2 au hasard', 2, /deux mondes/],
    // les paramètres du noyau ont des bornes, et elles se disent
    [tete + 'à 0s corde tire p noyau 0', 4, /« noyau ».*entre 0 \(exclu\) et 1/],
    [tete + 'à 0s corde tire p noyau 5', 4, /« noyau »/],
    [tete + 'à 0s corde tire p noyau 0.3→0', 4, /« noyau »/],
    [tete + 'à 0s corde tire p halo -1', 4, /« halo ».*entre 0 et 1/],
    [tete + 'à 0s corde tire p halo 2', 4, /« halo »/],
    [tete + 'à 0s corde tire p température -1', 4, /« température »/],
    [tete + 'à 0s corde tire p génération 600', 4, /« génération ».*entre 0 et 512/],
    [tete + 'à 0s corde tire p échantillon 1', 4, /« échantillon ».*entre 2 et 4096/],
    [tete + 'à 0s corde tire p échantillon 2→12', 4, /« échantillon ».*rampe/],
    [tete + 'à 0s corde tire p surprise -2', 4, /« surprise »/],
    [tete + 'à 0s corde rappelle ~ ré4 netteté -1', 4, /« netteté »/],
    [tete + 'à 0s corde rappelle air résumé 0', 4, /« résumé ».*entre 0 \(exclu\) et 1/],
    [tete + 'à 0s corde rappelle air résumé 1.5', 4, /« résumé »/],
    // un degré écrit doit pouvoir sonner : dans la tessiture MIDI 0–127
    ['tempérament 2\nà 0s corde 2048°', 3, /degré « 2048° » hors de la tessiture/],
    ['tempérament 53 sur la3\nà 0s corde 0° 530°', 3, /degré « 530° » hors de la tessiture/],
    ['tempérament 53 sur la3\nà 0s corde motif 0° -400° toutes 1s', 3, /degré « -400° » hors de la tessiture/],
    ['tempérament 53 sur la3\nà 0s pluie hauteur 530° durée 2s', 3, /hors de la tessiture/],
    ['tempérament 53 sur la3\npossibles q = 0° | 530°', 3, /degré « 530° » hors de la tessiture.*« q »/],
    ['tempérament 53 sur la3\npossibles q = 300°..320° | 0°', 3, /hors de la tessiture.*« q »/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
  }
  // Aux bornes, et sous « horloge » (le degré fait d'abord le tour du cercle), tout reste permis
  const permis = v2(`tempérament 53 sur la3
clinamen 0
mémoire air = 0° 17°
possibles p = 0° | 309° | -251°
à 0s corde tire p noyau 1 halo 0 température 0 génération 0 échantillon 2 surprise 0
à 1s corde tire p noyau 0.01 halo 1 génération 512 échantillon 4096
à 2s corde rappelle ~ 0° netteté 0 résumé 1
à 3s corde 31°+31°+31°+31°+31°+31°+31°+31°+31°+31°+31°+31° horloge
à 4s corde 309° -251°`);
  assert.equal(permis.ok, true, JSON.stringify(permis.erreurs));
  assert.equal(permis.evenements.find((e) => e.t === 3).notes[0].degre, 1, 'douze quintes de 31° font le tour : 372° vaut 1°');
  // Le rappel d'une mémoire captée transposé hors de la tessiture : la ligne se tait, et c'est dit
  const haut = v2('clinamen 0\nà 0s corde do7\nmémoire trace = écoute de 0s à 1s toutes 1s\nà 2s verre rappelle trace transpose 68');
  assert.equal(haut.ok, true, JSON.stringify(haut.erreurs));
  assert.deepEqual(haut.evenements.filter((e) => e.organe === 'verre'), []);
  assert.match(haut.avertissements[0].message, /^ligne 5 : .*tessiture MIDI 0–127.*se tait/);
  // La première langue ne connaît aucune de ces règles
  assert.equal(compiler('à 0s corde la4 noyau 5').ok, true);
});

test('mondes 2 : ce qui diffère par l’espace diverge ; une bifurcation sans tirage se dit ; une collision suit son parent', () => {
  // Deux mondes qui ne diffèrent que par un choix, et ce choix par l'espace acoustique d'une même note
  let vus = 0;
  for (let graine = 1; graine <= 40; graine++) {
    const c = v2(`mondes 2\ngraine ${graine}\nclinamen 0\nchoix lieu = dedans 1 | dehors 1\nà 0s orgue la2 durée 6s\nà 2s espace chambre si lieu dedans\nà 2s espace stade si lieu dehors\nà 3s cloche la4`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    const cloches = c.evenements.filter((e) => e.organe === 'cloche');
    if (c.choix.A.lieu === c.choix.B.lieu) {
      assert.equal(c.bifurcation, null);
      assert.deepEqual(cloches.map((e) => e.monde), [undefined]);
      continue;
    }
    vus++;
    // la cloche sonne dans deux espaces : un événement par oreille, chacun dans le sien
    assert.deepEqual(cloches.map((e) => [e.monde, e.espace]).sort(), [['A', c.choix.A.lieu === 'dedans' ? 'chambre' : 'stade'], ['B', c.choix.B.lieu === 'dedans' ? 'chambre' : 'stade']].sort());
    assert.equal(c.evenements.find((e) => e.organe === 'orgue').monde, undefined, 'avant le changement d’espace, un seul monde');
    // la bifurcation est dite, sur le choix qui sépare les mondes
    assert.deepEqual(c.bifurcation, { t: 2, nom: 'lieu', ligne: c.bifurcation.ligne, mondeA: c.choix.A.lieu, mondeB: c.choix.B.lieu });
    assert.ok([7, 8].includes(c.bifurcation.ligne));
  }
  assert.ok(vus >= 8, `${vus} graines séparent les deux mondes par le choix`);

  // Un choix qui sépare les mondes avant le premier tirage différent : c'est lui, la bifurcation
  let avant = 0;
  for (let graine = 1; graine <= 60 && avant < 3; graine++) {
    const c = v2(`mondes 2\ngraine ${graine}\nclinamen 0\nchoix timbre = clair 1 | sombre 1\npossibles p = do4 | ré4\nà 1s verre la4 si timbre clair\nà 1s corde la4 si timbre sombre\nà 5s cloche tire p toutes 1s répète 6 température 1`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    if (c.choix.A.timbre === c.choix.B.timbre || !c.tirages.some((x, i, l) => l.some((y) => y.cle === x.cle && y.choisi !== x.choisi))) continue;
    avant++;
    assert.deepEqual([c.bifurcation.t, c.bifurcation.nom, c.bifurcation.mondeA, c.bifurcation.mondeB], [1, 'timbre', c.choix.A.timbre, c.choix.B.timbre]);
  }
  assert.ok(avant >= 1);

  // Deux mondes séparés par un seul rappel par ressemblance : la bifurcation n'est pas nulle
  let rappels = 0;
  for (let graine = 1; graine <= 40; graine++) {
    const c = v2(`mondes 2\ngraine ${graine}\nclinamen 0\nmémoire a = do4 mi4 sol4\nmémoire b = do4 fa4 la4\nà 2s corde rappelle ~ do4 netteté 0 toutes 1s`);
    if (!c.evenements.some((e) => e.monde)) { assert.equal(c.bifurcation, null); continue; }
    rappels++;
    assert.ok(c.bifurcation && c.bifurcation.t >= 2 && c.bifurcation.nom === null && c.bifurcation.ligne === 7, JSON.stringify(c.bifurcation));
    assert.notEqual(c.bifurcation.mondeA, c.bifurcation.mondeB);
  }
  assert.ok(rappels >= 5, `${rappels} graines séparent les mondes par le rappel`);

  // Un rappel par ressemblance qui sépare les mondes avant un tirage différent : c'est lui, la bifurcation — le plus
  // ancien instant où les deux mondes n'ont pas tiré la même chose, le tirage venant après
  {
    const c = v2('mondes 2\ngraine 1\nclinamen 0\nmémoire a = do4 mi4 sol4\nmémoire b = do4 fa4 la4\npossibles p = do4 | ré4\nà 2s corde rappelle ~ do4 netteté 0 toutes 1s\nà 10s verre tire p toutes 1s répète 6 température 1');
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    const premier = Math.min(...c.evenements.filter((e) => e.monde).map((e) => e.tNominal ?? e.t));
    assert.ok(c.tirages.some((x) => x.monde === 'A' && x.t >= 10), 'le verre tire après le rappel');
    assert.equal(premier, 3, 'les mondes se séparent au rappel de 3 s');
    assert.deepEqual([c.bifurcation.t, c.bifurcation.nom, c.bifurcation.ligne], [3, null, 8], JSON.stringify(c.bifurcation));
    assert.notEqual(c.bifurcation.mondeA, c.bifurcation.mondeB);
  }

  // Une collision n'est commune que si la note dont elle naît l'est : deux accords tirés qui partagent leur première
  // note donnent la même collision, mais chaque monde a la sienne
  let orphelines = 0;
  for (let graine = 1; graine <= 60; graine++) {
    const c = v2(`mondes 2\ngraine ${graine}\nclinamen 2\npossibles p = la4 do5 | la4 mi5\nà 0s corde tire p toutes 1s répète 8 température 1`);
    const parId = new Map(c.evenements.map((e) => [e.id, e]));
    for (const e of c.evenements.filter((x) => x.ecart.collision)) {
      const parent = parId.get(e.ecart.parent);
      assert.ok(parent, `collision ${e.id} sans parent`);
      assert.equal(e.monde, parent.monde, `collision ${e.id} (monde ${e.monde}) née de ${parent.id} (monde ${parent.monde})`);
      if (parent.monde) orphelines++;
    }
  }
  assert.ok(orphelines >= 5, `${orphelines} collisions nées d’une note divergente`);

  // Un spectre tenu par sa fondamentale est un son : il compte parmi les communs
  const s = v2('mondes 2\nclinamen 0\npossibles p = do4 | ré4\nde 0s à 6s spectre fondamentale 97Hz partiels 8\nà 1s verre tire p température 0');
  assert.equal(s.stats.nbCommuns, 2);
});

test('possibles : une loi de mémoires se lit d’un trait — chaque mémoire est lue dans la ligne même, sans la recopier', async () => {
  // Recopier la fin de la ligne à chaque option rendait la lecture quadratique (40 000 options : 7,7 s).
  const { lirePossibles } = await import('../src/langue/noyau.js');
  const { lireRappel } = await import('../src/langue/memoire.js');
  const { parserNote } = await import('../src/solfege.js');
  const { parserNombre } = await import('../src/langue/parse.js');
  const memoires = new Map([['m', [parserNote('do4'), null, parserNote('mi4')]]]);
  const recus = [];
  const etat = {
    possibles: new Map(),
    memoires,
    lireRappel: (jetons, curseur) => {
      recus.push(jetons);
      return lireRappel(jetons, curseur, memoires);
    },
    nomPris: () => false,
  };
  const mots = ['possibles', 'p', '=', 'm', 'rétrograde', '×2', '|', 'm', 'transpose', '12', '|', '_', '|', 'm'];
  const tokens = mots.map((valeur) => ({ type: 'mot', valeur }));
  lirePossibles(tokens, etat, parserNote, parserNombre);
  assert.equal(recus.length, 3);
  assert.ok(recus.every((jetons) => jetons === tokens), 'la ligne est lue telle quelle, jamais recopiée');
  const loi = etat.possibles.get('p');
  assert.deepEqual(loi.map((o) => [o.memoire ?? (o.silence ? '_' : '?'), o.poids, o.motif?.map((n) => n?.nom ?? '_').join(' ')]), [
    ['m', 2, 'mi4 _ do4'],
    ['m', 1, 'do5 _ mi5'],
    ['_', 1, undefined],
    ['m', 1, 'do4 _ mi4'],
  ]);
});

test('possibles : un silence ou une mémoire collés à une étendue sont refusés à la ligne — un « | » oublié ne fait plus disparaître un possible', () => {
  const tete = 'tempérament 12\nmémoire m = do4 ré4\n';
  for (const [loi, motif] of [
    ['0°..1° _', /le silence ne se mêle pas à une étendue dans « p »/],
    ['0°..1° _ ×3 | 5°', /le silence ne se mêle pas à une étendue dans « p »/],
    ['0°..1° m', /une mémoire ne se mêle pas à une étendue dans « p »/],
  ]) {
    const c = v2(`${tete}possibles p = ${loi}\nà 0s corde tire p`);
    assert.equal(c.ok, false, loi);
    assert.equal(c.erreurs[0].ligne, 4, loi);
    assert.match(c.erreurs[0].message, motif, loi);
  }
  // Témoins : séparés par « | », le silence et la mémoire sont des possibles comme les autres
  const c = v2(`${tete}possibles p = 0°..1° | _ ×3 | m\nà 0s corde tire p`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
});

test('fondamentale : une ligne qui tire, rappelle ou interroge n’a pas d’autre source de notes — la fondamentale écrite y est refusée à la ligne', () => {
  const tete = 'graine 1\nclinamen 0\npossibles p = do4 | ré4\nmémoire m = do4\n';
  for (const ligne of [
    'à 0s spectre tire p fondamentale 110Hz durée 1s',
    'à 0s spectre rappelle m fondamentale 110Hz durée 1s',
    'à 0s chimère rappelle ~ do4 fondamentale 110Hz durée 1s',
  ]) {
    const c = v2(tete + ligne);
    assert.equal(c.ok, false, ligne);
    assert.equal(c.erreurs[0].ligne, 6, ligne);
    assert.match(c.erreurs[0].message, /« fondamentale » .*n’a pas d’autre source de notes/, ligne);
  }
  // Témoins : une note écrite et une fondamentale restent permises, comme dans la première langue
  for (const source of [`langue 2\n${tete}à 0s spectre do4 fondamentale 110Hz durée 1s`, 'à 0s spectre do4 fondamentale 110Hz durée 1s']) {
    const c = compiler(source);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  }
});
