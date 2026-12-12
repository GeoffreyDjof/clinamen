#!/usr/bin/env node
// Fumée d'« Un rien » dans Chrome, sur dist/un-rien.html : bureau 1440×900, puis mobile tactile 390×844.
// Vérifie : 0 erreur console, 0 requête réseau, aucun débordement, aucun réglage à l'écran ; le geste (toucher une
// colonne, toucher le vide, agiter, taper), le son réel sous la main et dans la suite, le verso (les lignes de la
// loi), « Télécharger », « Ouvrir dans Écrire » jusqu'à l'instrument, et le silence après quarante secondes.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ouvrirClinamen } from '../tools/navigateur.mjs';
import { compiler } from '../src/langue/compile.js';
import { HAUTEURS } from '../src/un-rien/loi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'ecoutes', 'fumee');
fs.mkdirSync(OUT, { recursive: true });
const PAGE = path.join(ROOT, 'dist', 'un-rien.html');
const N = HAUTEURS.length;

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

async function mesurerRmsDb(page, dureeMs = 1200) {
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

const etat = (page) => page.evaluate(() => window.UN_RIEN._etat());
const attendrePhase = (page, phase, timeout) => page.waitForFunction((p) => window.UN_RIEN._etat().phase === p, phase, { timeout });
// Le milieu de la colonne i, et le milieu du vide entre i et i + 1.
const xColonne = (largeur, i) => ((i + 0.5) * largeur) / N;
const xVide = (largeur, i) => ((i + 1) * largeur) / N;
const sansDebordement = (page) => page.evaluate(() => {
  const racine = document.documentElement;
  const dehors = [...document.querySelectorAll('body *')].filter((el) => {
    if (el.hidden || el.closest('[hidden]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && (r.left < -1 || r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1);
  }).map((el) => `${el.tagName}.${el.className}`);
  return { deborde: racine.scrollWidth > racine.clientWidth + 1 || racine.scrollHeight > racine.clientHeight + 1, dehors };
});
// Ce que le canevas montre : combien de points ivoire, combien de points or (échantillonnés).
const couleurs = (page) => page.evaluate(() => {
  const c = document.getElementById('pluie');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let ivoire = 0;
  let or = 0;
  for (let i = 0; i < d.length; i += 4 * 3) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    if (r + g + b < 90) continue;
    if (b < r * 0.8 && g < r * 0.95) or++;
    else ivoire++;
  }
  return { ivoire, or };
});

async function main() {
  const session = await ouvrirClinamen({
    fichierHtml: PAGE,
    api: 'UN_RIEN',
    viewport: { width: 1440, height: 900 },
    avantChargement: (page) => page.addInitScript(poserSonde),
  });
  const { page, browser } = session;
  const rapport = {};
  try {
    // 1. L'ouverture : des traits ivoire, aucun écart, la cloche du manifeste, aucun réglage, le verso caché
    await page.waitForTimeout(500);
    const ouverture = await etat(page);
    assert.equal(ouverture.phase, 'attente');
    assert.equal(ouverture.texte.split('\n')[3], 'possibles pluie = ré5 ×2 | la4 | _', 'la page s’ouvre sur la cloche du manifeste');
    assert.equal(await page.locator('h1').textContent(), 'Un rien');
    assert.equal(await page.locator('input, select, textarea, [type="range"], [role="slider"]').count(), 0, 'aucun réglage à l’écran');
    assert.equal(await page.locator('.verso').isVisible(), false, 'le verso attend la suite');
    const avant = await couleurs(page);
    assert.ok(avant.ivoire > 200, `des traits ivoire tombent (${avant.ivoire})`);
    assert.equal(avant.or, 0, 'rien n’est écarté avant le premier geste');
    await page.screenshot({ path: path.join(OUT, 'un-rien-01-ouverture.png') });

    // 2. Toucher une colonne : elle s'écarte (or), sonne aussitôt, et son possible s'alourdit
    const la4 = HAUTEURS.indexOf('la4');
    await page.mouse.click(xColonne(1440, la4), 420);
    const rmsToucher = await mesurerRmsDb(page, 700);
    assert.ok(rmsToucher > -60, `la rencontre sonne aussitôt (${rmsToucher.toFixed(1)} dB)`);
    let e = await etat(page);
    assert.equal(e.phase, 'main');
    assert.equal(e.poids[la4], 2, 'la4 pèse un de plus');
    assert.ok((await couleurs(page)).or > 0, 'l’écart est doré');
    await page.screenshot({ path: path.join(OUT, 'un-rien-02-ecart.png') });

    // 3. Toucher le vide entre deux colonnes : le silence s'alourdit, aucune colonne ne bouge
    await page.mouse.click(xVide(1440, la4), 300);
    e = await etat(page);
    assert.equal(e.silence, 2);
    assert.equal(e.poids[la4], 2);
    assert.equal(e.poids.reduce((a, b) => a + b, 0), 4, 'ré5 ×2, la4 ×2, rien d’autre');

    // 4. Agiter chauffe
    assert.equal(e.chaleur, 0);
    for (let k = 0; k < 14; k++) await page.mouse.move(200 + (k % 2) * 1000, 300 + (k % 3) * 120, { steps: 2 });
    e = await etat(page);
    assert.ok(e.chaleur > 0.2, `agiter chauffe (${e.chaleur})`);

    // 5. Taper un mot : chaque lettre dévie sa colonne, le mot devient le titre, son hachage la graine
    const poidsAvant = e.poids.reduce((a, b) => a + b, 0);
    // « è » n'est pas sur le clavier que Playwright simule : sa frappe est envoyée telle qu'un clavier français la donne.
    for (const lettre of 'lucrèce') {
      if (/[a-z]/.test(lettre)) await page.keyboard.press(lettre);
      else await page.evaluate((key) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })), lettre);
      await page.waitForTimeout(40);
    }
    e = await etat(page);
    assert.equal(e.mot, 'lucrèce');
    assert.equal(e.poids.reduce((a, b) => a + b, 0), poidsAvant + 7);
    assert.equal(e.texte.split('\n')[1], 'titre « lucrèce »');
    assert.equal(e.texte.split('\n')[2], 'graine 2720761993');
    assert.equal((await page.locator('.mot').textContent()).trim(), 'lucrèce');
    await page.screenshot({ path: path.join(OUT, 'un-rien-03-mot.png') });

    // 6. La main se retire : sans autre geste, la machine compile le texte de la loi et joue la suite ; le verso paraît
    await page.mouse.move(720, 880);
    await attendrePhase(page, 'suite', 9000);
    e = await etat(page);
    const texte = e.texte;
    assert.equal(await page.locator('.verso').isVisible(), true);
    assert.equal(await page.locator('.loi').textContent(), texte, 'le verso affiche le texte même que la machine compile');
    const c = compiler(texte);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    assert.equal(e.evenements, c.evenements.length, 'la suite est faite des événements compilés de ce texte');
    assert.match(texte.split('\n')[4], /^à 0s verre tire pluie toutes 0\.4s répète 100 température \d(?:\.\d)?→0 halo 0\.4$/);
    assert.ok(Number(texte.match(/température ([\d.]+)→0/)[1]) > 1, 'la suite part chaude : la main a agité');
    const rmsSuite = await mesurerRmsDb(page, 1800);
    assert.ok(rmsSuite > -60, `la suite sonne (${rmsSuite.toFixed(1)} dB)`);
    assert.ok((await etat(page)).joues > 0, 'des événements sont partis au moteur');
    const bureau = await sansDebordement(page);
    assert.deepEqual(bureau, { deborde: false, dehors: [] }, 'bureau : rien ne déborde');
    await page.screenshot({ path: path.join(OUT, 'un-rien-04-suite.png') });

    // 7. « Télécharger » rend le .clinamen : le même texte, nommé d'après le titre
    const [telechargement] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="telecharger"]').click()]);
    assert.equal(telechargement.suggestedFilename(), 'lucrece.clinamen');
    assert.equal(fs.readFileSync(await telechargement.path(), 'utf8'), texte);
    assert.equal((await etat(page)).phase, 'suite', 'télécharger n’interrompt pas la suite');

    // 8. La main revient : la suite se tait, le verso se retire, la loi continue de se peser
    await page.mouse.click(xColonne(1440, 0), 500);
    e = await etat(page);
    assert.equal(e.phase, 'main');
    assert.equal(await page.locator('.verso').isVisible(), false);
    assert.equal(e.poids[0], 1);

    // 9. Elle agite, puis se retire encore. Dès l'accordage, avant le premier son, le texte que rendent les portes
    // est celui que le verso affiche et que la machine compile — la chaleur de la main y est écrite, pas perdue.
    for (let k = 0; k < 14; k++) await page.mouse.move(200 + (k % 2) * 1000, 300 + (k % 3) * 120, { steps: 2 });
    const accord = await page.evaluate(() => {
      window.UN_RIEN._retirer();
      return { ...window.UN_RIEN._etat(), verso: document.querySelector('.loi').textContent };
    });
    assert.equal(accord.phase, 'accord');
    assert.ok(Number(accord.verso.match(/température ([\d.]+)→0/)[1]) > 2, `la suite part chaude (${accord.verso.split('\n')[4]})`);
    assert.equal(accord.texte, accord.verso, 'pendant l’accordage, les portes rendent le texte affiché');
    await attendrePhase(page, 'suite', 9000);
    const derniere = (await etat(page)).texte;
    assert.equal(derniere, accord.verso, 'le texte joué est le texte affiché dès l’accordage');
    const cd = compiler(derniere);
    await attendrePhase(page, 'tu', 50000);
    e = await etat(page);
    assert.equal(e.joues, cd.evenements.length, 'tous les événements compilés ont été joués, et pas un de plus');
    assert.equal(e.texte, derniere);
    assert.equal(await page.locator('.verso').isVisible(), true, 'après la suite, la loi reste à lire');
    await page.waitForTimeout(6000);
    const rmsApres = await mesurerRmsDb(page, 800);
    assert.ok(rmsApres < -50, `puis elle se tait (${rmsApres.toFixed(1)} dB)`);
    await page.screenshot({ path: path.join(OUT, 'un-rien-05-tu.png') });
    rapport.bureau = { rmsToucherDb: +rmsToucher.toFixed(1), rmsSuiteDb: +rmsSuite.toFixed(1), rmsApresDb: +rmsApres.toFixed(1), evenements: cd.evenements.length };

    // Aller à une porte en biais, d'un seul mouvement, n'est pas agiter : la suite finie reste finie, la loi reste la même
    // (la souris était venue en haut à gauche : ce mouvement retourne ses deux axes d'un coup), ni un aller et retour.
    await page.mouse.move(1300, 800);
    await page.mouse.move(900, 600);
    assert.equal((await etat(page)).phase, 'tu', 'un mouvement en biais, un aller et retour : pas une agitation');

    // 10. « Ouvrir dans Écrire » : la loi passe à l'instrument, qui s'ouvre sur elle. Une partition y était
    // sauvegardée : la loi ne l'efface pas sans trace, « Charger… » la propose sous « La partition précédente ».
    const aMoi = 'titre « à moi »\nà 0s cloche ré4\n';
    await page.evaluate((texte) => localStorage.setItem('clinamen.ecrire.source', texte), aMoi);
    await Promise.all([page.waitForURL(/clinamen\.html#ecrire$/), page.locator('[data-act="ecrire"]').click()]);
    await page.waitForSelector('.ecrire.actif', { timeout: 6000 });
    assert.equal(await page.inputValue('.ecrire-zone'), derniere, '« Écrire » s’ouvre sur le texte de la loi');
    const pourCommencer = await page.locator('.ecrire-select optgroup').first().evaluate((og) => ({ etiquette: og.label, titres: [...og.querySelectorAll('option')].map((o) => o.textContent) }));
    assert.deepEqual(pourCommencer, { etiquette: 'Pour commencer', titres: ['La cloche — quatre lignes, huit tirages', 'La partition précédente'] });
    await page.selectOption('.ecrire-select', { label: 'La partition précédente' });
    assert.equal(await page.inputValue('.ecrire-zone'), aMoi, 'la partition d’avant revient');
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('clinamen.ecrire.source'), localStorage.getItem('clinamen.ecrire.precedente')]), [aMoi, derniere], 'et la loi prend sa place : rien ne se perd');
    await page.selectOption('.ecrire-select', { label: 'La partition précédente' });
    assert.equal(await page.inputValue('.ecrire-zone'), derniere, 'la loi revient à son tour');
    await page.locator('[data-act="jouer"]').click();
    await page.waitForFunction(() => /^En lecture : « lucrèce »/.test(document.querySelector('.ecrire-ok')?.textContent || ''), null, { timeout: 15000 });
    const rmsEcrire = await mesurerRmsDb(page, 1500);
    assert.ok(rmsEcrire > -60, `« Écrire » joue la loi (${rmsEcrire.toFixed(1)} dB)`);
    await page.screenshot({ path: path.join(OUT, 'un-rien-06-ecrire.png') });
    rapport.ecrire = { rmsDb: +rmsEcrire.toFixed(1) };

    // 11. Mobile tactile 390×844 : le doigt, le verso sans débordement, ni erreur ni requête
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, offline: true });
    const mob = await mobCtx.newPage();
    const mobErreurs = [];
    const mobRequetes = [];
    mob.on('pageerror', (err) => mobErreurs.push(String(err.message || err)));
    mob.on('console', (m) => { if (m.type() === 'error') mobErreurs.push(m.text()); });
    mob.on('request', (req) => { if (/^https?:\/\//i.test(req.url())) mobRequetes.push(req.url()); });
    await mob.addInitScript(poserSonde);
    await mob.goto(pathToFileURL(PAGE).href, { waitUntil: 'load' });
    await mob.waitForTimeout(400);
    assert.deepEqual(await sansDebordement(mob), { deborde: false, dehors: [] }, 'mobile, ouverture : rien ne déborde');
    await mob.screenshot({ path: path.join(OUT, 'un-rien-07-mobile.png') });
    // Chaque colonne se touche du doigt, et chaque vide entre deux colonnes aussi
    for (let i = 0; i < N; i++) await mob.touchscreen.tap(xColonne(390, i), 300 + i * 20);
    let m = await etat(mob);
    assert.deepEqual(m.poids, HAUTEURS.map((h) => ({ 'ré5': 3, la4: 2 })[h] || 1), 'un doigt atteint chaque colonne');
    assert.equal(m.silence, 1);
    for (let i = 0; i < N - 1; i++) await mob.touchscreen.tap(xVide(390, i), 420);
    m = await etat(mob);
    assert.equal(m.silence, N, 'un doigt atteint chaque vide');
    assert.ok((await mesurerRmsDb(mob, 500)) > -60, 'mobile : le doigt sonne');
    // La loi la plus longue que la main puisse écrire : quinze possibles et le silence. Elle tient dans l'écran.
    await mob.evaluate(() => window.UN_RIEN._retirer());
    await attendrePhase(mob, 'suite', 9000);
    m = await etat(mob);
    assert.equal(m.texte.split('\n')[3].split(' | ').length, N + 1);
    assert.equal(await mob.locator('.loi').textContent(), m.texte);
    assert.deepEqual(await sansDebordement(mob), { deborde: false, dehors: [] }, 'mobile, verso : rien ne déborde');
    const portes = await mob.locator('.portes > *').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); }));
    assert.ok(portes.length === 2 && portes.every((cote) => cote >= 40), `les deux portes se touchent du doigt (${portes})`);
    await mob.screenshot({ path: path.join(OUT, 'un-rien-08-mobile-verso.png') });
    await mobCtx.close();

    assert.equal(mobErreurs.length, 0, `Erreurs console mobile : ${mobErreurs.join(' | ')}`);
    assert.equal(mobRequetes.length, 0, `Requêtes réseau interdites (mobile) : ${mobRequetes.join(', ')}`);
    assert.equal(session.erreursConsole.length, 0, `Erreurs console bureau : ${session.erreursConsole.join(' | ')}`);
    assert.equal(session.requetesReseau.length, 0, `Requêtes réseau interdites : ${session.requetesReseau.join(', ')}`);

    console.log(JSON.stringify({ ok: true, page: 'dist/un-rien.html', mode: session.mode, ...rapport, erreursConsole: 0, requetesReseau: 0, mobileSansDebordement: true }, null, 2));
  } finally {
    await session.fermer();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
