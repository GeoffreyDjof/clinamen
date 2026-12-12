// La suite d'« Un rien » est ce qu'« Écrire » joue pour le même texte : les mêmes événements, aux mêmes instants,
// remis au moteur dans le même ordre. Les deux écrans sont montés ici sur un faux moteur qui note ce qu'il reçoit.

import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { creerEtat, toucher, toucherVide, chauffer, taper, ecrireLoi } from '../src/un-rien/loi.js';
import { jouerSuite } from '../src/un-rien/suite.js';
import { fauxElement } from './faux-navigateur.mjs';

// Un moteur qui note ce qu'on lui prépare et ce qu'on lui fait jouer, sur une horloge que le test avance.
function fauxAudio() {
  const ctx = { currentTime: 0, state: 'running' };
  const journal = { prepares: [], joues: [], espaces: [], coupes: 0 };
  const moteur = {
    gainFondu: { gain: { cancelScheduledValues() {}, setValueAtTime() {} } },
    configurerEspace: (espace) => journal.espaces.push(espace),
    preparer: async (evenements) => { journal.prepares.push(evenements); },
    jouer: (evt, quand) => journal.joues.push({ evt, quand }),
    couperTout: () => { journal.coupes++; },
  };
  return { ctx, moteur, journal };
}

// Avance l'horloge par dixièmes de seconde jusqu'après la fin, un tic à chaque pas : chaque événement part à son heure.
function derouler(ordonnanceur, ctx, duree) {
  const depart = ordonnanceur.tDepart;
  for (let pas = 1; pas <= Math.ceil((duree + 2) * 10); pas++) {
    ctx.currentTime = pas / 10;
    ordonnanceur._tic();
  }
  return depart;
}
const aLHeure = (journal, depart) => journal.joues.map(({ evt, quand }) => ({ evt, instant: Math.round((quand - depart) * 1e6) / 1e6 }));

// « Écrire », monté sur le faux moteur, joue « texte » : rend ce que le moteur a reçu.
async function ecrireJoue(texte) {
  const { monterEcrire } = await import('../src/ecran/ecrire.js');
  const { ctx, moteur, journal } = fauxAudio();
  const avant = { window: globalThis.window, document: globalThis.document, raf: globalThis.requestAnimationFrame, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') };
  globalThis.window = fauxElement();
  globalThis.document = { createElement: () => fauxElement() };
  globalThis.requestAnimationFrame = () => {};
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} }, configurable: true });
  let ecran = null;
  let ordonnanceur = null;
  const app = {
    oeuvres: [],
    scene: { reinitialiser() {}, particules: { etat: {} } },
    assurerAudio: async (espace) => { moteur.configurerEspace(espace); return { ctx, moteur }; },
    definirOrdonnanceurActif: (o) => { if (o) ordonnanceur = o; },
  };
  let demonter = () => {};
  try {
    demonter = monterEcrire({ appendChild: (el) => { ecran = el; } }, app, { source: texte });
    await ecran.querySelector('[data-act="jouer"]').ecouteurs.click();
    assert.ok(ordonnanceur, '« Écrire » a lancé la lecture');
    const depart = derouler(ordonnanceur, ctx, ordonnanceur.compile.duree);
    return { journal, joues: aLHeure(journal, depart) };
  } finally {
    demonter();
    for (const cle of ['window', 'document']) {
      if (avant[cle] === undefined) delete globalThis[cle];
      else globalThis[cle] = avant[cle];
    }
    globalThis.requestAnimationFrame = avant.raf;
    if (avant.localStorage) Object.defineProperty(globalThis, 'localStorage', avant.localStorage);
    else delete globalThis.localStorage;
  }
}

async function unRienJoue(texte) {
  const { ctx, moteur, journal } = fauxAudio();
  let fini = 0;
  const suite = await jouerSuite({ ctx, moteur, texte, onFin: () => { fini++; } });
  try {
    assert.ok(suite.ordonnanceur, 'la suite est lancée');
    const depart = derouler(suite.ordonnanceur, ctx, suite.compile.duree);
    return { journal, joues: aLHeure(journal, depart), suite, fini, minuterie: suite.ordonnanceur.timer, coupes: journal.coupes };
  } finally {
    suite.ordonnanceur?.arreter();
  }
}

// Trois lois : celle de l'ouverture, une loi pesée à la main et chauffée, une loi tapée.
function lois() {
  const ouverture = creerEtat();
  const pesee = creerEtat();
  for (const colonne of [3, 3, 3, 7, 12, 0, 3, 9]) toucher(pesee, colonne);
  toucherVide(pesee);
  chauffer(pesee, 0.5);
  const tapee = creerEtat();
  for (const lettre of 'lucrèce') taper(tapee, lettre);
  return [ouverture, pesee, tapee].map(ecrireLoi);
}

test('Un rien : la suite remet au moteur les événements compilés du texte, chacun à son instant, sans que la main n’y touche', async () => {
  for (const texte of lois()) {
    const { journal, joues, suite, fini } = await unRienJoue(texte);
    const c = compiler(texte);
    assert.equal(c.ok, true);
    assert.equal(suite.compile.ok, true);
    assert.deepEqual(journal.prepares, [c.evenements], 'le moteur s’accorde sur les événements compilés');
    assert.deepEqual(journal.espaces, [c.meta.espace]);
    assert.equal(joues.length, c.evenements.length);
    assert.ok(joues.length > 100, 'cent tirages moins les silences, plus le halo');
    const attendus = [...c.evenements].sort((a, b) => a.t - b.t);
    joues.forEach(({ evt, instant }, i) => {
      const { _tPlanif, ...recu } = evt;
      assert.deepEqual(recu, attendus[i], `événement ${i}`);
      assert.equal(instant, Math.round(attendus[i].t * 1e6) / 1e6, `instant de l’événement ${i}`);
    });
    assert.equal(suite.ordonnanceur.vivant.energie, 0, 'aucun écart vivant : la main ne dévie pas la suite');
    assert.equal(fini, 1, 'la suite dit quand elle se tait');
  }
});

test('Un rien : ce qu’on entend dans la suite est ce qu’« Écrire » joue pour le même texte', async () => {
  for (const texte of lois()) {
    const ici = await unRienJoue(texte);
    const la = await ecrireJoue(texte);
    assert.ok(ici.joues.length > 100);
    assert.deepEqual(ici.joues, la.joues, texte);
    assert.deepEqual(ici.journal.prepares, la.journal.prepares, 'le même accordage');
    assert.deepEqual(ici.journal.espaces, la.journal.espaces, 'le même espace');
  }
});

test('Un rien : si la main revient pendant l’accordage, la suite ne part pas', async () => {
  const { ctx, moteur, journal } = fauxAudio();
  const suite = await jouerSuite({ ctx, moteur, texte: ecrireLoi(creerEtat()), poursuivre: () => false });
  assert.equal(suite.ordonnanceur, null);
  assert.equal(suite.compile.ok, true, 'le texte est compilé : c’est lui que la page affiche');
  assert.deepEqual(journal.joues, []);
});

test('Un rien : la suite finie, plus rien ne tourne — le tic s’arrête, et le son qui reste n’est pas coupé', async () => {
  const { minuterie, coupes, fini, suite } = await unRienJoue(ecrireLoi(creerEtat()));
  assert.equal(fini, 1);
  assert.equal(minuterie, null, 'l’ordonnanceur ne tique plus une fois la suite finie');
  assert.equal(coupes, 0, 'la résonance de la dernière note va jusqu’au bout');
  assert.equal(suite.ordonnanceur.cursor, suite.compile.evenements.length, 'tout a été joué');
});

test('ordonnanceur : « reposer » arrête le tic sans couper le son ; « arreter » reste possible ensuite', async () => {
  const { Ordonnanceur } = await import('../src/son/ordonnanceur.js');
  const { ctx, moteur, journal } = fauxAudio();
  const c = compiler('à 0s cloche ré4\nà 1s cloche la4');
  const ordonnanceur = new Ordonnanceur(ctx, moteur, c);
  ordonnanceur.demarrer();
  try {
    assert.notEqual(ordonnanceur.timer, null);
    ordonnanceur.reposer();
    assert.equal(ordonnanceur.timer, null);
    assert.equal(journal.coupes, 0);
    assert.equal(ordonnanceur.enCours, true, 'la pièce n’est pas arrêtée : son temps court encore');
    ordonnanceur.reposer();
  } finally {
    // Quoi qu'il arrive, le tic de l'essai ne survit pas à l'essai.
    ordonnanceur.arreter();
  }
  assert.equal(journal.coupes, 1);
  assert.equal(ordonnanceur.enCours, false);
});
