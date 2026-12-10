import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { creerModele } from '../src/langue/surprise.js';

const v2 = (source) => compiler('langue 2\n' + source);

test('modèle prédictif : sans passé, tout se vaut ; la répétition devient attendue ; l’inouï reste surprenant', () => {
  const m = creerModele({ alphabet: 12 });
  assert.ok(Math.abs(m.surprise(0) - Math.log2(12)) < 1e-9);
  let somme = 0;
  for (let s = 0; s < 12; s++) somme += m.probabilite(s);
  assert.ok(Math.abs(somme - 1) < 1e-12);
  for (let i = 0; i < 8; i++) for (const s of [0, 4, 7]) m.observer(s);
  assert.ok(m.surprise(0) < 0.5, `après « 0 4 7 » huit fois, 0 est attendu (${m.surprise(0).toFixed(2)} bit)`);
  assert.ok(m.surprise(4) > 2.5 && m.surprise(6) > 5, 'ce qui ne suit jamais reste surprenant');
  somme = 0;
  for (let s = 0; s < 12; s++) somme += m.probabilite(s);
  assert.ok(Math.abs(somme - 1) < 1e-12, 'les probabilités restent normalisées');
});

test('surprise : chaque événement à hauteurs porte sa surprise ; une ritournelle en porte de moins en moins', () => {
  const c = v2('clinamen 0\nà 0s corde motif do4 mi4 sol4 toutes 0.5s répète 10\nà 20s verre fa#4');
  const bits = c.surprises.map((s) => s.bits);
  assert.equal(bits.length, 31);
  assert.ok(Math.abs(bits[0] - Math.log2(12)) < 1e-9);
  assert.ok(bits[29] < 0.4 && bits[29] < bits[5]);
  assert.ok(bits[30] > 4, 'le fa# final est inouï');
  assert.ok(c.stats.surpriseMoyenne > 0 && c.stats.surpriseMoyenne < Math.log2(12));
  assert.deepEqual(c.surprises.map((s) => s.id), c.evenements.map((e) => e.id));
  assert.equal(compiler('à 0s corde do4').surprises, undefined, 'rien dans la première langue');
});

test('tire … surprise : la cible déplace le tirage, de l’attendu vers l’inouï', () => {
  const corps = (cible) => `graine 5\nclinamen 0\npossibles tout = do4 | ré4 | mi4 | fa4 | sol4 | la4 | si4\nà 0s corde motif do4 mi4 sol4 toutes 0.25s répète 16\nà 12s verre tire tout toutes 0.5s répète 60 température 1 surprise ${cible}`;
  const part = (c) => c.tirages.filter((t) => ['do4', 'mi4', 'sol4'].includes(t.valeur)).length / c.tirages.length;
  const attendu = v2(corps(0));
  const inoui = v2(corps(25));
  assert.equal(attendu.ok, true, JSON.stringify(attendu.erreurs));
  assert.ok(part(attendu) > 0.7, `cible 0 bit : ${Math.round(100 * part(attendu))} % de notes de l’accord`);
  // L'inouï ne le reste pas : une note tirée devient connue du modèle, et sa surprise retombe. On ne demande donc
  // pas que l'accord disparaisse, seulement qu'il cède nettement la place.
  assert.ok(part(inoui) < 0.45 && part(inoui) < part(attendu) - 0.3, `cible 25 bits : ${Math.round(100 * part(inoui))} % de notes de l’accord`);
  const moyenne = (c) => c.tirages.reduce((s, t) => s + t.surprise, 0) / c.tirages.length;
  assert.ok(moyenne(inoui) > moyenne(attendu) + 1);
  assert.equal(attendu.evenements.find((e) => e.organe === 'verre').params.surprise, undefined);
});

test('tire … surprise : une cible très haute ne se dissout pas ; une mémoire sans note est neutre ; un accord se lit comme la mesure le lit', () => {
  // Cible hors d'atteinte : tous les poids s'effondraient à zéro et la cible ne faisait plus rien (loi inchangée).
  // Elle doit désigner le possible le plus surprenant.
  const corps = (cible) => `clinamen 0\npossibles p = do4 | fa#4\nà 0s corde motif do4 do4 do4 do4 do4 do4 do4 do4 toutes 0.5s\nà 6s verre tire p température 1 surprise ${cible}`;
  for (const cible of [30, 50, 99]) {
    const c = v2(corps(cible));
    const loi = c.evenements.find((e) => e.tirage).tirage.loi;
    assert.ok(loi[1] > 0.999, `cible ${cible} bits : loi ${JSON.stringify(loi)}`);
    assert.equal(c.tirages[0].valeur, 'fa#4');
  }
  assert.ok(v2(corps(0)).evenements.find((e) => e.tirage).tirage.loi[0] > 0.9);

  // Une mémoire toute en silences parmi les possibles : ni 0/0 dans la loi, ni NaN au journal
  const vide = v2('graine 3\nclinamen 0\nmémoire vide = _\npossibles p = vide | do4 | ré4\nà 0s corde motif do4 do4 do4 do4 toutes 0.5s\nà 3s verre tire p toutes 1s répète 12 température 1 surprise 1');
  assert.equal(vide.ok, true, JSON.stringify(vide.erreurs));
  for (const t of vide.tirages) assert.ok(t.surprise === undefined || Number.isFinite(t.surprise), `surprise ${t.surprise} pour ${t.valeur}`);
  assert.ok(vide.tirages.some((t) => t.valeur === 'vide') && vide.tirages.some((t) => t.valeur !== 'vide'));
  for (const e of vide.evenements.filter((x) => x.tirage)) assert.ok(e.tirage.loi.every((x) => Number.isFinite(x)), JSON.stringify(e.tirage.loi));

  // Un accord déjà entendu : « mi4 do4 » et « do4 mi4 » sont le même son, la même mesure — donc la même loi
  const accord = (ecrit) => v2(`clinamen 0\npossibles p = do4 mi4 | ré4 fa4\nà 0s orgue ${ecrit} durée 1s\nà 1s orgue ${ecrit} durée 1s\nà 2s orgue ${ecrit} durée 1s\nà 4s verre tire p température 1 surprise 0`).evenements.find((e) => e.tirage).tirage.loi;
  assert.deepEqual(accord('mi4 do4'), accord('do4 mi4'));
  assert.ok(accord('do4 mi4')[0] > 0.9);
});

test('tire … surprise : une note écrite plus haut au même instant fait partie du passé du tirage, comme la mesure la range ; une note écrite plus bas, non', () => {
  const tete = 'graine 1\nclinamen 0\npossibles p = do4 | ré4\n';
  const loi = (source) => {
    const c = v2(tete + source);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    return c.evenements.find((e) => e.tirage).tirage.loi;
  };
  const avant = loi('à 0s corde do4\nà 0.001s verre tire p température 1 surprise 1');
  const meme = loi('à 0s corde do4\nà 0s verre tire p température 1 surprise 1');
  const apres = loi('à 0s verre tire p température 1 surprise 1\nà 0s corde do4');
  const rien = loi('à 0s verre tire p température 1 surprise 1');
  assert.ok(avant[0] > 0.99, `la corde entendue rend do4 attendu : ${avant}`);
  assert.deepEqual(meme, avant, 'au même instant, la ligne écrite la première passe la première');
  assert.deepEqual(apres, rien, 'une ligne écrite après le tirage n’en fait pas partie');
  assert.deepEqual(rien, [0.5, 0.5]);
});
