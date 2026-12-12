import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const { outputFiles } = await build({
  absWorkingDir: dir,
  entryPoints: ['salle.mjs'],
  bundle: true,
  format: 'iife',
  write: false,
  charset: 'utf8',
  target: 'es2022',
  legalComments: 'none',
});
writeFileSync(
  dir + 'salle.html',
  readFileSync(dir + 'cadre.html', 'utf8').replace('/*__ATELIER__*/', () => outputFiles[0].text),
);
