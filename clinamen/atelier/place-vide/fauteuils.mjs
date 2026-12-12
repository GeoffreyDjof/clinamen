import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { openRoom } from './regie.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
// Listen at AudioBufferSource.start; compare the actual buffers after base64
// decoding in two renderers, not server-side frame counts or timestamps alone.
const inspect = () => {
  let meter = { recent: -1, hashes: {}, starts: 0, gaps: 0, active: 0, nonzero: 0, closed: 0 };
  window.meter = meter;
  const add = window.EventSource?.prototype;
  if (add) {
    let Old = window.EventSource;
    window.EventSource = class extends Old {
      constructor(url) {
        super(url);
        this.addEventListener('message', (e) => (meter.recent = JSON.parse(e.data).frame.t));
      }
      close() {
        super.close();
        meter.closed++;
      }
    };
  }
  let proto = AudioBufferSourceNode.prototype,
    orig = proto.start,
    prev;
  proto.start = function (t) {
    let h = 2166136261,
      v = 0;
    for (let i = 0; i < 2; i++)
      for (let x of this.buffer.getChannelData(i)) {
        let sample = x * 32768;
        v += sample * sample;
        h = Math.imul(h ^ sample, 16777619);
      }
    meter.hashes[meter.recent] = h;
    meter.starts++;
    if (v > 0) meter.nonzero++;
    if (prev != null && Math.abs(t - prev - 0.04) > 0.0001) meter.gaps++;
    prev = t;
    meter.active++;
    this.addEventListener('ended', () => meter.active--);
    return orig.call(this, t);
  };
};
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: [
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
});
const errors = [];
const create = async (url, width = 900) => {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  page.setDefaultTimeout(4800);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(inspect);
  await page.goto(url);
  return page;
};
const metrics = (page) => page.evaluate(() => window.meter);
async function leave(page) {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(140);
  let m = await metrics(page);
  assert.equal(m.active, 0, 'reste du son');
  assert.equal(await page.locator('#status').textContent(), 'Silence.');
  return m;
}
let room;
try {
  const page = await create(new URL('./salle.html', import.meta.url).href, 375);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('#go');
  await page.waitForFunction(() => window.meter.nonzero > 5);
  await page.keyboard.press('1');
  await page.waitForFunction(
    () => document.querySelector('[data-id="0"]').getAttribute('aria-pressed') === 'true',
  );
  await page.keyboard.press('n');
  assert.ok(await page.locator('figure').evaluate((el) => el.classList.contains('blind')));
  await page.keyboard.press('n');
  await page.click('#stage');
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  let m = await leave(page);
  console.log('hors ligne', m.starts, m.nonzero, m.gaps);
  assert.ok(!m.gaps);
  if (existsSync(new URL('./premiere.json', import.meta.url))) {
    await page.click('#take');
    await page.waitForFunction((n) => window.meter.nonzero > n, m.nonzero);
    assert.equal(await page.locator('[data-id="0"]').isDisabled(), true);
    await leave(page);
    await page.click('#echo');
    await page.waitForFunction(
      () => document.querySelector('#status').textContent.startsWith('II'),
      null,
      { timeout: 6500 },
    );
    await page.waitForFunction(
      () => document.querySelector('#status').textContent.startsWith('Sans le grain'),
      null,
      { timeout: 6000 },
    );
    assert.equal((await metrics(page)).active, 0);
  }
  // Public intervention travels for two seconds. Cut while it is in flight.
  const exportBud = async (p) => {
    const download = p.waitForEvent('download');
    await p.click('#save');
    return JSON.parse(await readFile(await (await download).path(), 'utf8'));
  };
  const root = await exportBud(page);
  assert.equal(root.gestes[0].at, 17);
  await page.click('#grow');
  await page.waitForFunction(() => !document.querySelector('[data-id="0"]').disabled);
  await page.click('#stage', { position: { x: 343, y: 95 } });
  await page.keyboard.press('c');
  await page.waitForFunction(() => !document.querySelector('#save').disabled);
  const parcel = await exportBud(page);
  assert.ok(
    parcel.gestes.some(
      (g) => g.kind === 'pince' && g.reed === 11 && g.force === 0.83 && g.at > 0 && g.at <= 50,
    ),
  );
  const transfer = async (p, data) =>
    p.setInputFiles('#file', {
      name: 'spore.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await transfer(page, { ...parcel, seed: 53 });
  await page.waitForFunction(() =>
    document.querySelector('#status').textContent.startsWith('Fichier refusé'),
  );
  assert.deepEqual(await exportBud(page), parcel);
  await page.click('#piece');
  await page.waitForFunction(
    () => document.querySelector('#status').textContent.startsWith('Deux lignées'),
    null,
    { timeout: 35000 },
  );
  assert.deepEqual(await exportBud(page), parcel);
  assert.equal((await metrics(page)).active, 0);
  await page.click('summary');
  await page.click('#graft');
  await page.waitForFunction(
    () => document.querySelector('#status').textContent.startsWith('III :'),
    null,
    { timeout: 17000 },
  );
  assert.deepEqual(await exportBud(page), parcel);
  await page.close();
  const fresh = await create(new URL('./tirage/salle-vierge.html', import.meta.url).href);
  assert.ok(await fresh.isDisabled('#grow'));
  for (const key of ['#piece', '#take', '#echo', '#root', '#graft'])
    assert.ok(await fresh.isHidden(key));
  await transfer(fresh, parcel);
  await fresh.waitForFunction(() =>
    document.querySelector('#status').textContent.startsWith('Spore reçue'),
  );
  await fresh.click('#grow');
  await fresh.waitForFunction(() => window.meter.starts > 60);
  assert.ok((await metrics(fresh)).nonzero);
  await leave(fresh);
  assert.deepEqual(await exportBud(fresh), parcel, 'Silence ne transmet rien');
  console.log('Coupe, export, refus, autre fenêtre, reprise, Silence et six nuits vérifiés.');
  await fresh.close();

  room = await openRoom({ port: 0 });
  let url = room.origin + '/direct',
    a = await create(url);
  await a.click('#go');
  await a.waitForFunction(() => window.meter.nonzero > 5);
  const b = await create(url, 384);
  await b.click('#go');
  await b.waitForFunction(() => window.meter.nonzero > 1);
  await a.click('[data-id="2"]');
  await b.waitForFunction(
    () => document.querySelector('[data-id="2"]').getAttribute('aria-pressed') === 'true',
  );
  await b.click('#stage');
  await b.waitForTimeout(1100);
  let one = await metrics(a),
    two = await metrics(b);
  const common = Object.keys(one.hashes).filter((k) => k in two.hashes);
  assert.ok(common.length > 12);
  assert.ok(+Object.keys(two.hashes)[0] > +Object.keys(one.hashes)[0]);
  for (let k of common) assert.equal(one.hashes[k], two.hashes[k]);
  assert.equal(one.gaps + two.gaps, 0);
  const off = await leave(a);
  assert.ok(off.closed);
  await b.waitForTimeout(350);
  const last = await metrics(b);
  assert.ok(last.recent > two.recent + 4);
  console.log(
    `Deux sièges : ${common.length} trames communes, ${one.gaps + two.gaps} rupture, entrée tardive +${Object.keys(two.hashes)[0] - Object.keys(one.hashes)[0]} trames. Le second continue après Silence.`,
  );
  room.stop();
  await b.waitForFunction(() => document.getElementById('status').textContent === 'Rideau.');
  await b.waitForTimeout(100);
  assert.equal((await metrics(b)).active, 0);
  assert.deepEqual(errors, []);
} finally {
  room?.stop();
  await browser.close();
  if (errors.length) console.error(errors);
}
