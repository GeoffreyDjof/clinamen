#!/usr/bin/env node
// Fumée du Duo dans Chrome, sur dist/clinamen.html : bureau 1440×900, puis mobile tactile 390×844.
// Dans le Jeu libre, le bouton « Duo » ; quatre notes à la cloche ; le silence ; la réponse au verre (le contrôleur
// dit qu'elle est programmée, la partition l'écrit, et la sortie n'est pas muette après le silence) ; la partition
// ouverte, son texte recompilé sans erreur ; un deuxième tour, un accord compris, auquel Clinamen répond en tirant
// dans la loi du premier (non plus en le rendant à l'envers), sa loi dessinée le long de l'axe du clic ;
// « Télécharger », puis le fichier ouvert et joué dans « Écrire » ; 0 erreur de console, 0 requête réseau, aucun
// débordement sur mobile.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ouvrirClinamen } from '../tools/navigateur.mjs';
import { compiler } from '../src/langue/compile.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'ecoutes', 'fumee');
fs.mkdirSync(OUT, { recursive: true });
const PAGE = path.join(ROOT, 'dist', 'clinamen.html');

// Une sonde sur la sortie audio, posée avant le chargement (comme dans fumee.mjs).
const poserSonde = () => {
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest && typeof AudioDestinationNode !== 'undefined' && dest instanceof AudioDestinationNode) {
      if (!window.__testMeter || window.__testMeter.context !== this.context) {
        const meter = this.context.createAnalyser();
        meter.fftSize = 2048;
        origConnect.call(this, meter);
        window.__testMeter = meter;
      }
    }
    return origConnect.call(this, dest, ...rest);
  };
};

async function mesurerRmsDb(page, dureeMs) {
  return await page.evaluate(async (ms) => {
    const fin = performance.now() + ms;
    let maxRms = 0;
    const buf = new Float32Array(2048);
    while (performance.now() < fin) {
      const m = window.__testMeter;
      if (m) {
        m.getFloatTimeDomainData(buf);
        let s = 0;
        for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        maxRms = Math.max(maxRms, Math.sqrt(s / buf.length));
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    return maxRms > 1e-8 ? 20 * Math.log10(maxRms) : -120;
  }, dureeMs);
}

// L'énergie moyenne de la sortie (dB) sur une fenêtre : la queue des cloches y est la même avec ou sans duo ;
// avec, la réponse du verre s'y ajoute.
async function energieDb(page, dureeMs) {
  return await page.evaluate(async (ms) => {
    const fin = performance.now() + ms;
    let somme = 0;
    let n = 0;
    const buf = new Float32Array(2048);
    while (performance.now() < fin) {
      const m = window.__testMeter;
      if (m) {
        m.getFloatTimeDomainData(buf);
        let s = 0;
        for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        somme += s / buf.length;
        n++;
      }
      await new Promise((r) => setTimeout(r, 40));
    }
    const moyenne = n ? somme / n : 0;
    return moyenne > 1e-16 ? 10 * Math.log10(moyenne) : -160;
  }, dureeMs);
}

// L'écart d'énergie exigé quand la réponse est tirée (troisième tour), comme pour l'écho.
const SEUIL_TIRAGE_DB = 3;

// L'or est sur le possible du dernier tirage de la loi, ou éteint si ce tirage est un silence.
async function orSurLeDernierTirage(page, resultat, loi, nom) {
  const dernier = resultat.tirages.filter((x) => x.nom === loi).at(-1);
  const attendu = dernier.valeur === '_' ? -1 : dernier.choisi;
  await page.waitForFunction((a) => window.CLINAMEN._etat().duo.axe.dore === a, attendu, { timeout: 8000 }).catch(() => {});
  const dore = (await page.evaluate(() => window.CLINAMEN._etat().duo.axe.dore));
  assert.equal(dore, attendu, `${nom} : l'or suit le dernier tirage de ${loi} (${dernier.valeur})`);
}

const etatDuo = (page) => page.evaluate(() => window.CLINAMEN._etat().duo);

// Quatre notes à la cloche : un clic ou un toucher sur la scène (à gauche de la partition sur le bureau, sous elle
// sur mobile), puis le silence ; rend l'énergie de la sortie entre 0,75 s et 2,25 s après la dernière note.
async function quatreNotesPuisEcouter(page, { toucher, largeur, hauteur, pendant = null }) {
  const x = toucher ? largeur * 0.5 : largeur * 0.3;
  const ys = toucher ? [0.75, 0.65, 0.55, 0.6] : [0.7, 0.55, 0.4, 0.5];
  for (const [i, fy] of ys.entries()) {
    if (toucher) await page.touchscreen.tap(x, hauteur * fy);
    else await page.mouse.click(x, hauteur * fy);
    if (i < ys.length - 1) await page.waitForTimeout(300);
  }
  if (pendant) await pendant();
  await page.waitForTimeout(750);
  return await energieDb(page, 1500);
}

// Trois gestes puis le silence : `accord` met au milieu un accord (le chiffre 3 : l'orgue) ; sans lui, trois cloches.
// Rend l'énergie de la sortie sur la même fenêtre qu'au premier tour. L'orgue sonne fort et longtemps : l'énergie ne
// se compare qu'aux trois cloches (mesuré : un accord d'orgue à −15 dB couvre la réponse à 1,6 dB près).
async function troisGestesPuisEcouter(page, { toucher, largeur, hauteur, accord }) {
  const x = toucher ? largeur * 0.5 : largeur * 0.3;
  const frapper = (fy) => (toucher ? page.touchscreen.tap(x, hauteur * fy) : page.mouse.click(x, hauteur * fy));
  await frapper(toucher ? 0.7 : 0.45);
  await page.waitForTimeout(300);
  if (accord) await page.keyboard.press('Digit3');
  else await frapper(toucher ? 0.55 : 0.3);
  await page.waitForTimeout(300);
  await frapper(toucher ? 0.62 : 0.6);
  await page.waitForTimeout(750);
  return await energieDb(page, 1500);
}

async function jouerUnDuo(page, { toucher, largeur, hauteur, nom }) {
  // Les témoins : les mêmes gestes que les deux appels, sans duo. Rien ne leur répond ; après chacun, on laisse les
  // cloches et l'orgue s'éteindre.
  const temoin = await quatreNotesPuisEcouter(page, { toucher, largeur, hauteur });
  await page.waitForTimeout(7000);
  const temoin3 = await troisGestesPuisEcouter(page, { toucher, largeur, hauteur, accord: false });
  await page.waitForTimeout(7000);

  if (toucher) await page.tap('[data-cmd="duo"]');
  else await page.click('[data-cmd="duo"]');
  await page.waitForSelector('.jeu-libre .partition-panneau.ouvert', { timeout: 3000 });
  let etat = await etatDuo(page);
  assert.equal(etat.actif, true, `${nom} : le bouton Duo active le duo`);
  assert.equal(etat.tours, 0);

  // Les mêmes quatre notes, en duo : le silence de 0,6 s ferme le tour, et la réponse vient au verre. Elle s'entend
  // par-dessus la queue des cloches : la même fenêtre, avec duo, porte nettement plus d'énergie que le témoin.
  const avecDuo = await quatreNotesPuisEcouter(page, {
    toucher,
    largeur,
    hauteur,
    pendant: async () => assert.equal((await etatDuo(page)).tours, 0, `${nom} : tant que la main joue, rien ne répond`),
  });
  etat = await etatDuo(page);
  assert.equal(etat.tours, 1, `${nom} : un appel, un tour`);
  assert.ok(etat.reponsesJouees >= 1, `${nom} : la réponse est remise au moteur (${etat.reponsesJouees})`);
  assert.ok(avecDuo - temoin > 3, `${nom} : la réponse doit s’entendre au-dessus de la queue des cloches (témoin ${temoin.toFixed(1)} dB, duo ${avecDuo.toFixed(1)} dB)`);
  console.log(`${nom} : énergie après le silence — témoin ${temoin.toFixed(1)} dB, duo ${avecDuo.toFixed(1)} dB`);
  assert.match(etat.texte, /^à 0\.00s cloche \S+ dévie 0$/m, `${nom} : la première note de la main est écrite à 0 s`);
  assert.equal((etat.texte.match(/ cloche \S+ dévie 0$/gm) || []).length, 4, `${nom} : les quatre notes de la main sont écrites`);
  assert.match(etat.texte, /^à \S+ verre rappelle appel-1 rétrograde transpose -12 toutes (pouls-1|0\.25s) dévie 0$/m);
  const r = compiler(etat.texte);
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  assert.deepEqual(r.avertissements, []);
  assert.equal(r.evenements.filter((e) => e.organe === 'verre').length, etat.reponsesProgrammees, `${nom} : sonne ce que la partition écrit`);

  // La partition est à l'écran, ses lignes comprises ; on la ferme et la rouvre.
  const lignes = await page.locator('.jeu-libre .partition-panneau .part-code').allTextContents();
  assert.ok(lignes.some((l) => l.includes('verre rappelle appel-1')), `${nom} : la partition affiche la réponse`);
  assert.ok(lignes.some((l) => /cloche .* dévie 0/.test(l)), `${nom} : la partition affiche la main`);
  await page.screenshot({ path: path.join(OUT, `duo-${nom}.png`) });

  // Sans appel, pas de réponse : un silence de plus ne fait pas un tour.
  await page.waitForTimeout(1000);
  assert.equal((await etatDuo(page)).tours, 1, `${nom} : sans appel, Clinamen se tait`);
  // Deuxième tour : la main reprend, un accord compris (un chiffre : l'orgue). Clinamen ne rend plus la phrase à
  // l'envers : il tire dans la loi du premier tour, autant de fois que l'appel a de notes.
  // Comme avant le témoin, l'écho du premier tour et les cloches s'éteignent d'abord.
  await page.waitForTimeout(6000);
  const avant = await etatDuo(page);
  await troisGestesPuisEcouter(page, { toucher, largeur, hauteur, accord: true });
  etat = await etatDuo(page);
  assert.equal(etat.tours, 2, `${nom} : un deuxième appel, un deuxième tour`);
  assert.deepEqual(etat.dernier.main.map((e) => e.organe), ['cloche', 'orgue', 'cloche'], `${nom} : l'accord entre dans l'appel, avec son organe`);
  // L'accord d'un chiffre : fondamentale, tierce, quinte et octave (accordDegre), écrit entier.
  assert.equal(etat.dernier.main[1].notes.length, 4, `${nom} : l'accord y est entier`);
  assert.equal(etat.dernier.loi?.nom, 'loi-2', `${nom} : le deuxième tour tire dans une loi`);
  assert.equal(etat.dernier.loi.n, 3);
  assert.match(etat.texte, /^à \S+ orgue \S+ \S+ \S+ \S+ dévie 0$/m);
  assert.match(etat.texte, /^possibles loi-2 = .+ \| _$/m);
  assert.match(etat.texte, /^à \S+ verre tire loi-2 toutes \S+ répète 3 température [0-9.]+ dévie 0$/m);
  // Ce n'est pas la phrase retournée : un seul rappel dans toute la partition, celui du premier tour, et chaque
  // réponse du deuxième est un tirage.
  assert.equal((etat.texte.match(/ rappelle /g) || []).length, 1, `${nom} : pas de second écho`);
  assert.ok(etat.dernier.aJouer.every((e) => e.tirage), `${nom} : la réponse est tirée, non rappelée`);
  const r2 = compiler(etat.texte);
  assert.ok(r2.ok, JSON.stringify(r2.erreurs));
  assert.deepEqual(r2.avertissements, []);
  assert.equal(r2.evenements.filter((e) => e.organe === 'verre').length, etat.reponsesProgrammees);
  // La loi se dessine le long de l'axe du clic, sans rien prendre à la main.
  assert.equal(etat.axe.visible, true, `${nom} : la loi est dessinée`);
  assert.ok(etat.axe.traits >= 3, `${nom} : un trait par possible (${etat.axe.traits})`);
  assert.equal(await page.locator('.duo-loi').evaluate((n) => getComputedStyle(n).pointerEvents), 'none');
  // Tout ce qui est tiré est remis au moteur, et l'or suit le tirage.
  await page.waitForFunction(() => {
    const d = window.CLINAMEN._etat().duo;
    return d.reponsesJouees === d.reponsesProgrammees;
  }, null, { timeout: 10000 });
  await page.waitForTimeout(400);
  etat = await etatDuo(page);
  assert.equal(etat.reponsesJouees - avant.reponsesJouees, etat.dernier.aJouer.length, `${nom} : chaque tirage sonore est joué`);
  await orSurLeDernierTirage(page, r2, 'loi-2', nom);
  const tirages2 = etat.dernier.aJouer.length;

  // Troisième tour, trois cloches : la réponse tirée s'entend. Par-dessus la queue des cloches, la même fenêtre porte
  // plus d'énergie que le témoin (les mêmes trois cloches, sans duo). La graine du duo est tirée au hasard, et
  // l'instant écrit sur la ligne « tire » varie d'une exécution à l'autre : la loi peut tirer le silence. On ne mesure
  // donc qu'un tour dont au moins deux tirages sonnent, le dernier compris (l'or doit y être posé pour vérifier qu'un
  // changement de mode le garde) ; sinon la main rejoue l'appel (trois fois au plus).
  let avecDuo3 = null;
  let r3 = null;
  for (let essai = 0; essai < 3 && avecDuo3 === null; essai++) {
    await page.waitForTimeout(6000);
    const avant3 = await etatDuo(page);
    const energie = await troisGestesPuisEcouter(page, { toucher, largeur, hauteur, accord: false });
    await page.waitForFunction((n) => {
      const d = window.CLINAMEN._etat().duo;
      return d.tours === n && d.reponsesJouees === d.reponsesProgrammees;
    }, avant3.tours + 1, { timeout: 10000 });
    etat = await etatDuo(page);
    assert.equal(etat.dernier.loi?.nom, `loi-${avant3.tours + 1}`);
    assert.ok(etat.dernier.aJouer.every((e) => e.tirage), `${nom} : la réponse est tirée`);
    assert.equal(etat.reponsesJouees - avant3.reponsesJouees, etat.dernier.aJouer.length);
    r3 = compiler(etat.texte);
    assert.ok(r3.ok, JSON.stringify(r3.erreurs));
    assert.deepEqual(r3.avertissements, []);
    await orSurLeDernierTirage(page, r3, etat.dernier.loi.nom, nom);
    const dernierSonne = r3.tirages.filter((x) => x.nom === etat.dernier.loi.nom).at(-1).valeur !== '_';
    if (etat.dernier.aJouer.length >= 2 && dernierSonne) avecDuo3 = energie;
    else console.log(`${nom} : ${etat.dernier.loi.nom} a tiré ${etat.dernier.aJouer.length} note(s) sonore(s), la dernière ${dernierSonne ? 'sonore' : 'un silence'} : la main rejoue l'appel`);
  }
  assert.ok(avecDuo3 !== null, `${nom} : en trois appels, aucun tour n'a tiré deux notes sonores`);
  // Changer de mode redessine la loi sur le nouvel axe : le dernier tiré (sonore) y reste en or, dans l'état et à
  // l'écran (un seul trait porte « tire », celui du possible tiré).
  const traitOr = () =>
    page.evaluate(() => {
      const traits = [...document.querySelectorAll('.duo-loi .duo-loi-trait')];
      return { dores: traits.filter((t) => t.classList.contains('tire')).length, top: traits.find((t) => t.classList.contains('tire'))?.style.top ?? null };
    });
  const doreAvant = (await etatDuo(page)).axe.dore;
  assert.ok(doreAvant >= 0, `${nom} : l'or est posé avant le changement de mode`);
  assert.equal((await traitOr()).dores, 1);
  const topAvant = (await traitOr()).top;
  await (toucher ? page.tap('[data-cmd="mode"]') : page.click('[data-cmd="mode"]'));
  const apresMode = (await etatDuo(page)).axe;
  assert.equal(apresMode.visible, true);
  assert.equal(apresMode.dore, doreAvant, `${nom} : le changement de mode garde l'or`);
  const orApres = await traitOr();
  assert.equal(orApres.dores, 1, `${nom} : un trait doré à l'écran après le changement de mode`);
  assert.notEqual(orApres.top, null);
  console.log(`${nom} : changement de mode, le trait doré passe de ${topAvant} à ${orApres.top}`);
  assert.ok(avecDuo3 - temoin3 > SEUIL_TIRAGE_DB, `${nom} : la réponse tirée doit s’entendre au-dessus de la queue des cloches (témoin ${temoin3.toFixed(1)} dB, duo ${avecDuo3.toFixed(1)} dB)`);
  console.log(`${nom} : tour 2 (accord) — ${tirages2} tirage(s) sonore(s) sur 3 ; ${etat.dernier.loi.nom} — ${etat.dernier.aJouer.length} sur 3, température ${etat.dernier.loi.temperature}, énergie témoin ${temoin3.toFixed(1)} dB, duo ${avecDuo3.toFixed(1)} dB`);
  await page.screenshot({ path: path.join(OUT, `duo-loi-${nom}.png`) });

  // « Télécharger » rend le texte du duo, tel quel.
  const [telechargement] = await Promise.all([
    page.waitForEvent('download', { timeout: 3000 }),
    toucher ? page.tap('[data-cmd="duo-telecharger"]') : page.click('[data-cmd="duo-telecharger"]'),
  ]);
  assert.equal(telechargement.suggestedFilename(), 'duo.clinamen');
  const fichier = await telechargement.path();
  assert.equal(fs.readFileSync(fichier, 'utf8'), etat.texte, `${nom} : le fichier téléchargé est la partition du duo`);

  return { texte: etat.texte, fichier };
}

async function main() {
  const session = await ouvrirClinamen({
    fichierHtml: PAGE,
    viewport: { width: 1440, height: 900 },
    avantChargement: (page) => page.addInitScript(poserSonde),
  });
  const { page, browser } = session;
  try {
    await page.waitForSelector('.ouverture.visible', { timeout: 5000 });
    await page.mouse.click(720, 450);
    await page.waitForSelector('.repertoire.actif', { timeout: 6000 });
    await page.locator('.rep-btn', { hasText: 'Jeu libre' }).click();
    await page.waitForSelector('.jeu-libre.actif', { timeout: 5000 });
    await page.waitForTimeout(450);
    const { texte, fichier } = await jouerUnDuo(page, { toucher: false, largeur: 1440, hauteur: 900, nom: 'bureau' });

    // Le raccourci sans lettre seule : Alt+P ferme la partition, Alt+D arrête le duo ; aucune lettre n'est chantée.
    await page.keyboard.press('Alt+KeyP');
    await page.waitForSelector('.jeu-libre .partition-panneau:not(.ouvert)', { state: 'attached', timeout: 2000 });
    await page.keyboard.press('Alt+KeyD');
    assert.equal((await etatDuo(page)).actif, false, 'Alt+D arrête le duo');
    assert.equal(await page.locator('.jeu-mots').textContent(), '', 'aucune lettre n’a été tapée au chœur');
    await page.keyboard.press('F4');
    assert.equal((await etatDuo(page)).actif, true, 'F4 relance un duo');
    assert.equal((await etatDuo(page)).tours, 0, 'un nouveau duo commence vide');
    assert.equal((await etatDuo(page)).reponsesProgrammees, 0, 'un nouveau duo n’hérite d’aucune réponse');

    // Le fichier téléchargé, ouvert dans « Écrire » et joué : il compile et sonne.
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });
    await page.locator('.rep-btn', { hasText: 'Écrire' }).click();
    await page.waitForSelector('.ecrire.actif', { timeout: 5000 });
    await page.setInputFiles('.ecrire input[type="file"]', fichier);
    await page.waitForFunction((t) => document.querySelector('.ecrire-zone').value === t, texte, { timeout: 3000 });
    await page.click('[data-act="jouer"]');
    const rmsEcrire = await mesurerRmsDb(page, 2500);
    assert.equal(await page.locator('.ecrire-erreur').count(), 0, 'la partition du duo joue dans Écrire sans erreur');
    assert.ok(rmsEcrire > -60, `RMS du duo rejoué dans Écrire trop faible : ${rmsEcrire.toFixed(1)} dBFS`);
    await page.click('[data-act="arreter"]');

    // Mobile tactile 390×844.
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, offline: true, acceptDownloads: true });
    await mobCtx.addInitScript(poserSonde);
    const mob = await mobCtx.newPage();
    const mobErreurs = [];
    const mobRequetes = [];
    mob.on('pageerror', (e) => mobErreurs.push(String(e.message || e)));
    mob.on('console', (m) => { if (m.type() === 'error') mobErreurs.push(m.text()); });
    mob.on('request', (req) => { if (/^https?:\/\//i.test(req.url())) mobRequetes.push(req.url()); });
    await mob.goto(pathToFileURL(PAGE).href, { waitUntil: 'load' });
    await mob.waitForSelector('.ouverture.visible', { timeout: 5000 });
    await mob.tap('.ouverture', { position: { x: 195, y: 400 } });
    await mob.waitForSelector('.repertoire.actif', { timeout: 6000 });
    await mob.waitForTimeout(500);
    await mob.locator('.rep-btn', { hasText: 'Jeu libre' }).tap();
    await mob.waitForSelector('.jeu-libre.actif', { timeout: 5000 });
    await mob.waitForTimeout(400);
    await jouerUnDuo(mob, { toucher: true, largeur: 390, hauteur: 844, nom: 'mobile' });
    const deborde = await mob.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    assert.equal(deborde, false, 'Débordement horizontal en duo sur mobile 390×844');
    // La partition tient le haut ; le bandeau reste en bas, entier à l'écran.
    const place = await mob.evaluate(() => {
      const p = document.querySelector('.jeu-libre .partition-panneau').getBoundingClientRect();
      const b = document.querySelector('.jeu-bandeau').getBoundingClientRect();
      return { partitionBas: p.bottom, bandeauHaut: b.top, bandeauBas: b.bottom, hauteur: window.innerHeight };
    });
    assert.ok(place.partitionBas <= place.bandeauHaut, `la partition ne couvre pas le bandeau (${JSON.stringify(place)})`);
    assert.ok(place.bandeauBas <= place.hauteur, 'le bandeau tient dans l’écran');
    await mobCtx.close();

    assert.equal(mobErreurs.length, 0, `Erreurs console mobile : ${mobErreurs.join(' | ')}`);
    assert.equal(mobRequetes.length, 0, `Requêtes réseau mobile : ${mobRequetes.join(', ')}`);
    assert.equal(session.erreursConsole.length, 0, `Erreurs console bureau : ${session.erreursConsole.join(' | ')}`);
    assert.equal(session.requetesReseau.length, 0, `Requêtes réseau bureau : ${session.requetesReseau.join(', ')}`);
    console.log(JSON.stringify({ ok: true, duo: ['bureau', 'mobile'] }));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
