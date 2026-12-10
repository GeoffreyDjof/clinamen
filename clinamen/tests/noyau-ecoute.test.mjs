import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { analyserNoyau, relireDegre, relireHauteur, relirePouls, relireTour } from '../tools/noyau-ecoute.mjs';
import { compiler } from '../src/langue/compile.js';

// Sons d'essai synthétiques : des notes pincées (sinus et deux harmoniques, déclin exponentiel).
const SR = 22050;
const hzDegre = (k) => 220 * Math.pow(2, k / 53);

function pincer(signal, instant, hz, amplitude, declin = 0.25) {
  const i0 = Math.round(instant * SR);
  for (let i = 0; i0 + i < signal.length && i < 3 * SR; i++) {
    const t = i / SR;
    const enveloppe = Math.min(1, t / 0.003) * Math.exp(-t / declin);
    signal[i0 + i] += amplitude * enveloppe * (Math.sin(2 * Math.PI * hz * t) + 0.4 * Math.sin(2 * Math.PI * 2 * hz * t) + 0.15 * Math.sin(2 * Math.PI * 3 * hz * t));
  }
}

test('prothèse du réseau : le degré relu est celui dont l’énergie monte à l’attaque, malgré ce qui résonne encore et un fantôme', () => {
  const frequences = Array.from({ length: 53 }, (_, q) => hzDegre(q));
  // [degré répondu, degré de la réponse précédente et son amplitude, degré d'un fantôme du halo]
  const cas = [[31, 10, 0.8, 22], [0, 40, 0.8, 9], [52, 30, 0.8, 17], [17, 18, 0.2, 16]];
  for (const [repondu, resonne, amplitude, fantome] of cas) {
    const signal = new Float64Array(3 * SR);
    pincer(signal, 0.4, hzDegre(resonne), amplitude, 1.2); // la réponse précédente, qui résonne encore
    pincer(signal, 1.0, hzDegre(repondu), 0.5); // la réponse à relire
    pincer(signal, 1.0, hzDegre(fantome), 0.12); // un fantôme du halo, au même instant
    assert.equal(relireDegre(signal, SR, { instant: 1.0, pas: 1.8, frequences }), repondu);
    // Un temps plus tôt, ce n'est pas elle qu'on lit.
    assert.notEqual(relireDegre(signal, SR, { instant: 0.4, pas: 1.8, frequences }), repondu);
  }
  // Limite connue : un degré vaut 22,6 cents, et 0,3 s d'écoute ne séparent pas deux degrés voisins quand le
  // voisin résonne aussi fort que la réponse — la lecture peut alors glisser d'un degré.
  const voisin = new Float64Array(3 * SR);
  pincer(voisin, 0.4, hzDegre(18), 0.8, 1.2);
  pincer(voisin, 1.0, hzDegre(17), 0.5);
  pincer(voisin, 1.0, hzDegre(16), 0.12);
  assert.ok(Math.abs(relireDegre(voisin, SR, { instant: 1.0, pas: 1.8, frequences }) - 17) <= 1);
});

test('prothèse du réseau : dans le silence, ou quand rien n’attaque, aucun degré n’est relu', () => {
  // M22 de la relecture : le silence se lisait « degré 0 », et une réponse 0° passait pour relue sur un son muet.
  const frequences = Array.from({ length: 53 }, (_, q) => hzDegre(q));
  assert.equal(relireDegre(new Float64Array(3 * SR), SR, { instant: 1.0, pas: 1.8, frequences }), -1);
  // Une note qui résonne encore, sans attaque à l'instant lu : son énergie décroît, rien ne monte.
  const resonance = new Float64Array(3 * SR);
  pincer(resonance, 0.2, hzDegre(0), 0.8, 1.2);
  assert.equal(relireDegre(resonance, SR, { instant: 1.0, pas: 1.8, frequences }), -1);
  // Une attaque très faible (−60 dB) se lit encore.
  const faible = new Float64Array(3 * SR);
  pincer(faible, 1.0, hzDegre(40), 0.001);
  assert.equal(relireDegre(faible, SR, { instant: 1.0, pas: 1.8, frequences }), 40);
});

test('prothèse du réseau : une attaque au tout début du son se relit — avant elle, il n’y a que le silence', () => {
  // La fenêtre « avant » était ramenée au début du tampon, et contenait alors la note elle-même (« sans attaque lisible »).
  const frequences = Array.from({ length: 53 }, (_, q) => hzDegre(q));
  for (const instant of [0, 0.05, 0.1]) {
    for (const degre of [0, 17, 31, 52]) {
      const signal = new Float64Array(3 * SR);
      pincer(signal, instant, hzDegre(degre), 0.5);
      assert.equal(relireDegre(signal, SR, { instant, pas: 1.8, frequences }), degre, `attaque à ${instant} s, degré ${degre}`);
    }
  }
  // Témoin : le silence au tout début ne se lit toujours pas.
  assert.equal(relireDegre(new Float64Array(3 * SR), SR, { instant: 0, pas: 1.8, frequences }), -1);
});

test('prothèse des écoutes : le pouls se relit dans l’enveloppe des attaques, silences compris', () => {
  for (const [pouls, motif] of [[0.42, 'xx.xxx.xx.xxxx.xxx.x'], [0.3, 'xxxxxxxxxxxxxxxxxxxxxxxx'], [0.6, 'xx.xx.xx.xx.xx']]) {
    const signal = new Float64Array(Math.ceil((motif.length * pouls + 1) * SR));
    [...motif].forEach((c, i) => {
      if (c === 'x') pincer(signal, 0.2 + i * pouls, hzDegre(31 + (i % 3) * 9), 0.5);
    });
    const relu = relirePouls(signal, SR, 0, motif.length * pouls + 0.5, [300, 4000]);
    assert.ok(Math.abs(relu - pouls) < 0.01, `pouls ${pouls} s relu à ${relu.toFixed(4)} s`);
  }
  assert.equal(relirePouls(new Float64Array(SR), SR, 0, 1, [300, 4000]), null, 'rien à entendre : rien de relu');
  // M24 : une bande vide (des notes au-dessus de la bande écoutée) ne fait pas tomber le rapport.
  assert.equal(relirePouls(new Float64Array(2 * SR), SR, 0, 2, [14000, 10000]), null);
});

test('prothèse des écoutes : la hauteur se relit à la crête du spectre de la fenêtre', () => {
  const signal = new Float64Array(8 * SR);
  // Le degré 31 sonne six fois, deux autres une fois chacun.
  [31, 22, 31, 31, 43, 31, 31, 31].forEach((k, i) => pincer(signal, 0.3 + i * 0.9, hzDegre(k), 0.5));
  const hz = relireHauteur(signal, SR, 0, 8, [hzDegre(22) * 0.94, hzDegre(43) * 1.06]);
  assert.ok(Math.abs(1200 * Math.log2(hz / hzDegre(31))) < 5, `${hz.toFixed(2)} Hz relus pour ${hzDegre(31).toFixed(2)} Hz`);
  assert.equal(Math.round((Math.log2(hz / 220) * 53)), 31);
});

test('prothèse des écoutes : une fenêtre plus courte qu’une trame ne lit rien au-delà de sa fin', () => {
  // 0,3 s de degré 22, puis le degré 31, plus fort : une trame (0,74 s) déborde de la fenêtre [0 ; 0,3 s].
  const signal = new Float64Array(3 * SR);
  pincer(signal, 0, hzDegre(22), 0.3, 0.1);
  pincer(signal, 0.3, hzDegre(31), 0.9);
  const hz = relireHauteur(signal, SR, 0, 0.3, [hzDegre(22) * 0.94, hzDegre(31) * 1.06]);
  assert.equal(Math.round(Math.log2(hz / 220) * 53), 22, `${hz.toFixed(2)} Hz relus`);
});

test('prothèse des écoutes : le rapport nomme le monde de chaque écoute, A comme B', () => {
  const source = 'langue 2\ngraine 3\nmondes 2\nclinamen 0\nà 0s verre motif la4 la4 la4 la4 toutes 0.5s\nsoit pouls = écoute pouls verre de 0s à 2s\nà 2s corde ré4 durée pouls\n';
  assert.deepEqual(compiler(source).ecoutes.map((x) => x.monde), ['A', 'B']);
  const { lignes } = analyserNoyau({ source, pcm: new Int16Array(2 * 3 * SR), sampleRate: SR, dossier: os.tmpdir() });
  const ecoutes = lignes.filter((l) => l.startsWith('| pouls |'));
  assert.equal(ecoutes.length, 2, lignes.join('\n'));
  assert.ok(ecoutes[0].includes('(monde A)') && ecoutes[1].includes('(monde B)'), ecoutes.join('\n'));
});

// ----------------------------------------------------------------------------------------- le tour sans maître

const grille53 = () => Array.from({ length: 53 }, (_, q) => hzDegre(q));
const PROLONGE = [-1, 2];

// Une marche jouée note à note, à partir des deux degrés donnés (qui ne sonnent pas ici) : « suite » la décrit.
function marche(degres, { t = 1, toutes = 0.3, amplitude = 0.5 } = {}) {
  const signal = new Float64Array(Math.ceil((t + degres.length * toutes + 1.5) * SR));
  degres.forEach((d, k) => {
    if (d !== null) pincer(signal, t + k * toutes, hzDegre(d), amplitude);
  });
  return signal;
}

test('prothèse du tour : on entend les 52 pas justes d’un tour par quintes, et le cercle se fermer', () => {
  // Depuis 0° 31° : la marche par quintes du tempérament de 53, qui passe par tous les degrés et retombe sur 0°.
  const juste = Array.from({ length: 52 }, (_, k) => (31 * (k + 2)) % 53);
  assert.equal(juste[51], 0);
  const lecture = { t: 1, toutes: 0.3, pas: 52, tour: 52, depart: [0, 31], lecon: PROLONGE, grille: grille53 };
  const entendu = relireTour(marche(juste), SR, lecture);
  assert.deepEqual(entendu.degres, juste);
  assert.deepEqual([entendu.justes, entendu.ferme, entendu.muets, entendu.visites], [52, true, 0, 53]);
  // Par petits pas (3°), où la note précédente résonne encore tout près : même lecture.
  const petits = Array.from({ length: 52 }, (_, k) => (3 * (k + 2)) % 53);
  assert.deepEqual(relireTour(marche(petits), SR, { ...lecture, depart: [0, 3] }).degres, petits);
  // Témoin : la même lecture, un pas trop tôt, n'entend pas le tour.
  const decale = relireTour(marche(juste), SR, { ...lecture, t: 1 - 0.3 });
  assert.ok(decale.justes === 0 && !decale.ferme && decale.muets === 1);
});

test('prothèse du tour : un élève qui déraille s’entend au pas où il déraille ; le silence n’est jamais un pas juste', () => {
  const juste = Array.from({ length: 52 }, (_, k) => (31 * (k + 2)) % 53);
  const lecture = { t: 1, toutes: 0.3, pas: 52, tour: 52, depart: [0, 31], lecon: PROLONGE, grille: grille53 };
  // Il déraille au vingtième pas, puis continue du même intervalle depuis sa fausse note : la suite reste « juste »
  // au sens de la leçon, mais le compte des pas justes d'affilée s'arrête là, et le cercle ne se ferme pas.
  const faux = juste.map((d, k) => (k < 20 ? d : (d + 7) % 53));
  const entendu = relireTour(marche(faux), SR, lecture);
  assert.deepEqual(entendu.degres, faux);
  assert.deepEqual([entendu.justes, entendu.ferme], [20, false]);
  // Une note manque (le dernier pas, celui qui devait retomber sur 0°) : dans le silence, rien n'est relu.
  const troue = juste.map((d, k) => (k === 51 ? null : d));
  const muet = relireTour(marche(troue), SR, lecture);
  assert.equal(muet.degres[51], -1);
  assert.deepEqual([muet.justes, muet.ferme, muet.muets, muet.visites], [51, false, 1, 53]);
  // Tout le tour dans le silence.
  const rien = relireTour(new Float64Array(20 * SR), SR, lecture);
  assert.deepEqual([rien.justes, rien.ferme, rien.muets, rien.visites], [0, false, 52, 2]);
  // Sous « transpose », la leçon est une autre : la suite de Fibonacci sur l'horloge.
  const fibonacci = [1, 2];
  while (fibonacci.length < 14) fibonacci.push((fibonacci[fibonacci.length - 2] + fibonacci[fibonacci.length - 1]) % 53);
  const somme = relireTour(marche(fibonacci.slice(2)), SR, { ...lecture, pas: 12, depart: [1, 2], lecon: [1, 1] });
  assert.deepEqual([somme.justes, somme.ferme], [12, false]);
});

test('prothèse, de bout en bout sur un son de synthèse : le bilan du réseau et celui des tours disent ce qui sonne', () => {
  const source = `langue 2
graine 21
tempo 120
clinamen 0
tempérament 11 sur la3
réseau élève = prolonge neurones 24 vues 0.9
à 0s verre interroge élève vues réponse toutes 0.6s répète 5 époques 0 température 1 pan -0.7
à 0s verre interroge élève vues réponse toutes 0.6s répète 5 époques 200 température 0 pan 0.7 octave 1
à 3s verre interroge élève seul depuis 0° 3° toutes 0.25s époques 200 température 0 pan -0.7
à 3s corde interroge élève seul depuis 0° 3° toutes 0.25s époques 0 température 0 octave 1 pan 0.7`;
  const c = compiler(source);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  // Chaque événement devient une note pincée dans l'oreille de son panoramique (moins de huit secondes : pas d'image).
  const voies = [new Float64Array(7 * SR), new Float64Array(7 * SR)];
  for (const e of c.evenements) pincer(voies[e.params.pan < 0 ? 0 : 1], e.t, e.notes[0].hz, 0.4, 0.12);
  const pcm = new Int16Array(2 * 7 * SR);
  for (let i = 0; i < 7 * SR; i++) {
    pcm[2 * i] = Math.round(32767 * Math.max(-1, Math.min(1, voies[0][i])));
    pcm[2 * i + 1] = Math.round(32767 * Math.max(-1, Math.min(1, voies[1][i])));
  }
  const { lignes, resume } = analyserNoyau({ source, pcm, sampleRate: SR, dossier: os.tmpdir() });
  // Réseau : dix réponses ; toutes relues sont celles du réseau ; les relues justes sont les justes, pas davantage.
  const reponses = c.interrogations;
  const justes = reponses.filter((x) => x.juste).length;
  assert.ok(justes >= 5 && justes < 10, `${justes} réponses justes sur 10 : les deux comptes se distinguent`);
  const { vues } = resume.reseaux[0];
  assert.deepEqual([vues.reponses, vues.justes, vues.reluesDonnees, vues.reluesJustes, vues.muettes], [10, justes, 10, justes, 0]);
  // Tours : celui de l'élève qui a compris se ferme, à l'oreille comme au journal ; l'autre déraille au même pas.
  assert.equal(resume.tours.length, 2);
  for (const tour of resume.tours) {
    const journal = c.tours.find((x) => x.epoque === tour.epoque);
    assert.deepEqual(tour.degresEntendus, journal.degres);
    assert.deepEqual([tour.justesEntendus, tour.fermeEntendu, tour.reluesDonnees, tour.muets], [journal.justes, journal.ferme, 10, 0]);
  }
  assert.deepEqual(resume.tours.map((x) => [x.epoque, x.fermeEntendu]).sort((x, y) => x[0] - y[0]), [[0, false], [200, true]]);
  assert.ok(lignes.some((l) => l.startsWith('**Tours sans maître**')));
  assert.ok(lignes.some((l) => /^\| 0° 3° \| 0:03\.0 \| élève \(prolonge\), 200 \| 0\.00 \| 10 \(tour : 10\) \| 10 \| 10 \| 10\/10 \| 0 \| 11\/11 \| oui \| oui \|$/.test(l)), lignes.join('\n'));
});

test('prothèse, sur un extrait : ce qui tombe après la fin du son n’est ni compté ni relu, et le rapport le dit', () => {
  // Tirages : un par seconde pendant vingt secondes ; le son n'en dure que cinq (« ecoute.mjs --a 5 »).
  const tirages = 'langue 2\ngraine 4\nclinamen 0\nmémoire a = do4 mi4\npossibles p = do4 | ré4 | mi4\nà 0s corde tire p toutes 1s répète 20 température 1 durée 0.5s\nà 0s verre rappelle ~ do4\nà 8s verre rappelle ~ do4';
  const court = analyserNoyau({ source: tirages, pcm: new Int16Array(2 * 5 * SR), sampleRate: SR, dossier: os.tmpdir() });
  assert.equal(court.resume.tirages, 5, 'les tirages de 0 à 4 s');
  assert.equal(court.resume.rappels, 1, 'le rappel de 0 s ; celui de 8 s est hors du son');
  assert.deepEqual(court.resume.horsExtrait, { tirages: 15, rappels: 1, surprises: compiler(tirages).surprises.filter((x) => x.t >= 5).length });
  assert.ok(court.lignes.some((l) => l.startsWith('**Extrait** : le son s’arrête à 0:05.0') && l.includes('15 tirages')), court.lignes.join('\n'));
  // Le son entier : rien n'est hors de l'extrait, et rien ne le dit.
  const entier = analyserNoyau({ source: tirages, pcm: new Int16Array(2 * 22 * SR), sampleRate: SR, dossier: os.tmpdir() });
  assert.equal(entier.resume.tirages, 20);
  assert.equal(entier.resume.horsExtrait, undefined);
  assert.ok(!entier.lignes.some((l) => l.startsWith('**Extrait**')));

  // Réseau et tours : le son de synthèse du test précédent, coupé à 2 s — avant le dernier temps des réponses, avant les tours.
  const source = `langue 2
graine 21
tempo 120
clinamen 0
tempérament 11 sur la3
réseau élève = prolonge neurones 24 vues 0.9
à 0s verre interroge élève vues réponse toutes 0.6s répète 5 époques 0 température 1 pan -0.7
à 0s verre interroge élève vues réponse toutes 0.6s répète 5 époques 200 température 0 pan 0.7 octave 1
à 3s verre interroge élève seul depuis 0° 3° toutes 0.25s époques 200 température 0 pan -0.7
à 3s corde interroge élève seul depuis 0° 3° toutes 0.25s époques 0 température 0 octave 1 pan 0.7`;
  const c = compiler(source);
  const secondes = 2;
  const voies = [new Float64Array(secondes * SR), new Float64Array(secondes * SR)];
  for (const e of c.evenements) pincer(voies[e.params.pan < 0 ? 0 : 1], e.t, e.notes[0].hz, 0.4, 0.12);
  const pcm = new Int16Array(2 * secondes * SR);
  for (let i = 0; i < secondes * SR; i++) {
    pcm[2 * i] = Math.round(32767 * Math.max(-1, Math.min(1, voies[0][i])));
    pcm[2 * i + 1] = Math.round(32767 * Math.max(-1, Math.min(1, voies[1][i])));
  }
  const { lignes, resume } = analyserNoyau({ source, pcm, sampleRate: SR, dossier: os.tmpdir() });
  // Réponses à 0, 0,6 et 1,2 s dans chaque ligne : six relues, toutes celles du réseau ; celles de 1,8 et 2,4 s, hors du son.
  const { vues } = resume.reseaux[0];
  assert.deepEqual([vues.reponses, vues.reluesDonnees, vues.muettes], [6, 6, 0], JSON.stringify(vues));
  assert.equal(resume.horsExtrait.reponses, 4);
  // Les deux tours commencent à 3 s : ni relus, ni conclus.
  assert.ok(!resume.tours?.length, JSON.stringify(resume.tours));
  assert.equal(resume.horsExtrait.tours, 2);
  assert.ok(lignes.some((l) => l.startsWith('**Extrait** : le son s’arrête à 0:02.0') && l.includes('4 réponses') && l.includes('2 tours')), lignes.join('\n'));

  // Coupé à 4 s : les trois premiers pas de chaque tour (3, 3,25 et 3,5 s) sont relus ; le cercle n'est pas conclu.
  const voies4 = [new Float64Array(4 * SR), new Float64Array(4 * SR)];
  for (const e of c.evenements) pincer(voies4[e.params.pan < 0 ? 0 : 1], e.t, e.notes[0].hz, 0.4, 0.12);
  const pcm4 = new Int16Array(2 * 4 * SR);
  for (let i = 0; i < 4 * SR; i++) {
    pcm4[2 * i] = Math.round(32767 * Math.max(-1, Math.min(1, voies4[0][i])));
    pcm4[2 * i + 1] = Math.round(32767 * Math.max(-1, Math.min(1, voies4[1][i])));
  }
  const coupe = analyserNoyau({ source, pcm: pcm4, sampleRate: SR, dossier: os.tmpdir() });
  assert.equal(coupe.resume.tours.length, 2);
  for (const tour of coupe.resume.tours) {
    const journal = c.tours.find((x) => x.epoque === tour.epoque);
    assert.deepEqual(tour.degresEntendus, journal.degres.slice(0, 3));
    assert.deepEqual([tour.pasRelus, tour.muets, tour.reluesDonnees, tour.fermeEntendu], [3, 0, 3, null]);
  }
  assert.equal(coupe.resume.horsExtrait.pasDeTours, 14);
});

// ----------------------------------------------------------------------------------------- les rappels, à l'oreille

// Trois souvenirs dans trois registres ; un rappel net, un rappel chauffé (netteté 0) que l'on capte, puis un fragment
// du mélange capté — qu'aucun souvenir écrit ne contient — rappelé net. Graine 1 : le rappel chauffé joue
// 0° −31° 17° 61° (medium, grave, medium, aigu).
const RECUIT = `langue 2
graine 1
tempo 120
clinamen 0
tempérament 53 sur la4
mémoire grave = -22° -31° -39° -53°
mémoire medium = 0° 9° 17° 31°
mémoire aigu = 84° 77° 68° 61°
mémoire mêlée = écoute verre de 1.5s à 2.5s toutes 0.25s
à 0.25s verre rappelle ~ 9° 17° netteté 40 toutes 0.25s
à 1.5s verre rappelle ~ 9° 17° netteté 0 toutes 0.25s
à 3s verre rappelle ~ -31° 17° 61° netteté 40 toutes 0.25s`;

// Le son d'essai : chaque note pincée au centre, à la hauteur que donne « hauteurDe » (par défaut, celle qui est jouée).
function sonDe(c, hauteurDe = (e) => e.notes[0].hz) {
  const n = 6 * SR;
  const voie = new Float64Array(n);
  for (const e of c.evenements) if (e.notes?.length) pincer(voie, e.t, hauteurDe(e), 0.4, 0.12);
  const pcm = new Int16Array(2 * n);
  for (let i = 0; i < n; i++) pcm[2 * i] = pcm[2 * i + 1] = Math.round(32767 * Math.max(-1, Math.min(1, voie[i])));
  return pcm;
}

test('prothèse des rappels : le rappel froid d’un fragment du mélange capté ressemble, à l’oreille, au mélange plus qu’à chaque souvenir', () => {
  const c = compiler(RECUIT);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements, []);
  assert.deepEqual(c.rappels.map((r) => [r.dominant, r.fidelite]), [['medium', 1], ['grave', 0.25], ['mêlée', 1]]);
  const { lignes, resume } = analyserNoyau({ source: RECUIT, pcm: sonDe(c), sampleRate: SR, dossier: os.tmpdir() });
  assert.ok(lignes.includes('| 0:03.0 | 40 | mêlée | 4 | 4 | 1 | 2 | 1 | 4 | mêlée |'), lignes.join('\n'));
  const [net, chaud, froid] = resume.rappelsRelus;
  // Net : le souvenir écrit, en entier ; la mémoire captée n'existe pas encore.
  assert.deepEqual([net.reluesJouees, net.parts, net.plusProches], [4, { grave: 0, medium: 4, aigu: 0 }, ['medium']]);
  // Chauffé (netteté 0, tous les poids égaux : le journal nomme le premier) : un peu de chacun.
  assert.deepEqual([chaud.reluesJouees, chaud.parts], [4, { grave: 1, medium: 2, aigu: 1 }]);
  // Froid, après la capture : le mélange tout entier, plus que chaque souvenir écrit.
  assert.deepEqual([froid.dominant, froid.reluesJouees, froid.muettes, froid.parts, froid.plusProches], ['mêlée', 4, 0, { grave: 1, medium: 2, aigu: 1, mêlée: 4 }, ['mêlée']]);
});

test('prothèse des rappels : c’est le son qui est relu, non le journal — un son qui ne fait pas ce que dit la partition se trahit', () => {
  const c = compiler(RECUIT);
  // Le son joue, à la place du rappel froid, le souvenir medium : la prothèse l'entend, quoi que dise le journal.
  const medium = [0, 9, 17, 31].map((k) => 440 * Math.pow(2, k / 53));
  const ligneFroide = c.rappels[2].ligne;
  const triche = sonDe(c, (e) => (e.ligne === ligneFroide ? medium[Math.round((e.t - 3) / 0.25)] : e.notes[0].hz));
  const froid = analyserNoyau({ source: RECUIT, pcm: triche, sampleRate: SR, dossier: os.tmpdir() }).resume.rappelsRelus[2];
  assert.equal(froid.dominant, 'mêlée');
  assert.deepEqual([froid.reluesJouees, froid.parts, froid.plusProches], [2, { grave: 0, medium: 4, aigu: 0, mêlée: 2 }, ['medium']]);
  // Dans le silence, rien n'est relu, et aucune mémoire n'est la plus proche.
  const muet = analyserNoyau({ source: RECUIT, pcm: new Int16Array(2 * 6 * SR), sampleRate: SR, dossier: os.tmpdir() }).resume.rappelsRelus[2];
  assert.deepEqual([muet.muettes, muet.reluesJouees, muet.plusProches], [4, 0, []]);
});
