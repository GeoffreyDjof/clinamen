// L'orgue du monde : la phase de départ préréglée, pour le monde seul.
// Qui entre au milieu d'une page n'a pas la même origine de rendu que qui la joue depuis son bord ; sans remède, la
// phase de chaque son d'orgue dépend de la place de son attaque dans le quantum de rendu. La compilation d'une page
// du monde pose un drapeau sur ses événements d'orgue (src/monde/loi.js), et l'organe ne prérègle sa phase que s'il
// le voit (src/son/organes/orgue.js). Les œuvres et les Livres ne le portent pas : leur son ne change pas.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { lireLoi, compilerPage } from '../src/monde/loi.js';
import { etatDeLaPage } from '../src/monde/horloge.js';
import { tisser } from '../src/monde/tissage.js';
import { jouerOrgue } from '../src/son/organes/orgue.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRAPEAU = 'phasePrereglee';
const SOURCE = fs.readFileSync(path.join(RACINE, 'oeuvres', 'monde', 'monde.clinamen'), 'utf8');
const LOI = lireLoi(SOURCE);
const H = 3600000;
const T0 = Date.UTC(2027, 0, 1);
const pageDe = (ms) => Math.floor(ms / (LOI.dureeDePage * 1000));
// Veille de relève, relève, les six régions, minuit.
const PAGES = [T0 + 6 * H - 60000, T0 + 6 * H, T0 + 2 * H + 3 * 60000, T0 + 5 * H, T0 + 9 * H + 14 * 60000, T0 + 14 * H + 32 * 60000, T0 + 17 * H + 12 * 60000, T0 + 21 * H + 40 * 60000, T0 + 24 * H].map(pageDe);

function partitions(dossier) {
  return fs.readdirSync(path.join(RACINE, dossier)).filter((f) => f.endsWith('.clinamen')).sort().map((f) => path.join(dossier, f));
}

function fichiersJs(dossier) {
  return fs.readdirSync(path.join(RACINE, dossier), { withFileTypes: true }).flatMap((f) => {
    const chemin = path.join(dossier, f.name);
    if (f.isDirectory()) return fichiersJs(chemin);
    return f.name.endsWith('.js') ? [chemin] : [];
  });
}

test('le drapeau n’existe que dans le monde : aucune œuvre, aucun essai, aucun Livre ne le porte', () => {
  const fichiers = [...partitions('oeuvres'), ...partitions(path.join('oeuvres', 'essais')), ...partitions(path.join('oeuvres', 'livres'))];
  assert.ok(fichiers.length >= 20, `${fichiers.length} partitions`);
  let orgues = 0;
  for (const f of fichiers) {
    const c = compiler(fs.readFileSync(path.join(RACINE, f), 'utf8'));
    assert.equal(c.ok, true, f);
    orgues += c.evenements.filter((e) => e.organe === 'orgue').length;
    // Ni sur un événement, ni dans ses paramètres, ni dans un journal : nulle part dans ce que la compilation rend.
    assert.ok(!JSON.stringify(c).includes(DRAPEAU), `${f} porte le drapeau du monde`);
  }
  assert.ok(orgues > 100, `${orgues} sons d’orgue relus : le témoin n’est pas vide`);
});

test('le drapeau n’existe que dans le monde : seule la compilation d’une page le pose, seul l’orgue le lit, aucune partition ne l’écrit', () => {
  // Dans les sources (hors modules engendrés) : la loi du monde le pose, l'orgue le lit, et personne d'autre ne le nomme.
  const nomment = fichiersJs('src').filter((f) => !f.startsWith(path.join('src', 'generated'))).filter((f) => fs.readFileSync(path.join(RACINE, f), 'utf8').includes(DRAPEAU));
  assert.deepEqual(nomment.sort(), [path.join('src', 'monde', 'loi.js'), path.join('src', 'son', 'organes', 'orgue.js')]);
  // La partition du monde ne l'écrit pas, et compilée sans passer par compilerPage elle ne le porte pas.
  assert.ok(!SOURCE.includes(DRAPEAU));
  const directe = compiler(SOURCE, etatDeLaPage(PAGES[5], LOI).optionsDeCompilation);
  assert.equal(directe.ok, true);
  assert.ok(directe.evenements.some((e) => e.organe === 'orgue') && !JSON.stringify(directe).includes(DRAPEAU));
  // Écrit sur une ligne, le mot n'est pas de la langue : ignoré avec un avertissement, ou refusé — jamais posé.
  for (const tete of ['', 'langue 2\n']) {
    const avecValeur = compiler(`${tete}titre « essai »\ndurée 0:04\ngraine 3\nà 0s orgue ré3 durée 2 ${DRAPEAU} 1\n`);
    assert.equal(avecValeur.ok, true);
    assert.ok(avecValeur.avertissements.some((a) => a.message.includes(`paramètre inconnu « ${DRAPEAU} » ignoré`)));
    assert.ok(avecValeur.evenements.some((e) => e.organe === 'orgue') && !JSON.stringify(avecValeur.evenements).includes(DRAPEAU));
    assert.equal(compiler(`${tete}titre « essai »\ndurée 0:04\ngraine 3\nà 0s orgue ré3 durée 2 ${DRAPEAU}\n`).ok, false);
  }
});

test('dans le monde, tout son d’orgue le porte, et lui seul ; rien d’autre ne distingue la page de sa partition compilée à l’heure', () => {
  let orgues = 0;
  for (const page of PAGES) {
    const { etat, compile } = compilerPage(LOI, page);
    assert.equal(compile.ok, true, `page ${page}`);
    for (const e of compile.evenements) {
      if (e.organe === 'orgue') assert.equal(e[DRAPEAU], true, `page ${page}, ${e.id}`);
      else assert.ok(!(DRAPEAU in e), `page ${page}, ${e.id} (${e.organe}) porte le drapeau de l’orgue`);
    }
    orgues += compile.evenements.filter((e) => e.organe === 'orgue').length;
    // Le drapeau est la seule différence : ni un instant, ni une note, ni un paramètre n'ont bougé.
    const directe = compiler(SOURCE, etat.optionsDeCompilation);
    assert.deepEqual(compile.evenements, directe.evenements.map((e) => (e.organe === 'orgue' ? { ...e, [DRAPEAU]: true } : e)));
    assert.deepEqual(compile.tirages, directe.tirages);
    // Une place vidée (épreuve de l'ablation) : l'orgue qui reste le porte encore.
    // (Une ablation refusée rendrait une liste vide, où « tous » serait vrai sans rien dire : elle compile, et des orgues restent.)
    const sans = compilerPage(LOI, page, { sans: 'matin' }).compile;
    assert.equal(sans.ok, true, `page ${page} sans « matin » : ${JSON.stringify(sans.erreurs)}`);
    const restants = sans.evenements.filter((e) => e.organe === 'orgue');
    assert.ok(restants.length > 0, `page ${page} sans « matin » : aucun orgue`);
    assert.ok(restants.every((e) => e[DRAPEAU] === true));
  }
  assert.ok(orgues > 200, `${orgues} sons d’orgue relus`);
});

test('le drapeau va jusqu’à l’organe : le tissu le garde, entré au milieu comme depuis le bord, et il survit au passage vers le rendu', () => {
  const debut = PAGES[5] * 60000;
  for (const entree of [0, 30400, 30720]) {
    const tissu = tisser(LOI, debut + entree, 75 - entree / 1000);
    assert.equal(tissu.ok, true);
    const orgues = tissu.evenements.filter((e) => e.organe === 'orgue');
    assert.ok(orgues.length > 20);
    assert.ok(orgues.every((e) => e[DRAPEAU] === true));
    assert.ok(tissu.evenements.filter((e) => e.organe !== 'orgue').every((e) => !(DRAPEAU in e)));
    // Le rendu hors ligne reçoit le tissu sérialisé (page.evaluate) : le drapeau est une donnée, il passe.
    const recu = JSON.parse(JSON.stringify(tissu.evenements));
    assert.ok(recu.filter((e) => e.organe === 'orgue').every((e) => e[DRAPEAU] === true));
  }
});

// Un contexte audio de papier : il note tout ce que l'organe lui demande, dans l'ordre.
function contexteDePapier() {
  const journal = [];
  let rang = 0;
  const parametre = (nom) => {
    let valeur = null;
    const note = (geste) => (...args) => journal.push(`${nom}.${geste}(${args.join(', ')})`);
    return {
      nom,
      get value() {
        return valeur;
      },
      set value(v) {
        valeur = v;
        journal.push(`${nom}.value = ${v}`);
      },
      setValueAtTime: note('setValueAtTime'),
      linearRampToValueAtTime: note('linearRampToValueAtTime'),
      exponentialRampToValueAtTime: note('exponentialRampToValueAtTime'),
    };
  };
  const noeud = (sorte, parametres) => {
    const nom = `${sorte}${rang++}`;
    const n = {
      nom,
      connect: (vers) => journal.push(`${nom} → ${vers.nom}`),
      start: (t) => journal.push(`${nom}.start(${t})`),
      stop: (t) => journal.push(`${nom}.stop(${t})`),
      setPeriodicWave: () => journal.push(`${nom}.setPeriodicWave`),
    };
    for (const p of parametres) n[p] = parametre(`${nom}.${p}`);
    return n;
  };
  return {
    journal,
    sampleRate: 44100,
    createGain: () => noeud('gain', ['gain']),
    createOscillator: () => noeud('oscillateur', ['frequency', 'detune']),
    createBiquadFilter: () => noeud('filtre', ['frequency', 'Q']),
    createStereoPanner: () => noeud('panoramique', ['pan']),
    createBufferSource: () => noeud('source', ['playbackRate']),
    createBuffer: (canaux, longueur) => ({ getChannelData: () => new Float32Array(longueur) }),
    createPeriodicWave: () => ({}),
  };
}

function jouerSurPapier(evt) {
  const ctx = contexteDePapier();
  jouerOrgue(ctx, { busSec: { nom: 'sec' }, busReverbe: { nom: 'réverbe' } }, evt, 12.345);
  return ctx.journal;
}

test('l’orgue ne prérègle sa phase que s’il voit le drapeau ; sans lui, pas un geste ne change', () => {
  const poses = (journal) => journal.filter((l) => l.includes('.value = '));
  for (const jeu of ['flute', 'principal', 'pleinjeu', 'celeste', 'roue']) {
    const evt = { organe: 'orgue', dur: 3, notes: [{ midi: 50, hz: 146.8324 }, { midi: 57, hz: 220 }], params: { jeu, force: { de: 0.2, a: 0.6 }, tremolo: 0.5 } };
    const sans = jouerSurPapier(evt);
    const avec = jouerSurPapier({ ...evt, [DRAPEAU]: true });
    // Sans le drapeau : aucune fréquence posée d'avance — l'orgue des œuvres et des Livres, tel qu'il était.
    assert.deepEqual(poses(sans), [], `jeu ${jeu}`);
    // Une valeur qui n'est pas « vrai » (un nombre, une chaîne) n'est pas le drapeau.
    assert.deepEqual(jouerSurPapier({ ...evt, [DRAPEAU]: 1 }), sans);
    assert.deepEqual(jouerSurPapier({ ...evt, params: { ...evt.params, [DRAPEAU]: true } }), sans);
    // Avec : chaque oscillateur (trémolo, vent, un ou deux rangs par note, percussion de la roue) reçoit d'avance
    // la fréquence qu'il se voit planifier à l'instant suivant — et c'est tout ce qui s'ajoute.
    const oscillateurs = new Set(avec.filter((l) => /^oscillateur\d+\.start/.test(l)).map((l) => l.split('.')[0]));
    const attendus = 2 + evt.notes.length * (jeu === 'celeste' || jeu === 'roue' ? 2 : 1);
    assert.equal(oscillateurs.size, attendus, `jeu ${jeu}`);
    assert.equal(poses(avec).length, attendus, `jeu ${jeu} : une pose par oscillateur`);
    for (const pose of poses(avec)) {
      const [, cible, valeur] = /^(oscillateur\d+\.frequency)\.value = (.+)$/.exec(pose);
      assert.ok(avec[avec.indexOf(pose) + 1].startsWith(`${cible}.setValueAtTime(${valeur}, `), `jeu ${jeu} : ${pose} n’est pas suivie de sa planification`);
    }
    assert.deepEqual(avec.filter((l) => !l.includes('.value = ')), sans, `jeu ${jeu} : hors des poses, les mêmes gestes dans le même ordre`);
  }
});
