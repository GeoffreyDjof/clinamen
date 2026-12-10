import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parser } from '../src/langue/parse.js';
import { mesurerHauteur, mesurerPouls } from '../src/langue/ecoute.js';

const v2 = (source) => compiler('langue 2\n' + source);
const proche = (a, b) => Math.abs(a - b) < 1e-9;
const ecoute = (c, nom) => c.ecoutes.find((x) => x.nom === nom);

test('soit … = écoute pouls : la médiane des intervalles entre attaques, par organe et par fenêtre', () => {
  const c = v2(`tempo 60
clinamen 0
à 0s verre motif la4 la4 do5 la4 mi5 toutes 0.5s
à 0.25s corde motif ré3 ré3 toutes 1s
soit régulier = écoute pouls verre de 0s à 3s
soit tout = écoute pouls de 0s à 3s
soit fenêtre = écoute pouls verre de 0.5s à 2s
à 10s verre la4
à 10.4s verre la4
à 11s verre la4
à 11.4s verre la4
soit impair = écoute pouls de 10s à 12s
à 12s verre la4
soit pair = écoute pouls de 10s à 13s
à 20s verre la4
à 20.02s verre do5
à 21s verre la4
à 22s verre la4
soit jointes = écoute pouls de 20s à 23s`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  // Verre seul : 0 ; 0,5 ; 1 ; 1,5 ; 2 → 0,5 s. Tous les organes : s'y glissent 0,25 et 1,25 → médiane 0,25 s.
  assert.deepEqual(ecoute(c, 'régulier'), { nom: 'régulier', mesure: 'pouls', organe: 'verre', t1: 0, t2: 3, ligne: 6, valeur: 0.5, unite: 's', attaques: 5 });
  assert.deepEqual([ecoute(c, 'tout').valeur, ecoute(c, 'tout').attaques, ecoute(c, 'tout').organe], [0.25, 7, null]);
  // La fenêtre est [T1, T2[ : l'attaque à 2 s n'en est pas.
  assert.deepEqual([ecoute(c, 'fenêtre').valeur, ecoute(c, 'fenêtre').attaques], [0.5, 3]);
  // Intervalles 0,4 ; 0,6 ; 0,4 → 0,4 s. Avec un quatrième (0,6) : la moyenne des deux du milieu, 0,5 s.
  assert.ok(proche(ecoute(c, 'impair').valeur, 0.4));
  assert.ok(proche(ecoute(c, 'pair').valeur, 0.5));
  // Deux attaques à moins de 30 ms n'en font qu'une.
  assert.deepEqual([ecoute(c, 'jointes').valeur, ecoute(c, 'jointes').attaques], [1, 3]);
  assert.deepEqual(c.avertissements, []);
  assert.deepEqual(mesurerPouls([2, 0, 1], 60), { valeur: 1, attaques: 3, repli: false });
});

test('soit … = écoute hauteur : la plus fréquente, la plus grave à égalité — un degré s’il y a un tempérament, sinon une note', () => {
  const c = v2(`clinamen 0
à 0s verre motif la4 do5 la4 mi5 do5 toutes 0.5s
à 0s corde motif ré3 ré3 ré3 toutes 0.5s
soit ton = écoute hauteur verre de 0s à 3s
soit basse-note = écoute hauteur de 0s à 3s
à 10s verre la4+40c la4+60c la4+60c
soit sonne = écoute hauteur verre de 10s à 11s`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  // la4 et do5 deux fois chacun : la plus grave.
  assert.deepEqual(ecoute(c, 'ton'), { nom: 'ton', mesure: 'hauteur', organe: 'verre', t1: 0, t2: 3, ligne: 5, valeur: 69, unite: 'midi', attaques: 5, note: 'la4', hz: 440 });
  assert.deepEqual([ecoute(c, 'basse-note').note, ecoute(c, 'basse-note').valeur, ecoute(c, 'basse-note').attaques], ['ré3', 50, 8]);
  // La hauteur est celle qui sonne : la4 + 60 cents est plus près de si bémol.
  assert.deepEqual([ecoute(c, 'sonne').note, ecoute(c, 'sonne').valeur, ecoute(c, 'sonne').attaques], ['sib4', 70, 3]);

  const d = v2(`tempérament 53 sur la3
clinamen 0
à 0s verre motif 17° 31° 17° 70° 70° 70° toutes 0.5s
soit ton = écoute hauteur verre de 0s à 4s
à 10s corde la4
soit nommée = écoute hauteur corde de 10s à 11s`);
  assert.equal(d.ok, true, JSON.stringify(d.erreurs));
  // Le degré n'est pas replié dans l'octave : 70° reste 70°.
  assert.deepEqual([ecoute(d, 'ton').valeur, ecoute(d, 'ton').unite, ecoute(d, 'ton').note], [70, '°', '70°']);
  assert.ok(proche(ecoute(d, 'ton').hz, 220 * Math.pow(2, 70 / 53)));
  // Une note nommée, dans une pièce tempérée, s'entend au degré le plus proche : la4 est le 53e degré au-dessus de la3.
  assert.equal(ecoute(d, 'nommée').valeur, 53);
  assert.deepEqual(mesurerHauteur([60, 62, 62, 60], null), { valeur: 60, attaques: 4, repli: false });
});

test('écoute : les écarts du clinamen sont entendus ; les fantômes du halo et les collisions ne le sont pas', () => {
  const c = v2(`graine 11
tempérament 53 sur la3
clinamen 2
possibles éveil = 0° ×5 | 17° ×3 | 31°
à 0s corde motif 10° 10° 10° 10° 10° 10° 10° 10° 10° 10° 10° 10° toutes 0.7s
soit pouls = écoute pouls corde de 0s à 9s
soit ton = écoute hauteur corde de 0s à 9s
soit ensemble = écoute pouls de 0s à 9s
à 10s cloche tire éveil toutes 1s répète 8 température 1 halo 0.9 dévie 0
soit tiré = écoute hauteur cloche de 10s à 18s
soit battue = écoute pouls cloche de 10s à 18s`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const corde = c.evenements.filter((e) => e.organe === 'corde' && e.t < 9);
  assert.ok(corde.some((e) => e.ecart.devie) && c.evenements.some((e) => e.ecart.collision && e.t < 9), 'des écarts et des collisions ont eu lieu');
  // Le pouls : médiane des intervalles réellement joués (et non les 0,7 s écrits).
  const instants = corde.map((e) => e.t).sort((a, b) => a - b);
  const intervalles = instants.slice(1).map((t, i) => t - instants[i]).sort((a, b) => a - b);
  assert.equal(intervalles.length, 11);
  assert.equal(ecoute(c, 'pouls').valeur, intervalles[5]);
  assert.notEqual(ecoute(c, 'pouls').valeur, 0.7);
  // Les collisions (du verre) ne comptent pas, même sans filtre d'organe.
  assert.deepEqual([ecoute(c, 'ensemble').valeur, ecoute(c, 'ensemble').attaques], [ecoute(c, 'pouls').valeur, 12]);
  // La hauteur : le degré le plus proche de ce qui a sonné, écart compris.
  const degres = corde.map((e) => Math.round(((e.notes[0].midi - 57) * 53) / 12));
  assert.ok(degres.some((k) => k !== 10), 'au moins une note a quitté son degré');
  const comptes = new Map();
  for (const k of degres) comptes.set(k, (comptes.get(k) ?? 0) + 1);
  const max = Math.max(...comptes.values());
  assert.equal(ecoute(c, 'ton').valeur, Math.min(...[...comptes].filter(([, n]) => n === max).map(([k]) => k)));
  // Le halo : seuls les huit tirages sont entendus, pas leurs fantômes.
  assert.ok(c.evenements.some((e) => e.halo));
  assert.deepEqual([ecoute(c, 'tiré').attaques, ecoute(c, 'battue').attaques, ecoute(c, 'battue').valeur], [8, 8, 1]);
  const tires = c.tirages.map((t) => parseInt(t.valeur, 10));
  const parDegre = [0, 17, 31].map((k) => [k, tires.filter((x) => x === k).length]);
  const plus = Math.max(...parDegre.map(([, n]) => n));
  assert.equal(ecoute(c, 'tiré').valeur, parDegre.find(([, n]) => n === plus)[0]);
});

test('écoute : sans rien à entendre, une valeur de repli et un avertissement', () => {
  const c = v2(`tempo 90
clinamen 0
à 0s verre la4
soit pouls = écoute pouls verre de 0s à 4s
soit ton = écoute hauteur corde de 0s à 4s
à 5s corde ton toutes pouls répète 2`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual([ecoute(c, 'pouls').valeur, ecoute(c, 'pouls').attaques, ecoute(c, 'pouls').repli], [60 / 90, 1, true]);
  assert.deepEqual([ecoute(c, 'ton').note, ecoute(c, 'ton').attaques, ecoute(c, 'ton').repli], ['la4', 0, true]);
  assert.deepEqual(c.avertissements.map((a) => a.ligne), [5, 6]);
  assert.match(c.avertissements[0].message, /^ligne 5 : « pouls » — moins de deux attaques/);
  assert.match(c.avertissements[1].message, /^ligne 6 : « ton » — aucune note/);
  assert.deepEqual(c.evenements.filter((e) => e.organe === 'corde').map((e) => [e.t, e.notes[0].nom]), [[5, 'la4'], [5 + 60 / 90, 'la4']]);
  const d = v2('tempérament 53 sur la3\nsoit ton = écoute hauteur de 0s à 4s');
  assert.deepEqual([ecoute(d, 'ton').valeur, ecoute(d, 'ton').note, ecoute(d, 'ton').hz, d.avertissements.length], [0, '0°', 220, 1]);
});

test('écoute hauteur : des sons sans note (un spectre à sa fondamentale, une cloche nue) — l’avertissement dit qu’ils ont sonné et ce qui n’est pas lu', () => {
  const c = v2(`clinamen 0
à 0s spectre fondamentale 880Hz durée 2s
à 0.5s cloche durée 1s
soit ton = écoute hauteur de 0s à 2s
à 3s verre ton`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  // La hauteur ne se lit que dans les notes (LANGUE.md 8.18) : repli sur la4, comme sans rien à entendre.
  assert.deepEqual([ecoute(c, 'ton').note, ecoute(c, 'ton').attaques, ecoute(c, 'ton').repli], ['la4', 0, true]);
  // Mais l'avertissement ne dit plus « aucune note » comme si rien n'avait sonné.
  assert.deepEqual(c.avertissements.map((a) => a.message), [
    'ligne 5 : « ton » — aucune note entre 0 s et 2 s, mais 2 sons sans note (spectre, cloche), dont l’écoute ne lit pas la hauteur : la hauteur est la4',
  ]);
  // Rien du tout à entendre : le message d'avant, inchangé.
  assert.equal(v2('soit ton = écoute hauteur de 0s à 4s').avertissements[0].message, 'ligne 2 : « ton » — aucune note entre 0 s et 4 s : la hauteur est la4');
});

test('une durée écrite deux fois garde sa dernière valeur, qu’elle soit écoutée ou écrite', () => {
  // Avant : la valeur écrite l'emportait toujours sur la valeur écoutée, même placée avant elle.
  const c = v2(`tempo 60
clinamen 0
à 0s verre motif la4 la4 do5 la4 mi5 toutes 0.5s
soit pouls = écoute pouls verre de 0s à 3s
à 4s corde ré4 durée 2s durée pouls
à 6s corde ré4 durée pouls durée 2s
à 8s corde ré4 durée 1s durée 2s
à 10s corde motif ré4 fa4 toutes 1s toutes pouls
à 12s corde motif ré4 fa4 toutes pouls toutes 1s
à 14s corde motif ré4 fa4 toutes 1s toutes pouls×2 toutes pouls
à 18s chœur « la la » sur ré4 syllabe 1s syllabe pouls
à 20s chœur « la la » sur ré4 syllabe pouls syllabe 1s`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements, []);
  const de = (t0, t1) => c.evenements.filter((e) => e.t >= t0 && e.t < t1);
  assert.deepEqual([4, 6, 8].map((t) => de(t, t + 1)[0].dur), [0.5, 2, 2]);
  assert.deepEqual(de(10, 12).map((e) => e.t), [10, 10.5]);
  assert.deepEqual(de(12, 14).map((e) => e.t), [12, 13]);
  assert.deepEqual(de(14, 18).map((e) => e.t), [14, 14.5]);
  assert.deepEqual([de(18, 20)[0].params.syllabe, de(20, 22)[0].params.syllabe], [0.5, 1]);
});

test('une valeur écoutée s’emploie comme durée (toutes, durée, syllabe) et comme note (notes, motif, sur, hauteur)', () => {
  const c = v2(`tempo 60
clinamen 0
à 0s verre motif la4 la4 do5 la4 mi5 toutes 0.5s
soit pouls = écoute pouls verre de 0s à 3s
soit ton = écoute hauteur verre de 0s à 3s
à 4s corde motif ré4 fa4 toutes pouls
à 6s orgue ton ré4 durée pouls×4
à 9s chœur « la la la » sur ton do5 syllabe pouls/2
à 12s pluie hauteur ton durée 2s
à 14s corde motif ton _ ton toutes pouls*2 durée pouls×0,5
possibles deux = la4 | do5
à 18s verre tire deux toutes pouls répète 3 température 0`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const de = (t0, t1) => c.evenements.filter((e) => e.t >= t0 && e.t < t1);
  assert.deepEqual(de(4, 6).map((e) => [e.t, e.notes[0].nom]), [[4, 'ré4'], [4.5, 'fa4']]);
  assert.deepEqual(de(6, 9).map((e) => [e.organe, e.dur, e.notes.map((n) => [n.nom, n.hz])]), [['orgue', 2, [['la4', 440], ['ré4', 293.6647679174076]]]]);
  const [choeur] = de(9, 12);
  assert.deepEqual([choeur.organe, choeur.params.syllabe, choeur.dur, choeur.notes.map((n) => n.nom)], ['choeur', 0.25, 0.75, ['la4', 'do5']]);
  const [pluie] = de(12, 14);
  assert.deepEqual([pluie.organe, pluie.params.hauteur.nom, pluie.params.hauteur.hz, pluie.dur], ['pluie', 'la4', 440, 2]);
  assert.deepEqual(de(14, 18).map((e) => [e.t, e.dur, e.notes[0].nom]), [[14, 0.25, 'la4'], [16, 0.25, 'la4']]);
  assert.deepEqual(de(18, 30).map((e) => [e.t, e.notes[0].nom]), [[18, 'la4'], [18.5, 'la4'], [19, 'la4']]);
  // Rien de la liaison ne reste sur les événements.
  assert.ok(c.evenements.every((e) => e.liees === undefined && e._ecrit === undefined && !JSON.stringify(e).includes('"soit"')));
  assert.equal(new Set(c.evenements.map((e) => e.id)).size, c.evenements.length);
});

test('une ligne « interroge » peut aller au pouls écouté ; les trois rôles posent toujours la même question', () => {
  const c = v2(`graine 3
tempérament 11 sur la3
clinamen 0
réseau élève = transpose neurones 8
à 0s verre motif 0° 4° 7° 4° toutes 0.6s
soit pouls = écoute pouls verre de 0s à 3s
à 4s corde interroge élève vues question toutes pouls×3 répète 4 époques 0→9 octave -1
à 4s verre interroge élève vues réponse toutes pouls×3 répète 4 époques 0→9
à 4s cloche interroge élève vues vérité toutes pouls×3 répète 4 époques 0→9 octave 1`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const pouls = ecoute(c, 'pouls').valeur;
  assert.ok(proche(pouls, 0.6));
  for (let k = 0; k < 4; k++) {
    const mesure = c.interrogations.filter((x) => proche(x.t, 4 + k * 3 * pouls));
    assert.deepEqual(mesure.map((x) => x.role), ['question', 'réponse', 'vérité']);
    assert.ok(mesure.every((x) => x.a === mesure[0].a && x.b === mesure[0].b && proche(x.pas, 3 * pouls)));
  }
  assert.equal(new Set(c.evenements.map((e) => e.id)).size, c.evenements.length);
});

test('écoute : l’identité d’une ligne est celle de ce qui est écrit — la valeur mesurée ne déplace ni tirage ni écart', () => {
  const partition = (pas) => `graine 99
clinamen 0.5
possibles éveil = ré5 ×5 | fa5 ×3 | la5 | _
à 0s verre motif la4 la4 la4 la4 la4 toutes ${pas}s dévie 0
soit pouls = écoute pouls verre de 0s à 4s
à 5s cloche tire éveil toutes pouls répète 16 température 1
à 5s corde motif ré4 fa4 la4 ré4 fa4 la4 toutes pouls`;
  const a = v2(partition(0.5));
  const b = v2(partition(0.4));
  assert.equal(a.ok && b.ok, true);
  assert.ok(proche(ecoute(a, 'pouls').valeur, 0.5) && proche(ecoute(b, 'pouls').valeur, 0.4));
  // Les instants suivent le pouls écouté…
  const cloche = (c) => c.evenements.filter((e) => e.organe === 'cloche');
  assert.notDeepEqual(a.tirages.map((t) => t.t), b.tirages.map((t) => t.t));
  assert.ok(proche(b.tirages[1].t - b.tirages[0].t, 0.4));
  // … mais les tirages, les identifiants et les écarts sont les mêmes.
  assert.deepEqual(a.tirages.map((t) => t.valeur), b.tirages.map((t) => t.valeur));
  assert.deepEqual(cloche(a).map((e) => e.id), cloche(b).map((e) => e.id));
  const corde = (c) => c.evenements.filter((e) => e.organe === 'corde');
  assert.deepEqual(corde(a).map((e) => [e.id, e.notes[0].cents, e.ecart.devie]), corde(b).map((e) => [e.id, e.notes[0].cents, e.ecart.devie]));
  assert.ok(corde(a).some((e) => e.ecart.devie));
  // Un commentaire, une ligne vide : rien ne bouge.
  const commente = v2(partition(0.5).replace('soit pouls', '# l’oreille\n\nsoit pouls'));
  assert.deepEqual(commente.evenements.map(({ ligne, ...e }) => e), a.evenements.map(({ ligne, ...e }) => e));
});

test('écoute : sous « mondes 2 » chaque monde s’écoute ; compiler deux fois le même arbre ne le modifie pas', () => {
  let differents = 0;
  for (let graine = 1; graine <= 12; graine++) {
    const c = v2(`mondes 2
graine ${graine}
clinamen 0.3
possibles éveil = ré5 ×5 | fa5 ×4 | la5 ×3
à 0s verre tire éveil toutes 0.5s répète 9 dévie 0
soit ton = écoute hauteur verre de 0s à 6s
à 7s orgue ton durée 2s dévie 0`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.deepEqual(c.ecoutes.map((x) => x.monde), ['A', 'B']); // sous « mondes 2 », chaque entrée de journal dit son monde (décision I3)
    const orgue = c.evenements.filter((e) => e.organe === 'orgue');
    if (c.ecoutes[0].valeur === c.ecoutes[1].valeur) {
      assert.deepEqual(orgue.map((e) => e.monde), [undefined]);
    } else {
      differents++;
      assert.deepEqual(orgue.map((e) => [e.monde, e.params.pan, e.notes[0].midi]), [['A', -0.85, c.ecoutes[0].valeur], ['B', 0.85, c.ecoutes[1].valeur]]);
    }
  }
  assert.ok(differents >= 1, 'au moins une graine où les deux mondes n’entendent pas la même hauteur');

  const arbre = parser(`langue 2\nclinamen 0\nà 0s verre motif la4 la4 do5 toutes 0.5s\nsoit pouls = écoute pouls de 0s à 2s\nsoit ton = écoute hauteur de 0s à 2s\nà 3s corde motif ton ré4 toutes pouls durée pouls×2`);
  const avant = JSON.stringify(arbre);
  const a = compiler(arbre);
  const b = compiler(arbre);
  assert.equal(JSON.stringify(arbre), avant);
  assert.deepEqual(b.evenements, a.evenements);
  assert.deepEqual(compiler(JSON.parse(avant)).evenements, a.evenements);
  assert.deepEqual(a.evenements.filter((e) => e.organe === 'corde').map((e) => [e.t, e.dur, e.notes[0].nom]), [[3, 1, 'la4'], [3.5, 1, 'ré4']]);
});

test('soit : erreurs dites à la ligne, en français ; rien n’est reconnu sans « langue 2 »', () => {
  const SOIT = 'soit pouls = écoute pouls de 0s à 3s';
  const TON = 'soit ton = écoute hauteur de 0s à 3s';
  const cas = [
    [`à 4s corde ré4 toutes pouls\n${SOIT}`, 2, /« pouls » est employée avant d’être liée \(son écoute est plus bas, ligne 3\)/],
    [`${SOIT}\nà 2s corde motif ré4 fa4 toutes pouls`, 3, /« pouls » n’est liée qu’à 0:03, à la fin de son écoute/],
    [`${SOIT}\nà 4s corde pouls`, 3, /« pouls » est une durée : elle s’écrit après « toutes », « durée » ou « syllabe »/],
    [`${SOIT}\nà 4s corde ré4 oubli pouls`, 3, /« pouls » est une durée/],
    [`${TON}\nà 4s corde motif ré4 fa4 toutes ton`, 3, /« ton » est une hauteur, pas une durée/],
    [`${TON}\nà 4s corde ton×2`, 3, /« ton » est une hauteur, pas une durée/],
    [`${SOIT}\nde 4s à 8s clinamen 0→1 durée pouls`, 3, /ne s’emploie que sur un organe qui sonne/],
    [`possibles deux = la4 | do5\n${TON}\nà 4s verre tire deux ton`, 4, /cette ligne a déjà sa source de notes/],
    ['soit la = écoute pouls de 0s à 3s', 2, /« la » ne peut pas nommer une valeur écoutée/],
    ['soit force = écoute pouls de 0s à 3s', 2, /distinct des notes, des paramètres et des mots de la langue/],
    ['soit verre = écoute pouls de 0s à 3s', 2, /ne peut pas nommer/],
    ['soit alto = écoute pouls de 0s à 3s', 2, /ne peut pas nommer/],
    ['soit 2x = écoute pouls de 0s à 3s', 2, /identifiant attendu/],
    [`mémoire air = la3 do4\n${SOIT.replace('pouls =', 'air =')}`, 3, /déjà déclaré « air »/],
    [`${SOIT}\n${SOIT}`, 3, /déjà déclaré « pouls »/],
    [`${SOIT}\nchoix pouls = a 1 | b 1`, 3, /déjà déclaré « pouls »/],
    ['soit pouls = écoute tempo de 0s à 3s', 2, /attendu « soit pouls = écoute pouls\|hauteur \[organe\] de <T1> à <T2> »/],
    ['soit pouls = mesure pouls de 0s à 3s', 2, /attendu « soit pouls = écoute/],
    ['soit pouls', 2, /attendu « soit pouls = écoute/],
    ['soit pouls = écoute pouls section de 0s à 3s', 2, /« section » n’est pas un organe qui sonne/],
    ['soit pouls = écoute pouls flûte de 0s à 3s', 2, /« flûte » n’est pas un organe qui sonne/],
    ['soit pouls = écoute pouls de 3s à 3s', 2, /avec T2 après T1/],
    ['soit pouls = écoute pouls verre de 0s', 2, /attendu « de <T1> à <T2> »/],
    [`${SOIT} toutes 1s`, 2, /« toutes » inattendu/],
    // Mots hérités de Object.prototype : ce ne sont ni des mesures ni des mots de durée.
    ['soit x = écoute constructor de 0s à 3s', 2, /attendu « soit x = écoute pouls\|hauteur/],
    [`${SOIT}\nà 4s orgue do4 constructor pouls`, 3, /« pouls » est une durée : elle s’écrit après/],
    [`${SOIT}\nà 4s orgue do4 toString pouls`, 3, /« pouls » est une durée/],
    // Le facteur d'une valeur écoutée est borné : ni durée nulle, ni durée infinie.
    [`${SOIT}\nà 4s corde ré4 toutes pouls×${'9'.repeat(320)}`, 3, /une valeur écoutée se multiplie ou se divise par un nombre de 1\/64 à 64/],
    [`${SOIT}\nà 4s corde ré4 durée pouls/${'9'.repeat(320)}`, 3, /de 1\/64 à 64/],
    [`${SOIT}\nà 4s chœur « la » syllabe pouls/1000000`, 3, /de 1\/64 à 64/],
    [`${SOIT}\nà 4s corde ré4 toutes pouls×0.01`, 3, /de 1\/64 à 64/],
    [`${SOIT}\nà 4s corde ré4 toutes pouls×0`, 3, /de 1\/64 à 64/],
    // Les mots du rappel ne nomment pas une valeur écoutée.
    ['soit transpose = écoute pouls de 0s à 3s', 2, /« transpose » ne peut pas nommer une valeur écoutée/],
    ['soit rétrograde = écoute hauteur de 0s à 3s', 2, /ne peut pas nommer/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
  }
  assert.equal(compiler('soit pouls = écoute pouls de 0s à 3s').ok, false);
  assert.match(compiler('soit pouls = écoute pouls de 0s à 3s').erreurs[0].message, /directive ou repère temporel inconnu « soit »/);
  assert.equal(compiler('à 0s verre la4').ecoutes, undefined);
  assert.deepEqual(v2('à 0s verre la4').ecoutes, []);
  // « Soit », avec une majuscule, est le même mot.
  assert.deepEqual(v2('clinamen 0\nà 0s verre motif la4 la4 la4 toutes 0.5s\nSoit pouls = écoute pouls de 0s à 2s\nà 3s corde ré4 toutes pouls répète 2').evenements.filter((e) => e.organe === 'corde').map((e) => e.t), [3, 3.5]);
  // Aux bornes du facteur : admis.
  const bornes = v2(`clinamen 0\nà 0s verre motif la4 la4 la4 toutes 0.5s\n${SOIT}\nà 4s corde ré4 toutes pouls×64 durée pouls×0.015625`);
  assert.equal(bornes.ok, true, JSON.stringify(bornes.erreurs));
  assert.deepEqual(bornes.evenements.filter((e) => e.organe === 'corde').map((e) => e.dur), [0.5 / 64]);
  // Un mot qui n'est pas une valeur écoutée garde son sort habituel.
  assert.match(v2(`${SOIT}\nà 4s corde ré4 toutes poulx`).erreurs[0].message, /durée invalide « poulx »/);
});

// I3 de la relecture. La partition se déroule aujourd'hui dans l'ordre du texte ; elle se déroulera dans l'ordre
// du temps (tri stable par instant). La règle d'emploi d'une valeur écoutée doit tenir dans les deux ordres.
const dansLOrdreDuTemps = (source) => {
  const arbre = parser('langue 2\n' + source);
  return compiler({ ...arbre, evenements: [...arbre.evenements].sort((a, b) => a.t - b.t) });
};

test('écoute : un emploi écrit à un cheveu sous la fin de l’écoute est posé à cette fin — dans l’ordre du texte comme dans celui du temps', () => {
  // Au tempo 100, « 6t » vaut 3,5999999999999996 s : un cheveu sous « 3.6s ».
  const source = `tempo 100
clinamen 0
à 0s verre motif la4 la4 la4 toutes 1s
soit pouls = écoute pouls de 0s à 3.6s
à 6t corde ré4 toutes pouls répète 3
à 8s orgue la3`;
  assert.ok(6 * (60 / 100) < 3.6);
  for (const c of [v2(source), dansLOrdreDuTemps(source)]) {
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.deepEqual(c.avertissements, []);
    assert.deepEqual(c.evenements.map((e) => [e.organe, e.t]), [['verre', 0], ['verre', 1], ['verre', 2], ['corde', 3.6], ['corde', 4.6], ['corde', 5.6], ['orgue', 8]]);
  }
  // La frontière, dans les deux ordres : à l'instant exact, admis ; un millionième de seconde plus tôt, refusé.
  const bord = (instant) => `clinamen 0\nà 0s verre motif la4 do5 toutes 0.5s\nsoit ton = écoute hauteur de 0s à 1s\nà ${instant} orgue ton`;
  for (const compilerAinsi of [v2, dansLOrdreDuTemps]) {
    const juste = compilerAinsi(bord('1s'));
    assert.equal(juste.ok, true, JSON.stringify(juste.erreurs));
    assert.deepEqual(juste.evenements.filter((e) => e.organe === 'orgue').map((e) => [e.t, e.notes[0].nom]), [[1, 'la4']]);
    const avant = compilerAinsi(bord('0.999999s'));
    assert.equal(avant.ok, false);
    assert.match(avant.erreurs[0].message, /^ligne 5 : « ton » n’est liée qu’à 0:01, à la fin de son écoute : cette ligne commence avant$/);
  }
});

test('écoute : une ligne dont la valeur n’est pas liée quand le compilateur l’atteint n’est jamais tue', () => {
  // Cas hors de portée du texte (la règle d'emploi l'interdit) : un arbre dont l'écoute a été déplacée après son
  // emploi — en fin de liste, et à un instant postérieur, pour que le cas tienne dans l'ordre du texte comme dans
  // l'ordre du temps.
  const arbre = parser('langue 2\nclinamen 0\nà 0s verre motif la4 la4 la4 toutes 1s\nsoit pouls = écoute pouls de 0s à 3s\nà 4s corde ré4 toutes pouls répète 3\nà 8s orgue la3');
  assert.equal(arbre.ok, true, JSON.stringify(arbre.erreurs));
  const ecoute = arbre.evenements.find((e) => e.organe === 'ecoute');
  const deplace = [...arbre.evenements.filter((e) => e !== ecoute), { ...ecoute, t: 9 }];
  for (const evenements of [deplace, [...deplace].sort((a, b) => a.t - b.t)]) {
    const c = compiler({ ...arbre, evenements });
    assert.equal(c.ok, true);
    assert.deepEqual(c.evenements.map((e) => e.organe), ['verre', 'verre', 'verre', 'orgue']);
    assert.deepEqual(c.avertissements, [{ ligne: 5, message: 'ligne 5 : « pouls » n’est pas encore liée quand cette ligne est atteinte : la ligne n’est pas jouée' }]);
    assert.deepEqual(c.ecoutes.map((x) => [x.nom, x.valeur]), [['pouls', 1]], 'l’écoute, elle, a bien lieu');
  }
});

// Ce que la relecture a montré non défendu : égalités, bornes exactes, événements muets, identité, avertissements.

test('écoute hauteur : à égalité la plus grave l’emporte, quel que soit l’ordre où les notes arrivent', () => {
  assert.equal(mesurerHauteur([62, 60], null).valeur, 60);
  assert.equal(mesurerHauteur([60, 62], null).valeur, 60);
  assert.equal(mesurerHauteur([67, 62, 60, 67, 60, 62], null).valeur, 60);
  assert.equal(mesurerHauteur([67, 62, 67, 60], null).valeur, 67);
  for (const motif of ['ré4 do4', 'do4 ré4']) {
    assert.equal(ecoute(v2(`clinamen 0\nà 0s verre motif ${motif} toutes 0.5s\nsoit ton = écoute hauteur de 0s à 2s`), 'ton').note, 'do4');
  }
});

test('écoute pouls : deux attaques à trente millisecondes sont deux attaques ; plus près, une seule', () => {
  assert.deepEqual(mesurerPouls([0, 0.03], 60), { valeur: 0.03, attaques: 2, repli: false });
  // Trente millisecondes écrites ailleurs que depuis zéro : 2,03 − 2 vaut 0,02999… en virgule flottante.
  assert.equal(mesurerPouls([2, 2.03], 60).attaques, 2);
  assert.equal(mesurerPouls([1.2, 1.23, 1.26], 60).attaques, 3);
  assert.deepEqual(mesurerPouls([0, 0.029], 60), { valeur: 1, attaques: 1, repli: true });
  assert.equal(mesurerPouls([2, 2.0299], 60).attaques, 1);
});

test('écoute : une fenêtre s’arrête à sa fin, même écrite en battements ; une pensée ou une section ne sont pas des attaques', () => {
  // Au tempo 150, « 3t » vaut 1,2000000000000002 s : une attaque écrite à 1.2s n'est pas dans la fenêtre [0, 3t[.
  const bord = v2('tempo 150\nclinamen 0\nà 0s verre la4\nà 0.4s verre la4\nà 1.2s verre la4\nsoit battue = écoute pouls de 0s à 3t');
  assert.deepEqual([ecoute(bord, 'battue').attaques, ecoute(bord, 'battue').valeur], [2, 0.4]);
  const muets = v2('tempo 60\nclinamen 0\nsection « Un »\nà 0s verre la4\nà 0.3s pensée « pause »\nà 0.5s section « Deux »\nà 1s verre la4\nsoit battue = écoute pouls de 0s à 2s');
  assert.equal(muets.ok, true, JSON.stringify(muets.erreurs));
  assert.deepEqual([ecoute(muets, 'battue').attaques, ecoute(muets, 'battue').valeur], [2, 1]);
});

test('écoute : une réponse du réseau jouée au pouls écouté garde son tirage quand le pouls mesuré change', () => {
  // La faute « ID » de la relecture, telle quelle : l'identité de la réponse d'une ligne LIÉE hachait la durée mesurée.
  const classe = (pas) => v2(`graine 7
clinamen 0
tempérament 11 sur la3
réseau élève = transpose neurones 8
à 0s corde motif 0° 1° 0° 1° toutes ${pas}s
soit pouls = écoute pouls de 0s à 2s
à 3s verre interroge élève vues réponse toutes 0.9s répète 8 époques 0 température 2 durée pouls`);
  const [lent, vif] = [classe(0.6), classe(0.4)];
  assert.equal(lent.ok && vif.ok, true);
  assert.deepEqual([ecoute(lent, 'pouls').valeur, ecoute(vif, 'pouls').valeur], [0.6, 0.4]);
  const reponses = (c) => c.interrogations.map((x) => [x.t, x.a, x.b, x.repondu, x.id]);
  assert.equal(reponses(lent).length, 8);
  assert.deepEqual(reponses(vif), reponses(lent));
  // Seule la durée des notes a changé.
  const durees = (c) => [...new Set(c.evenements.filter((e) => e.organe === 'verre').map((e) => e.dur))];
  assert.deepEqual([durees(lent), durees(vif)], [[0.6], [0.4]]);
});

test('écoute : l’identité d’une ligne liée ne hache aucune fréquence ; ses avertissements s’ajoutent à ceux de la lecture', () => {
  const arbre = parser('langue 2\nclinamen 0\nà 0s verre motif la4 do4 toutes 0.5s\nsoit pouls = écoute pouls de 0s à 1s\nà 2s corde la4 durée pouls');
  const autre = structuredClone(arbre);
  // La fréquence d'une note peut différer du dernier bit d'un moteur à l'autre : elle n'entre pas dans l'identité.
  autre.evenements.at(-1).notes[0].hz += 1e-9;
  assert.equal(compiler(autre).evenements.at(-1).id, compiler(arbre).evenements.at(-1).id);
  // Un avertissement de la lecture (paramètre inconnu) et un de l'écoute (repli) : les deux sont dits.
  const c = v2('à 0s verre la4 inconnu 1\nsoit ton = écoute hauteur corde de 0s à 1s');
  assert.deepEqual(c.avertissements.map((a) => a.ligne), [2, 3]);
  assert.match(c.avertissements[0].message, /paramètre inconnu « inconnu »/);
  assert.match(c.avertissements[1].message, /aucune note/);
});
