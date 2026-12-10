// L'écran du concert, monté sur un faux DOM : les trois motifs corrigés pour le monde (tests/monde-ecran.test.mjs), que
// le concert gardait depuis la v1.0 — la main qui reste après le geste, l'entrée qui échoue, Espace sur un bouton.

import test from 'node:test';
import assert from 'node:assert/strict';
import { fauxElement } from './faux-navigateur.mjs';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const SOURCE = 'titre « essai »\nà 0s corde la3 durée 2s\nà 30s verre mi4';

// Monte l'écran ; « corps » reçoit de quoi le mener, puis tout est démonté et les globales rendues.
async function avecConcert({ assurerAudio, moteur: moteurDonne } = {}, corps) {
  const { monterConcert } = await import('../src/ecran/concert.js');
  const avant = { window: globalThis.window, document: globalThis.document, raf: globalThis.requestAnimationFrame };
  const t0 = performance.now();
  const ctx = { get currentTime() { return (performance.now() - t0) / 1000; }, sampleRate: 44100, state: 'running', resume: async () => {}, suspend: async () => {} };
  const gain = { cancelScheduledValues() {}, setValueAtTime() {} };
  const moteur = moteurDonne ?? { gainFondu: { gain }, jouer() {}, preparer: async () => {}, couperTout() {} };
  const particules = { pointeur: { energie: 0 }, etat: {}, definirPointeur() {}, injecterEvenement() {} };
  const m = { moteur, particules, ordonnanceur: null, ecran: null, navigations: [] };
  const app = {
    aideOuverte: false,
    scene: { reinitialiser() {}, particules },
    assurerAudio: assurerAudio ?? (async () => ({ ctx, moteur })),
    definirOrdonnanceurActif: (o) => {
      m.ordonnanceur = o;
    },
    naviguer: (destination) => m.navigations.push(destination),
    basculerAide() {},
    changerVolume: () => 0.5,
    tempsScene: () => 0,
  };
  globalThis.window = Object.assign(fauxElement(), { innerWidth: 1000, innerHeight: 800 });
  globalThis.document = { createElement: () => fauxElement(), hidden: false };
  globalThis.requestAnimationFrame = () => {};
  let demonter = () => {};
  try {
    demonter = monterConcert({ appendChild: (el) => { m.ecran = el; } }, app, { oeuvre: { source: SOURCE } });
    await corps(m);
  } finally {
    demonter();
    globalThis.window = avant.window;
    globalThis.document = avant.document;
    globalThis.requestAnimationFrame = avant.raf;
  }
}

test('concert : la main se retire — quand le pointeur s’arrête, son énergie décroît dans l’ordonnanceur comme sur la scène ; page cachée, plus de main', async () => {
  await avecConcert({}, async (m) => {
    for (let i = 0; i < 200 && !m.ordonnanceur; i++) await dormir(5);
    assert.ok(m.ordonnanceur, 'le concert a commencé');
    const { ordonnanceur, particules, ecran } = m;
    // Un geste : la scène prend de l'énergie, l'ordonnanceur la reçoit.
    particules.pointeur.energie = 0.9;
    ecran.ecouteurs.pointermove({ clientX: 300, clientY: 400 });
    assert.equal(ordonnanceur.vivant.energie, 0.9);
    // Le pointeur s'arrête : la scène décroît d'image en image ; l'ordonnanceur suit, sans nouveau geste.
    particules.pointeur.energie = 0.01;
    await dormir(400);
    assert.ok(ordonnanceur.vivant.energie < 0.04, `énergie de la main dans le concert, une fois le geste fini : ${ordonnanceur.vivant.energie}`);
    // Un geste, puis la page se cache : l'énergie de la scène reste figée ; l'ordonnanceur ne la garde pas.
    particules.pointeur.energie = 0.9;
    ecran.ecouteurs.pointermove({ clientX: 320, clientY: 400 });
    globalThis.document.hidden = true;
    await dormir(400);
    assert.ok(ordonnanceur.vivant.energie < 0.04, `page cachée : ${ordonnanceur.vivant.energie}`);
  });
});

test('concert : l’entrée échoue (la carte son ne s’ouvre pas, l’accordage lève) — le voile le dit, rien ne joue, Échap ramène', async () => {
  const erreur = console.error;
  const ecrites = [];
  console.error = (e) => ecrites.push(e);
  try {
    await avecConcert({ assurerAudio: async () => { throw new Error('carte son refusée'); } }, async (m) => {
      await dormir(20);
      assert.equal(m.ecran.querySelector('.concert-accord-texte').textContent, 'L’instrument ne s’accorde pas ici. Échap pour revenir.');
      window.ecouteurs.keydown({ key: 'Escape', preventDefault() {} });
      assert.deepEqual(m.navigations, ['repertoire']);
    });
    const moteur = { gainFondu: { gain: { cancelScheduledValues() {}, setValueAtTime() {} } }, jouer() {}, preparer: async () => { throw new Error('préparation impossible'); }, couperTout() {} };
    await avecConcert({ moteur }, async (m) => {
      await dormir(50);
      assert.equal(m.ecran.querySelector('.concert-accord-texte').textContent, 'L’instrument ne s’accorde pas ici. Échap pour revenir.');
      assert.equal(m.ordonnanceur, null, 'aucun ordonnanceur actif');
    });
    assert.deepEqual(ecrites.map((e) => e.message), ['carte son refusée', 'préparation impossible']);
  } finally {
    console.error = erreur;
  }
});

test('concert : la barre d’espace — sur un bouton du HUD, elle l’active (le navigateur le fait) ; ailleurs, elle met en pause', async () => {
  await avecConcert({}, async (m) => {
    for (let i = 0; i < 200 && !m.ordonnanceur; i++) await dormir(5);
    m.ecran.querySelector('[data-cmd="pause"]').classList.toggle = () => {}; // (le faux DOM n'a que add et remove)
    const espace = (cible) => {
      let empeche = false;
      window.ecouteurs.keydown({ key: ' ', target: cible, preventDefault: () => { empeche = true; } });
      return empeche;
    };
    const bouton = { closest: (selecteur) => (selecteur.split(',').map((s) => s.trim()).includes('button') ? bouton : null) };
    assert.equal(espace(bouton), false, 'Espace sur « Répertoire (Échap) » n’est pas empêché');
    await dormir(10);
    assert.equal(m.ordonnanceur.enPause, false, 'Espace sur un bouton ne met pas en pause');
    assert.equal(espace({ closest: () => null }), true);
    await dormir(10);
    assert.equal(m.ordonnanceur.enPause, true, 'ailleurs, Espace met en pause');
  });
});
