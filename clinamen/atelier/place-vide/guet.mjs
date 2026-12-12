// A real-time witness for the first night. Each arm hashes what its browser
// schedules, independently of the server log. Neither chair can stop the clock.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
const dir = fileURLToPath(new URL('./tirage/', import.meta.url));
mkdirSync(dir, { recursive: true });
const url = `http://127.0.0.1:${Number(process.env.PORT || 4163)}/direct`;
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
async function seat(n) {
  let page = await browser.newPage({ viewport: { width: 1080, height: 840 } });
  page.on('pageerror', (e) => console.warn(e.message));
  await page.addInitScript(() => {
    const meter = (window.meter = { stamps: [], gaps: 0, backlog: 0, at: 0 });
    let prev;
    const Proto = window.EventSource;
    window.EventSource = class extends Proto {
      constructor(url) {
        super(url);
        this.addEventListener('message', (e) => (meter.at = JSON.parse(e.data).frame.t));
      }
    };
    const orig = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (t) {
      let hash = 2166136261;
      for (let i = 0; i < 2; i++)
        for (let v of this.buffer.getChannelData(i)) hash = Math.imul(hash ^ (v * 32768), 16777619);
      if (t < this.context.currentTime) meter.backlog++;
      if (prev != null && Math.abs(t - prev - 0.04) > 0.0001) meter.gaps++;
      prev = t;
      meter.stamps.push([meter.at, hash]);
      return orig.call(this, t);
    };
  });
  await page.goto(url);
  await page.click('#go');
  await page.waitForFunction(() => window.meter.stamps.length > 1);
  console.log('entrée', n, await page.evaluate(() => window.meter.stamps[0][0]));
  return page;
}
try {
  let start = Date.now();
  while (
    !(await fetch(url)
      .then((r) => r.ok)
      .catch(() => false))
  ) {
    if (Date.now() - start > 130000) throw Error('Pas de régie');
    await new Promise((r) => setTimeout(r, 200));
  }
  let a = await seat(1);
  await a.waitForTimeout(7300);
  let b = await seat(2);
  await b.waitForTimeout(2234);
  await b.screenshot({ path: dir + 'salle.png' });
  await Promise.all(
    [a, b].map((p) =>
      p.waitForFunction(() => document.querySelector('#status').textContent === 'Rideau.', null, {
        timeout: 210000,
      }),
    ),
  );
  const [x, y] = await Promise.all([a, b].map((p) => p.evaluate(() => window.meter)));
  const map = new Map(x.stamps);
  let same = 0,
    mismatched = 0;
  for (let [i, v] of y.stamps)
    if (map.has(i)) {
      if (map.get(i) === v) same++;
      else mismatched++;
    }
  const report = {
    first: [x.stamps[0][0], y.stamps[0][0]],
    count: [x.stamps.length, y.stamps.length],
    same,
    mismatched,
    gaps: x.gaps + y.gaps,
    backlog: x.backlog + y.backlog,
  };
  console.log(report);
  writeFileSync(dir + 'temoins.json', JSON.stringify(report) + '\n');
} finally {
  await browser.close();
}
