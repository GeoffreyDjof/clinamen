import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { midiVersHzExact } from '../src/langue/exact.js';
import { midiDuDegre } from '../src/langue/temperament.js';
import { symboleDeNote } from '../src/langue/surprise.js';

const v2 = (source) => {
  const c = compiler('langue 2\n' + source);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  return c;
};
const PHI = (1 + Math.sqrt(5)) / 2;
const LA2 = { n: 53, reference: { midiExact: 45 }, etire: 1 };
const ecrites = (c) => c.evenements.filter((e) => !e.ecart.collision);
const midis = (c, organe) => ecrites(c).filter((e) => e.organe === organe).flatMap((e) => e.notes.map((n) => n.midi));
const proche = (obtenu, attendu, tolerance = 1e-9) => {
  assert.equal(obtenu.length, attendu.length, `${obtenu} contre ${attendu}`);
  obtenu.forEach((x, i) => assert.ok(Math.abs(x - attendu[i]) < tolerance, `rang ${i} : ${x} contre ${attendu[i]}`));
};

test('hauteur jouée : sans écart, un motif transposé et un spectre à gamme étirée sonnent où ils sont écrits, et hz = midiVersHzExact(midi)', () => {
  // clinamen 0 : la transposition s'entend, cents compris
  const motif = v2('clinamen 0\nmémoire vol = ré4+14c _ la3 do4\nà 0s corde rappelle vol toutes 1s\nà 4s verre rappelle vol transpose 7 toutes 1s\nà 8s cloche rappelle vol rétrograde transpose -12 toutes 1s');
  proche(midis(motif, 'corde'), [62.14, 57, 60]);
  proche(midis(motif, 'verre'), [69.14, 64, 67]);
  proche(midis(motif, 'cloche'), [48, 45, 50.14]);
  // dévie 0 sous un clinamen non nul : chaque spectre lit le degré avec son propre étirement
  const gamme = v2('tempérament 53 sur la2\ngamme selon spectre\nclinamen 0.5\nà 0s spectre 31° étirement or partiels 8 durée 2s dévie 0\nà 3s spectre 31° 53° étirement 1.2 partiels 8 durée 2s dévie 0\nà 6s corde 31° dévie 0');
  assert.deepEqual(midis(gamme, 'spectre'), [midiDuDegre(31, LA2, PHI), midiDuDegre(31, LA2, 1.2), midiDuDegre(53, LA2, 1.2)]);
  assert.deepEqual(midis(gamme, 'corde'), [midiDuDegre(31, LA2)]);
  for (const c of [motif, gamme]) {
    for (const e of c.evenements) for (const n of e.notes) {
      assert.equal(n.hz, midiVersHzExact(n.midi), `${e.id} ${n.nom}`);
      assert.equal(n.devie, false);
    }
  }
});

test('hauteur jouée : avec écart, hz = midiVersHzExact(midi) pour toute note écrite ; une collision s’en écarte de quelques ulp au plus', () => {
  let deviees = 0;
  let collisions = 0;
  let pire = 0;
  for (let graine = 1; graine <= 24; graine++) {
    const c = v2(`graine ${graine}\ntempérament 53 sur la2\ngamme selon spectre\nclinamen 1.4\nmémoire mot = 0° 17° 31°\nmémoire vol = ré4+14c _ la3 do4\nà 0s corde rappelle vol transpose 7 toutes 1s\nà 4s spectre rappelle mot transpose 12 étirement 1.2 partiels 8 durée 1s toutes 1s\nà 8s spectre 31° 53° étirement or partiels 8 durée 2s`);
    for (const e of c.evenements) {
      for (const n of e.notes) {
        if (e.ecart.collision) {
          // La collision est née d'une fréquence (note × rapport) : son midi en est déduit, pas l'inverse.
          collisions++;
          pire = Math.max(pire, Math.abs(n.hz - midiVersHzExact(n.midi)) / n.hz);
        } else {
          assert.equal(n.hz, midiVersHzExact(n.midi), `${e.id} ${n.nom}`);
          if (n.devie) deviees++;
        }
      }
    }
    // L'écart s'ajoute à la hauteur écrite (transposée, étirée) : il ne la remplace pas
    const vol = ecrites(c).filter((e) => e.organe === 'corde').map((e) => e.notes[0]);
    proche(vol.map((n) => n.midi - n.cents / 100), [69.14, 64, 67], 6e-4);
  }
  assert.ok(deviees > 40, `${deviees} notes déviées`);
  assert.ok(collisions > 10, `${collisions} collisions`);
  assert.ok(pire < 1e-14, `écart relatif maximal d’une collision : ${pire}`);
});

test('gamme selon spectre : un motif en degrés transposé est relu à son nouveau degré ; hors de la grille, il garde sa hauteur', () => {
  const corps = (dev) => `tempérament 53 sur la2\ngamme selon spectre\nclinamen 0\nmémoire mot = 0° 17° 31°
à 0s spectre rappelle mot étirement 1.2 partiels 8 durée 1s toutes 1s ${dev}
à 4s spectre rappelle mot transpose 12 étirement 1.2 partiels 8 durée 1s toutes 1s ${dev}
à 8s chimère rappelle mot rétrograde transpose -5 étirement or corps porte âme spectre durée 1s toutes 1s ${dev}
à 12s spectre rappelle mot transpose 12 partiels 8 durée 1s toutes 1s ${dev}
à 16s corde rappelle mot transpose 12 toutes 1s ${dev}`;
  const etire = (alpha, degres = [0, 17, 31]) => degres.map((k) => midiDuDegre(k, LA2, alpha));
  const attendu = [
    ...etire(1.2), // le degré écrit, lu avec l'étirement du spectre
    // « transpose 12 » : cinquante-trois degrés plus haut, donc une pseudo-octave du spectre (14,4 demi-tons), non 12
    ...etire(1.2, [53, 70, 84]),
    // « transpose -5 » ne tombe pas sur la grille : les notes n'ont plus de degré, elles gardent leur hauteur transposée
    ...etire(1).reverse().map((m) => m - 5),
    ...etire(1, [53, 70, 84]), // sans « étirement », la ligne n'est pas relue
  ];
  const sans = v2(corps('dévie 0'));
  const hauteurs = ecrites(sans).filter((e) => e.organe !== 'corde').flatMap((e) => e.notes.map((n) => n.midi));
  proche(hauteurs, attendu);
  // Rien ne bouge pour une note non transposée : mêmes bits qu'un degré écrit sur la ligne
  assert.deepEqual(hauteurs.slice(0, 3), etire(1.2));
  // Une note transposée sur la grille y est exactement, comme un degré écrit sur la ligne
  assert.deepEqual(hauteurs.slice(3, 6), etire(1.2, [53, 70, 84]));
  assert.deepEqual(midis(sans, 'corde'), etire(1, [53, 70, 84]));
  const degres = ecrites(sans).map((e) => e.notes[0].degre);
  assert.deepEqual(degres, [0, 17, 31, 53, 70, 84, undefined, undefined, undefined, 53, 70, 84, 53, 70, 84]);
  // Avec écart : il s'ajoute à la hauteur transposée et étirée
  let deviees = 0;
  for (let graine = 1; graine <= 12; graine++) {
    const avec = v2(`graine ${graine}\n` + corps('dévie 1.5'));
    const notes = ecrites(avec).filter((e) => e.organe !== 'corde').flatMap((e) => e.notes);
    proche(notes.map((n) => n.midi - n.cents / 100), attendu, 6e-4);
    notes.forEach((n) => assert.equal(n.hz, midiVersHzExact(n.midi)));
    deviees += notes.filter((n) => n.devie).length;
  }
  assert.ok(deviees > 40, `${deviees} notes déviées`);
  // L'étirement lu est celui que le spectre joue : borné entre 0,5 et 2,5
  const borne = v2('tempérament 53 sur la2\ngamme selon spectre\nclinamen 0\nà 0s spectre 31° étirement 3 partiels 4 durée 1s\nà 2s spectre 31° étirement 0.2 partiels 4 durée 1s');
  assert.deepEqual(midis(borne, 'spectre'), [midiDuDegre(31, LA2, 2.5), midiDuDegre(31, LA2, 0.5)]);
});

test('horloge : un rappel transposé fait le tour à sa hauteur transposée — par son degré s’il en garde un, sinon par sa hauteur', () => {
  const tour = [0, 17, 31, 7].map((k) => midiDuDegre(k, LA2)); // 60° fait le tour : 7°
  const c = v2(`tempérament 53 sur la2\nclinamen 0\nmémoire mot = 0° 17° 31° 60°
à 0s corde rappelle mot toutes 1s horloge
à 4s verre rappelle mot transpose 7 toutes 1s horloge
à 8s cloche rappelle mot rétrograde transpose -12 toutes 1s horloge
à 12s orgue rappelle mot transpose 7 toutes 1s`);
  assert.deepEqual(midis(c, 'corde'), tour);
  // « transpose 7 » quitte la grille : chaque note fait le tour par sa hauteur, ramenée dans l'octave de la2 (45 à 57).
  // 31° + 7 demi-tons passe l'octave et redescend ; 60° + 7 aussi (et tombe où tombait 7° + 7).
  const plie = (m) => 45 + ((((m - 45) % 12) + 12) % 12);
  proche(midis(c, 'verre'), [0, 17, 31, 60].map((k) => plie(midiDuDegre(k, LA2) + 7)));
  assert.ok(midis(c, 'verre').every((m) => m >= 45 && m < 57));
  proche([midis(c, 'verre')[2]], [midiDuDegre(31, LA2) + 7 - 12]);
  // « transpose -12 » vaut cinquante-trois degrés : les degrés −53, −36, −22, 7 font le tour et retombent sur 0, 17, 31, 7
  assert.deepEqual(midis(c, 'cloche'), [...tour].reverse());
  proche(midis(c, 'orgue'), [0, 17, 31, 60].map((k) => midiDuDegre(k, LA2) + 7));
  const degres = (organe) => ecrites(c).filter((e) => e.organe === organe).map((e) => e.notes[0].degre);
  assert.deepEqual(degres('corde'), [0, 17, 31, 7]);
  assert.deepEqual(degres('verre'), [undefined, undefined, undefined, undefined]);
  assert.deepEqual(degres('cloche'), [7, 31, 17, 0]);
  assert.deepEqual(degres('orgue'), [undefined, undefined, undefined, undefined]);
  for (const e of c.evenements) for (const n of e.notes) assert.equal(n.hz, midiVersHzExact(n.midi));
});

test('transpose : une note en degrés prend son nouveau degré si la transposition en compte un nombre entier ; sinon elle n’a plus de degré', () => {
  const LA3 = { n: 53, reference: { midiExact: 57 }, etire: 1 };
  const c = v2(`tempérament 53 sur la3\nclinamen 0\nmémoire mot = 0° 17° _ 31° 60°
à 0s corde rappelle mot toutes 1s
à 5s verre rappelle mot transpose 12 toutes 1s
à 10s cloche rappelle mot rétrograde transpose -24 toutes 1s
à 15s orgue rappelle mot transpose 7 toutes 1s`);
  const notes = (organe) => ecrites(c).filter((e) => e.organe === organe).map((e) => e.notes[0]);
  // Douze demi-tons font cinquante-trois degrés : la note reste sur la grille, exactement, à son nouveau degré
  assert.deepEqual(notes('corde').map((n) => [n.nom, n.degre, n.midi]), [0, 17, 31, 60].map((k) => [`${k}°`, k, midiDuDegre(k, LA3)]));
  assert.deepEqual(notes('verre').map((n) => [n.nom, n.degre, n.midi]), [53, 70, 84, 113].map((k) => [`${k}°`, k, midiDuDegre(k, LA3)]));
  assert.deepEqual(notes('cloche').map((n) => [n.nom, n.degre, n.midi]), [-46, -75, -89, -106].map((k) => [`${k}°`, k, midiDuDegre(k, LA3)]));
  // Sept demi-tons n'en font pas un nombre entier : la hauteur est transposée, et la note n'a plus de degré
  proche(notes('orgue').map((n) => n.midi), [0, 17, 31, 60].map((k) => midiDuDegre(k, LA3) + 7));
  for (const n of notes('orgue')) assert.equal('degre' in n, false, `${n.nom} ne doit plus porter de degré`);
  assert.match(notes('orgue')[1].nom, /^[a-zé#]+\d/);

  // Tempérament étiré : douze degrés font la pseudo-octave, soit 18 demi-tons sous « étiré 1.5 »
  const etire = v2('tempérament 12 sur la3 étiré 1.5\nclinamen 0\nmémoire m = 0° 5°\nà 0s corde rappelle m transpose 18 toutes 1s\nà 3s verre rappelle m transpose 12 toutes 1s\nà 6s cloche rappelle m transpose 1 toutes 1s');
  const degres = (organe) => ecrites(etire).filter((e) => e.organe === organe).map((e) => e.notes[0].degre);
  assert.deepEqual(degres('corde'), [12, 17]);
  assert.deepEqual(degres('verre'), [8, 13]);
  assert.deepEqual(degres('cloche'), [undefined, undefined]);
  proche(midis(etire, 'cloche'), [58, 65.5]);

  // Une mémoire transposée parmi des possibles suit la même règle
  const tire = v2('tempérament 53 sur la3\nclinamen 0\nmémoire mot = 0° 17°\npossibles phrase = mot transpose 12 ×9 | mot\nà 0s corde tire phrase toutes 1s température 0');
  assert.deepEqual(tire.evenements.map((e) => e.notes[0].degre), [53, 70]);
});

test('transpose : les lecteurs du degré lisent le degré joué — gamme selon spectre, horloge, surprise', () => {
  // Gamme selon spectre : la3 transposé d'une octave sonne la4 (et non la3), à son nouveau degré
  const gamme = v2('tempérament 12 sur la3\ngamme selon spectre\nclinamen 0\nmémoire m = 0°\nà 0s spectre rappelle m transpose 12 étirement 1 partiels 4 durée 1s');
  assert.deepEqual(gamme.evenements[0].notes.map((n) => [n.nom, n.degre, n.midi, n.hz]), [['12°', 12, 69, 440]]);
  // Horloge : le degré transposé fait le tour (12° + 1 → 13° → 1°)
  const horloge = v2('tempérament 12 sur la3\nclinamen 0\nmémoire m = 12°\nà 0s corde rappelle m transpose 1 horloge\nà 2s corde rappelle m horloge');
  assert.deepEqual(horloge.evenements.map((e) => [e.notes[0].nom, e.notes[0].degre, e.notes[0].midi]), [['1°', 1, 58], ['0°', 0, 57]]);

  // Surprise : un motif redit trois fois devient attendu ; transposé de deux demi-tons — des degrés jamais entendus
  // (9, 26, 40, 52) — il surprend de nouveau. (Avant : la note transposée comptait pour son degré écrit, comme une
  // quatrième redite.)
  const corps = (transposition) => `tempérament 53 sur la3\nclinamen 0\nmémoire mot = 0° 17° 31° 43°
à 0s corde rappelle mot toutes 1s répète 3
à 12s corde rappelle mot ${transposition} toutes 1s`;
  const derniers = (c) => c.surprises.slice(-4).map((x) => x.bits);
  const redite = derniers(v2(corps('')));
  const octave = derniers(v2(corps('transpose 12')));
  const ton = derniers(v2(corps('transpose 2')));
  assert.ok(redite.every((b) => b < 1), `redite : ${redite.map((b) => b.toFixed(2))}`);
  assert.deepEqual(octave, redite, 'à l’octave, les mêmes degrés sur le cercle : même surprise');
  assert.ok(ton.every((b) => b > 3), `transposé de 2 demi-tons : ${ton.map((b) => b.toFixed(2))} bits (attendu : inouï)`);

  // Le symbole d'une note sans degré se lit sur sa hauteur exacte, non sur son demi-ton arrondi :
  // 17° + 7 demi-tons vaut 67,85, soit le degré 48 ; le demi-ton arrondi (68) donnerait 49
  const LA3 = { n: 53, reference: { midiExact: 57 }, etire: 1 };
  assert.equal(symboleDeNote({ midi: 68, midiExact: midiDuDegre(17, LA3) + 7 }, LA3), 48);
  assert.equal(symboleDeNote({ midi: midiDuDegre(17, LA3) + 7 }, LA3), 48);
  assert.equal(symboleDeNote({ midi: 61, midiExact: 60.6 }, null), 1);
});

test('gamme selon spectre : chaque spectre, chaque chimère lit ses degrés avec l’étirement qu’il joue — écrit, ou celui de l’organe', () => {
  const LA3 = { n: 12, reference: { midiExact: 57 }, etire: 1 };
  // La chimère joue φ quand on ne lui écrit rien (son âme est un spectre étiré) : écrire la valeur par défaut ne change rien
  const c = v2(`tempérament 12 sur la3\ngamme selon spectre\nclinamen 0
à 0s chimère 12° durée 2s
à 3s chimère 12° étirement or durée 2s
à 6s spectre 12° partiels 4 durée 2s
à 9s spectre 12° étirement 1 partiels 4 durée 2s
à 12s corde 12°
à 14s chimère 12° âme corde durée 2s
à 17s chimère 12° corps soupir âme verre durée 2s`);
  const hauteurs = c.evenements.map((e) => e.notes[0].midi);
  assert.equal(hauteurs[0], midiDuDegre(12, LA3, PHI));
  assert.equal(hauteurs[0], hauteurs[1]);
  assert.ok(Math.abs(c.evenements[0].notes[0].hz - 220 * Math.pow(2, PHI)) < 1e-9, `${c.evenements[0].notes[0].hz} Hz`);
  // Le spectre joue 1 : ses degrés sont ceux de la grille
  assert.deepEqual(hauteurs.slice(2, 5), [69, 69, 69]);
  // Une chimère dont l'âme n'est pas un spectre n'étire rien : ses degrés non plus
  assert.deepEqual(hauteurs.slice(5), [69, 69]);
  for (const e of c.evenements) assert.equal(e.notes[0].degre, 12);

  // Sous un tempérament étiré, la règle est la même : le spectre nu lit l'octave juste, la chimère son nombre d'or,
  // et les autres organes la gamme du tempérament
  const etire = v2(`tempérament 12 sur la3 étiré 1.5\ngamme selon spectre\nclinamen 0
à 0s spectre 12° partiels 4 durée 2s
à 3s chimère 12° durée 2s
à 6s corde 12°
à 8s spectre 12° étirement 1.5 partiels 4 durée 2s`);
  proche(etire.evenements.map((e) => e.notes[0].midi), [69, 57 + 12 * PHI, 75, 75]);

  // Sans « gamme selon spectre », personne ne relit : tout le monde joue la gamme du tempérament
  const sans = v2('tempérament 12 sur la3\nclinamen 0\nà 0s chimère 12° durée 2s\nà 3s spectre 12° étirement or partiels 4 durée 2s');
  assert.deepEqual(sans.evenements.map((e) => e.notes[0].midi), [69, 69]);
});

test('tessiture : une hauteur que le tour d’« horloge » ou la relecture de la gamme mettent hors de MIDI 0–127 se tait, et la compilation le dit', () => {
  const tait = (source, motif) => {
    const c = v2(source);
    const sons = c.evenements.filter((e) => e.organe !== 'pensée');
    assert.deepEqual(sons.map((e) => `${e.organe} ${e.notes.map((n) => n.midi)}`), [], `${source} : ce son doit se taire`);
    assert.equal(c.avertissements.length, 1, `${source} : ${JSON.stringify(c.avertissements)}`);
    assert.match(c.avertissements[0].message, motif, source);
    assert.match(c.avertissements[0].message, /sort de la tessiture MIDI 0–127 : ce son se tait$/, source);
  };
  const joue = (source, midi) => {
    const c = v2(source);
    assert.deepEqual(c.avertissements, [], source);
    assert.ok(Math.abs(c.evenements[0].notes[0].midi - midi) < 1e-9, `${source} : ${c.evenements[0].notes[0].midi}`);
  };
  // Relecture selon le spectre : trois pseudo-octaves de 2,5 octaves au-dessus de la3, ou au-dessous ; une chimère, au nombre d'or
  tait('tempérament 12 sur la3\ngamme selon spectre\nclinamen 0\nà 0s spectre 36° étirement 2.5 durée 1s', /^ligne 5 : relue selon le spectre/);
  tait('tempérament 12 sur la3\ngamme selon spectre\nclinamen 0\nà 0s spectre -36° étirement 2.5 durée 1s', /^ligne 5 : relue selon le spectre/);
  tait('tempérament 12 sur la3\ngamme selon spectre\nclinamen 0\nà 0s chimère 48° durée 1s', /^ligne 5 : relue selon le spectre/);
  joue('tempérament 12 sur la3\ngamme selon spectre\nclinamen 0\nà 0s spectre 36° étirement 1 durée 1s', 93);
  // Le tour d'une note sans degré la ramène dans l'octave qui part de la référence : une référence au sommet de la tessiture
  tait('tempérament 12 sur sol9\nclinamen 0\nà 0s corde do4 horloge', /^ligne 4 : le tour d’« horloge »/);
  tait('tempérament 12 sur sol9\nclinamen 0\nà 0s pluie hauteur do4 densité 0.2 durée 1s horloge', /^ligne 4 : le tour d’« horloge »/);
  joue('tempérament 12 sur la3\nclinamen 0\nà 0s corde do4 horloge', 60);
  // Une note tirée, puis tournée, de même
  tait('tempérament 12 sur sol9\nclinamen 0\npossibles p = do4 | ré4\nà 0s corde tire p température 0 horloge', /^ligne 5 : le tour d’« horloge »/);
});
