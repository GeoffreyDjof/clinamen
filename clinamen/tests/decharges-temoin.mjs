// Partition témoin des décharges et son empreinte : les instants au bit près. Importé par tests/decharges.test.mjs, et
// lancé tel quel par un autre moteur (bun tests/decharges-temoin.mjs) pour comparer les bits.
import { compiler } from '../src/langue/compile.js';

// Du bruit (clinamen 0.15, puis une température de ligne), des rampes, deux lignes qui se suivent sur la même grappe,
// une seconde grappe : tout ce qui décide d'un instant y passe.
export const PARTITION_TEMOIN = `langue 2
graine 29
tempérament 53 sur la4
clinamen 0.15
neurones grappe = 0° 9° 17° 31° 44° fuite 0.4s inhibition 0.6 réfraction 0.08s
neurones basse = -53° -22° fuite 1.1s inhibition 1.2
de 0:00 à 0:20 clinamen 0.15→0.6
de 0:00 à 0:20 cloche décharge grappe courant 0.8→1.5
de 0:20 à 0:35 cloche décharge grappe courant 1.5 inhibition 0.6→1.4 température 0.2
de 0:05 à 0:30 corde décharge basse courant 1.3 force 0.3→0.6
`;

const hex = (x) => {
  const vue = new DataView(new ArrayBuffer(8));
  vue.setFloat64(0, x);
  return vue.getBigUint64(0).toString(16).padStart(16, '0');
};

// FNV-1a sur les bits de chaque instant, le neurone et chaque potentiel du journal.
export function empreinteDesDecharges(source = PARTITION_TEMOIN) {
  const c = compiler(source);
  let h = 2166136261;
  const texte = c.decharges.map((x) => `${x.nom}:${x.neurone}:${hex(x.t)}:${x.potentiels.map(hex).join(',')}`).join(';');
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619) >>> 0;
  return `${c.decharges.length}:${h.toString(16).padStart(8, '0')}`;
}

if (import.meta.main || (typeof process !== 'undefined' && process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()))) {
  console.log(empreinteDesDecharges());
}
