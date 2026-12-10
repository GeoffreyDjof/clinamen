import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { parserNote } from '../src/solfege.js';
import { ressemblance, resumer } from '../src/langue/souvenir.js';

const v2 = (source) => compiler('langue 2\n' + source);
const notes = (texte) => texte.split(' ').map((x) => (x === '_' ? null : parserNote(x)));
const MEMOIRES = `mémoire thème = ré4 fa4 la4 sol4 mi4 ré4
mémoire ombre = ré4 mib4 lab4 sol4 mi4 réb4
mémoire marche = la2 mi3 la2 mi3 la2 mi3`;

test('ressemblance : un indice contenu vaut 1 ; elle décroît avec l’écart ; les silences sont ignorés', () => {
  const theme = notes('ré4 fa4 _ la4 sol4');
  assert.equal(ressemblance(notes('fa4 la4'), theme), 1);
  assert.ok(Math.abs(ressemblance(notes('fa4 lab4'), theme) - (1 + Math.exp(-0.5)) / 2) < 1e-12);
  assert.ok(ressemblance(notes('do2 do2'), theme) < 1e-6);
  assert.ok(ressemblance(notes('fa4 la4'), theme) > ressemblance(notes('fa4 la4'), notes('ré4 mib4 lab4 sol4')));
});

test('rappelle ~ : netteté haute, le souvenir le plus ressemblant revient exact', () => {
  const c = v2(`clinamen 0\n${MEMOIRES}\nà 0s corde rappelle ~ fa4 la4 netteté 40 toutes 0.5s`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.evenements.map((e) => e.notes[0].midi), [62, 65, 69, 67, 64, 62]);
  assert.ok(c.evenements.every((e) => e.rappel === 'thème'));
  assert.equal(c.rappels[0].dominant, 'thème');
  assert.equal(c.rappels[0].fidelite, 1);
  assert.ok(c.evenements[0].attention.find((a) => a.memoire === 'thème').poids > 0.999);
});

test('rappelle ~ : netteté moyenne, une chimère — chaque position vient d’un souvenir, selon softmax(netteté · ressemblance)', () => {
  let deTheme = 0;
  let total = 0;
  let poidsTheme = null;
  for (let g = 1; g <= 300; g++) {
    const c = v2(`graine ${g}\nclinamen 0\n${MEMOIRES}\nà 0s corde rappelle ~ fa4 la4 netteté 2 toutes 0.5s`);
    const r = c.rappels[0];
    poidsTheme = r.poids.find((a) => a.memoire === 'thème').poids;
    deTheme += r.fidelite * 6;
    total += 6;
  }
  // thème ressemble à 1 ; ombre à (e^-2 + e^-0.5)/2 ≈ 0,37 (fa4 sur mib4, la4 sur lab4) ; marche à ≈ 0 → poids softmax attendus
  const sOmbre = (Math.exp(-2) + Math.exp(-0.5)) / 2;
  const attendu = 1 / (1 + Math.exp(2 * (sOmbre - 1)) + Math.exp(2 * (0 - 1)));
  assert.ok(Math.abs(poidsTheme - attendu) < 0.01, `poids du thème ${poidsTheme} contre ${attendu}`);
  const f = deTheme / total;
  assert.ok(Math.abs(f - poidsTheme) < 0.04, `part venue du thème ${f.toFixed(3)} contre ${poidsTheme.toFixed(3)}`);
  assert.ok(f < 0.75 && f > 0.4);
});

test('rappelle ~ : netteté nulle, tous les souvenirs se valent', () => {
  const c = v2(`clinamen 0\n${MEMOIRES}\nà 0s corde rappelle ~ fa4 la4 netteté 0 toutes 0.5s`);
  assert.ok(c.rappels[0].poids.every((a) => Math.abs(a.poids - 1 / 3) < 1e-12));
  assert.ok(Math.abs(c.rappels[0].entropie - Math.log2(3)) < 1e-9);
});

test('oubli : un souvenir ravivé récemment l’emporte sur un souvenir aussi ressemblant mais ancien', () => {
  const corps = `clinamen 0\nmémoire aube = do4 mi4 sol4\nmémoire soir = do4 mi4 sol#4\nà 0s verre rappelle aube toutes 1s\nà 58s verre rappelle soir toutes 1s\n`;
  const sans = v2(corps + 'à 60s corde rappelle ~ do4 mi4 netteté 3 toutes 1s');
  const avec = v2(corps + 'à 60s corde rappelle ~ do4 mi4 netteté 3 oubli 10s toutes 1s');
  const p = (c, nom) => c.rappels[0].poids.find((a) => a.memoire === nom).poids;
  assert.ok(Math.abs(p(sans, 'aube') - 0.5) < 1e-9);
  assert.ok(p(avec, 'soir') > 0.99, `soir ${p(avec, 'soir')}`);
});

test('résumé : il reste la première, la dernière, la plus haute, la plus basse ; le rythme est gardé', () => {
  const motif = notes('ré4 fa4 la4 do5 si4 sol4 mi4 do4 ré4');
  const r = resumer(motif, 4 / 9);
  assert.equal(r.length, 9);
  assert.deepEqual(r.map((n) => (n ? n.nom : '_')), ['ré4', '_', '_', 'do5', '_', '_', '_', 'do4', 'ré4']);
  assert.equal(resumer(motif, 1), motif);
  assert.equal(resumer(motif, 0.01).filter(Boolean).length, 1);
  const c = v2(`clinamen 0\nmémoire vol = ré4 fa4 la4 do5 si4 sol4 mi4 do4 ré4\nà 0s corde rappelle vol toutes 1s résumé 0.44`);
  assert.deepEqual(c.evenements.map((e) => [e.t, e.notes[0].nom]), [[0, 'ré4'], [3, 'do5'], [7, 'do4'], [8, 'ré4']]);
});

test('mémoire captée : ce qui a réellement sonné, écarts compris, redevient une mémoire que l’on rappelle', () => {
  const c = v2(`graine 7\nclinamen 0.6\nà 0s corde motif ré4 fa4 _ la4 toutes 0.5s\nà 0s verre motif do6 do6 do6 do6 toutes 0.5s dévie 0\nmémoire trace = écoute corde de 0s à 2s toutes 0.5s\nà 4s cloche rappelle trace toutes 0.5s dévie 0\nà 8s cloche rappelle trace rétrograde transpose 12 toutes 0.5s dévie 0`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.captures, [{ nom: 'trace', t: 2, notes: 3, pas: 4 }]);
  const corde = c.evenements.filter((e) => e.organe === 'corde');
  const cloche = c.evenements.filter((e) => e.organe === 'cloche' && e.t < 7.9);
  assert.equal(cloche.length, 3);
  // Les hauteurs captées sont celles qui ont été jouées, écart compris (au cent près), et non celles qui étaient écrites
  corde.forEach((e, i) => assert.ok(Math.abs(cloche[i].notes[0].midi - e.notes[0].midi) < 1e-9));
  assert.ok(corde.some((e) => e.notes[0].devie), 'au moins une note de corde a dévié');
  assert.deepEqual(cloche.map((e) => Math.round((e.t - 4) * 2)), [0, 1, 3]);
  const retro = c.evenements.filter((e) => e.organe === 'cloche' && e.t >= 7.9);
  assert.deepEqual(retro.map((e) => Math.round((e.t - 8) * 2)), [0, 2, 3]);
  assert.ok(Math.abs(retro[0].notes[0].midi - (corde[2].notes[0].midi + 12)) < 1e-9);
  assert.equal(new Set(c.evenements.map((e) => e.id)).size, c.evenements.length);
});

test('mémoire captée : une ligne qui rappelle avant la capture se tait ; le rappel par ressemblance voit les mémoires captées', () => {
  const c = v2(`clinamen 0\nmémoire thème = ré4 fa4 la4\nà 0s corde motif do5 mi5 sol5 toutes 1s\nmémoire écho = écoute de 0s à 3s toutes 1s\nà 4s verre rappelle ~ do5 mi5 netteté 30 toutes 1s\nà 1s cloche rappelle ~ do5 mi5 netteté 30 toutes 1s\nà 2s orgue rappelle écho`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  // Avant la fin de l'écoute (3 s), « écho » n'existe pas : le rappel direct se tait et le dit ; le rappel par
  // ressemblance ne trouve que « thème »
  assert.deepEqual(c.evenements.filter((e) => e.organe === 'orgue'), []);
  assert.ok(c.avertissements.some((a) => a.ligne === 8 && /la mémoire « écho » n’est pas encore captée à cet instant : la ligne se tait/.test(a.message)), JSON.stringify(c.avertissements));
  assert.deepEqual(c.evenements.filter((e) => e.organe === 'cloche').map((e) => e.notes[0].nom), ['ré4', 'fa4', 'la4']);
  const [avant, apres] = [...c.rappels].sort((a, b) => a.t - b.t);
  assert.deepEqual([avant.t, avant.dominant, avant.poids.map((p) => p.memoire)], [1, 'thème', ['thème']]);
  // Après elle, le rappel par ressemblance la voit
  assert.deepEqual(c.evenements.filter((e) => e.organe === 'verre').map((e) => e.notes[0].midi), [72, 76, 79]);
  assert.deepEqual([apres.t, apres.dominant], [4, 'écho']);
});

test('souvenir : erreurs dites à la ligne, en français', () => {
  const cas = [
    ['mémoire a = ré4 fa4\nà 0s corde rappelle ~ netteté 3', 3, /attend un indice/],
    ['mémoire a = ré4 fa4\nà 0s batterie rappelle ~ ré4', 3, /rappel se joue/],
    ['mémoire a = écoute de 4s à 2s', 2, /attendu « écoute/],
    ['mémoire a = écoute de 0s à 2s toutes 0.01s', 2, /64 pas au plus/],
    ['mémoire a = écoute de 0s à 2s\nmémoire a = ré4', 3, /déjà déclaré/],
    ['mémoire a = écoute de 0s à 2s\nà 3s corde rappelle a la4', 3, /seule source/],
    ['mémoire a = ré4 fa4\nà 0s corde rappelle ~ ré4 oubli zéro', 3, /durée invalide/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
  }
});

test('mémoire captée : un pas ou une fenêtre qui n’est pas un nombre fini se refuse à la ligne — jamais d’exception hors du compilateur', () => {
  const infini = '9'.repeat(309);
  const cas = [
    // « tempo » sans valeur : l'état d'une partition en cours de frappe. Le pas implicite d'une écoute en dépendait.
    ['tempo\nmémoire trace = écoute de 0s à 2s\nà 0s corde la4', 2, /tempo invalide/],
    ['à 0s tempo\nmémoire trace = écoute de 0s à 2s\nà 0s corde la4', 2, /tempo invalide/],
    [`mémoire trace = écoute de 0s à ${infini}s toutes ${infini}s\nà 0s corde la4`, 2, /mémoire captée « trace »/],
    [`mémoire trace = écoute de 0s à 2s toutes ${infini}s\nà 0s corde la4`, 2, /pas invalide/],
    [`mémoire trace = écoute de 0s à ${infini}s\nà 0s corde la4`, 2, /mémoire captée « trace »/],
    [`mémoire trace = écoute de ${infini}s à ${infini}s\nà 0s corde la4`, 2, /mémoire captée « trace »/],
  ];
  for (const [source, ligne, motif] of cas) {
    let res;
    assert.doesNotThrow(() => { res = v2(source); }, source.slice(0, 60));
    assert.equal(res.ok, false, source.slice(0, 60));
    assert.equal(res.erreurs[0].ligne, ligne, source.slice(0, 60));
    assert.match(res.erreurs[0].message, motif, source.slice(0, 60));
  }
  // Une fenêtre plus courte qu'un demi-pas reste une écoute d'un pas
  const court = v2('clinamen 0\nà 0s corde la4\nmémoire trace = écoute de 0s à 0.2s toutes 1s\nà 2s verre rappelle trace');
  assert.equal(court.ok, true, JSON.stringify(court.erreurs));
  assert.deepEqual(court.captures.map((x) => [x.nom, x.t, x.pas]), [['trace', 0.2, 1]]);
  // La première langue n'est pas touchée : « tempo » nu y reste ce qu'il était
  assert.equal(compiler('tempo\nà 0s corde la4').ok, true);
  assert.equal(compiler('à 0s tempo\nà 0s corde la4').ok, true);
});

test('oubli : un oubli très court devant l’âge ne détraque pas les poids — le souvenir le plus ressemblant domine encore, même si plus rien n’en revient', () => {
  // Tous les poids s'effondraient à zéro (exp(−800)) : 0/0, et c'était la mémoire la moins ressemblante qui dominait.
  const c = v2('clinamen 0\nmémoire proche = do4\nmémoire loin = la5\nà 8s verre rappelle ~ do4 netteté 50 oubli 0.01s');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const r = c.rappels[0];
  assert.equal(r.dominant, 'proche');
  assert.ok(r.poids.every((x) => Number.isFinite(x.poids)), JSON.stringify(r.poids));
  assert.ok(Math.abs(r.poids.reduce((somme, x) => somme + x.poids, 0) - 1) < 1e-12);
  assert.equal(r.fidelite, 1);
  // Depuis que l'oubli efface (exp(−âge / oubli) par position), une mémoire de 8 s devant une fenêtre de 0,01 s ne rend
  // plus rien : avant, ce test attendait ici la note « do4 ». Les poids, eux, disent toujours qui aurait répondu.
  assert.deepEqual(c.evenements.map((e) => e.notes[0].nom), []);
  assert.deepEqual([r.oubliees, r.notes], [1, 0]);
  // La même question posée à une mémoire que l'on vient de raviver : c'est bien « do4 » qui répond
  const frais = v2('clinamen 0\nmémoire proche = do4\nmémoire loin = la5\nà 8s corde rappelle proche\nà 8s verre rappelle ~ do4 netteté 50 oubli 0.01s');
  assert.deepEqual(frais.evenements.filter((e) => e.organe === 'verre').map((e) => e.notes[0].nom), ['do4']);
  // À âge égal l'oubli ne départage rien : même loi qu'un oubli long
  const long = v2('clinamen 0\nmémoire proche = do4\nmémoire loin = la5\nà 8s verre rappelle ~ do4 netteté 50 oubli 100s');
  assert.ok(Math.abs(long.rappels[0].poids[0].poids - r.poids[0].poids) < 1e-12);
});

test('oubli : une mémoire tirée est ravivée comme une mémoire rappelée ; « résumé » vaut aussi sur un tirage', () => {
  const corps = (ligne) => `clinamen 0\nmémoire aube = do4 mi4 sol4\nmémoire soir = do4 mi4 sol#4\npossibles phrase = soir ×9 | aube\nà 0s verre rappelle aube toutes 1s\n${ligne}\nà 60s corde rappelle ~ do4 mi4 netteté 3 oubli 10s toutes 1s`;
  const p = (c, nom) => c.rappels[0].poids.find((a) => a.memoire === nom).poids;
  const rappelee = v2(corps('à 55s verre rappelle soir toutes 1s'));
  const tiree = v2(corps('à 55s verre tire phrase toutes 1s température 0'));
  assert.ok(p(rappelee, 'soir') > 0.98);
  assert.equal(p(tiree, 'soir'), p(rappelee, 'soir'), 'tirée ou rappelée, « soir » a le même âge');
  // Le fantôme d'une mémoire non tirée ne ravive rien : « aube », murmurée par le halo, garde son âge
  const halo = v2(corps('à 55s verre tire phrase toutes 1s température 1 halo 1'));
  assert.equal(halo.tirages[0].valeur, 'soir');
  assert.ok(halo.evenements.some((e) => e.halo && e.rappel === 'aube'));
  assert.equal(p(halo, 'aube'), p(tiree, 'aube'));
  // « résumé » sur un tirage : la mémoire tirée est résumée, et le mot ne reste pas dans l'événement
  const resume = v2('clinamen 0\nmémoire vol = ré4 fa4 la4 do5 si4 sol4 mi4 do4 ré4\npossibles phrase = vol ×9 | vol rétrograde\nà 0s corde tire phrase toutes 1s température 0 résumé 0.44');
  assert.deepEqual(resume.evenements.map((e) => [e.t, e.notes[0].nom]), [[0, 'ré4'], [3, 'do5'], [7, 'do4'], [8, 'ré4']]);
  assert.ok(resume.evenements.every((e) => !('resume' in e.params)));
});

test('oubli : un tirage à venir ne ravive pas sa mémoire avant son instant — une ligne « répète » ou deux lignes, la même pièce', () => {
  // « a » est tirée à 0 s et à 10 s (deux notes au pas de 5 s) : en une ligne qui répète, ou en deux lignes.
  const UNE = 'à 0s corde tire p toutes 5s répète 2 température 0';
  const DEUX = 'à 0s corde tire p toutes 5s température 0\nà 10s corde tire p toutes 5s température 0';
  const piece = (tirages, suite) => {
    const c = v2(`graine 1\nclinamen 0\nmémoire a = do4 mi4\nmémoire b = do4 sol4\nmémoire c = do4 la4\npossibles p = a ×9 | _\n${tirages}\n${suite}`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.deepEqual(c.tirages.map((x) => [x.t, x.valeur]), [[0, 'a'], [10, 'a']]);
    return {
      evenements: c.evenements.map((e) => [e.t, e.organe, e.notes[0].nom]),
      rappels: c.rappels.map((r) => ({ t: r.t, dominant: r.dominant, poids: Object.fromEntries(r.poids.map((x) => [x.memoire, x.poids])) })),
    };
  };
  const proche = (x, attendu) => assert.ok(Math.abs(x - attendu) < 1e-9, `${x} au lieu de ${attendu}`);

  // Entre les deux tirages : à 5 s, « a » a 5 s (tirée à 0 s), « b » 2 s (rappelée à 3 s), « c » 5 s (jamais ravivée).
  const entre = 'à 3s corde rappelle b\nà 5s verre rappelle ~ do4 netteté 0 oubli 1s toutes 0.5s';
  const une = piece(UNE, entre);
  assert.equal(une.rappels[0].dominant, 'b');
  proche(une.rappels[0].poids.b, 1 / (1 + 2 * Math.exp(-3)));
  assert.equal(une.rappels[0].poids.a, une.rappels[0].poids.c, 'à 5 s, « a » n’est pas plus fraîche que « c »');
  assert.deepEqual(une, piece(DEUX, entre));

  // Après le dernier tirage, son réveil compte ; et celui d'une autre ligne, déroulée après le long tirage mais plus
  // tôt dans le temps, ne l'efface pas : à 12 s, « a » a 2 s (tirée à 10 s — et non 9 s, rappelée à 3 s), « b » 1 s,
  // « c » 12 s.
  const apres = 'à 3s corde rappelle a\nà 11s corde rappelle b\nà 12s verre rappelle ~ do4 netteté 0 oubli 1s toutes 0.5s';
  const tard = piece(UNE, apres);
  assert.equal(tard.rappels[0].dominant, 'b');
  proche(tard.rappels[0].poids.a, 1 / (1 + Math.E + Math.exp(-10)));
  assert.deepEqual(tard, piece(DEUX, apres));
});

test('mémoire captée : la fenêtre est celle qui est écrite — de T1 compris à T2 exclu —, sur l’instant écrit des notes', () => {
  const capte = (source, nom = 'f') => {
    const c = v2('clinamen 0\n' + source + `\nà 9s verre rappelle ${nom} toutes 1s`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    return c.evenements.filter((e) => e.organe === 'verre').map((e) => e.notes[0].nom);
  };
  // « de 1s à 2s » : la note de 0,75 s est avant la fenêtre, celle de 1,8 s est dedans
  assert.deepEqual(capte('à 0.75s corde do4\nà 1.8s corde mi4\nmémoire f = écoute de 1s à 2s toutes 1s'), ['mi4']);
  // la note posée sur T1 est entendue ; une note d'avant ne prend pas sa place
  assert.deepEqual(capte('à 0.6s corde do4\nà 1s corde mi4\nmémoire f = écoute de 1s à 1.2s toutes 1s'), ['mi4']);
  // T2 est exclu, l'instant juste avant est inclus (au dernier pas)
  assert.deepEqual(capte('à 1s corde do4\nà 2.9s corde mi4\nà 3s corde sol4\nmémoire f = écoute de 1s à 3s toutes 1s'), ['do4', 'mi4']);
  // à égale distance d'un pas : la plus proche de son instant ; rien avant T1
  assert.deepEqual(capte('à 0.9s corde si3\nà 1.1s corde do4\nà 1.4s corde ré4\nmémoire f = écoute de 1s à 2s toutes 1s'), ['do4']);

  // Les écarts de temps du clinamen ne font ni sortir une note écrite dans la fenêtre, ni entrer une note écrite dehors
  for (let graine = 1; graine <= 24; graine++) {
    const c = v2(`graine ${graine}\nclinamen 2\nà 1.5s corde si3\nà 2s corde motif do4 ré4 mi4 fa4 toutes 0.5s\nà 4s corde sol4\nmémoire m = écoute corde de 2s à 4s toutes 0.5s`);
    assert.deepEqual(c.captures.map((x) => [x.notes, x.pas]), [[4, 4]], `graine ${graine}`);
  }
});

// ------------------------------------------------------------------------------------- l'oubli efface

// Un souvenir de six notes, jamais ravivé, interrogé à l'instant « age » avec la fenêtre « oubli ».
const interroger = (graine, age, oubli, suite = '') =>
  v2(`graine ${graine}\nclinamen 0\nmémoire thème = ré4 fa4 la4 sol4 mi4 ré4\nà ${age}s corde rappelle ~ ré4 fa4 la4 netteté 40 oubli ${oubli}s toutes 0.5s${suite}`);
const THEME = [62, 65, 69, 67, 64, 62];

test('oubli : chaque position du souvenir ne survit qu’avec la probabilité exp(−âge / oubli) — le rappel revient troué, à sa place', () => {
  let rendues = 0;
  let trouees = 0;
  for (let g = 1; g <= 300; g++) {
    const c = interroger(g, 10, 10);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.equal(c.avertissements.length, 0, JSON.stringify(c.avertissements));
    // Ce qui reste est à sa place et à sa hauteur : l'oubli fait des trous, il ne resserre pas le souvenir
    for (const e of c.evenements) assert.equal(e.notes[0].midi, THEME[Math.round((e.t - 10) / 0.5)], `graine ${g}`);
    rendues += c.evenements.length;
    if (c.evenements.length < 6) trouees++;
    // Le journal dit ce qui a été effacé et ce qui est rendu
    assert.equal(c.rappels[0].notes, c.evenements.length, `graine ${g}`);
    assert.equal(c.rappels[0].oubliees, 6 - c.evenements.length, `graine ${g}`);
    assert.equal(c.rappels[0].dominant, 'thème');
  }
  const part = rendues / 1800;
  assert.ok(Math.abs(part - Math.exp(-1)) < 0.04, `part rendue ${part.toFixed(3)} contre ${Math.exp(-1).toFixed(3)}`);
  assert.ok(trouees > 280, `${trouees} rappels troués sur 300`);
});

test('oubli : une fenêtre longue devant l’âge rend le souvenir entier ; un souvenir que l’on vient de raviver aussi', () => {
  for (let g = 1; g <= 60; g++) {
    const long = interroger(g, 10, 10000000);
    assert.deepEqual(long.evenements.map((e) => e.notes[0].midi), THEME, `graine ${g}`);
    assert.equal(long.rappels[0].oubliees, 0);
    // Ravivé à 10 s par un rappel écrit, interrogé au même instant : son âge est nul, rien ne peut être effacé
    const frais = v2(`graine ${g}\nclinamen 0\nmémoire thème = ré4 fa4 la4 sol4 mi4 ré4\nà 10s verre rappelle thème toutes 0.5s\nà 10s corde rappelle ~ ré4 fa4 la4 netteté 40 oubli 0.01s toutes 0.5s`);
    assert.deepEqual(frais.evenements.filter((e) => e.organe === 'corde').map((e) => e.notes[0].midi), THEME, `graine ${g}`);
  }
});

test('oubli : une fenêtre très courte devant l’âge — rien ne répond ; la ligne ne joue rien, sans avertissement, et le journal le dit', () => {
  for (let g = 1; g <= 40; g++) {
    const c = interroger(g, 8, 0.01);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.equal(c.avertissements.length, 0, JSON.stringify(c.avertissements));
    assert.equal(c.evenements.filter((e) => e.notes?.length).length, 0, `graine ${g}`);
    assert.equal(c.rappels.length, 1);
    assert.equal(c.rappels[0].notes, 0);
    assert.equal(c.rappels[0].oubliees, 6);
    assert.equal(c.rappels[0].dominant, 'thème');
  }
});

test('oubli : un rappel resté sans réponse ne ravive rien — la question suivante trouve le souvenir aussi vieux', () => {
  // À 50 s, la fenêtre de 0,01 s ne rend rien. À 60 s, fenêtre de 20 s : si la question de 50 s avait ravivé le thème,
  // il aurait 10 s (survie 0,61) ; il en a 60 (survie 0,05).
  let rendues = 0;
  let temoins = 0;
  for (let g = 1; g <= 200; g++) {
    const vide = interroger(g, 50, 0.01, '\nà 60s verre rappelle ~ ré4 fa4 la4 netteté 40 oubli 20s toutes 0.5s');
    assert.equal(vide.rappels[0].notes, 0);
    rendues += vide.rappels[1].notes;
    // Témoin : la même partition, où la question de 50 s reçoit une réponse (fenêtre longue) et ravive le thème
    const repondu = interroger(g, 50, 10000000, '\nà 60s verre rappelle ~ ré4 fa4 la4 netteté 40 oubli 20s toutes 0.5s');
    temoins += repondu.rappels[1].notes;
  }
  assert.ok(Math.abs(rendues / 1200 - Math.exp(-3)) < 0.03, `sans réponse à 50 s : ${(rendues / 1200).toFixed(3)} contre ${Math.exp(-3).toFixed(3)}`);
  assert.ok(Math.abs(temoins / 1200 - Math.exp(-0.5)) < 0.05, `avec réponse à 50 s : ${(temoins / 1200).toFixed(3)} contre ${Math.exp(-0.5).toFixed(3)}`);
});

test('oubli : chaque position meurt à l’âge de la mémoire dont elle vient ; « résumé » s’applique à ce qui reste', () => {
  // Deux mémoires également ressemblantes ; « aube » a 60 s, « soir » vient d'être ravivée (âge 2 s). Fenêtre de 10 s :
  // « soir » répond (poids relatif), et ses positions survivent à exp(−0,2) = 0,82.
  let deSoir = 0;
  for (let g = 1; g <= 200; g++) {
    const c = v2(`graine ${g}\nclinamen 0\nmémoire aube = do4 mi4 sol4 si4\nmémoire soir = do4 mi4 sol#4 la4\nà 0s verre rappelle aube toutes 1s\nà 58s verre rappelle soir toutes 0.25s\nà 60s corde rappelle ~ do4 mi4 netteté 3 oubli 10s toutes 1s`);
    deSoir += c.evenements.filter((e) => e.organe === 'corde').length;
  }
  assert.ok(Math.abs(deSoir / 800 - Math.exp(-0.2)) < 0.04, `part rendue ${(deSoir / 800).toFixed(3)} contre ${Math.exp(-0.2).toFixed(3)}`);
  // « résumé » ne garde qu'une part de ce que l'oubli a laissé : jamais plus de notes qu'il n'en reste, une au moins s'il en reste
  for (let g = 1; g <= 60; g++) {
    const c = interroger(g, 10, 10, ' résumé 0.5');
    const r = c.rappels[0];
    const restent = 6 - r.oubliees;
    assert.equal(r.notes, restent === 0 ? 0 : Math.max(1, Math.ceil(0.5 * restent - 1e-9)), `graine ${g} : ${restent} restent`);
    assert.equal(c.evenements.length, r.notes);
  }
});

test('oubli : sans le mot sur la ligne, le rappel et son journal sont ceux d’avant', () => {
  const c = v2(`graine 3\nclinamen 0\n${MEMOIRES}\nà 90s corde rappelle ~ fa4 la4 netteté 2 toutes 0.5s`);
  assert.equal(c.evenements.length, 6);
  assert.deepEqual(Object.keys(c.rappels[0]), ['t', 'ligne', 'nettete', 'dominant', 'poids', 'entropie', 'fidelite']);
});

test('résumé : la proportion écrite est celle qu’on garde, même sous 0,05 — une note au moins, par les trois chemins', () => {
  const gamme = ['do4', 'ré4', 'mi4', 'fa4', 'sol4', 'la4', 'si4', 'do5'];
  const memoire = (n) => Array.from({ length: n }, (_, i) => gamme[i % 8]).join(' ');
  const sons = (source) => {
    const c = compiler(source);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    return c.evenements.filter((e) => e.notes?.length).length;
  };
  for (const [n, p, gardees] of [[40, 0.01, 1], [100, 0.01, 1], [100, 0.03, 3], [40, 0.05, 2]]) {
    const tete = `langue 2\nclinamen 0\nmémoire longue = ${memoire(n)}\n`;
    assert.equal(sons(`${tete}à 0s corde rappelle longue résumé ${p} toutes 0.1s`), gardees, `rappelle longue, ${n} notes, résumé ${p}`);
    assert.equal(sons(`${tete}à 0s corde rappelle ~ do4 ré4 résumé ${p} toutes 0.1s`), gardees, `rappelle ~, ${n} notes, résumé ${p}`);
    assert.equal(sons(`${tete}possibles p = longue ×9 | _\nà 0s corde tire p température 0 résumé ${p} toutes 0.1s`), gardees, `tire, ${n} notes, résumé ${p}`);
  }
});

test('une écoute déclarée en en-tête ne le ferme pas : « tempo », « espace » et « mode » écrits après renseignent encore la pièce', () => {
  const corps = 'à 0s corde motif ré4 fa4 toutes 1t\nà 4s cloche rappelle trace';
  for (const declaration of ['mémoire trace = écoute de 0s à 1s', 'mémoire trace = écoute de 0s à 1s\nsoit pas = écoute pouls de 0s à 1s']) {
    const avant = compiler(`langue 2\nclinamen 0\n${declaration}\ntempo 120\nespace sec\nmode ré dorien\n${corps}`);
    const apres = compiler(`langue 2\nclinamen 0\ntempo 120\nespace sec\nmode ré dorien\n${declaration}\n${corps}`);
    for (const c of [avant, apres]) assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.deepEqual([avant.meta.tempo, avant.meta.espace, avant.meta.mode], [apres.meta.tempo, apres.meta.espace, apres.meta.mode], declaration);
    assert.equal(avant.meta.tempo, 120);
    assert.deepEqual(avant.evenements.filter((e) => e.organe === 'espace' || e.organe === 'mode'), [], 'l’en-tête n’est pas devenu une suite d’événements');
  }
});
