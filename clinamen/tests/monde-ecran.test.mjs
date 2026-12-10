// L'écran du monde, monté sur un faux DOM : ce qu'il transmet au jeu de la main du visiteur, ce qu'il dit quand
// l'entrée échoue, ce qu'il fait de la barre d'espace.

import test from 'node:test';
import assert from 'node:assert/strict';
import { fauxElement } from './faux-navigateur.mjs';
import { creerCacheFonderie } from '../src/son/fonderie.js';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const ENTREE = Date.UTC(2027, 0, 1, 14, 31, 5);

// Monte l'écran ; « corps » reçoit de quoi le mener, puis tout est démonté et les globales rendues.
async function avecEcran({ assurerAudio, moteur: moteurDonne } = {}, corps) {
  const { monterMonde } = await import('../src/ecran/monde.js');
  const avant = { window: globalThis.window, document: globalThis.document, raf: globalThis.requestAnimationFrame };
  const t0 = performance.now();
  const ctx = { get currentTime() { return (performance.now() - t0) / 1000; }, sampleRate: 44100 };
  const moteur = moteurDonne ?? { cache: creerCacheFonderie(), jouer() {}, preparer: async () => {}, couperTout() {} };
  const particules = { pointeur: { energie: 0 }, etat: {}, definirPointeur() {} };
  const m = { moteur, particules, jeu: null, ecran: null, navigations: [] };
  const app = {
    aideOuverte: false,
    scene: { reinitialiser() {}, particules },
    assurerAudio: assurerAudio ?? (async () => ({ ctx, moteur })),
    definirOrdonnanceurActif: (j) => {
      m.jeu = j;
    },
    naviguer: (destination) => m.navigations.push(destination),
  };
  globalThis.window = Object.assign(fauxElement(), { CLINAMEN: {}, innerWidth: 1000, innerHeight: 800 });
  globalThis.document = { createElement: () => fauxElement(), hidden: false };
  globalThis.requestAnimationFrame = () => {};
  let demonter = () => {};
  try {
    demonter = monterMonde({ appendChild: (el) => { m.ecran = el; } }, app, { horloge: () => ENTREE + (performance.now() - t0) });
    await corps(m);
  } finally {
    demonter();
    globalThis.window = avant.window;
    globalThis.document = avant.document;
    globalThis.requestAnimationFrame = avant.raf;
  }
}

test('la main se retire : quand le pointeur s’arrête, son énergie décroît dans le jeu comme sur la scène ; page cachée, plus de main', async () => {
  await avecEcran({}, async (m) => {
    for (let i = 0; i < 200 && !m.jeu; i++) await dormir(5);
    assert.ok(m.jeu, 'le jeu a démarré');
    const { jeu, particules, ecran } = m;
    // Un geste : la scène prend de l'énergie, le jeu la reçoit.
    particules.pointeur.energie = 0.9;
    ecran.ecouteurs.pointermove({ clientX: 300, clientY: 400 });
    assert.equal(jeu.vivant.energie, 0.9);
    // Le pointeur s'arrête : la scène décroît d'image en image (particules.js) ; le jeu suit, sans nouveau geste.
    particules.pointeur.energie = 0.01;
    await dormir(400);
    assert.ok(jeu.vivant.energie < 0.04, `énergie de la main dans le jeu, une fois le geste fini : ${jeu.vivant.energie}`);
    // Un geste, puis la page se cache : plus d'images, l'énergie de la scène reste figée ; le jeu ne la garde pas.
    particules.pointeur.energie = 0.9;
    ecran.ecouteurs.pointermove({ clientX: 320, clientY: 400 });
    globalThis.document.hidden = true;
    await dormir(400);
    assert.ok(jeu.vivant.energie < 0.04, `page cachée : ${jeu.vivant.energie}`);
    // La main simulée (outils d'écoute) agit comme la vraie : sur la scène aussi, d'où le HUD la relit.
    globalThis.document.hidden = false;
    window.CLINAMEN._monde.main(1.4, 0.8, 0.5);
    assert.equal(particules.pointeur.energie, 1.4);
    await dormir(300);
    assert.equal(jeu.vivant.energie, 1.4);
  });
});

test('l’entrée échoue (la carte son ne s’ouvre pas, l’accordage lève) : le voile le dit, rien ne reste du jeu, Échap ramène', async () => {
  const erreur = console.error;
  const ecrites = [];
  console.error = (e) => ecrites.push(e);
  try {
    // La carte son refuse de s'ouvrir.
    await avecEcran({ assurerAudio: async () => { throw new Error('carte son refusée'); } }, async (m) => {
      await dormir(20);
      assert.equal(m.ecran.querySelector('.concert-accord-texte').textContent, 'Le monde ne s’ouvre pas ici. Échap pour revenir.');
      assert.equal(window.CLINAMEN._monde, undefined);
      window.ecouteurs.keydown({ key: 'Escape', preventDefault() {} });
      assert.deepEqual(m.navigations, ['repertoire']);
    });
    // L'accordage lève : le jeu est arrêté, le cache d'origine rendu au moteur.
    const cache = creerCacheFonderie();
    const moteur = { cache, jouer() {}, preparer: async () => { throw new Error('préparation impossible'); }, couperTout() {} };
    await avecEcran({ moteur }, async (m) => {
      await dormir(50);
      assert.equal(m.ecran.querySelector('.concert-accord-texte').textContent, 'Le monde ne s’ouvre pas ici. Échap pour revenir.');
      assert.equal(moteur.cache, cache, 'le cache d’origine est rendu');
      assert.equal(window.CLINAMEN._monde, undefined);
      assert.equal(m.jeu, null, 'aucun jeu actif');
    });
    assert.deepEqual(ecrites.map((e) => e.message), ['carte son refusée', 'préparation impossible']);
  } finally {
    console.error = erreur;
  }
});

test('la barre d’espace : sur un bouton du HUD, elle l’active (le navigateur le fait) ; ailleurs, elle rappelle que le monde ne s’arrête pas', async () => {
  await avecEcran({}, async (m) => {
    const toast = m.ecran.querySelector('.toast-fugace');
    const espace = (cible) => {
      let empeche = false;
      window.ecouteurs.keydown({ key: ' ', target: cible, preventDefault: () => { empeche = true; } });
      return empeche;
    };
    const bouton = { closest: (selecteur) => (selecteur.split(',').map((s) => s.trim()).includes('button') ? bouton : null) };
    toast.textContent = '';
    assert.equal(espace(bouton), false, 'Espace sur « Quitter le monde » n’est pas empêché');
    assert.equal(toast.textContent, '');
    assert.equal(espace({ closest: () => null }), true);
    assert.equal(toast.textContent, 'Le monde ne s’arrête pas. Échap pour le quitter : il continuera.');
  });
});
