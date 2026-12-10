import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { compiler } from '../src/langue/compile.js';

const v2 = (source) => compiler('langue 2\n' + source);
const cents = (a, b) => 1200 * Math.log2(a / b);

test('tempérament 53 : la quinte (31°) est à 0,07 cent de 3/2, la tierce (17°) à 1,4 cent de 5/4, l’octave (53°) est exacte', () => {
  const c = v2('tempérament 53 sur la3\nclinamen 0\nà 0s corde 0° 17° 31° 53°');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const [un, tierce, quinte, octave] = c.evenements[0].notes;
  assert.equal(un.hz, 220);
  assert.ok(Math.abs(octave.hz - 440) < 1e-9);
  assert.ok(Math.abs(cents(quinte.hz, 330) + 0.068) < 0.001);
  assert.ok(Math.abs(cents(tierce.hz, 275) + 1.408) < 0.001);
  assert.deepEqual(c.evenements[0].notes.map((n) => [n.nom, n.degre]), [['0°', 0], ['17°', 17], ['31°', 31], ['53°', 53]]);
});

test('degrés : additionner, c’est transposer ; « horloge » fait le tour du cercle', () => {
  const c = v2('tempérament 53 sur la3\nclinamen 0\nà 0s corde 11°+29°\nà 1s corde 44°+21°\nà 2s corde 44°+21° horloge\nà 3s corde 50°+50°-3° horloge\nà 4s corde -5°');
  const k = c.evenements.map((e) => e.notes[0].degre);
  assert.deepEqual(k, [40, 65, 12, 44, -5]);
  assert.ok(Math.abs(c.evenements[0].notes[0].hz - 220 * Math.pow(2, 40 / 53)) < 1e-9);
  assert.ok(Math.abs(c.evenements[1].notes[0].hz - 2 * c.evenements[2].notes[0].hz) < 1e-9, '65° est 12° à l’octave');
  assert.ok(c.evenements[4].notes[0].hz < 220);
});

test('degrés : partout où s’écrit une note — motif, mémoire, possibles, chœur, indice de rappel', () => {
  const c = v2(`tempérament 53 sur la3
clinamen 0
mémoire mot = 0° 17° _ 31°
possibles deux = 9° ×3 | 22° 31°
à 0s verre motif 0° _ 31° toutes 1s
à 3s corde rappelle mot rétrograde toutes 1s
à 8s cloche tire deux température 0
à 9s chœur « la la » sur 0° 31°
à 12s orgue rappelle ~ 17° 31° netteté 30 toutes 1s`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const deg = (organe) => c.evenements.filter((e) => e.organe === organe).flatMap((e) => e.notes.map((n) => n.degre));
  assert.deepEqual(deg('verre'), [0, 31]);
  assert.deepEqual(deg('corde'), [31, 17, 0]);
  assert.deepEqual(deg('cloche'), [9]);
  assert.deepEqual(deg('choeur'), [0, 31]);
  assert.deepEqual(deg('orgue'), [0, 17, 31]);
});

test('possibles : une étendue « a°..b° » vaut autant de possibles que de degrés, à poids égaux', () => {
  const c = v2('graine 3\ntempérament 53 sur la3\nclinamen 0\npossibles atomes = 0°..52°\nà 0s verre tire atomes toutes 0.1s répète 256 température 1');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.ok(Math.abs(c.tirages[0].entropie - Math.log2(53)) < 1e-9);
  const vus = new Set(c.evenements.map((e) => e.notes[0].degre));
  assert.ok(vus.size > 45 && [...vus].every((k) => k >= 0 && k <= 52));
  const d = v2('tempérament 12 sur do4\nclinamen 0\npossibles gamme = 0°..11° | 0° ×12\nà 0s verre tire gamme température 0');
  assert.equal(d.evenements[0].notes[0].degre, 0);
  assert.equal(d.tirages[0].valeur, '0°');
});

test('tempérament étiré : les degrés divisent la pseudo-octave 2^α ; « gamme selon spectre » suit l’étirement de chaque spectre', () => {
  const phi = (1 + Math.sqrt(5)) / 2;
  const c = v2('tempérament 53 sur la2 étiré or\nclinamen 0\nà 0s corde 0° 53° 31°');
  const [f0, pseudoOctave, quinteEtiree] = c.evenements[0].notes.map((n) => n.hz);
  assert.ok(Math.abs(f0 - 110) < 1e-9);
  assert.ok(Math.abs(cents(pseudoOctave, f0) - 1200 * phi) < 1e-6, 'la pseudo-octave vaut 2^φ, soit ≈ 1941,6 cents');
  assert.ok(Math.abs(cents(quinteEtiree, f0) - (1200 * phi * 31) / 53) < 1e-6);

  const d = v2('tempérament 53 sur la2\ngamme selon spectre\nclinamen 0\nà 0s spectre 31° étirement or partiels 8 durée 2s dévie 0\nà 3s spectre 31° étirement 1.0 partiels 8 durée 2s dévie 0\nà 6s corde 31°');
  assert.equal(d.ok, true, JSON.stringify(d.erreurs));
  const hz = d.evenements.map((e) => e.notes[0].hz);
  // Sous α = φ, la « quinte » est (3/2)^φ à peu près : le 3e partiel de la grave rejoint le 2e de l'aiguë
  assert.ok(Math.abs(cents(hz[0], 110) - (1200 * phi * 31) / 53) < 1e-6);
  assert.ok(Math.abs(cents(hz[0], 110) - 1200 * phi * Math.log2(1.5)) < 0.2);
  assert.ok(Math.abs(cents(hz[1], 110) - (1200 * 31) / 53) < 1e-6);
  assert.equal(hz[1], hz[2]);
});

test('tempérament : erreurs dites à la ligne ; rien n’est reconnu dans la première langue', () => {
  const cas = [
    ['tempérament 1', 2, /entre 2 et 311/],
    ['tempérament 53 sur xyz', 2, /note de référence inconnue/],
    ['tempérament 53 étiré 9', 2, /étirement attendu/],
    ['mémoire a = la3 si3\ntempérament 53', 3, /avant les mémoires/],
    ['gamme selon spectre', 2, /après un tempérament/],
    ['à 0s corde 17°', 2, /note inconnue/],
    ['à 0s corde la3 horloge', 2, /demande un tempérament/],
    ['possibles a = 0°..5° | la3', 2, /demande un tempérament/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
  }
  assert.equal(compiler('tempérament 53 sur la3\nà 0s corde la3').ok, false);
  assert.equal(compiler('à 0s corde 17°').ok, false);
});

test('degrés : au-delà des entiers sûrs, un degré ou une étendue se refuse à la ligne — le parseur rend toujours la main', () => {
  // Dans un processus à part, délai et tas bornés : une étendue au-delà de 2^53 faisait tourner le parseur sans fin.
  const cas = [
    ['tempérament 53 sur la3\npossibles p = 9007199254740992°..9007199254740994° | 0°', 3],
    ['tempérament 12\npossibles marche = 9007199254740992°..9007199254740992° | do4 | ré4\nà 0s corde tire marche température 1', 3],
    ['tempérament 12\npossibles p = 0°..9007199254740993° | do4', 3],
    ['tempérament 12\npossibles p = 9007199254740993° | 0°', 3],
    ['tempérament 12\nà 0s corde 100000000000000000000° horloge', 3],
    ['tempérament 12\nà 0s corde 9007199254740991°+5°', 3],
    ['tempérament 12\nmémoire m = 0° 9007199254740993°', 3],
  ];
  const code = `import { compiler } from ${JSON.stringify(new URL('../src/langue/compile.js', import.meta.url).href)};
    const cas = ${JSON.stringify(cas.map(([source]) => 'langue 2\n' + source))};
    console.log(JSON.stringify(cas.map((source) => { const c = compiler(source); return { ok: c.ok, erreurs: c.erreurs.map((e) => [e.ligne, e.message]) }; })));`;
  const fils = spawnSync(process.execPath, ['--max-old-space-size=128', '--input-type=module', '-e', code], { encoding: 'utf8', timeout: 30000 });
  assert.equal(fils.status, 0, `le compilateur n’a pas rendu la main (signal ${fils.signal}) : ${String(fils.stderr).split('\n').find((l) => /Error|FATAL/.test(l)) ?? ''}`);
  const rendus = JSON.parse(fils.stdout);
  cas.forEach(([source, ligne], i) => {
    assert.equal(rendus[i].ok, false, source);
    assert.equal(rendus[i].erreurs[0][0], ligne, source);
    assert.match(rendus[i].erreurs[0][1], /^ligne \d+ : .*(degré|étendue|note inconnue)/, source);
  });
  // Les étendues ordinaires gardent leur sens : montantes, descendantes, à cheval sur zéro
  const valeurs = (etendue) => v2(`tempérament 12 sur do4\nclinamen 0\npossibles p = ${etendue}\nà 0s verre tire p température 1`);
  const loi = (etendue) => {
    const c = valeurs(etendue);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    return c.evenements[0].tirage.loi.length;
  };
  assert.equal(loi('0°..11°'), 12);
  assert.equal(loi('5°..0°'), 6);
  assert.equal(loi('-3°..3°'), 7);
  assert.equal(loi('4°..4° | 0°'), 2);
  const descend = v2('tempérament 12 sur do4\nclinamen 0\npossibles p = 5°..3° ×1 | 0° ×9\nà 0s verre tire p température 0');
  assert.equal(descend.tirages[0].valeur, '0°');
  assert.equal(v2('tempérament 12 sur do4\nclinamen 0\npossibles p = 5°..3° ×9 | 0°\nà 0s verre tire p température 0').tirages[0].valeur, '5°');
});

test('horloge : toutes les notes de la ligne font le tour, d’où qu’elles viennent — écrites, rappelées, tirées, captées', () => {
  // La même hauteur, 12° (une octave au-dessus de do4), par tous les chemins : chacun doit retomber sur 0°
  const c = v2(`tempérament 12 sur do4
clinamen 0
mémoire m = 12°
possibles p = 12° ×9 | 0°
possibles phrases = m ×9 | m rétrograde
à 0s corde rappelle m horloge
à 1s corde tire p température 0 horloge
à 2s corde rappelle ~ 12° horloge
à 3s verre 12°
mémoire trace = écoute verre de 3s à 4s toutes 1s
à 5s corde rappelle trace horloge
à 6s corde 12° horloge
à 7s pluie hauteur 12° horloge durée 1s
à 8s corde tire phrases température 0 horloge
à 9s corde do5 mi5 horloge
à 10s corde motif 12° _ 14° toutes 0.5s horloge
à 12s chœur « la » sur 12° 19° horloge
à 14s orgue tire p température 1 halo 1 horloge`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements, []);
  const corde = c.evenements.filter((e) => e.organe === 'corde');
  assert.deepEqual(corde.map((e) => [e.t, e.notes.map((n) => n.midi)]), [
    [0, [60]], [1, [60]], [2, [60]], [5, [60]], [6, [60]], [8, [60]], [9, [60, 64]], [10, [60]], [11, [62]],
  ]);
  // Une note sur la grille garde un degré, replié ; une note captée ou nommée n'en a pas et tourne par sa hauteur
  assert.deepEqual(corde.map((e) => e.notes[0].degre), [0, 0, 0, undefined, 0, 0, undefined, 0, 2]);
  assert.deepEqual(corde.map((e) => e.notes[0].nom), ['0°', '0°', '0°', 'do4', '0°', '0°', 'do4', '0°', '2°']);
  assert.equal(c.evenements.find((e) => e.organe === 'verre').notes[0].midi, 72, 'la ligne sans « horloge » ne tourne pas');
  const pluie = c.evenements.find((e) => e.organe === 'pluie');
  assert.deepEqual([pluie.params.hauteur.nom, pluie.params.hauteur.midiExact, pluie.params.hauteur.hz], ['0°', 60, c.evenements[0].notes[0].hz]);
  assert.deepEqual(c.evenements.find((e) => e.organe === 'choeur').notes.map((n) => n.midi), [60, 67]);
  // Les fantômes du halo tournent avec la ligne
  const orgue = c.evenements.filter((e) => e.organe === 'orgue');
  assert.ok(orgue.length === 2 && orgue.every((e) => e.notes[0].midi === 60), JSON.stringify(orgue.map((e) => e.notes[0].midi)));
  // Le mot a fait son œuvre à la compilation : aucun événement ne le porte
  assert.ok(c.evenements.every((e) => !('horloge' in e.params)));
  // Le journal des tirages nomme le possible tel qu'il est écrit dans la loi
  assert.equal(c.tirages[0].valeur, '12°');

  // L'écart du clinamen s'ajoute après le tour ; une note captée garde l'écart qui a sonné
  let devies = 0;
  for (let graine = 1; graine <= 12; graine++) {
    const d = v2(`graine ${graine}\ntempérament 53 sur la3\nclinamen 1.5\npossibles p = 60° ×9 | 0°\nà 0s corde tire p toutes 1s répète 4 température 0 horloge`);
    for (const e of d.evenements.filter((x) => !x.ecart.collision)) {
      const n = e.notes[0];
      assert.equal(n.degre, 7);
      assert.ok(Math.abs(n.midi - n.cents / 100 - (57 + (12 * 7) / 53)) < 6e-4);
      if (n.devie) devies++;
    }
  }
  assert.ok(devies > 10, `${devies} notes déviées`);

  // « horloge » sur une ligne qui ne porte aucune hauteur : une erreur, jamais un mot effacé sans effet
  for (const ligne of ['à 0s batterie motif "k.h." horloge', 'à 0s pluie densité 0.2 horloge', 'de 0s à 4s spectre fondamentale 97Hz horloge', 'à 0s pensée « rien » horloge']) {
    const res = v2(`tempérament 12 sur do4\n${ligne}`);
    assert.equal(res.ok, false, ligne);
    assert.deepEqual([res.erreurs[0].ligne, /« horloge »/.test(res.erreurs[0].message)], [3, true], ligne);
  }
  // … ni sur une ligne dont rien ne peut sonner : un motif, une mémoire rappelée ou une loi qui n'ont que des silences
  const tete = 'tempérament 12 sur do4\nmémoire muette = _ _\npossibles vide = _ | _\npossibles creux = muette | _\n';
  for (const ligne of ['à 0s corde motif _ horloge', 'à 0s corde motif _ _ toutes 1s horloge', 'à 0s corde rappelle muette horloge', 'à 0s corde tire vide horloge', 'à 0s corde tire creux horloge']) {
    const res = v2(tete + ligne);
    assert.equal(res.ok, false, ligne);
    assert.deepEqual([res.erreurs[0].ligne, /« horloge » fait tourner des hauteurs/.test(res.erreurs[0].message)], [6, true], ligne);
  }
  // Témoins : une note parmi les silences suffit, et la loi « note ou silence » reste permise
  for (const ligne of ['à 0s corde motif _ do4 horloge', 'à 0s corde tire p horloge']) {
    const res = v2(`tempérament 12 sur do4\npossibles p = do4 | _\n${ligne}`);
    assert.equal(res.ok, true, `${ligne} : ${JSON.stringify(res.erreurs)}`);
  }
});

test('horloge : une note posée sur la borne haute de la pseudo-octave en fait le tour, à l’arrondi près', () => {
  // Étiré 1,3 : le tour vaut 15,6 demi-tons ; do5+60c est à 72,6 − 57 = 15,6, que la virgule flottante lit 15,599999999999994.
  const midi = (note) => {
    const c = v2(`tempérament 53 sur la3 étiré 1.3\nclinamen 0\nà 0s verre ${note} horloge`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    return c.evenements.find((e) => e.organe === 'verre').notes[0].midi;
  };
  assert.ok(Math.abs(midi('do5+60c') - 57) < 1e-9, `do5+60c : ${midi('do5+60c')}`);
  // Témoins : juste sous la borne, la note est dans le cercle ; juste au-dessus, elle tourne d'un cent.
  assert.ok(Math.abs(midi('do5+59c') - 72.59) < 1e-9, `do5+59c : ${midi('do5+59c')}`);
  assert.ok(Math.abs(midi('do5+61c') - 57.01) < 1e-9, `do5+61c : ${midi('do5+61c')}`);
  // Une pseudo-octave sous la référence (fa#2−60c : 57 − 15,6) retombe aussi sur elle, non sur la borne haute.
  assert.ok(Math.abs(midi('fa#2-60c') - 57) < 1e-9, `fa#2-60c : ${midi('fa#2-60c')}`);
});

test('horloge : le nom d’une note tournée par sa hauteur garde ses cents au dixième, sans le bruit des flottants', () => {
  const nom = (note) => {
    const c = v2(`tempérament 53 sur la3 étiré 1.3\nclinamen 0\nà 0s verre ${note} horloge`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    return c.evenements.find((e) => e.organe === 'verre').notes[0].nom;
  };
  // do5+61c fait le tour et tombe à 57,01 : un cent au-dessus de la3, que la virgule flottante lit 0,999999999999801
  assert.equal(nom('do5+61c'), 'la3+1c');
  assert.equal(nom('do5+60c'), 'la3');
  assert.equal(nom('do5+59c'), 'do5+59c', 'dans le cercle, la note garde son nom');
});

test('degrés : une somme dont un terme intermédiaire passe 2^53 se refuse, même si le total y revient', async () => {
  const { valeurDegre } = await import('../src/langue/temperament.js');
  // 9007199254740991 + 2 n'est plus un entier sûr : la somme courante s'arrondissait, et « … − 9007199254740991° » valait 1.
  assert.ok(Number.isNaN(valeurDegre('9007199254740991°+2°-9007199254740991°')));
  assert.equal(valeurDegre('11°+29°-3°'), 37);
  assert.equal(valeurDegre('9007199254740991°-9007199254740991°+2°'), 2, 'dans les entiers sûrs à chaque pas : juste');
  const c = v2('tempérament 53 sur la3\nà 0s verre 9007199254740991°+2°-9007199254740991°');
  assert.equal(c.ok, false);
  assert.equal(c.erreurs[0].ligne, 3);
});
