import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const erreurs = [];
const navigateur = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
});
try {
  const p = await navigateur.newPage({ viewport: { width: 375, height: 840 } });
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) erreurs.push(r.url());
  });
  p.setDefaultTimeout(7500);
  await p.addInitScript(() => {
    const s = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (t) {
      window.prise = this.buffer.getChannelData(0).slice();
      return s.call(this, t);
    };
  });
  await p.goto(new URL('./prises/Deux-noms.html', import.meta.url).href);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
  await p.click('#piece');
  await p.waitForFunction(() => window.prise);
  const wav = readFileSync(new URL('./prises/La-faute-juste.wav', import.meta.url));
  const tirage = await p.evaluate(() => {
    const donnees = new Int16Array(window.prise.length);
    for (let i = 0; i < donnees.length; i++) donnees[i] = Math.round(window.prise[i] * 32768);
    return Array.from(donnees);
  });
  assert.equal(wav.length, 44 + 2 * tirage.length);
  let maxi = 0;
  for (let i = 0; i < tirage.length; i++)
    maxi = Math.max(maxi, Math.abs(wav.readInt16LE(44 + 2 * i) - tirage[i]));
  assert.ok(maxi <= 1);
  console.log({ echantillons: tirage.length, maxi });
  await p.click('#piece');
  await p.click('summary');
  await p.selectOption('#table', '1');
  await p.selectOption('#ecoute', '1');
  await p.locator('#notes button').nth(1).click();
  await p.waitForFunction(() =>
    document.querySelector('#cas').textContent.includes('→ trait médium'),
  );
  assert.deepEqual(erreurs, []);
  console.log('La voisine de 1702 et l’erreur, sans réseau : OK');
} finally {
  await navigateur.close();
}
