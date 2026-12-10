import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { compiler } from '../src/langue/compile.js';
import { analyserNoyau, correlation, entropieDesHauteurs } from '../tools/noyau-ecoute.mjs';

test('prothèse : la corrélation des deux oreilles n’est pas définie sur du silence ou sur une fenêtre vide', () => {
  const sinus = Float64Array.from({ length: 2000 }, (_, i) => Math.sin(i * 0.05));
  const oppose = sinus.map((x) => -x);
  const silence = new Float64Array(2000);
  assert.ok(Math.abs(correlation(sinus, sinus, 0, 2000) - 1) < 1e-12);
  assert.ok(Math.abs(correlation(sinus, oppose, 0, 2000) + 1) < 1e-12);
  // Avant : 1,00 — « les deux oreilles sont identiques » — pour deux canaux muets, ou pour zéro échantillon
  assert.ok(Number.isNaN(correlation(silence, silence, 0, 2000)));
  assert.ok(Number.isNaN(correlation(sinus, silence, 0, 2000)));
  assert.ok(Number.isNaN(correlation(sinus, sinus, 500, 500)));
});

test('prothèse : l’entropie des hauteurs se relit dans le son — tout se vaut, log2(N) ; une seule hauteur, 0 ; les octaves sont réunies', () => {
  const sr = 22050;
  // Huit hauteurs voisines d'un degré de 53 (22,6 cents), de la3 vers le haut, et l'octave de la première
  const degre = (k) => 220 * Math.pow(2, k / 53);
  const hauteurs = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ classe: k, hz: degre(k) }));
  hauteurs.push({ classe: 0, hz: degre(53) });
  // Chaque note : une sinusoïde de deux secondes, attaquée et éteinte en douceur, de même énergie. (Deux degrés de 53
  // sont à 2,9 Hz l'un de l'autre à cette hauteur : une note d'une demi-seconde, large de 4 Hz, déborde sur ses voisines.)
  const D = 2;
  const son = (suite) => {
    const x = new Float64Array(Math.round(suite.length * D * sr));
    suite.forEach((k, n) => {
      const f = degre(k);
      const d = Math.round(n * D * sr);
      const l = Math.round(D * sr);
      for (let i = 0; i < l; i++) x[d + i] += Math.sin((Math.PI * i) / l) ** 2 * Math.sin((2 * Math.PI * f * i) / sr) * 0.3;
    });
    return x;
  };
  const mesurer = (suite) => entropieDesHauteurs(son(suite), sr, 0, suite.length * D, hauteurs);
  const tout = mesurer([0, 1, 2, 3, 4, 5, 6, 7, 3, 0, 6, 1, 7, 2, 5, 4]);
  assert.ok(Math.abs(tout - 3) < 0.15, `huit hauteurs à parts égales : ${tout.toFixed(2)} bits pour 3`);
  const une = mesurer([4, 4, 4, 4, 4, 4, 4, 4]);
  assert.ok(une < 0.15, `une seule hauteur : ${une.toFixed(2)} bit pour 0`);
  const deux = mesurer([2, 6, 2, 6, 6, 2, 2, 6]);
  assert.ok(Math.abs(deux - 1) < 0.15, `deux hauteurs à parts égales : ${deux.toFixed(2)} bits pour 1`);
  const penche = mesurer([0, 0, 0, 0, 0, 0, 5, 0]);
  const attendu = -(7 / 8) * Math.log2(7 / 8) - (1 / 8) * Math.log2(1 / 8);
  assert.ok(Math.abs(penche - attendu) < 0.12, `sept fois l'une, une fois l'autre : ${penche.toFixed(2)} bits pour ${attendu.toFixed(2)}`);
  // La note et son octave sont la même classe : elles ne font pas deux hauteurs
  const octave = mesurer([0, 53, 0, 53, 0, 53, 0, 53]);
  assert.ok(octave < 0.15, `une note et son octave : ${octave.toFixed(2)} bit pour 0`);
  // Rien à relire : silence, fenêtre vide, une seule hauteur possible
  assert.ok(Number.isNaN(entropieDesHauteurs(new Float64Array(sr), sr, 0, 1, hauteurs)));
  assert.ok(Number.isNaN(entropieDesHauteurs(son([1, 2]), sr, 1, 1, hauteurs)));
  assert.ok(Number.isNaN(entropieDesHauteurs(son([1, 2]), sr, 0, 4, hauteurs.slice(0, 1))));
});

test('prothèse des mondes : le rapport dit la durée des fenêtres de corrélation réellement mesurées, au bord du son comme ailleurs', () => {
  // Un bruit de 20 s commun aux deux oreilles (plus un bruit propre à chacune) ; les mondes bifurquent près du début,
  // au milieu, puis près de la fin.
  const sr = 8000;
  const secondes = 20;
  const pcm = new Int16Array(sr * secondes * 2);
  let x = 1;
  const alea = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5;
  for (let i = 0; i < sr * secondes; i++) {
    const commun = alea() * 8000;
    pcm[2 * i] = commun + alea() * 4000;
    pcm[2 * i + 1] = commun + alea() * 4000;
  }
  const duree = (x) => String(Math.round(x * 10) / 10);
  for (const instant of [2, 6, 15]) {
    const source = `langue 2\nmondes 2\ngraine 1\nclinamen 0\npossibles p = do4 | ré4 | mi4 | fa4\nà ${instant}s corde tire p toutes 0.5s répète 8 température 1 durée 0.5s`;
    const tb = compiler(source).bifurcation.t;
    const { lignes } = analyserNoyau({ source, pcm, sampleRate: sr, dossier: os.tmpdir() });
    const ligne = lignes.find((l) => l.startsWith('**Mondes**'));
    // Douze secondes de chaque côté (après la seconde qui suit la bifurcation), bornées par le début et la fin du son :
    // près du début, « 12 s avant » était imprimé pour deux secondes mesurées.
    const avant = Math.min(12, tb);
    const apres = Math.min(12, secondes - (tb + 1));
    assert.ok(ligne.includes(`(${duree(avant)} s avant)`) && ligne.includes(`(${duree(apres)} s après)`), `bifurcation à ${tb} s : ${ligne}`);
  }
});
