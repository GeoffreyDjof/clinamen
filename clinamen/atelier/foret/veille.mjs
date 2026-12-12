import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scene } from './clairiere.mjs';
import { Bois } from './bois.mjs';
const url = new URL('./salle.html', import.meta.url),
  dir = fileURLToPath(new URL('./tirage/', import.meta.url));
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const erreurs = [];
async function ouvrir(dest = url.href, width = 1180) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  p.setDefaultTimeout(7500);
  p.on('pageerror', (e) => {
    erreurs.push(e.message);
    console.error(e.message);
  });
  if (dest === url.href)
    p.on('request', (req) => {
      if (/^https?:/.test(req.url())) erreurs.push('Connexion inattendue');
    });
  await p.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.blocs = [];
    window.relaches = [];
    const rampe = AudioParam.prototype.linearRampToValueAtTime;
    AudioParam.prototype.linearRampToValueAtTime = function (v, t) {
      if (v === 0) window.relaches.push(t);
      return rampe.call(this, v, t);
    };
    AudioBufferSourceNode.prototype.start = function (t) {
      let h = 0,
        energie = 0;
      for (let i = 0; i < 2; i++)
        for (const x of this.buffer.getChannelData(i)) {
          h = Math.imul(h ^ Math.round(32768 * x), 16777619);
          energie += x * x;
        }
      window.blocs.push([t, h, energie]);
      return start.call(this, t);
    };
  });
  await p.goto(dest);
  return p;
}
async function telecharger(p, btn, nom) {
  const [f] = await Promise.all([p.waitForEvent('download'), p.click(btn)]);
  const path = dir + nom;
  await f.saveAs(path);
  return JSON.parse(readFileSync(path));
}
let direct;
try {
  const p = await ouvrir();
  await p.screenshot({ path: dir + 'accueil.png' });
  await p.click('#jouer');
  await p.waitForFunction(() => window.blocs.some((v) => v[2] > 0));
  await p.locator('#bois').focus();
  await p.keyboard.press('Space');
  await p.keyboard.press('c');
  assert.ok(await p.evaluate(() => window.relaches.length > 0));
  await p.click('#jouer');
  await p.click('#jardin summary');
  const sol = await telecharger(p, '#hiver', 'hiver.json');
  assert.ok(
    sol.places.some((p) => p.fruit.gestes.some((g) => g.kind === 'pince' && g.force === 0.78)),
  );
  const bouture = await telecharger(p, '#prendre', 'bouture.json');
  assert.equal(bouture.format, 'clinamen/spore-2');
  const mobile = await ouvrir(url.href, 375);
  await mobile.click('#jardin summary');
  await mobile.click('#ouvrir');
  await mobile.setInputFiles('#fichier', dir + 'hiver.json');
  await mobile.waitForFunction(() =>
    document.querySelector('#avis').textContent.includes('hiver est fini'),
  );
  assert.equal(await mobile.locator('#choix option').count(), sol.places.length);
  await mobile.click('#planter');
  await mobile.setInputFiles('#fichier', dir + 'bouture.json');
  await mobile.waitForFunction(() =>
    document.querySelector('#avis').textContent.includes('étranger'),
  );
  await mobile.click('#jardin summary');
  await mobile.click('#jouer');
  await mobile.waitForFunction(() => window.blocs.some((v) => v[2] > 0));
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 375);
  await mobile.screenshot({ path: dir + 'mobile.png' });
  await mobile.click('#noir');
  assert.ok(await mobile.isVisible('#voile'));
  await mobile.close();
  if (await p.isVisible('#plein')) {
    await p.click('#plein');
    await p.waitForFunction(() => document.fullscreenElement?.id === 'planche');
    await p.keyboard.press('n');
    assert.ok(
      await p.evaluate(() => {
        const a = document.querySelector('#bois').getBoundingClientRect();
        const b = document.querySelector('#voile').getBoundingClientRect();
        return (
          document.fullscreenElement.contains(document.querySelector('#voile')) &&
          b.width >= a.width &&
          b.height >= a.height
        );
      }),
    );
    await p.evaluate(() => document.exitFullscreen());
  }
  await p.close();
  console.log('Hors ligne, toucher → coupe, réveil sur mobile, bouture, son, noir : OK.');
  for (const [id, nuit] of [
    ['suite', 9],
    ['mille', 1001],
    ['seule', 1],
  ]) {
    const s = await ouvrir();
    await s.click('#' + id);
    await s.waitForFunction(
      (n) =>
        document.querySelector('#nuit').textContent === 'Nuit ' + n &&
        window.blocs.some((v) => v[2] > 0),
      nuit,
    );
    await s.close();
  }
  console.log('Reprises du film, du millième hiver et du fruit sans geste : OK.');
  const bois = new Bois(53, [
    JSON.parse(readFileSync(new URL('./temoins/b.json', import.meta.url))),
  ]);
  direct = await scene({ bois, port: 0, salle: readFileSync(url) });
  const a = await ouvrir(direct.origine),
    b = await ouvrir(direct.origine, 960);
  for (const p of [a, b]) {
    assert.ok(await p.isHidden('#jardin'));
    await p.click('#jouer');
  }
  await b.waitForFunction(() => window.blocs.length >= 65);
  const vus = async (p) =>
    new Set(await p.evaluate(() => window.blocs.filter((x) => x[2] > 0).map((x) => x[1])));
  const premier = await vus(a),
    second = await vus(b);
  const communs = [...premier].filter((h) => second.has(h)).length;
  console.log({ communs });
  assert.ok(communs > 25);
  await a.click('#jouer');
  let t = bois.t;
  await b.waitForTimeout(500);
  assert.ok(bois.t > t + 4);
  await b.screenshot({ path: dir + 'concert.png' });
  assert.deepEqual(erreurs, []);
} finally {
  if (direct) {
    direct.fermer();
    console.log(await direct.fin);
  }
  await browser.close();
}
