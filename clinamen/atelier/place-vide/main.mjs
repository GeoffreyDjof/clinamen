// A portable chair, not a server. No disk, network, guest, score or parent
// letter. An agent can let time pass in small steps between two decisions.
import { Scene, MAX_AHEAD } from './scene.mjs';
import { readSpore, remains } from './futurs.mjs';

export function ouvrir(spore) {
  const input = readSpore(spore);
  if (!input.gestes.length) throw Error('Fin de lignée.');
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  let scene = new Scene(seed, { spore: input });
  function active() {
    if (!scene) throw Error('Rideau déjà tombé.');
    return scene;
  }
  return Object.freeze({
    ecouter(trames = 10) {
      const s = active();
      if (!Number.isInteger(trames) || trames < 1 || trames > MAX_AHEAD)
        throw Error('Écouter de 1 à 400 trames à la fois.');
      for (let i = 0; i < trames; i++) s.tick();
      return s.observation();
    },
    toucher(kind, reed, force = 0.65, delai = 50) {
      const s = active();
      if (!Number.isInteger(delai) || delai < 0 || delai > MAX_AHEAD)
        throw Error('Délai de 0 à 400 trames.');
      const status = s.offer({ id: 5, at: s.at + delai, kind, reed, force });
      if (status !== 'reçu') throw Error('Geste refusé : ' + status);
    },
    couper() {
      const next = remains(active());
      scene = null;
      return next;
    },
  });
}
