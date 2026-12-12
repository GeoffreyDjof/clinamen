// À une nuit près. Only the first curtain moves, by one block. The rests
// belong to the listener, never to the clocks of the six separate rooms.
import { Scene } from './scene.mjs';
import { remains } from './futurs.mjs';
import { SAMPLES } from './table.mjs';

// A very short edge on the printed cut, not on the table that the agents hear.
function closeEdge(pcm) {
  for (let k = 0; k < 96; k++)
    for (let c = 0; c < 2; c++) {
      const j = 2 * (SAMPLES - 1 - k) + c;
      pcm[j] = Math.round((pcm[j] * k) / 96);
    }
}
function offsetFrame(frame, t) {
  const offset = t - frame.t;
  frame.t = t;
  for (const g of frame.gestures) g.at += offset;
  frame.flight = frame.flight.map((g) => ({ ...g, at: g.at + offset }));
}
export function* branches(root) {
  let t = 0;
  for (const branch of [0, 1]) {
    let spore = root;
    for (const [night, [seed, length, rest]] of [
      [17, 43 + branch, 19],
      [31, 177, 19],
      [53, 125, branch ? 0 : 33],
    ].entries()) {
      if (!spore.gestes.length) throw Error('Fin de lignée.');
      const s = new Scene(seed, { spore });
      for (let i = 0; i < length; i++) {
        const { pcm, frame } = s.tick();
        if (i === length - 1) closeEdge(pcm);
        if (!i) frame.night = { branch, night };
        offsetFrame(frame, t++);
        yield { pcm, frame };
      }
      spore = remains(s);
      for (let i = 0; i < rest; i++)
        yield { pcm: new Int16Array(SAMPLES * 2), frame: { t: t++, curtain: true } };
    }
  }
}

// Laboratory only. Keep the two later appointments exactly where they are
// in II. Graft the grain from I, NOT a sample taken from II's performance.
export function grow(spore, seed, n, options = {}) {
  if (!spore.gestes.length) return spore;
  const s = new Scene(seed, { spore, ...options });
  for (let i = 0; i < n; i++) s.tick();
  return remains(s);
}
export function siblings(root) {
  const earlier = grow(root, 17, 43),
    later = grow(root, 17, 44);
  const grain = earlier.gestes[0];
  if (grain?.at !== 0 || grain.kind !== 'grain') throw Error('Greffe réservée au tirage de Gemma.');
  const graft = { ...later, gestes: [grain, ...later.gestes] };
  return { earlier, later, graft };
}
// Give the three outgoing spores the same empty sounding board, with no
// competing residents. The graft itself never features in this audition.
export function* graftStudy(root) {
  const { earlier, later, graft } = siblings(root);
  // Calculate the three ancestors before audio starts, never between phrases.
  const spores = [earlier, later, graft].map((z) => grow(z, 31, 177));
  let t = 0;
  for (const [i, spore] of spores.entries()) {
    const s = new Scene(53, { spore });
    s.away.fill(true);
    for (let n = 0; n < 100; n++) {
      const { pcm, frame } = s.tick();
      if (!n) frame.night = { branch: i, night: 2 };
      if (n === 99) closeEdge(pcm);
      offsetFrame(frame, t++);
      yield { pcm, frame };
    }
    if (i < 2)
      for (let k = 0; k < 15; k++)
        yield { pcm: new Int16Array(SAMPLES * 2), frame: { t: t++, curtain: true } };
  }
}
