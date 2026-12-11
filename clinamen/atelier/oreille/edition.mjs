import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Same pinned development bundler as the public instrument. No dependency is
// carried at performance time: opening the resulting file is sufficient.
const require = createRequire(import.meta.url);
const { build } = require(process.env.ESBUILD_MODULE || 'esbuild');
const dir = fileURLToPath(new URL('.', import.meta.url));
const { outputFiles } = await build({
  absWorkingDir: dir,
  entryPoints: ['salle.mjs'],
  bundle: true,
  write: false,
  format: 'iife',
  charset: 'utf8',
  target: 'es2021',
  legalComments: 'none',
});
const frame = readFileSync(new URL('./cadre.html', import.meta.url), 'utf8');
writeFileSync(
  process.argv[2] || new URL('./salle.html', import.meta.url),
  frame.replace('/*__OREILLE__*/', () => outputFiles[0].text),
);
