// Le répertoire et la sous-liste des Six Livres, montés sur un DOM minimal : ce que fait Entrée quand le focus est sur
// un bouton hors de la liste (« Guide »), et ce que fait le pointeur qui bouge après les flèches.

import test from 'node:test';
import assert from 'node:assert/strict';

// Un élément : ses classes, ses écouteurs, son parent ; ses enfants nommés par un sélecteur naissent à la demande
// (le répertoire écrit son squelette en innerHTML) — les boutons « [data-act=…] » du pied sont des boutons.
function element(tag = 'div') {
  const classes = new Set();
  const enfants = new Map();
  const e = {
    tagName: tag.toUpperCase(),
    parent: null,
    hidden: false,
    ecouteurs: {},
    dataset: {},
    style: {},
    textContent: '',
    innerHTML: '',
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c); },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)) },
    setAttribute() {},
    scrollIntoView() {},
    focus() { globalThis.document.activeElement = e; },
    appendChild(enfant) { enfant.parent = e; return enfant; },
    append(...liste) { for (const x of liste) x.parent = e; },
    after(frere) { frere.parent = e.parent; },
    remove() { e.parent = null; },
    contains(autre) { for (let x = autre; x; x = x.parent) if (x === e) return true; return false; },
    closest(selecteur) {
      for (let x = e; x; x = x.parent) {
        if (selecteur === '.rep-btn' && x.classList.contains('rep-btn')) return x;
        if (selecteur !== '.rep-btn' && ['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT'].includes(x.tagName)) return x;
      }
      return null;
    },
    addEventListener(type, f) { e.ecouteurs[type] = f; },
    removeEventListener() {},
    querySelector(selecteur) {
      if (!enfants.has(selecteur)) {
        const enfant = element(selecteur.startsWith('[data-act') ? 'button' : selecteur === '.rep-liste' ? 'ol' : 'span');
        enfant.parent = e;
        enfants.set(selecteur, enfant);
      }
      return enfants.get(selecteur);
    },
  };
  return e;
}

// Monte le répertoire ; « corps » reçoit de quoi le mener (touches, boutons, navigations).
async function avecRepertoire(corps) {
  const avant = { window: globalThis.window, document: globalThis.document, raf: globalThis.requestAnimationFrame };
  const crees = [];
  globalThis.document = { createElement: (tag) => { const e = element(tag); crees.push(e); return e; }, activeElement: null };
  globalThis.document.body = element('body');
  globalThis.window = Object.assign(element('window'), { innerWidth: 1000, innerHeight: 800 });
  globalThis.requestAnimationFrame = () => {};
  const navigations = [];
  const app = {
    oeuvres: [1, 2, 3, 4].map((k) => ({ id: `0${k}-x`, titre: `Œuvre ${k}`, source: '' })),
    scene: { particules: { etat: {}, definirPointeur() {} } },
    mouvementReduit: false,
    aideOuverte: false,
    naviguer: (ou, options) => navigations.push([ou, options?.oeuvre?.titre ?? null]),
    basculerAide() {},
    basculerMouvementReduit() {},
  };
  const { monterRepertoire } = await import('../src/ecran/repertoire.js');
  let section = null;
  const demonter = monterRepertoire({ appendChild: (e) => { section = e; } }, app);
  try {
    const touche = (key, target = globalThis.document.body) => {
      let empeche = false;
      globalThis.window.ecouteurs.keydown({ key, target, preventDefault: () => { empeche = true; } });
      return empeche;
    };
    const selection = (boutons) => boutons.findIndex((b) => b.classList.contains('selectionne'));
    await corps({ section, crees, navigations, touche, selection, guide: section.querySelector('[data-act="aide"]') });
  } finally {
    demonter();
    globalThis.window = avant.window;
    globalThis.document = avant.document;
    globalThis.requestAnimationFrame = avant.raf;
  }
}

test('répertoire : Entrée sur le bouton « Guide » l’active, elle ne lance pas la ligne choisie — ni au répertoire, ni dans la sous-liste des Livres', async () => {
  await avecRepertoire(async ({ section, crees, navigations, touche, guide }) => {
    // Le focus est sur « Guide » (atteint par Tab) : Entrée revient au navigateur, qui active le bouton.
    assert.equal(touche('Enter', guide), false, 'Entrée sur « Guide » ne doit pas être interceptée');
    assert.deepEqual(navigations, [], 'Entrée sur « Guide » a lancé la ligne choisie du répertoire');
    // Témoin : sans bouton sous le focus, Entrée lance la ligne choisie — la première, les Six Livres, ouvre leur sous-liste.
    const principale = section.querySelector('.rep-liste');
    assert.equal(touche('Enter'), true);
    assert.deepEqual(navigations, [], 'la sous-liste s’ouvre sur place');
    assert.equal(principale.hidden, true, 'la sous-liste est ouverte');
    const sousListe = crees.filter((e) => e.tagName === 'BUTTON' && e.classList.contains('rep-btn') && e.dataset.index === undefined);
    assert.ok(sousListe.length >= 7);
    assert.equal(touche('Enter', guide), false, 'Entrée sur « Guide » ne doit pas être interceptée par la sous-liste');
    assert.deepEqual(navigations, [], 'Entrée sur « Guide » a lancé la ligne choisie de la sous-liste');
    assert.equal(principale.hidden, true, 'la sous-liste est restée ouverte');
    // Témoin : sur une ligne de la sous-liste, Entrée la lance.
    assert.equal(touche('Enter', sousListe[0]), true);
    assert.equal(navigations.splice(0)[0][0], 'concert');
    touche('Escape');
    assert.equal(principale.hidden, false, 'Échap referme la sous-liste');
    // Témoin au répertoire : la sixième touche lance la première œuvre d'avant la loi (la troisième, Les relèves).
    assert.equal(touche('3'), true);
    assert.deepEqual(navigations.splice(0), [['releves', null]]);
    assert.equal(touche('6'), true);
    assert.deepEqual(navigations.splice(0), [['concert', 'Œuvre 1']]);
  });
});

test('répertoire : après les flèches, le pointeur qui bouge reprend la ligne qu’il survole — au répertoire comme dans la sous-liste', async () => {
  await avecRepertoire(async ({ section, crees, touche, selection }) => {
    const boutons = crees.filter((e) => e.dataset.index !== undefined);
    const ol = section.querySelector('.rep-liste');
    touche('ArrowDown');
    touche('ArrowDown');
    assert.equal(selection(boutons), 2);
    // La liste a défilé : la ligne 4 arrive sous le pointeur immobile ; le clavier garde la main.
    boutons[4].ecouteurs.mouseenter();
    assert.equal(selection(boutons), 2);
    // Le pointeur bouge, dans la ligne 4 : c'est elle qu'il désigne.
    ol.ecouteurs.pointermove({ movementX: 3, movementY: 1, target: boutons[4] });
    assert.equal(selection(boutons), 4);
    // Un survol sans mouvement ne reprend rien.
    touche('ArrowUp');
    ol.ecouteurs.pointermove({ movementX: 0, movementY: 0, target: boutons[1] });
    assert.equal(selection(boutons), 3);

    // La sous-liste des Livres : même règle.
    touche('1');
    const sousListe = crees.filter((e) => e.tagName === 'BUTTON' && e.classList.contains('rep-btn') && e.dataset.index === undefined);
    const sousOl = crees.find((e) => e.tagName === 'OL');
    touche('ArrowDown');
    assert.equal(selection(sousListe), 1);
    sousListe[3].ecouteurs.mouseenter();
    assert.equal(selection(sousListe), 1);
    sousOl.ecouteurs.pointermove({ movementX: 2, movementY: 0, target: sousListe[3] });
    assert.equal(selection(sousListe), 3);
    touche('Escape');
  });
});

test('répertoire : les lois d’abord — les Six Livres, Le monde et Les relèves, puis Jeu libre et Écrire ; les œuvres de la première langue après, sous « Avant la loi »', async () => {
  await avecRepertoire(async ({ crees }) => {
    const boutons = crees.filter((e) => e.dataset.index !== undefined);
    const noms = boutons.map((b) => b.innerHTML.match(/rep-nom">([^<]*)</)[1]);
    assert.deepEqual(noms, ['Les Six Livres', 'Le monde', 'Les relèves', 'Jeu libre', 'Écrire', 'Œuvre 1', 'Œuvre 2', 'Œuvre 3', 'Œuvre 4']);
    const intertitres = crees.filter((e) => e.tagName === 'LI' && e.className === 'rep-intertitre');
    assert.equal(intertitres.length, 1, 'un seul intertitre');
    assert.match(intertitres[0].textContent, /^Avant la loi — /);
    assert.match(boutons[0].innerHTML, /rep-duree">21:52</, 'les Six Livres disent leur durée');
  });
});
