import { build } from 'esbuild';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
let path = dir + 'premiere.json';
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
    PREMIERE: existsSync(path)
      ? JSON.stringify(
          (({ seed, ticks, events }) => ({ seed, ticks, events }))(JSON.parse(readFileSync(path))),
        )
      : 'null',
  },
});
const frame = readFileSync(dir + 'cadre.html', 'utf8');
writeFileSync(
  process.argv[2] || dir + 'salle.html',
  frame.replace('/*__SALLE__*/', () => outputFiles[0].text),
);
