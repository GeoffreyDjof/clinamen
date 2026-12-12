import { chromium } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { ouvrir } from './serveur.mjs';
import { reserve, premierHiver } from './reserve.mjs';
const d = mkdtempSync(join(tmpdir(), 'clinamen-public-')),
  fichier = join(d, 'bois.sqlite');
const erreurs = [];
let chrome, direct;
try {
  reserve(fichier, premierHiver()).fermer();
  direct = await ouvrir({ fichier });
  const origine = `http://127.0.0.1:${direct.port}`;
  chrome = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
    args: [
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  async function visite(width) {
    const p = await chrome.newPage({ viewport: { width, height: 840 } });
    p.on('pageerror', (e) => erreurs.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400 && !r.url().includes('favicon')) erreurs.push(r.url());
    });
    p.setDefaultTimeout(13000);
    await p.addInitScript(() => {
      const debut = AudioBufferSourceNode.prototype.start;
      window.hashes = [];
      AudioBufferSourceNode.prototype.start = function (t) {
        window.fluxAudio = this.context;
        let h = 0;
        for (let d = 0; d < 2; d++)
          for (const n of this.buffer.getChannelData(d))
            h = Math.imul(h ^ Math.round(n * 32768), 16777619);
        if (h) window.hashes.push(h);
        return debut.call(this, t);
      };
    });
    await p.goto(origine);
    await p.click('#entrer');
    await p.waitForFunction(() => window.hashes.length >= 8);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    return p;
  }
  const a = await visite(1160),
    b = await visite(375);
  await b.waitForFunction(() => window.hashes.length >= 80);
  const empreintes = (p) => p.evaluate(() => window.hashes);
  const ma = new Set(await empreintes(a));
  const communs = (await empreintes(b)).filter((h) => ma.has(h)).length;
  assert.ok(communs > 50);
  console.log({ communs });
  await a.click('#noir');
  assert.ok(await a.isVisible('#voile'));
  await a.click('#entrer');
  const t = (await empreintes(b)).length;
  await b.waitForFunction((n) => window.hashes.length > n + 6, t);
  await a.click('#entrer');
  await a.waitForFunction(() => document.querySelector('#avis').textContent.includes('même nuit'));
  await b.evaluate(() => window.fluxAudio.suspend());
  await b.waitForFunction(() =>
    document.getElementById('avis').textContent.includes('Son interrompu'),
  );
  const silence = (await empreintes(b)).length;
  await b.click('#entrer');
  await b.waitForFunction((n) => window.hashes.length > n + 5, silence);
  console.log('Interruption du son et nouvelle entrée du fauteuil mobile : OK.');
  assert.deepEqual(erreurs, []);
} finally {
  console.log({ erreurs });
  await chrome?.close();
  if (direct) {
    direct.fermer();
    console.log(await direct.fin);
  }
  rmSync(d, { recursive: true, force: true });
}
