import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SR } from './feuille.mjs';
import { piece } from './piece.mjs';
const dir = process.argv[2] || 'tirage';
mkdirSync(dir, { recursive: true });
let x = piece();
function wav(name, data) {
  let bytes = Buffer.alloc(44 + data.length * 3);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(SR, 24);
  bytes.writeUInt32LE(SR * 3, 28);
  bytes.writeUInt16LE(3, 32);
  bytes.writeUInt16LE(24, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(data.length * 3, 40);
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]) >= 1 || !Number.isFinite(data[i]))
      throw Error('sortie non finie ou saturée');
    bytes.writeIntLE(Math.round(data[i] * 8388607), 44 + i * 3, 3);
  }
  writeFileSync(join(dir, name + '.wav'), bytes);
}
wav('L-oreille-que-tu-m-as-laissee', x.pcm);
for (let k of ['empreinte', 'temoin', 'reste']) {
  let [a, b] = x.spans[k];
  wav(k, x.pcm.subarray((a * SR) / 1000, (b * SR) / 1000));
}
wav('temoin-nul', x.zero.pcm);
writeFileSync(join(dir, 'tirage.json'), JSON.stringify(x.stats, null, 2) + '\n');
console.log(JSON.stringify(x.stats));
