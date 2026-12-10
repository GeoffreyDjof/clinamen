// Exécuter après npm run build, avec Chrome installé.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const navigateur = await chromium.launch({
  channel: 'chrome',
  args: ['--autoplay-policy=document-user-activation-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await navigateur.newPage();
  const erreurs = [];
  page.on('pageerror', err => erreurs.push(err.message));
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        window.contexte = this;
      }
    };
    const gl = WebGL2RenderingContext.prototype;
    const noms = new WeakMap();
    window.depots = [];
    window.semis = 0;
    const emplacement = gl.getUniformLocation;
    gl.getUniformLocation = function (programme, nom) {
      const uniforme = emplacement.call(this, programme, nom);
      if (uniforme) noms.set(uniforme, nom);
      return uniforme;
    };
    const positionner = gl.uniform4f;
    gl.uniform4f = function (uniforme, x, y, rayon, dose) {
      if (noms.get(uniforme) === 'uPointeur' && dose > 0) depots.push([x, y]);
      return positionner.call(this, uniforme, x, y, rayon, dose);
    };
    const regler = gl.uniform1f;
    gl.uniform1f = function (uniforme, valeur) {
      if (noms.get(uniforme) === 'uSeme' && valeur > 0) window.semis++;
      return regler.call(this, uniforme, valeur);
    };
    window.demandes = [];
    window.pistes = [];
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      demandes.push(() => {
        const { stream } = contexte.createMediaStreamDestination();
        pistes.push(stream.getAudioTracks()[0]);
        resolve(stream);
      });
    });
    let manette = null;
    window.brancher = valeur => { manette = valeur; };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [manette] });
  });

  for (const suffixe of ['?aeronef=1', '#aeronef']) {
    await page.goto(new URL('../../index.html' + suffixe, import.meta.url).href);
    await page.waitForFunction(() => window.CLINAMEN?._etat().aeronef);
    assert.ok(page.url().endsWith('clinamen.html' + suffixe));
  }
  assert.equal(await page.evaluate(() => contexte.state), 'suspended');
  await page.mouse.click(180, 230);
  await page.waitForFunction(() => contexte.state === 'running');

  const mode = page.locator('.jeu-mode');
  const modeInitial = await mode.textContent();
  const canaux = [];
  for (let i = 0; i < 16 && canaux.length < 4; i++) {
    await page.keyboard.press('Tab');
    const canal = await page.evaluate(() => document.activeElement.dataset.canal);
    if (canal) canaux.push(canal);
  }
  assert.deepEqual(canaux, ['doigt', 'souffle', 'contacteur', 'manette']);
  assert.equal(await mode.textContent(), modeInitial);

  const choisir = canal => page.locator('[data-canal="' + canal + '"]').click();
  await page.evaluate(async () => {
    const pilotage = CLINAMEN._piloterJeuLibre;
    await pilotage.injecterSouffle(0.7, 0.3, 250);
    if (demandes.length) throw new Error('Le souffle synthétique a ouvert le micro');
    pilotage.activerCorail(false);
    pilotage.activerCorail(true);
    pilotage.deposerCatalyseur(0.25, 0.75, 0.1, 0.92);
    pilotage.deposerCatalyseur(0.75, 0.25, 0.1, 0.92);
  });
  await page.waitForFunction(() => depots.some(([x, y]) => x === 0.75 && y === 0.75));
  assert.deepEqual(await page.evaluate(() => depots.filter(([x]) => x === 0.25 || x === 0.75)),
    [[0.25, 0.25], [0.75, 0.75]]);
  const semisAvant = await page.evaluate(() => semis);
  await page.setViewportSize({ width: 1180, height: 730 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.evaluate(() => semis), semisAvant);
  await choisir('souffle');
  await choisir('souffle');
  assert.equal(await page.evaluate(() => demandes.length), 1);
  await choisir('doigt');
  await choisir('souffle');
  await page.evaluate(() => demandes[1]());
  await page.waitForFunction(() => document.querySelector('.aeronef-statut').textContent.includes('calibré'));
  await page.evaluate(() => demandes[0]());
  await page.waitForFunction(() => pistes[1].readyState === 'ended');
  assert.equal(await page.evaluate(() => pistes[0].readyState), 'live');
  await choisir('contacteur');
  await page.waitForFunction(() => pistes.every(p => p.readyState === 'ended'));

  const bouton = page.locator('.aeronef-contacteur');
  const appuye = page.locator('.aeronef-contacteur.appuye');
  await bouton.hover();
  await page.mouse.down();
  await appuye.waitFor();
  await page.mouse.move(160, 220);
  await page.mouse.up();
  await appuye.waitFor({ state: 'hidden' });

  await bouton.focus();
  await page.keyboard.down('Enter');
  await appuye.waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await appuye.waitFor({ state: 'hidden' });
  await page.keyboard.up('Enter');
  await page.keyboard.down('Space');
  await appuye.waitFor();
  await choisir('manette');
  await page.keyboard.up('Space');
  await choisir('contacteur');
  assert.equal(await appuye.count(), 0);

  await choisir('manette');
  await page.evaluate(() => brancher({ id: 'Essai', connected: true, axes: [], buttons: [] }));
  const statut = page.locator('.aeronef-statut');
  await statut.filter({ hasText: 'Manette active (Essai)' }).waitFor();
  await page.evaluate(() => brancher(null));
  await statut.filter({ hasText: 'Branchez une manette' }).waitFor();

  // Un maintien immobile doit moduler les gains des partiels au fil des images.
  await page.locator('[data-cmd="aeronef"]').click();
  await page.evaluate(() => {
    window.valeurs = new Map();
    const programmer = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (valeur, temps, constante) {
      if (constante === 0.03) {
        const premieres = valeurs.get(this);
        if (!premieres) valeurs.set(this, { valeur, varie: false });
        else if (premieres.valeur !== valeur) premieres.varie = true;
      }
      return programmer.call(this, valeur, temps, constante);
    };
  });
  await page.keyboard.down('Alt');
  await page.mouse.move(230, 250);
  await page.mouse.down();
  await page.waitForFunction(() => [...valeurs.values()].filter(p => p.varie).length >= 5);
  await page.mouse.up();
  await page.keyboard.up('Alt');
  assert.deepEqual(erreurs, []);
  console.log('OK · liens directs, activation audio, clavier, micro, contacteur, manette et spectre tenu');
} finally {
  await navigateur.close();
}
