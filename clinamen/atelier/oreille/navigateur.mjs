import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { piece } from './piece.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const url = new URL('./salle.html', import.meta.url).href,
  ctx = await browser.newContext({ offline: true }),
  page = await ctx.newPage(),
  errors = [],
  requests = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) requests.push(r.url());
});
try {
  if (process.argv[2] === 'film') {
    const dir = resolve(process.argv[3] || 'tirage'),
      stem = 'L-oreille-que-tu-m-as-laissee';
    await page.goto(url + '#projection');
    let n = await page.evaluate(() => {
      window.take = window.projection();
      return window.take.frames;
    });
    const enc = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        '25',
        '-vcodec',
        'mjpeg',
        '-i',
        'pipe:0',
        '-i',
        join(dir, stem + '.wav'),
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '19',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movflags',
        '+faststart',
        join(dir, stem + '.mp4'),
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    );
    let end = once(enc, 'exit');
    for (let i = 0; i < n; i += 10) {
      let batch = await page.evaluate(
        ([a, b]) => Array.from({ length: b - a }, (_, j) => window.take.draw(a + j)),
        [i, Math.min(n, i + 10)],
      );
      for (let jpg of batch)
        if (!enc.stdin.write(Buffer.from(jpg, 'base64'))) await once(enc.stdin, 'drain');
      if (i % 300 === 0) console.log(`${i} / ${n}`);
    }
    enc.stdin.end();
    let [code] = await end;
    assert.equal(code, 0);
    console.log(`${n} champs à 25 images/s, bande calée sur les échantillons de la pièce.`);
  } else {
    await page.addInitScript(() => {
      let base = AudioBuffer.prototype.copyToChannel;
      window.checks = [];
      AudioBuffer.prototype.copyToChannel = function (src, ...args) {
        let peak = 0;
        for (let x of src) peak = Math.max(peak, Math.abs(x));
        window.checks.push({
          peak,
          length: src.length,
          extraits: Array.from(
            { length: 193 },
            (_, i) => src[Math.floor((src.length * (i + 0.33)) / 193)],
          ),
        });
        return base.call(this, src, ...args);
      };
    });
    await page.goto(url);
    await page.locator('#play').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.checks.length === 1);
    assert.equal(await page.locator('#stop').isEnabled(), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#status').textContent(), 'Silence.');
    assert.equal(await page.locator('#stop').isEnabled(), false);
    await page.locator('summary').first().click();
    for (let key of ['empreinte', 'temoin', 'reste', 'zero']) {
      let n = await page.evaluate(() => window.checks.length);
      await page.locator(`[data-key=${key}]`).click();
      await page.waitForFunction((n) => window.checks.length > n, n);
      await page.locator('#stop').click();
    }
    let bufs = await page.evaluate(() => window.checks);
    let reference = piece().pcm;
    assert.ok(
      bufs[0].extraits.every(
        (v, i) =>
          Math.abs(v - reference[Math.floor((reference.length * (i + 0.33)) / 193)]) < 1e-6,
      ),
    );
    assert.equal(bufs[0].length, Math.round(24000 * 55.64));
    assert.ok(bufs.slice(1, 4).every((v) => v.peak > 0.01 && v.peak < 0.79));
    assert.equal(bufs[4].peak, 0);
    assert.ok(bufs.slice(1).every((v) => v.length === bufs[1].length));
    await page.setViewportSize({ width: 375, height: 720 });
    await page.locator('#blind').click();
    assert.equal(await page.locator('#blind').getAttribute('aria-pressed'), 'true');
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    assert.equal(await page.locator('#blind').getAttribute('aria-pressed'), 'true');
    console.log(
      JSON.stringify({
        offline: true,
        clavier: true,
        mobile: true,
        reducedMotion: true,
        concordancePCM: 193,
        buffers: bufs.map(({ peak, length }) => ({ peak, length })),
      }),
    );
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
} finally {
  await browser.close();
}
