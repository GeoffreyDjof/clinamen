// « décharge » (langue 2) : des neurones à intégration et fuite qui s'inhibent ; une note à chaque décharge, à l'instant
// où le potentiel passe le seuil. Le rythme n'est écrit nulle part : il naît de la compétition.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { exp, ln } from '../src/langue/exact.js';
import { PAS_DECHARGE, PLAFOND_DECHARGES, simulerDecharges } from '../src/langue/decharges.js';
import { PARTITION_TEMOIN, empreinteDesDecharges } from './decharges-temoin.mjs';
import { analyserNoyau, apparierDecharges, relireDecharges, statistiqueDecharges } from '../tools/noyau-ecoute.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const NOTES = '0° 9° 17° 31° 44°';
// Une grappe de cinq neurones, et ce que la ligne en joue.
const grappe = (ligne, { entete = 'clinamen 0', declaration = `neurones grappe = ${NOTES} fuite 0.4s réfraction 0.08s`, graine = 7 } = {}) =>
  `langue 2\ngraine ${graine}\ntempérament 53 sur la4\n${entete}\n${declaration}\n${ligne}\n`;
const messages = (c) => c.erreurs.map((e) => e.message);
const neurones = (c) => c.decharges.map((x) => x.neurone);
const intervalles = (liste) => liste.slice(1).map((x, k) => x.t - liste[k].t);
const variation = (xs) => {
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) * (x - m), 0) / xs.length) / m;
};

test('décharge : une note à chaque décharge, à son instant, sur la note de son neurone — et le journal le dit', () => {
  const c = compiler(grappe('de 0:02 à 0:32 cloche décharge grappe courant 0.9→1.5 force 0.2→0.6', { entete: 'clinamen 0.15' }));
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements, []);
  const sonnes = c.evenements.filter((e) => e.organe === 'cloche');
  assert.ok(sonnes.length > 20, `${sonnes.length} décharges`);
  assert.equal(c.decharges.length, sonnes.length);
  const parId = new Map(sonnes.map((e) => [e.id, e]));
  const degres = NOTES.split(' ').map((n) => parseInt(n, 10));
  for (const x of c.decharges) {
    const e = parId.get(x.id);
    assert.ok(e, `l’événement ${x.id} manque`);
    assert.equal(e.t, x.t);
    assert.equal(e.tNominal, x.t, 'aucun écart ne déplace une décharge');
    assert.deepEqual(e.decharge, { nom: 'grappe', neurone: x.neurone });
    assert.equal(e.notes.length, 1);
    assert.equal(e.notes[0].degre, degres[x.neurone]);
    assert.equal(e.notes[0].cents, 0);
    assert.equal(e.params.devie, 0);
    assert.ok(x.t >= 2 && x.t < 32);
    // Les potentiels, à cet instant : le seuil pour celui qui décharge, en dessous pour les autres.
    assert.equal(x.potentiels.length, 5);
    assert.equal(x.potentiels[x.neurone], 1);
    assert.ok(x.potentiels.every((v, i) => i === x.neurone || v < 1));
    assert.equal(x.temperature, 1);
  }
  // Les rampes de la ligne s'étalent sur la fenêtre : la force monte avec le temps.
  assert.ok(sonnes[0].params.force < 0.25 && sonnes.at(-1).params.force > 0.55);
  assert.ok(c.decharges.every((x, k) => k === 0 || x.t >= c.decharges[k - 1].t), 'journal rangé par instant');
});

test('décharge : déterministe ; la graine change le bruit ; insérer une ligne ou un commentaire ne déplace rien', () => {
  const source = grappe('de 0:00 à 0:30 cloche décharge grappe courant 0.9→1.4', { entete: 'clinamen 0.15' });
  const a = compiler(source);
  const b = compiler(source);
  assert.deepEqual(b.decharges, a.decharges);
  assert.deepEqual(b.evenements.map((e) => [e.id, e.t]), a.evenements.map((e) => [e.id, e.t]));
  assert.notDeepEqual(compiler(source.replace('graine 7', 'graine 8')).decharges.map((x) => x.t), a.decharges.map((x) => x.t));
  const insere = compiler(source.replace('neurones grappe', '# un commentaire\nà 0:05 verre la4 dévie 0\n\nneurones grappe'));
  const deLaGrappe = (c) => c.evenements.filter((e) => e.organe === 'cloche').map((e) => [e.id, e.t]);
  assert.deepEqual(deLaGrappe(insere), deLaGrappe(a));
});

test('décharge : mêmes bits dans tous les moteurs — table d’or, et Bun s’il est là', () => {
  // La simulation n'emploie que + − × ÷, la racine carrée et exp de exact.js : l'empreinte est la même partout.
  assert.equal(empreinteDesDecharges(), '99:42a97544');
  const bun = spawnSync('bun', [path.join(ICI, 'decharges-temoin.mjs')], { encoding: 'utf8' });
  if (bun.error) return; // Bun absent : la table d'or tient lieu de second moteur.
  assert.equal(bun.status, 0, bun.stderr);
  assert.equal(bun.stdout.trim(), empreinteDesDecharges(), 'Bun et Node ne donnent pas les mêmes instants');
});

test('décharge : aucune grille — ni le pas de la simulation, ni un pas commun, ni le tempo', () => {
  const source = grappe('de 0:00 à 1:00 cloche décharge grappe courant 0.95→1.3 inhibition 0.5', { entete: 'clinamen 0.3' });
  const c = compiler(source);
  const d = c.decharges;
  assert.ok(d.length > 60, `${d.length} décharges`);
  // L'instant d'une décharge est interpolé là où le potentiel passe le seuil, pas arrondi au pas de 2 ms.
  const surLePas = d.filter((x) => Math.abs(x.t / PAS_DECHARGE - Math.round(x.t / PAS_DECHARGE)) < 1e-6).length;
  assert.ok(surLePas <= 1, `${surLePas} décharges sur la grille du pas`);
  // Aucun pas commun, de 5 ms à 2 s, ne mesure tous les intervalles à 1 ms près.
  const ints = intervalles(d);
  for (let q = 0.005; q <= 2; q += 0.0001) {
    const tous = ints.every((x) => Math.abs(x - q * Math.round(x / q)) <= 0.001);
    assert.ok(!tous, `les intervalles sont des multiples de ${q.toFixed(4)} s`);
  }
  // Le tempo n'y est pour rien.
  for (const tempo of ['tempo 60', 'tempo 133']) {
    assert.deepEqual(compiler(source.replace('clinamen 0.3', `clinamen 0.3\n${tempo}`)).decharges.map((x) => x.t), d.map((x) => x.t), tempo);
  }
});

test('décharge : seul et sans bruit, un neurone décharge toutes les fuite·ln(I/(I−1)) secondes, réfraction en plus', () => {
  for (const [fuite, I, refraction] of [[0.4, 1.4, 0.08], [1.2, 1.1, 0.3], [0.05, 3, 0.02]]) {
    const c = compiler(grappe(`de 0:00 à 0:40 corde décharge solo courant ${I}`, { declaration: `neurones solo = la4 fuite ${fuite}s réfraction ${refraction}s` }));
    const periode = fuite * ln(I / (I - 1)) + refraction;
    const ints = intervalles(c.decharges);
    assert.ok(ints.length > 5);
    for (const x of ints) assert.ok(Math.abs(x - periode) < 1e-4, `fuite ${fuite}, courant ${I} : ${x} au lieu de ${periode}`);
  }
  // Sous le seuil, sans bruit, jamais.
  assert.equal(compiler(grappe('de 0:00 à 0:20 corde décharge solo courant 0.99', { declaration: 'neurones solo = la4' })).decharges.length, 0);
});

test('décharge : l’inhibition change qui décharge — chacun pour soi, l’alternance, le gagnant prend tout', () => {
  const avec = (g) => compiler(grappe(`de 0:00 à 0:40 cloche décharge grappe courant 1.4 inhibition ${g}`));
  // Sans inhibition, chacun suit sa propre période, quelle que soit la note des autres.
  const libres = avec(0);
  const periode = 0.4 * ln(1.4 / 0.4) + 0.08;
  for (let i = 0; i < 5; i++) {
    const siens = libres.decharges.filter((x) => x.neurone === i);
    assert.ok(siens.length >= 30);
    for (const x of intervalles(siens)) assert.ok(Math.abs(x - periode) < 1e-4);
  }
  // Inhibition modérée : jamais deux fois de suite le même, chacun à son tour, au même pouls.
  const tour = avec(0.6);
  const fin = tour.decharges.filter((x) => x.t > 10);
  assert.ok(fin.every((x, k) => k === 0 || x.neurone !== fin[k - 1].neurone), 'deux fois de suite le même');
  assert.ok(variation(intervalles(fin)) < 0.01, 'le pouls n’est pas régulier');
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(fin.filter((x) => x.neurone === i).length - fin.length / 5) <= 1);
  // L'inhibition ralentit la grappe entière : le pouls n'est plus la période d'un neurone, ni sa cinquième partie.
  const pouls = intervalles(fin)[0];
  assert.ok(pouls > periode / 5 * 1.5 && pouls < periode, `${pouls}`);
  // Au-delà du seuil, la première décharge retire aux autres plus qu'ils n'ont : le gagnant prend tout.
  const tout = avec(1.5);
  assert.ok(new Set(neurones(tout).slice(1)).size === 1, neurones(tout).join(''));
  // Le journal le montre : à chaque décharge du gagnant, les autres, partis sous le seuil puis repoussés de l'inhibition à
  // la décharge précédente, n'ont pas pu remonter au-delà de I − (I + g − 1)·exp(−Δ/fuite).
  tout.decharges.slice(1).forEach((x2, k) => {
    if (k === 0) return;
    const x1 = tout.decharges[k];
    const plafond = 1.4 - (1.4 + 1.5 - 1) * exp(-(x2.t - x1.t) / 0.4);
    assert.ok(plafond < 1);
    for (let j = 0; j < 5; j++) if (j !== x2.neurone) assert.ok(x2.potentiels[j] < plafond + 1e-9, `${x2.potentiels[j]} > ${plafond}`);
  });
});

test('décharge : sous le seuil, seul le bruit fait décharger — la température le règle, la graine le donne', () => {
  const compte = (entete, ligne = 'de 0:00 à 1:00 cloche décharge grappe courant 0.9') => compiler(grappe(ligne, { entete })).decharges.length;
  assert.equal(compte('clinamen 0'), 0);
  // Plus la température monte, plus le bruit fait décharger : T = 0,25, puis 1, puis 4.
  const [frais, tiede, chaud] = ['clinamen 0.0375', 'clinamen 0.15', 'clinamen 0.6'].map((e) => compte(e));
  assert.ok(frais > 0 && tiede > frais && chaud > tiede, `${frais}, ${tiede}, ${chaud}`);
  // La température de la ligne l'emporte sur le clinamen.
  assert.equal(compte('clinamen 0.6', 'de 0:00 à 1:00 cloche décharge grappe courant 0.9 température 0'), 0);
  const quatre = 'de 0:00 à 1:00 cloche décharge grappe courant 0.9 température 4';
  assert.ok(compte('clinamen 0', quatre) > tiede);
  assert.equal(compte('clinamen 0', quatre), compte('clinamen 0.6', quatre));
  // Une courbe de clinamen : la grappe s'éveille quand elle chauffe.
  const c = compiler(grappe('de 0:00 à 1:00 cloche décharge grappe courant 0.9', { entete: 'clinamen 0\nde 0:30 à 0:31 clinamen 0→0.6' }));
  assert.ok(c.decharges.length > 0 && c.decharges.every((x) => x.t > 30));
});

test('décharge : les neurones sont les mêmes d’une ligne à l’autre — repris là où ils ont été laissés, après avoir fui', () => {
  const longue = compiler(grappe('de 0:00 à 0:40 cloche décharge grappe courant 1.4 inhibition 0.6'));
  const coupee = compiler(grappe('de 0:00 à 0:16 cloche décharge grappe courant 1.4 inhibition 0.6\nde 0:16 à 0:40 verre décharge grappe courant 1.4 inhibition 0.6'));
  assert.deepEqual(neurones(coupee), neurones(longue));
  coupee.decharges.forEach((x, k) => assert.ok(Math.abs(x.t - longue.decharges[k].t) < 1e-6));
  // Après un long silence, ils ont fui jusqu'au repos : tous repartent de presque rien, et le premier décharge au bout
  // de la montée d'un neurone au repos.
  const apres = compiler(grappe('de 0:00 à 0:10 cloche décharge grappe courant 1.4 inhibition 0.6\nde 0:30 à 0:40 cloche décharge grappe courant 1.4 inhibition 0.6'));
  const premiere = apres.decharges.find((x) => x.t >= 30);
  assert.ok(Math.abs(premiere.t - 30 - 0.4 * ln(1.4 / 0.4)) < 1e-3, `${premiere.t}`);
  // Deux lignes ne jouent pas la même grappe en même temps ; deux grappes, si.
  assert.deepEqual(messages(compiler(grappe('de 0:00 à 0:20 cloche décharge grappe\nde 0:10 à 0:30 verre décharge grappe'))),
    ['ligne 7 : les neurones « grappe » jouent déjà de 0:00.0 à 0:20.0 (ligne 6) : une seule ligne à la fois']);
  assert.equal(compiler(grappe('de 0:00 à 0:20 cloche décharge grappe\nde 0:10 à 0:30 verre décharge autre', { declaration: `neurones grappe = ${NOTES}\nneurones autre = la4 do5` })).ok, true);
  // Sous deux options d'un même choix, qui ne sonnent jamais ensemble, si.
  const choix = compiler(grappe('de 0:00 à 0:20 cloche décharge grappe si voie a\nde 0:10 à 0:30 verre décharge grappe si voie b', { declaration: `choix voie = a 1 | b 1\nneurones grappe = ${NOTES}` }));
  assert.equal(choix.ok, true, JSON.stringify(choix.erreurs));
  assert.equal(new Set(choix.evenements.filter((e) => e.decharge).map((e) => e.organe)).size, 1);
});

test('décharge : dans un même pas, l’ordre des passages est recalculé après chaque inhibition — personne ne décharge après un autre déjà passé', () => {
  // Un seul pas de 2 ms, bruits choisis : le neurone 0 passe le seuil le premier ; le 1, parti tout près du seuil mais
  // qui monte lentement, passait avant le 2 ; l'inhibition du 0 recule le 1 plus que le 2 (sa montée est plus courte).
  // Le 2 décharge donc avant lui, et son inhibition repousse le 1 sous le seuil.
  const bruits = [0.612, 0.1705, 1.2358].map((xi) => (xi / Math.sqrt(3) + 1) / 2);
  let k = 0;
  const { decharges } = simulerDecharges({
    n: 3, fuite: 0.02, refraction: 0.02, fenetre: 0.002, initiaux: [0.99, 0.95, 0.5],
    courant: () => 1, inhibition: () => 0.0882, temperature: () => 400, aleatoire: () => bruits[k++ % 3],
  });
  assert.deepEqual(decharges.map((x) => x.neurone), [0, 2]);
  assert.ok(decharges[1].potentiels[1] < 1, `${decharges[1].potentiels[1]}`);
  // L'exemple de la revue : sept neurones rapides et chauds, une inhibition faible ; et quelques graines de plus. À
  // chaque décharge, les autres sont encore sous le seuil (ou y arrivent au même instant).
  for (let graine = 1; graine <= 6; graine++) {
    const c = compiler(`langue 2\ngraine ${graine}\nclinamen 0.6\nneurones g = do4 re4 mi4 fa4 sol4 la4 si4 fuite 0.02s réfraction 0.02s\nde 0s à 10s verre décharge g courant 10 inhibition 0.01\n`);
    assert.equal(c.decharges.length, PLAFOND_DECHARGES);
    for (const x of c.decharges) {
      assert.ok(x.potentiels.every((p, j) => j === x.neurone || p <= 1), `graine ${graine}, ${x.t} s, neurone ${x.neurone} : ${x.potentiels.join(' ')}`);
    }
  }
});

test('décharge : le dernier pas s’arrête à la fin de la fenêtre — l’état laissé à la ligne suivante n’est pas pris dans l’avenir', () => {
  // Une fenêtre qui ne tombe pas sur un multiple du pas de 2 ms : la grappe est laissée à sa fin, pas un pas plus loin.
  const seul = { n: 1, fuite: 0.4, refraction: 0.08, initiaux: [0], courant: () => 1.4, inhibition: () => 0, temperature: () => 0, aleatoire: () => 0.5 };
  assert.equal(simulerDecharges({ ...seul, fenetre: 1.001 }).etat.fin, 1.001);
  assert.equal(simulerDecharges({ ...seul, fenetre: 1 }).etat.fin, 1);
  // Le potentiel laissé est celui de cet instant : sans bruit et à courant constant, il vaut I·(1 − exp(−t/fuite)).
  const laisse = simulerDecharges({ ...seul, fenetre: 0.301 }).etat.v[0];
  assert.ok(Math.abs(laisse - 1.4 * (1 - exp(-0.301 / 0.4))) < 1e-12, `${laisse}`);
  // Une ligne coupée en fenêtres de 301 ms, ou de 1 ms, joue comme la ligne entière : rien n'est intégré deux fois.
  const solo = (lignes) => compiler(grappe(lignes, { declaration: 'neurones solo = la4 fuite 0.4s réfraction 0.08s' }));
  const entiere = solo('de 0s à 3s corde décharge solo courant 1.4');
  assert.equal(entiere.decharges.length, 5);
  const coupes = [0, 0.301, 0.602, 0.903, 1.204, 1.505, 1.806, 2.107, 2.408, 2.709, 3];
  const en301 = solo(coupes.slice(1).map((t, k) => `de ${coupes[k]}s à ${t}s corde décharge solo courant 1.4`).join('\n'));
  const en1 = solo(Array.from({ length: 3000 }, (_, k) => `de ${(k / 1000).toFixed(3)}s à ${((k + 1) / 1000).toFixed(3)}s corde décharge solo courant 1.4`).join('\n'));
  for (const coupee of [en301, en1]) {
    assert.equal(coupee.ok, true, JSON.stringify(coupee.erreurs));
    assert.equal(coupee.decharges.length, entiere.decharges.length);
    coupee.decharges.forEach((x, k) => assert.ok(Math.abs(x.t - entiere.decharges[k].t) < 1e-5, `${x.t} au lieu de ${entiere.decharges[k].t}`));
  }
});

test('décharge : la fenêtre entière compte dans la durée de la pièce, même muette, même quand la grappe se tait avant sa fin', () => {
  // Sous le seuil et sans bruit, aucune décharge : la pièce dure pourtant toute la fenêtre (et les deux secondes de fin).
  const muette = compiler(grappe('de 0s à 60s verre décharge solo courant 0.9', { declaration: 'neurones solo = la4' }));
  assert.equal(muette.ok, true, JSON.stringify(muette.erreurs));
  assert.equal(muette.decharges.length, 0);
  assert.equal(muette.duree, 62);
  // Le courant retombe : la dernière décharge sonne vers 21 s, la fenêtre court jusqu'à 60 s.
  const eteinte = compiler(grappe('de 0s à 60s verre décharge solo courant 1.4→0', { declaration: 'neurones solo = la4' }));
  assert.ok(eteinte.decharges.length > 0 && eteinte.decharges.at(-1).t < 30, `${eteinte.decharges.at(-1)?.t}`);
  assert.equal(eteinte.duree, 62);
  // Deux fenêtres qui se suivent : la seconde, muette, compte aussi ; une durée écrite en tête l'emporte toujours.
  assert.equal(compiler(grappe('de 0s à 10s verre décharge solo courant 1.4\nde 10s à 40s verre décharge solo courant 0.5', { declaration: 'neurones solo = la4' })).duree, 42);
  assert.equal(compiler(grappe('de 0s à 60s verre décharge solo courant 0.9', { entete: 'clinamen 0\ndurée 0:30', declaration: 'neurones solo = la4' })).duree, 30);
});

test('décharge : sous « mondes 2 », le même éveil et deux bruits — un monde à chaque oreille dès que la température monte', () => {
  const froid = compiler(grappe('de 0:00 à 0:30 cloche décharge grappe courant 1.3', { entete: 'clinamen 0\nmondes 2' }));
  assert.equal(froid.stats.nbDivergents, 0);
  assert.equal(froid.bifurcation, null);
  assert.deepEqual(froid.decharges.filter((x) => x.monde === 'B').map((x) => x.t), froid.decharges.filter((x) => x.monde === 'A').map((x) => x.t));
  const tiede = compiler(grappe('de 0:00 à 0:30 cloche décharge grappe courant 1.3', { entete: 'clinamen 0.15\nmondes 2' }));
  assert.ok(tiede.stats.nbDivergents > 0);
  assert.ok(tiede.bifurcation);
  const ids = new Set(tiede.evenements.map((e) => e.id));
  for (const x of tiede.decharges) assert.ok(ids.has(x.id), x.id);
  assert.ok(tiede.decharges.some((x) => x.monde === 'B' && x.id.endsWith('~B')));
});

test('décharge : les garde-fous et les erreurs, dits en français à la ligne', () => {
  const erreur = (ligne, declaration) => messages(compiler(grappe(ligne, declaration ? { declaration } : {})));
  const cas = [
    ['à 0:00 cloche décharge grappe', null, 'ligne 6 : une ligne « décharge » s’écrit sur une fenêtre : de <T1> à <T2> (exemple : de 0:10 à 1:10 verre décharge grappe)'],
    ['de 0:00 à 5:01 cloche décharge grappe', null, 'ligne 6 : fenêtre de décharges trop longue : 300 s au plus'],
    ['de 0:00 à 0:10 cloche décharge nuée', null, 'ligne 6 : neurones inconnus « nuée »'],
    ['de 0:00 à 0:10 pluie décharge grappe', null, 'ligne 6 : une décharge se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)'],
    ['de 0:00 à 0:10 cloche décharge grappe la4', null, 'ligne 6 : une ligne « décharge » est sa seule source de notes (placer « décharge nom » juste après l’organe)'],
    ['de 0:00 à 0:10 cloche décharge grappe toutes 0.5s', null, 'ligne 6 : « toutes » n’a pas cours sur une ligne « décharge » : son temps est celui des décharges'],
    ['de 0:00 à 0:10 cloche décharge grappe répète 4', null, 'ligne 6 : « répète » n’a pas cours sur une ligne « décharge » : son temps est celui des décharges'],
    ['de 0:00 à 0:10 cloche décharge grappe halo 0.3', null, 'ligne 6 : « halo » n’a pas cours sur une ligne « décharge »'],
    ['de 0:00 à 0:10 cloche décharge grappe fuite 0.2s', null, 'ligne 6 : « fuite » se déclare avec les neurones (exemple : neurones grappe = 0° 9° 17° fuite 0.8s)'],
    ['de 0:00 à 0:10 cloche décharge grappe dévie 0.1', null, 'ligne 6 : « dévie » n’a pas cours sur une ligne « décharge » : ses instants et ses hauteurs sont ceux des décharges'],
    ['de 0:00 à 0:10 cloche décharge grappe courant 11', null, 'ligne 6 : « courant » attend un nombre ou une rampe entre 0 et 10 (exemple : courant 0.9→1.4)'],
    ['de 0:00 à 0:10 cloche décharge grappe inhibition 0→5', null, 'ligne 6 : « inhibition » attend un nombre ou une rampe entre 0 et 4 (exemple : inhibition 0.2→0.8)'],
    ['de 0:00 à 0:10 cloche décharge grappe durée vite', null, 'ligne 6 : « durée » attend la durée de chaque note (exemple : durée 0.8s)'],
    ['de 0:00 à 0:10 cloche tire ciel décharge grappe', `possibles ciel = la4 | do5\nneurones grappe = ${NOTES}`, 'ligne 7 : choisir une seule source de notes : « tire », « interroge » ou « décharge »'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = ', 'ligne 5 : déclaration incomplète de « grappe » après le signe ='],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = la4 _ do5', 'ligne 5 : un neurone porte une note, pas un silence (« grappe »)'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = la4 vent', 'ligne 5 : note inconnue « vent » dans « grappe »'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = 900°', 'ligne 5 : degré « 900° » hors de la tessiture MIDI 0–127 dans « grappe »'],
    ['de 0:00 à 0:10 cloche décharge grappe', `neurones grappe = ${Array.from({ length: 17 }, (_, i) => `${i}°`).join(' ')}`, 'ligne 5 : de 1 à 16 neurones dans « grappe », une note par neurone'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = fuite 0.2s', 'ligne 5 : de 1 à 16 neurones dans « grappe », une note par neurone'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = la4 fuite 0.01s', 'ligne 5 : « fuite » attend une durée entre 0.02s et 10s (exemple : fuite 0.8s)'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = la4 réfraction 5s', 'ligne 5 : « réfraction » attend une durée entre 0.02s et 4s (exemple : réfraction 0.1s)'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = la4 inhibition -1', 'ligne 5 : « inhibition » attend un nombre entre 0 et 4 (exemple : inhibition 0.6)'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = la4 fuite 0.2s fuite 0.3s', 'ligne 5 : « fuite » écrit deux fois dans « grappe »'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'neurones grappe = la4 seuil 1', 'ligne 5 : note inconnue « seuil » dans « grappe »'],
    ['de 0:00 à 0:10 cloche décharge la4', 'neurones la4 = do5', 'ligne 5 : le nom des neurones doit être distinct des notes et des paramètres'],
    ['de 0:00 à 0:10 cloche décharge courant', 'neurones courant = do5', 'ligne 5 : le nom des neurones doit être distinct des notes et des paramètres'],
    ['de 0:00 à 0:10 cloche décharge grappe', 'possibles grappe = la4 | do5\nneurones grappe = do5', 'ligne 6 : nom déjà déclaré « grappe »'],
  ];
  for (const [ligne, declaration, attendu] of cas) assert.ok(erreur(ligne, declaration).includes(attendu), `${ligne} / ${declaration} → ${JSON.stringify(erreur(ligne, declaration))}`);
  // Le plafond : au-delà de 1024 décharges, la ligne se tait, et la compilation le dit à la ligne.
  const trop = compiler(grappe('de 0:00 à 2:00 cloche décharge nuée courant 10 inhibition 0', { declaration: `neurones nuée = ${Array.from({ length: 16 }, (_, i) => `${i}°`).join(' ')} fuite 0.02s réfraction 0.02s` }));
  assert.equal(trop.ok, true);
  assert.equal(trop.decharges.length, PLAFOND_DECHARGES);
  assert.equal(trop.avertissements.length, 1);
  assert.match(trop.avertissements[0].message, /^ligne 6 : « décharge nuée » atteint 1024 décharges à 0:0\d\.\d : la ligne se tait ensuite/);
});

test('décharge : rien de tout cela sans « langue 2 » ; et ses mots ne sont pas des variables', () => {
  const v1 = compiler(`graine 7\nneurones grappe = la4 do5\nde 0:00 à 0:10 cloche la4\n`);
  assert.deepEqual(messages(v1), ['ligne 2 : directive ou repère temporel inconnu « neurones »']);
  const v1Ligne = compiler(`graine 7\nde 0:00 à 0:10 cloche décharge grappe\n`);
  assert.equal(v1Ligne.evenements.some((e) => e.decharge), false);
  assert.equal(v1Ligne.decharges, undefined);
  // Les mots des décharges sont des mots de la langue ; une variable donne un nombre au courant ou à la fuite.
  for (const mot of ['neurones', 'décharge', 'courant', 'fuite', 'inhibition', 'réfraction']) {
    assert.deepEqual(messages(compiler(grappe('de 0:00 à 0:10 cloche décharge grappe'), { variables: { [mot]: 1 } })), [`option « variables » : « ${mot} » est un mot de la langue`], mot);
  }
  const ecrite = compiler(grappe('de 0:00 à 0:20 cloche décharge grappe courant 0.9→1.4', { entete: 'clinamen 0.15', declaration: `neurones grappe = ${NOTES} fuite 0.4s` }));
  const variable = compiler(grappe('de 0:00 à 0:20 cloche décharge grappe courant bas→haut', { entete: 'clinamen 0.15', declaration: `neurones grappe = ${NOTES} fuite membrane` }), { variables: { bas: 0.9, haut: 1.4, membrane: 0.4 } });
  assert.equal(variable.ok, true, JSON.stringify(variable.erreurs));
  assert.deepEqual(variable.decharges.map((x) => x.t), ecrite.decharges.map((x) => x.t));
});

test('décharge : l’oreille de la langue (« soit … = écoute pouls ») entend le pouls que la grappe fait naître, et que nul n’a écrit', () => {
  const c = compiler(grappe('de 0:00 à 0:40 cloche décharge grappe courant 1.4 inhibition 0.6\nsoit battue = écoute pouls cloche de 0:20 à 0:40\nà 0:40 corde motif 0° 31° toutes battue dévie 0'));
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const pouls = intervalles(c.decharges.filter((x) => x.t >= 20))[0];
  assert.ok(Math.abs(c.ecoutes[0].valeur - pouls) < 1e-6, `${c.ecoutes[0].valeur} contre ${pouls}`);
  const corde = c.evenements.filter((e) => e.organe === 'corde');
  assert.ok(Math.abs(corde[1].t - corde[0].t - pouls) < 1e-6);
});

test('LANGUE.md 8.21 : les mots des décharges sont documentés, et ce que l’exemple annonce, le compilateur le donne', () => {
  const texte = fs.readFileSync(path.join(ICI, '..', 'LANGUE.md'), 'utf8');
  const section = texte.slice(texte.indexOf('\n### 8.21 '), texte.indexOf('\n### 8.22 '));
  assert.ok(section.length > 1000, 'la section 8.21 manque');
  for (const mot of ['neurones', 'décharge', 'courant', 'fuite', 'inhibition', 'réfraction']) assert.ok(section.includes('`' + mot + '`'), mot);
  assert.ok(texte.includes('| `decharges` |') && texte.includes('| `decharge` |'), 'le journal et le champ ne sont pas décrits en 8.13');
  const [source] = [...section.matchAll(/```clinamen\n([\s\S]*?)```/g)].map((m) => m[1]);
  const c = compiler(source);
  assert.equal(c.ok, true);
  const entre = (t1, t2) => c.decharges.filter((x) => x.t >= t1 && x.t < t2);
  // « De 0 à 20 s, le courant reste sous le seuil : seul le bruit la fait décharger, rarement et sans régularité. »
  const naissance = entre(0, 20);
  assert.ok(naissance.length > 0 && naissance.length < 25, `${naissance.length}`);
  assert.ok(naissance.every((x) => x.courant < 1 && x.temperature > 0));
  assert.ok(variation(intervalles(naissance)) > 0.2);
  // « De 20 à 40 s, … en deux secondes la grappe trouve un pouls que rien n’écrit, et chaque neurone y passe à son tour,
  // toujours dans le même ordre. »
  const pouls = entre(22, 40);
  const ints = intervalles(pouls);
  assert.ok(ints.every((x) => Math.abs(x - ints[0]) < 0.001), 'pas de pouls régulier après 22 s');
  const ordre = pouls.slice(0, 5).map((x) => x.neurone);
  assert.equal(new Set(ordre).size, 5);
  assert.ok(pouls.every((x, k) => x.neurone === ordre[k % 5]), 'l’ordre change');
  // « À 40 s, l’inhibition dépasse le seuil : le premier qui décharge fait taire tous les autres. »
  const gagnant = entre(40, 50);
  assert.ok(gagnant.length > 10 && new Set(gagnant.map((x) => x.neurone)).size === 1);
});

// ----------------------------------------------------------------------------------------------- la prothèse

// Un rendu d'essai : chaque décharge du journal pincée à son instant, sur la note de son neurone (partiels inharmoniques,
// déclin de 1,5 s : les notes se chevauchent), et un bourdon grave qui tient tout du long. « retard » décale tout.
const SR = 22050;
function rendre(c, duree, { retard = 0, declin = 1.5 } = {}) {
  const signal = new Float64Array(Math.ceil(duree * SR));
  const hz = new Map(c.evenements.filter((e) => e.decharge).map((e) => [e.decharge.neurone, e.notes[0].hz]));
  for (const x of c.decharges) {
    const f = hz.get(x.neurone);
    const i0 = Math.round((x.t + retard) * SR);
    for (let i = 0; i0 + i < signal.length && i < 10 * declin * SR; i++) {
      const t = i / SR;
      const enveloppe = Math.min(1, t / 0.003) * Math.exp(-t / declin);
      signal[i0 + i] += 0.12 * enveloppe * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * 2.4 * f * t) + 0.25 * Math.sin(2 * Math.PI * 3.1 * f * t));
    }
  }
  for (let i = 0; i < signal.length; i++) signal[i] += 0.05 * Math.sin((2 * Math.PI * 110 * i) / SR);
  return { signal, frequences: [0, 1, 2, 3, 4].map((i) => hz.get(i)) };
}
const EXEMPLE = grappe('de 0:00 à 0:20 cloche décharge grappe courant 0.9\nde 0:20 à 0:40 cloche décharge grappe courant 1.4 température 0\nde 0:40 à 0:50 cloche décharge grappe courant 1.4 inhibition 1.5 température 0', { entete: 'clinamen 0.15', declaration: `neurones grappe = ${NOTES} fuite 0.4s inhibition 0.6 réfraction 0.08s` });

test('prothèse des décharges : sans le journal, les attaques et le neurone de chacune ; le temps et la compétition retrouvés', () => {
  const c = compiler(EXEMPLE);
  const { signal, frequences } = rendre(c, 52);
  for (const [t1, t2] of [[0, 20], [20, 40], [40, 50]]) {
    const ecrites = c.decharges.filter((x) => x.t >= t1 && x.t < t2);
    const relues = relireDecharges(signal, SR, { t1, t2, frequences });
    const paires = apparierDecharges(ecrites, relues);
    assert.equal(paires.length, ecrites.length, `${t1}–${t2} s : ${paires.length} retrouvées sur ${ecrites.length}`);
    assert.ok(relues.length <= ecrites.length + 1, `${relues.length} attaques relues pour ${ecrites.length}`);
    assert.ok(paires.every(([e, r]) => e.neurone === r.neurone && Math.abs(e.t - r.t) < 0.015));
    const [e, r] = [statistiqueDecharges(ecrites, 5), statistiqueDecharges(relues, 5)];
    assert.ok(Math.abs(e.intervalleMedian - r.intervalleMedian) < 0.01);
    assert.ok(Math.abs(e.variation - r.variation) < 0.05);
    assert.ok(Math.abs(e.alternance - r.alternance) < 0.05);
    assert.equal(r.gagnant, e.gagnant);
    assert.ok(Math.abs(e.partDuGagnant - r.partDuGagnant) < 0.05);
  }
  // Ce que dit l'exemple, entendu : le bruit seul (variation forte), un pouls (variation nulle, alternance complète),
  // un seul gagnant.
  const lu = (t1, t2) => statistiqueDecharges(relireDecharges(signal, SR, { t1, t2, frequences }), 5);
  assert.ok(lu(0, 20).variation > 0.2);
  assert.ok(lu(22, 40).variation < 0.02 && lu(22, 40).alternance === 1);
  assert.equal(lu(40, 50).partDuGagnant, 1);
});

test('prothèse des décharges : elle lit le son, pas le journal — un son décalé ne se retrouve pas, un bourdon seul n’attaque pas', () => {
  const c = compiler(EXEMPLE);
  const { signal, frequences } = rendre(c, 52, { retard: 0.1 });
  const ecrites = c.decharges.filter((x) => x.t >= 20 && x.t < 40);
  const relues = relireDecharges(signal, SR, { t1: 20, t2: 40.2, frequences });
  assert.equal(apparierDecharges(ecrites, relues).length, 0);
  assert.ok(relues.length >= ecrites.length - 1);
  const bourdon = new Float64Array(10 * SR).map((_, i) => 0.2 * Math.sin((2 * Math.PI * 440 * i) / SR) * Math.min(1, i / SR));
  assert.deepEqual(relireDecharges(bourdon, SR, { t1: 2, t2: 9, frequences }), []);
});

test('prothèse des décharges : le rapport d’écoute relit chaque ligne « décharge »', () => {
  const c = compiler(EXEMPLE);
  const { signal } = rendre(c, 52);
  const pcm = new Int16Array(signal.length * 2);
  signal.forEach((v, i) => {
    pcm[2 * i] = pcm[2 * i + 1] = Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
  });
  const { lignes, resume } = analyserNoyau({ source: EXEMPLE, pcm, sampleRate: SR, dossier: os.tmpdir() });
  assert.ok(lignes.some((l) => l.startsWith('**Décharges**')));
  assert.equal(resume.decharges.length, 3);
  for (const x of resume.decharges) {
    assert.equal(x.retrouvees, x.ecrites, `ligne ${x.ligne}`);
    assert.equal(x.neuronesJustes, x.ecrites);
    assert.equal(x.relu.gagnant, x.ecrit.gagnant);
  }
  assert.deepEqual(resume.decharges.map((x) => x.relu.alternance), [resume.decharges[0].ecrit.alternance, 1, 0]);
});

// Le même rendu d'essai, en stéréo : chaque décharge placée par le « pan » de son événement, à puissance constante
// (comme le StereoPannerNode du moteur) ; le bourdon au centre.
function pcmStereo(c, duree, { declin = 1.5 } = {}) {
  const n = Math.ceil(duree * SR);
  const [gauche, droite] = [new Float64Array(n), new Float64Array(n)];
  const parId = new Map(c.evenements.map((e) => [e.id, e]));
  for (const x of c.decharges) {
    const e = parId.get(x.id);
    const f = e.notes[0].hz;
    const angle = (((e.params.pan ?? 0) + 1) * Math.PI) / 4;
    const i0 = Math.round(x.t * SR);
    for (let i = 0; i0 + i < n && i < 10 * declin * SR; i++) {
      const t = i / SR;
      const v = 0.12 * Math.min(1, t / 0.003) * Math.exp(-t / declin) * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * 2.4 * f * t) + 0.25 * Math.sin(2 * Math.PI * 3.1 * f * t));
      gauche[i0 + i] += Math.cos(angle) * v;
      droite[i0 + i] += Math.sin(angle) * v;
    }
  }
  const pcm = new Int16Array(2 * n);
  const entier = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < n; i++) {
    const bourdon = 0.05 * Math.sin((2 * Math.PI * 110 * i) / SR);
    pcm[2 * i] = entier(gauche[i] + bourdon);
    pcm[2 * i + 1] = entier(droite[i] + bourdon);
  }
  return pcm;
}

test('prothèse des décharges : une ligne dont le « pan » passe d’une oreille à l’autre se relit dans les deux', () => {
  // Les trois passages de l'exemple, une seconde plus tard (une attaque dans les premières trames du son ne se relit
  // pas : rien ne la précède), chacun de la gauche à la droite.
  const passages = (pan) => grappe(`de 0:01 à 0:21 cloche décharge grappe courant 0.9 pan ${pan}\nde 0:21 à 0:41 cloche décharge grappe courant 1.4 température 0 pan ${pan}\nde 0:41 à 0:51 cloche décharge grappe courant 1.4 inhibition 1.5 température 0 pan ${pan}`,
    { entete: 'clinamen 0.15', declaration: `neurones grappe = ${NOTES} fuite 0.4s inhibition 0.6 réfraction 0.08s` });
  const source = passages('-1→1');
  const c = compiler(source);
  const { resume } = analyserNoyau({ source, pcm: pcmStereo(c, 53), sampleRate: SR, dossier: os.tmpdir() });
  assert.equal(resume.decharges.length, 3);
  for (const x of resume.decharges) {
    assert.equal(x.retrouvees, x.ecrites, `ligne ${x.ligne} : ${x.retrouvees} retrouvées sur ${x.ecrites}`);
    assert.ok(x.neuronesJustes >= x.ecrites - 1, `ligne ${x.ligne} : ${x.neuronesJustes} neurones justes sur ${x.ecrites}`);
  }
  // Une ligne qui sonne tout entière d'un côté se relit dans cette oreille.
  const aGauche = passages('-1');
  const g = analyserNoyau({ source: aGauche, pcm: pcmStereo(compiler(aGauche), 53), sampleRate: SR, dossier: os.tmpdir() }).resume;
  for (const x of g.decharges) assert.equal(x.retrouvees, x.ecrites, `ligne ${x.ligne}`);
});

test('prothèse des décharges, sur un extrait : seules les décharges que le son laisse relire sont comparées', () => {
  // Le son s'arrête à 25 s : la ligne de 0 à 20 s est entière, celle de 20 à 40 s coupée, celle de 40 à 50 s absente.
  const c = compiler(EXEMPLE);
  const { lignes, resume } = analyserNoyau({ source: EXEMPLE, pcm: pcmStereo(c, 25), sampleRate: SR, dossier: os.tmpdir() });
  const lisibles = c.decharges.filter((x) => x.t + 0.31 <= 25);
  assert.deepEqual(resume.decharges.map((x) => x.ligne), [6, 7]);
  assert.deepEqual(resume.decharges.map((x) => x.ecrites), [6, 7].map((l) => lisibles.filter((x) => x.ligne === l).length));
  for (const x of resume.decharges) {
    assert.equal(x.retrouvees, x.ecrites, `ligne ${x.ligne}`);
    assert.ok(x.relues <= x.ecrites + 1, `ligne ${x.ligne} : ${x.relues} relues pour ${x.ecrites}`);
  }
  assert.equal(resume.horsExtrait.decharges, c.decharges.length - lisibles.length);
  assert.ok(lignes.some((l) => l.startsWith('**Extrait**') && l.includes(`${c.decharges.length - lisibles.length} décharges`)), lignes.join('\n'));
});
