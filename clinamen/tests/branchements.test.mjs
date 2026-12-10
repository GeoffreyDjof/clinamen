import test from 'node:test';
import assert from 'node:assert/strict';
import { compteurs, viderReseaux } from '../src/langue/reseau.js';
import { avecFauxWorker, crees, fauxElement } from './faux-navigateur.mjs';

// Les deux endroits où l'application compile une partition à réseau pendant que quelqu'un attend : l'écran
// d'écriture (Jouer) et le rendu hors ligne. Tous deux doivent apprendre d'abord, hors du fil principal.

const classe = (nom) => `langue 2
graine 7
tempérament 11 sur la3
clinamen 0
réseau ${nom} = prolonge neurones 8
à 0s verre interroge ${nom} vues réponse époques 2`;
const remettreCompteurs = () => Object.keys(compteurs).forEach((cle) => { compteurs[cle] = 0; });

test('Écrire → Jouer : si le texte change pendant l’apprentissage, le nouveau texte est appris à son tour, hors du fil', async () => {
  const { monterEcrire } = await import('../src/ecran/ecrire.js');
  const audioPret = new Error('essai : la partition est compilée, l’audio est demandé');
  let ecran = null;
  let modifie = false;
  const statuts = [];
  // Au premier « Le réseau apprend… », quelqu'un retouche le texte : c'est un autre réseau.
  const surAjout = (enfant) => {
    if (typeof enfant.textContent !== 'string') return;
    statuts.push(enfant.textContent);
    if (!modifie && enfant.textContent.startsWith('Le réseau apprend')) {
      ecran.querySelector('.ecrire-zone').value = classe('autre');
      modifie = true;
    }
  };
  const avant = { document: globalThis.document, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), raf: globalThis.requestAnimationFrame };
  viderReseaux();
  remettreCompteurs();
  await avecFauxWorker(async () => {
    globalThis.window = fauxElement();
    globalThis.document = { createElement: () => fauxElement(surAjout) };
    Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} }, configurable: true });
    globalThis.requestAnimationFrame = () => {};
    let demonter = () => {};
    try {
      demonter = monterEcrire({ appendChild: (el) => { ecran = el; } }, { oeuvres: [], assurerAudio: () => { throw audioPret; } }, { source: classe('élève') });
      await assert.rejects(ecran.querySelector('[data-act="jouer"]').ecouteurs.click(), audioPret);
    } finally {
      demonter();
      globalThis.document = avant.document;
      globalThis.requestAnimationFrame = avant.raf;
      if (avant.localStorage) Object.defineProperty(globalThis, 'localStorage', avant.localStorage);
      else delete globalThis.localStorage;
    }
  });
  assert.equal(modifie, true);
  assert.ok(statuts.some((s) => /^Le réseau apprend… \d+ %$/.test(s)), statuts.join(' | '));
  assert.equal(crees.length, 2, 'un worker par réseau : celui du premier texte, puis celui du texte retouché');
  assert.deepEqual({ gradients: compteurs.gradients, evaluations: compteurs.evaluations }, { gradients: 0, evaluations: 0 }, 'le fil principal n’a rien appris : la compilation n’a fait que lire');
});

test('Écrire : « Ouvrir » un fichier pendant l’apprentissage arrête la lecture en attente — le fichier ouvert ne part pas sans un nouvel appui sur Jouer', async () => {
  const { monterEcrire } = await import('../src/ecran/ecrire.js');
  const B = 'titre « B »\nà 0s cloche ré4';
  let ecran = null;
  let ouvert = false;
  const statuts = [];
  // Au premier « Le réseau apprend… », on ouvre un fichier : il remplace tout le texte, comme le sélecteur.
  const surAjout = (enfant) => {
    if (typeof enfant.textContent !== 'string') return;
    statuts.push(enfant.textContent);
    if (!ouvert && enfant.textContent.startsWith('Le réseau apprend')) {
      ouvert = true;
      const input = ecran.querySelector('input[type="file"]');
      input.files = [{ name: 'b.clinamen', text: async () => B }];
      input.ecouteurs.change();
    }
  };
  const envoyes = [];
  const avant = { document: globalThis.document, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), raf: globalThis.requestAnimationFrame };
  viderReseaux();
  await avecFauxWorker(async () => {
    globalThis.window = fauxElement();
    globalThis.document = { createElement: () => fauxElement(surAjout) };
    Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} }, configurable: true });
    globalThis.requestAnimationFrame = () => {};
    let demonter = () => {};
    try {
      const app = {
        oeuvres: [],
        assurerAudio: async () => {
          envoyes.push(ecran.querySelector('.ecrire-zone').value);
          throw new Error('essai : rien ne doit partir à l’audio');
        },
      };
      demonter = monterEcrire({ appendChild: (el) => { ecran = el; } }, app, { source: classe('élève') });
      await ecran.querySelector('[data-act="jouer"]').ecouteurs.click().catch(() => {});
      await new Promise((r) => setTimeout(r, 100));
    } finally {
      demonter();
      globalThis.document = avant.document;
      globalThis.requestAnimationFrame = avant.raf;
      if (avant.localStorage) Object.defineProperty(globalThis, 'localStorage', avant.localStorage);
      else delete globalThis.localStorage;
    }
  });
  assert.equal(ouvert, true, 'le fichier a été ouvert pendant l’apprentissage');
  assert.ok(statuts.includes('Fichier « b.clinamen » ouvert.'), statuts.join(' | '));
  assert.deepEqual(envoyes, [], 'rien n’est parti à l’audio sans un nouvel appui sur Jouer');
});

test('rendu hors ligne : la partition est apprise avant d’être compilée, hors du fil', async () => {
  const { rendreHorsLigne } = await import('../src/son/moteur.js');
  const pretARendre = new Error('essai : la partition est compilée, le contexte audio est demandé');
  const avant = globalThis.OfflineAudioContext;
  globalThis.OfflineAudioContext = class { constructor() { throw pretARendre; } };
  viderReseaux();
  remettreCompteurs();
  try {
    await avecFauxWorker(async () => {
      const rendu = rendreHorsLigne(classe('élève'));
      assert.equal(compteurs.gradients, 0, 'rien n’est calculé avant de rendre la main');
      await assert.rejects(rendu, pretARendre);
    });
  } finally {
    if (avant === undefined) delete globalThis.OfflineAudioContext;
    else globalThis.OfflineAudioContext = avant;
  }
  assert.equal(crees.length, 1);
  assert.deepEqual({ gradients: compteurs.gradients, evaluations: compteurs.evaluations }, { gradients: 0, evaluations: 0 });
});

test('Répertoire → concert : une œuvre à réseau s’apprend derrière un voile, hors du fil, puis le concert se monte ; quitter le voile abandonne ; sans réseau, le montage est immédiat', async () => {
  const { monterApresApprentissage } = await import('../src/ecran/apprentissage.js');
  const avant = { document: globalThis.document, raf: globalThis.requestAnimationFrame };
  const montes = [];
  const monter = (conteneur, app, options) => {
    montes.push(options.oeuvre.id);
    return () => montes.push(`${options.oeuvre.id} démonté`);
  };
  const tours = async (n) => { for (let i = 0; i < n; i++) await new Promise((suite) => setImmediate(suite)); };
  viderReseaux();
  remettreCompteurs();
  await avecFauxWorker(async () => {
    globalThis.window = fauxElement();
    globalThis.document = { createElement: () => fauxElement() };
    globalThis.requestAnimationFrame = () => {};
    const voiles = [];
    const conteneur = { appendChild: (el) => voiles.push(el) };
    const navigations = [];
    const app = { aideOuverte: false, naviguer: (destination) => navigations.push(destination) };
    try {
      // Sans réseau : le chemin d'avant, dans le même tour, sans voile
      const sansReseau = monterApresApprentissage(conteneur, app, { oeuvre: { id: 'sans', source: 'titre « sans réseau »\nà 0s cloche ré4' } }, monter);
      assert.deepEqual([montes, voiles.length], [['sans'], 0]);
      sansReseau();
      assert.deepEqual(montes, ['sans', 'sans démonté']);

      // Avec réseau : un voile, rien de monté ni d'appris dans ce tour ; puis le concert, appris hors du fil
      const avecReseau = monterApresApprentissage(conteneur, app, { oeuvre: { id: 'avec', source: classe('élève') } }, monter);
      assert.deepEqual([montes.length, voiles.length, compteurs.gradients], [2, 1, 0], 'le concert attend derrière le voile');
      for (let i = 0; i < 200 && montes.length < 3; i++) await tours(1);
      assert.deepEqual(montes.slice(2), ['avec']);
      assert.match(voiles[0].querySelector('.concert-accord-texte').textContent, /^Le réseau apprend… \d+ %$/);
      assert.equal(crees.length, 1, 'un worker');
      assert.deepEqual({ gradients: compteurs.gradients, evaluations: compteurs.evaluations }, { gradients: 0, evaluations: 0 }, 'le fil principal n’a rien appris');
      avecReseau();
      assert.equal(montes.at(-1), 'avec démonté', 'une fois monté, démonter démonte le concert');

      // Échap pendant le voile : on revient d'où l'on vient, et le concert ne se monte jamais
      let quitter = () => {};
      app.naviguer = (destination) => { navigations.push(destination); quitter(); };
      quitter = monterApresApprentissage(conteneur, app, { oeuvre: { id: 'quitté', source: classe('autre') }, retour: 'repertoire' }, monter);
      assert.equal(voiles.length, 2);
      let annule = false;
      globalThis.window.ecouteurs.keydown({ key: 'Escape', preventDefault: () => { annule = true; } });
      assert.deepEqual([navigations, annule], [['repertoire'], true]);
      await tours(50);
      assert.equal(montes.at(-1), 'avec démonté', 'le concert quitté ne se monte pas');
      assert.equal(crees.length, 1, 'ni worker ni apprentissage pour le concert quitté');
      assert.deepEqual({ gradients: compteurs.gradients, evaluations: compteurs.evaluations }, { gradients: 0, evaluations: 0 });
      // L'aide ouverte garde Échap pour elle
      app.aideOuverte = true;
      const sousAide = monterApresApprentissage(conteneur, app, { oeuvre: { id: 'aide', source: classe('troisième') } }, monter);
      globalThis.window.ecouteurs.keydown({ key: 'Escape', preventDefault() {} });
      assert.deepEqual(navigations, ['repertoire']);
      sousAide();
      await tours(50);
      assert.equal(montes.at(-1), 'avec démonté');
      // Au doigt, sans clavier : le voile porte un bouton « Retour (Échap) », qui fait ce que fait Échap.
      app.aideOuverte = false;
      quitter = monterApresApprentissage(conteneur, app, { oeuvre: { id: 'au doigt', source: classe('quatrième') }, retour: 'six-livres' }, monter);
      const bouton = voiles.at(-1).querySelector('[data-cmd="retour"]');
      assert.equal(typeof bouton.ecouteurs.click, 'function', 'le voile a un bouton de retour');
      bouton.ecouteurs.click();
      assert.deepEqual(navigations, ['repertoire', 'six-livres']);
      await tours(50);
      assert.equal(montes.at(-1), 'avec démonté', 'le concert quitté au doigt ne se monte pas');
      assert.equal(crees.length, 1, 'ni worker ni apprentissage pour lui');
    } finally {
      globalThis.document = avant.document;
      globalThis.requestAnimationFrame = avant.raf;
    }
  });
});
