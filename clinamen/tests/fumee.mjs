#!/usr/bin/env node
// Test de fumée navigateur complet (desktop 1440×900 + mobile tactile 390×844) sur dist/clinamen.html.
// Vérifie : 0 erreur console, 0 requête réseau, audio réel temps réel, 6 entrées répertoire,
// partition vivante, jeu libre, erreurs FR en édition, touche M (mouvement réduit), perfs et mobile.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ouvrirClinamen } from '../tools/navigateur.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
// Les captures s'écrivent en local, dans un dossier hors git (.gitignore) : la fumée le crée s'il manque.
const OUT = path.join(ROOT, 'ecoutes', 'fumee');
fs.mkdirSync(OUT, { recursive: true });

async function mesurerConcertEtPerfs(page, dureeMs = 3400) {
  return await page.evaluate(async (ms) => {
    const longTasks = [];
    let obs = null;
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            longTasks.push(Math.round(entry.duration));
          }
        });
        obs.observe({ type: 'longtask', buffered: false });
      } catch {
        // Navigateur sans longtask
      }
    }

    let frames = 0;
    let actif = true;
    const compter = () => {
      if (!actif) return;
      frames++;
      requestAnimationFrame(compter);
    };
    const debut = performance.now();
    requestAnimationFrame(compter);

    const fin = debut + ms;
    let maxRms = 0;
    const buf = new Float32Array(2048);
    while (performance.now() < fin) {
      const m = window.__testMeter;
      if (m) {
        m.getFloatTimeDomainData(buf);
        let s = 0;
        for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        const rms = Math.sqrt(s / buf.length);
        if (rms > maxRms) maxRms = rms;
      }
      await new Promise((r) => setTimeout(r, 60));
    }

    actif = false;
    if (obs) obs.disconnect();
    const dureeReelleSec = (performance.now() - debut) / 1000;
    return {
      rmsDb: maxRms > 1e-8 ? 20 * Math.log10(maxRms) : -120,
      fpsMoyen: +(frames / Math.max(0.1, dureeReelleSec)).toFixed(1),
      nbLongTasks: longTasks.length,
      maxLongTaskMs: longTasks.length ? Math.max(...longTasks) : 0,
    };
  }, dureeMs);
}

async function mesurerRmsDb(page, dureeMs = 1400) {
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
        const rms = Math.sqrt(s / buf.length);
        if (rms > maxRms) maxRms = rms;
      }
      await new Promise((r) => setTimeout(r, 60));
    }
    return maxRms > 1e-8 ? 20 * Math.log10(maxRms) : -120;
  }, dureeMs);
}

async function main() {
  const distHtml = path.join(ROOT, 'dist', 'clinamen.html');
  const session = await ouvrirClinamen({
    fichierHtml: distHtml,
    exigerWebGL2: true,
    viewport: { width: 1440, height: 900 },
    avantChargement: async (page) => {
      await page.addInitScript(() => {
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
      });
    },
  });

  const { page, browser } = session;
  try {
    // 1. Ouverture
    await page.waitForSelector('.ouverture.visible', { timeout: 5000 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT, '01-ouverture.png') });

    // 2. Clic d'ouverture → transition vers Répertoire : les lois d'abord (Livres, monde, relèves), puis les mains (Jeu libre,
    // Écrire), puis, sous l'intertitre « Avant la loi », les six œuvres de la première langue
    await page.mouse.click(720, 420);
    await page.waitForSelector('.repertoire.actif', { timeout: 6000 });
    await page.waitForTimeout(550);
    const ordre = await page.evaluate(() => [...document.querySelectorAll('.rep-liste > li')].map((li) =>
      li.classList.contains('rep-intertitre') ? `— ${li.textContent}` : li.querySelector('.rep-nom')?.textContent));
    assert.deepEqual(ordre.slice(0, 6), ['Les Six Livres', 'Le monde', 'Les relèves', 'Jeu libre', 'Écrire', '— Avant la loi — la première langue, qui écrit la suite des notes'], `ordre du répertoire : ${ordre.join(' | ')}`);
    assert.equal(ordre.length, 12, `cinq entrées, l’intertitre et six œuvres : ${ordre.join(' | ')}`);
    assert.equal(await page.locator('.rep-devise').textContent(), 'Une partition est une loi, pas une liste. Jouer, c’est tirer.');
    const nomAccessible = await page.locator('.rep-liste > li:not(.rep-intertitre) .rep-btn').nth(5).getAttribute('aria-label');
    assert.match(nomAccessible || '', /^Avant la loi — VI\. .+ — .+ \(\d+:\d\d\)$/, `nom accessible de la première œuvre d’avant la loi : ${nomAccessible}`);
    await page.screenshot({ path: path.join(OUT, '02-repertoire.png') });

    // Test accessibilité : touche M (mouvement réduit)
    await page.keyboard.press('m');
    const reduitApresM = await page.evaluate(() => window.CLINAMEN._etat().mouvementReduit);
    assert.equal(reduitApresM, true, 'La touche M doit activer le mouvement réduit');
    await page.keyboard.press('m');
    const reduitRetabli = await page.evaluate(() => window.CLINAMEN._etat().mouvementReduit);
    assert.equal(reduitRetabli, false, 'Une seconde pression sur M doit rétablir le mouvement');

    // 3. Concert (la première œuvre d'avant la loi, touche 6) + mesure RMS & perfs temps réel + partition vivante (P)
    await page.keyboard.press('6');
    await page.waitForSelector('.concert.actif', { timeout: 5000 });
    await page.waitForSelector('.concert-accord.cache', { timeout: 25000 });
    const perfsConcert = await mesurerConcertEtPerfs(page, 3400);
    assert.ok(perfsConcert.rmsDb > -50, `RMS concert trop faible : ${perfsConcert.rmsDb.toFixed(1)} dBFS`);
    await page.keyboard.press('p');
    await page.waitForSelector('.partition-panneau.ouvert', { timeout: 3000 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT, '03-concert-partition.png') });

    // Modale d'aide (?) : Échap ferme l'aide SANS quitter le concert
    await page.keyboard.type('?');
    await page.waitForSelector('.aide-voile:not([hidden])', { timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.aide-voile[hidden]', { state: 'attached', timeout: 3000 });
    assert.equal(await page.locator('.aide-voile:not([hidden])').count(), 0, 'Échap doit fermer la modale d’aide');
    assert.equal(await page.locator('.concert.actif').count(), 1, 'Échap sur l’aide ne doit pas quitter le concert');

    // Retour répertoire (second Échap)
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });

    // 4. Jeu libre : d'abord clics seuls (vérifie pointer-events: auto), puis frappe « bonjour » + orgue
    await page.locator('.rep-btn', { hasText: 'Jeu libre' }).click();
    await page.waitForSelector('.jeu-libre.actif', { timeout: 5000 });
    await page.waitForTimeout(450);
    await page.mouse.click(520, 380);
    await page.waitForTimeout(180);
    await page.mouse.click(860, 290);
    const rmsClicDb = await mesurerRmsDb(page, 800);
    assert.ok(rmsClicDb > -55, `RMS clic seul en jeu libre trop faible : ${rmsClicDb.toFixed(1)} dBFS`);
    await page.keyboard.type('bonjour ', { delay: 35 });
    await page.keyboard.press('Digit1');
    const rmsLibre = await mesurerRmsDb(page, 1400);
    assert.ok(rmsLibre > -55, `RMS jeu libre trop faible : ${rmsLibre.toFixed(1)} dBFS`);
    await page.screenshot({ path: path.join(OUT, '04-jeu-libre.png') });

    // 4b. Chantier γ : Corail Gray-Scott + Mode Aéronef (souffle synthétique + contacteur 1-bouton WCAG)
    await page.click('[data-cmd="corail"]');
    const corailOn = await page.evaluate(() => window.CLINAMEN._etat().corail);
    assert.equal(corailOn, true, 'Le bouton Corail doit activer la morphogenèse Gray-Scott');

    await page.click('[data-cmd="aeronef"]');
    await page.waitForSelector('.aeronef-barre:not([hidden])', { timeout: 3000 });
    const etatAero = await page.evaluate(() => window.CLINAMEN._etat());
    assert.equal(etatAero.aeronef, true, 'Le bouton Aéronef doit activer le Mode Aéronef');

    // Cibles tactiles WCAG >= 44 px sur les 4 canaux souverains
    const minHauteurPill = await page.evaluate(() => {
      const pills = [...document.querySelectorAll('.aeronef-pill')];
      return Math.min(...pills.map((p) => p.getBoundingClientRect().height));
    });
    assert.ok(minHauteurPill >= 44, `Hauteur minimale .aeronef-pill < 44 px (${minHauteurPill}px)`);

    // Souffle synthétique + catalyseurs corail -> audio réel & capture visuelle
    await page.evaluate(async () => {
      await window.CLINAMEN._piloterJeuLibre.injecterSouffle(0.75, 0.4, 2200);
      window.CLINAMEN._piloterJeuLibre.deposerCatalyseur(0.36, 0.46, 0.11, 0.92);
      window.CLINAMEN._piloterJeuLibre.deposerCatalyseur(0.64, 0.54, 0.11, 0.92);
    });
    const rmsAeronefDb = await mesurerRmsDb(page, 1300);
    assert.ok(rmsAeronefDb > -50, `RMS Mode Aéronef (souffle) trop faible : ${rmsAeronefDb.toFixed(1)} dBFS`);
    await page.screenshot({ path: path.join(OUT, '07-aeronef-corail.png') });

    // Contacteur 1-bouton : hauteur >= 64 px + clic produit du son réel
    await page.click('[data-canal="contacteur"]');
    await page.waitForSelector('[data-cmd="contacteur-appui"]:not([hidden])', { timeout: 3000 });
    const hauteurContacteur = await page.evaluate(() => {
      const btn = document.querySelector('[data-cmd="contacteur-appui"]');
      return btn ? btn.getBoundingClientRect().height : 0;
    });
    assert.ok(hauteurContacteur >= 64, `Hauteur contacteur 1-bouton attendue >= 64 px, trouvé ${hauteurContacteur}px`);
    await page.click('[data-cmd="contacteur-appui"]');
    const rmsContacteurDb = await mesurerRmsDb(page, 1100);
    assert.ok(rmsContacteurDb > -55, `RMS contacteur 1-bouton trop faible : ${rmsContacteurDb.toFixed(1)} dBFS`);

    // Retour répertoire
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });

    // 5. Écrire : partition fautive → message d'erreur en français avec n° de ligne
    await page.locator('.rep-btn', { hasText: 'Écrire' }).click();
    await page.waitForSelector('.ecrire.actif', { timeout: 5000 });
    await page.waitForTimeout(800);
    // Rien de sauvegardé : « Écrire » s'ouvre sur la cloche du manifeste, et « Charger… » range les lois avant les listes
    const premiere = await page.inputValue('.ecrire-zone');
    assert.ok(premiere.includes('possibles sort = ré5 ×2 | la4 | _'), `première partition inattendue : ${premiere.slice(0, 120)}`);
    const groupes = await page.locator('.ecrire-select optgroup').evaluateAll((og) => og.map((g) => g.label));
    assert.deepEqual(groupes, ['Pour commencer', 'Les Six Livres', 'Hors des Livres', 'Avant la loi — première langue']);
    await page.screenshot({ path: path.join(OUT, '05-ecrire-cloche.png') });
    await page.fill('.ecrire-zone', 'titre « Test »\nà 0:01 cloche rê4\n');
    await page.click('[data-act="jouer"]');
    await page.waitForSelector('.ecrire-erreur', { timeout: 3000 });
    const msgErr = await page.locator('.ecrire-erreur').first().textContent();
    assert.match(msgErr || '', /ligne 2 : note inconnue « rê4 »/, `Erreur inattendue : ${msgErr}`);
    await page.screenshot({ path: path.join(OUT, '05-ecrire-erreur.png') });

    // 5 bis. Les Six Livres : une entrée du répertoire ouvre la sous-liste ; six rangs, celui qui manque se lit « à venir »
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });
    await page.locator('.rep-btn', { hasText: 'Les Six Livres' }).click();
    await page.waitForSelector('.rep-liste[aria-label^="Les Six Livres"]', { timeout: 3000 });
    const rangsLivres = await page.locator('.rep-liste:not([hidden]) .rep-num').allTextContents();
    // Les six Livres d'abord, puis les pièces hors des Livres (autant qu'il y en a, numérotées à la suite), puis le retour
    assert.deepEqual(rangsLivres.slice(0, 6), ['I', 'II', 'III', 'IV', 'V', 'VI'], `Rangs des Livres inattendus : ${rangsLivres.join(' ')}`);
    assert.ok(rangsLivres.length >= 8 && rangsLivres.at(-1) === '←' && rangsLivres.at(6) === 'VII', `Rangs des Livres inattendus : ${rangsLivres.join(' ')}`);
    const livresPresents = await page.locator('.rep-liste:not([hidden]) .rep-btn:not([aria-disabled="true"])').count();
    assert.ok(livresPresents >= 6, `Attendu au moins cinq Livres et le retour, trouvé ${livresPresents} lignes actives`);
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT, '09-six-livres.png') });

    // Un Livre se lance par son rang, s'accorde et sonne ; Échap revient à la sous-liste, puis au répertoire
    await page.keyboard.press('6');
    await page.waitForSelector('.concert.actif', { timeout: 5000 });
    await page.waitForSelector('.concert-accord.cache', { timeout: 40000 });
    const titreLivre = (await page.locator('.concert-titre').textContent()) || '';
    const perfsLivre = await mesurerConcertEtPerfs(page, 3400);
    assert.ok(perfsLivre.rmsDb > -50, `RMS du Livre « ${titreLivre} » trop faible : ${perfsLivre.rmsDb.toFixed(1)} dBFS`);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });
    assert.equal(
      await page.locator('.rep-liste:not([hidden]) .rep-btn.selectionne .rep-num').textContent(),
      'VI',
      'Au retour d’un Livre, la sous-liste doit se rouvrir sur lui'
    );
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.rep-liste').count(), 1, 'Échap doit refermer la sous-liste des Livres');
    assert.match(
      (await page.locator('.rep-btn.selectionne .rep-nom').textContent()) || '',
      /Les Six Livres/,
      'Échap doit revenir au répertoire, sur l’entrée des Livres'
    );

    // 5 bis bis. Hors des Livres : dans la sous-liste, après le Livre VI et sous son intertitre, « Ce qu’un réseau
    // attend » se lance par sa touche (7) comme un Livre, s'accorde et sonne ; au retour, la sous-liste se rouvre sur elle.
    await page.locator('.rep-btn', { hasText: 'Les Six Livres' }).click();
    await page.waitForSelector('.rep-liste[aria-label^="Les Six Livres"]', { timeout: 3000 });
    const ligneHorsLivres = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.rep-liste:not([hidden]) > li')];
      const i = items.findIndex((li) => li.classList.contains('rep-intertitre'));
      return {
        apres: items[i - 1]?.querySelector('.rep-num')?.textContent,
        intertitre: items[i]?.textContent,
        num: items[i + 1]?.querySelector('.rep-num')?.textContent,
        nom: items[i + 1]?.querySelector('.rep-nom')?.textContent,
        etiquette: items[i + 1]?.querySelector('.rep-btn')?.getAttribute('aria-label'),
      };
    });
    assert.deepEqual(
      ligneHorsLivres,
      { apres: 'VI', intertitre: 'Hors des Livres', num: 'VII', nom: 'Ce qu’un réseau attend', etiquette: 'Hors des Livres — Ce qu’un réseau attend' },
      `Ligne « Hors des Livres » inattendue : ${JSON.stringify(ligneHorsLivres)}`
    );
    await page.keyboard.press('7');
    await page.waitForSelector('.concert.actif', { timeout: 5000 });
    await page.waitForSelector('.concert-accord.cache', { timeout: 60000 });
    const titreHorsLivres = (await page.locator('.concert-titre').textContent()) || '';
    assert.match(titreHorsLivres, /Ce qu’un réseau attend/, `Concert inattendu pour la pièce hors des Livres : ${titreHorsLivres}`);
    const perfsHorsLivres = await mesurerConcertEtPerfs(page, 16000);
    assert.ok(perfsHorsLivres.rmsDb > -50, `RMS de « ${titreHorsLivres} » trop faible : ${perfsHorsLivres.rmsDb.toFixed(1)} dBFS`);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });
    assert.equal(
      await page.locator('.rep-liste:not([hidden]) .rep-btn.selectionne .rep-num').textContent(),
      'VII',
      'Au retour de la pièce hors des Livres, la sous-liste doit se rouvrir sur elle'
    );
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.rep-liste').count(), 1, 'Échap doit refermer la sous-liste des Livres');

    // 5 ter. Le monde : l'entrée existe au répertoire, on y entre à une heure imposée (la veille d'une relève, où
    // les deux lignées tiennent toute la page), il sonne, son HUD dit l'heure ; Échap revient au répertoire.
    assert.equal(await page.locator('.rep-btn', { has: page.locator('.rep-nom', { hasText: /^Le monde$/ }) }).count(), 1, 'Le répertoire doit offrir « Le monde »');
    await page.evaluate((heure) => {
      window.__heureVraie = Date.now;
      const vraie = Date.now.bind(Date);
      const decalage = heure - vraie();
      Date.now = () => vraie() + decalage;
    }, Date.UTC(2027, 0, 1, 5, 59, 5));
    await page.locator('.rep-btn', { has: page.locator('.rep-nom', { hasText: /^Le monde$/ }) }).click();
    await page.waitForSelector('.monde.actif', { timeout: 5000 });
    await page.waitForSelector('.monde .concert-accord.cache', { timeout: 30000 });
    const perfsMonde = await mesurerConcertEtPerfs(page, 6000);
    assert.ok(perfsMonde.rmsDb > -50, `RMS du monde trop faible : ${perfsMonde.rmsDb.toFixed(1)} dBFS`);
    const hudMonde = await page.locator('.monde [data-monde]').allTextContents();
    // L'heure imposée avance en temps réel : passé 55 s d'entrée, d'accordage et de mesure, le HUD est à la relève de
    // 6 h — tout y change (moment, places, âges). On accepte le HUD exact de l'une ou l'autre minute, rien d'autre.
    assert.match(hudMonde.join(' | '), /Région : clinamen — (?:veille \| 05:59:\d\d UTC \| Aînée \(matin\) 23 h 59 · cadette \(soir\) 11 h 59|relève \| 06:00:\d\d UTC \| Aînée \(soir\) 12 h 00 · cadette \(matin\) 0 h 00) \| monde:/, `HUD du monde inattendu : ${hudMonde.join(' | ')}`);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });
    await page.evaluate(() => {
      Date.now = window.__heureVraie;
    });

    // 5 quater. Les relèves : on y entre la veille de la troisième relève de 2027 (le 2 janvier, 5 h 59), où vivent les
    // deux premières lignées écrites ; il sonne, le HUD dit qu'elles sont écrites, R ouvre le registre : l'en-tête et
    // une entrée par relève passée (deux), la plus récente d'abord ; R le referme, Échap revient au répertoire.
    // Tant que l'année n'est pas relue et figée, la page n'en a rien : le HUD ne dit aucune lignée écrite, le registre
    // n'a que son en-tête et « 0 relève sur 730 ».
    assert.equal(await page.locator('.rep-btn', { has: page.locator('.rep-nom', { hasText: /^Les relèves$/ }) }).count(), 1, 'Le répertoire doit offrir « Les relèves »');
    await page.evaluate((heure) => {
      window.__heureVraie = Date.now;
      const vraie = Date.now.bind(Date);
      const decalage = heure - vraie();
      Date.now = () => vraie() + decalage;
    }, Date.UTC(2027, 0, 2, 5, 59, 5));
    await page.locator('.rep-btn', { has: page.locator('.rep-nom', { hasText: /^Les relèves$/ }) }).click();
    await page.waitForSelector('.monde.releves.actif', { timeout: 5000 });
    await page.waitForSelector('.releves .concert-accord.cache', { timeout: 30000 });
    const perfsReleves = await mesurerConcertEtPerfs(page, 6000);
    assert.ok(perfsReleves.rmsDb > -50, `RMS des relèves trop faible : ${perfsReleves.rmsDb.toFixed(1)} dBFS`);
    const hudReleves = (await page.locator('.releves [data-monde]').allTextContents()).join(' | ');
    // Ce que le HUD doit dire se lit dans le journal que la page porte (n0000 le matin, n0001 le soir), pas dans une
    // supposition.
    const { RELEVES: GENERE } = await import(pathToFileURL(path.join(ROOT, 'src/generated/releves.js')).href);
    const { lireReleves } = await import(pathToFileURL(path.join(ROOT, 'src/monde/releves.js')).href);
    const loiReleves = lireReleves(GENERE.source, GENERE.lignes);
    const figee = loiReleves.releves > 0;
    const dit = (rang) => (!figee ? '' : loiReleves.ecrite(rang).nee ? ', écrite' : ', place vide');
    assert.match(hudReleves, new RegExp(`Aînée \\(matin${dit(0)}\\) \\d+ h \\d\\d · cadette \\(soir${dit(1)}\\)`), `HUD des relèves inattendu : ${hudReleves}`);
    assert.equal(await page.locator('.releves .registre').isVisible(), false, 'le registre est fermé à l’entrée');
    await page.keyboard.press('r');
    await page.waitForSelector('.releves .registre:not([hidden])', { timeout: 3000 });
    const titresRegistre = await page.locator('.registre-tete h3').allTextContents();
    assert.deepEqual(titresRegistre, ['La consigne', 'Les réglages', 'Le planning', 'Les familles', 'Ce que la pièce en dit', 'Passées']);
    const entrees = await page.locator('.registre-liste li').allTextContents();
    const passees = await page.locator('.registre-tete pre').last().textContent();
    assert.match(passees, figee ? /^[23] relèves sur 730$/ : /^0 relève sur 730$/, `relèves passées : ${passees}`);
    assert.equal(entrees.length, Number(passees.split(' ')[0]), 'une entrée par relève passée');
    if (figee) assert.match(entrees.at(-1), /^1er janvier 2027, 6 h UTC · matin · n0000\nentendu : mémoire alouette = /, `première entrée : ${entrees.at(-1)}`);
    await page.screenshot({ path: path.join(OUT, '05-releves-registre.png') });
    await page.keyboard.press('R');
    await page.waitForSelector('.releves .registre[hidden]', { state: 'attached', timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.repertoire.actif', { timeout: 5000 });
    await page.evaluate(() => {
      Date.now = window.__heureVraie;
    });

    // 6. Mobile tactile (390×844)
    const mobCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      offline: true,
    });
    const mobPage = await mobCtx.newPage();
    const mobErreurs = [];
    mobPage.on('pageerror', (e) => mobErreurs.push(String(e.message || e)));
    mobPage.on('console', (m) => { if (m.type() === 'error') mobErreurs.push(m.text()); });

    await mobPage.goto(pathToFileURL(distHtml).href, { waitUntil: 'load' });
    await mobPage.waitForSelector('.ouverture.visible', { timeout: 5000 });
    await mobPage.tap('.ouverture', { position: { x: 195, y: 400 } });
    await mobPage.waitForSelector('.repertoire.actif', { timeout: 6000 });
    await mobPage.waitForTimeout(600);
    const deborde = await mobPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    assert.equal(deborde, false, 'Débordement horizontal détecté sur viewport mobile 390×844');
    await mobPage.screenshot({ path: path.join(OUT, '06-mobile.png') });

    // Mobile : le guide dit ce qu'on entend avant les raccourcis ; sa boîte tient dans l'écran et son bouton se touche
    await mobPage.locator('[data-act="aide"]').tap();
    await mobPage.waitForSelector('.aide-voile:not([hidden])', { timeout: 3000 });
    const guide = await mobPage.evaluate(() => {
      const boite = document.querySelector('.aide-boite').getBoundingClientRect();
      return { haut: boite.top, bas: boite.bottom, hauteur: window.innerHeight, principe: document.querySelector('.aide-principe')?.textContent || '' };
    });
    assert.ok(guide.principe.includes('comme un modèle de langue tire son mot suivant'), 'le guide dit ce qu’on entend');
    assert.ok(guide.haut >= 0 && guide.bas <= guide.hauteur, `la boîte du guide doit tenir dans l’écran (${Math.round(guide.haut)}–${Math.round(guide.bas)} sur ${guide.hauteur})`);
    await mobPage.locator('.aide-fermer').tap();
    await mobPage.waitForSelector('.aide-voile[hidden]', { state: 'attached', timeout: 3000 });

    // Mobile : la sous-liste des Livres s'ouvre au doigt sans déborder ; puis un vrai glissement du doigt fait
    // défiler le répertoire et amène sa dernière entrée à l'écran, où elle se touche
    await mobPage.locator('.rep-btn', { hasText: 'Les Six Livres' }).tap();
    await mobPage.waitForSelector('.rep-liste[aria-label^="Les Six Livres"]', { timeout: 3000 });
    const debordeLivres = await mobPage.evaluate(() => {
      const rep = document.querySelector('.repertoire');
      return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 || rep.scrollWidth > rep.clientWidth + 1;
    });
    assert.equal(debordeLivres, false, 'Débordement horizontal de la sous-liste des Livres sur viewport mobile 390×844');
    await mobPage.locator('.rep-btn', { hasText: 'Répertoire' }).tap();
    const gestes = await mobCtx.newCDPSession(mobPage);
    await gestes.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -400, gestureSourceType: 'touch', speed: 800 });
    await mobPage.waitForTimeout(400);
    const apresGlissement = await mobPage.evaluate(() => {
      const derniere = [...document.querySelectorAll('.rep-liste:not([hidden]) .rep-btn')].at(-1).getBoundingClientRect();
      return { defile: document.querySelector('.repertoire').scrollTop, haut: derniere.top, bas: derniere.bottom, hauteur: window.innerHeight };
    });
    assert.ok(apresGlissement.defile > 0, 'Un glissement du doigt doit faire défiler le répertoire sur mobile');
    assert.ok(
      apresGlissement.haut >= 0 && apresGlissement.bas <= apresGlissement.hauteur,
      `Après le glissement, la dernière entrée doit être entière à l’écran (${Math.round(apresGlissement.haut)}–${Math.round(apresGlissement.bas)} sur ${apresGlissement.hauteur})`
    );
    await mobPage.locator('.rep-btn', { hasText: 'Écrire' }).tap();
    await mobPage.waitForSelector('.ecrire.actif', { timeout: 5000 });
    await mobPage.tap('[data-act="retour"]');
    await mobPage.waitForSelector('.repertoire.actif', { timeout: 6000 });
    // Mobile 390×844 : Jeu libre + Mode Aéronef + Contacteur 1-bouton sans débordement horizontal
    await mobPage.locator('.rep-btn', { hasText: 'Jeu libre' }).tap();
    await mobPage.waitForSelector('.jeu-libre.actif', { timeout: 5000 });
    await mobPage.waitForTimeout(350);
    await mobPage.tap('[data-cmd="aeronef"]');
    await mobPage.waitForSelector('.aeronef-barre:not([hidden])', { timeout: 3000 });
    await mobPage.tap('[data-canal="contacteur"]');
    await mobPage.waitForSelector('[data-cmd="contacteur-appui"]:not([hidden])', { timeout: 3000 });
    await mobPage.waitForTimeout(450);
    const debordeAeronefMob = await mobPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    assert.equal(debordeAeronefMob, false, 'Débordement horizontal détecté en Mode Aéronef mobile 390×844');
    await mobPage.screenshot({ path: path.join(OUT, '08-mobile-aeronef.png') });
    await mobCtx.close();

    assert.equal(mobErreurs.length, 0, `Erreurs console mobile : ${mobErreurs.join(' | ')}`);
    assert.equal(session.erreursConsole.length, 0, `Erreurs console desktop : ${session.erreursConsole.join(' | ')}`);
    assert.equal(session.requetesReseau.length, 0, `Requêtes réseau interdites : ${session.requetesReseau.join(', ')}`);

    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: session.mode,
          ordreRepertoire: ordre,
          concert: {
            rmsDb: +perfsConcert.rmsDb.toFixed(1),
            fpsMoyen: perfsConcert.fpsMoyen,
            nbLongTasks: perfsConcert.nbLongTasks,
            maxLongTaskMs: perfsConcert.maxLongTaskMs,
          },
          livre: {
            titre: titreLivre.trim(),
            rmsDb: +perfsLivre.rmsDb.toFixed(1),
            fpsMoyen: perfsLivre.fpsMoyen,
            nbLongTasks: perfsLivre.nbLongTasks,
            maxLongTaskMs: perfsLivre.maxLongTaskMs,
          },
          horsLivres: {
            titre: titreHorsLivres.trim(),
            rmsDb: +perfsHorsLivres.rmsDb.toFixed(1),
            fpsMoyen: perfsHorsLivres.fpsMoyen,
            nbLongTasks: perfsHorsLivres.nbLongTasks,
            maxLongTaskMs: perfsHorsLivres.maxLongTaskMs,
          },
          monde: { rmsDb: +perfsMonde.rmsDb.toFixed(1), fpsMoyen: perfsMonde.fpsMoyen, nbLongTasks: perfsMonde.nbLongTasks, maxLongTaskMs: perfsMonde.maxLongTaskMs },
          releves: { rmsDb: +perfsReleves.rmsDb.toFixed(1), fpsMoyen: perfsReleves.fpsMoyen, nbLongTasks: perfsReleves.nbLongTasks, maxLongTaskMs: perfsReleves.maxLongTaskMs },
          rmsClicDb: +rmsClicDb.toFixed(1),
          rmsLibreDb: +rmsLibre.toFixed(1),
          aeronef: {
            rmsSouffleDb: +rmsAeronefDb.toFixed(1),
            rmsContacteurDb: +rmsContacteurDb.toFixed(1),
            minHauteurPillPx: Math.round(minHauteurPill),
            hauteurContacteurPx: Math.round(hauteurContacteur),
            mobileSansDebordement: !debordeAeronefMob,
          },
          aideEchapOk: true,
          erreurAffichee: msgErr,
          mobileOk: true,
          captures: [
            '01-ouverture.png',
            '02-repertoire.png',
            '03-concert-partition.png',
            '04-jeu-libre.png',
            '05-ecrire-cloche.png',
            '05-ecrire-erreur.png',
            '05-releves-registre.png',
            '06-mobile.png',
            '07-aeronef-corail.png',
            '08-mobile-aeronef.png',
            '09-six-livres.png',
          ].map((f) => path.relative(ROOT, path.join(OUT, f))),
        },
        null,
        2
      )
    );
  } finally {
    await session.fermer();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
