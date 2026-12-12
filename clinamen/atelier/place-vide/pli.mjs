import { Scene, partition } from './scene.mjs';
import { HZ, SAMPLES } from './table.mjs';

// A and B have identical prehistory. Remove the second contact, NOT its audio:
// blanking 40 ms of PCM cannot produce a new pluck five frames later.
export function diptych(take) {
  const size = 4 * HZ,
    rest = 14,
    outputs = [];
  for (const cut of [false, true]) {
    const scene = new Scene(take.seed),
      play = partition(take.events.filter((g) => !(cut && g.id === 3 && g.at === 21)));
    for (let i = 0; i < size + rest; i++) {
      let { pcm, frame } = play(scene);
      if (i >= size - 2)
        for (let k = 0; k < SAMPLES; k++) {
          const gain = Math.max(0, (size - i - k / SAMPLES) / 2);
          pcm[2 * k] = Math.round(pcm[2 * k] * gain);
          pcm[2 * k + 1] = Math.round(pcm[2 * k + 1] * gain);
        }
      if (i >= size)
        frame = {
          ...frame,
          field: Array(12).fill(0),
          ear: Array(6).fill(0),
          gestures: [],
          traces: [
            [0, 0],
            [0, 0],
            [0, 0],
          ],
        };
      for (const g of frame.gestures) g.at += outputs.length - i;
      frame.t = outputs.length;
      if (!i) frame.turn = cut ? 2 : 1;
      outputs.push({ pcm, frame });
    }
  }
  return outputs;
}
