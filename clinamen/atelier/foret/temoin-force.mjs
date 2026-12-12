import assert from 'node:assert/strict';

// Les fonctions transcendantes des moteurs JS peuvent déplacer les derniers
// bits d'une force entre machines. Ne toucher ni aux témoins ni au PCM :
// seule la copie lue par cette assertion peut absorber cet arrondi.
export function verifierTemoin(calcul, archive) {
  const copie = structuredClone(calcul);
  function comparerFruit(f, ref) {
    for (const [i, g] of f.gestes.entries()) {
      const x = ref?.gestes[i]?.force;
      if (
        Number.isFinite(g.force) &&
        Number.isFinite(x) &&
        Math.abs(g.force - x) <= 8 * Number.EPSILON * Math.max(Math.abs(g.force), Math.abs(x))
      )
        g.force = x;
    }
  }
  if (Array.isArray(copie.places)) {
    for (const [i, p] of copie.places.entries()) comparerFruit(p.fruit, archive.places[i]?.fruit);
  } else comparerFruit(copie, archive);
  assert.deepEqual(copie, archive);
}
