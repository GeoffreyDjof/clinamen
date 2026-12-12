import { fromPremiere } from './invites.mjs';
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const dir = fileURLToPath(new URL('.', import.meta.url));
const frame = readFileSync(dir + 'cadre.html', 'utf8');
async function edition(dest, doc) {
  const { outputFiles } = await build({
    absWorkingDir: dir,
    entryPoints: ['salle.mjs'],
    bundle: true,
    format: 'iife',
    write: false,
    charset: 'utf8',
    target: 'es2021',
    legalComments: 'none',
    define: {
      PREMIERE: doc
        ? JSON.stringify({ seed: doc.seed, ticks: doc.ticks, events: doc.events })
        : 'null',
      SPORE: doc ? JSON.stringify(fromPremiere(doc)) : 'null',
    },
  });
  writeFileSync(
    dest,
    frame.replace('/*__SALLE__*/', () => outputFiles[0].text),
  );
}
// There is no parent concert, root gesture or fallback seed in the receiving
// edition. Build it even on a machine that has never seen the first letter.
if (!process.argv.includes('--vierge')) {
  const doc = JSON.parse(readFileSync(dir + 'premiere.json', 'utf8'));
  await edition(resolve(dir, process.argv[2] || 'salle.html'), doc);
}
mkdirSync(dir + 'tirage', { recursive: true });
await edition(dir + 'tirage/salle-vierge.html', null);
// No session state travels in the kit. This ES module needs neither a
// browser nor this checkout, and importing it performs no file I/O.
await build({
  absWorkingDir: dir,
  entryPoints: ['main.mjs'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  charset: 'utf8',
  target: 'es2022',
  legalComments: 'none',
  outfile: 'tirage/main.mjs',
});
