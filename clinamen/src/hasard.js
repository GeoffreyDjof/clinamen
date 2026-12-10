// PRNG déterministe à graine (mulberry32) et hachage de chaînes.
// Aucun Math.random() ici : toute interprétation d'une même graine est reproductible.

export function hashChaine(...parties) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < parties.length; i++) {
    const s = String(parties[i]);
    for (let j = 0; j < s.length; j++) {
      h ^= s.charCodeAt(j);
      h = Math.imul(h, 16777619) >>> 0;
    }
    // Séparateur entre champs
    h ^= 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Avalanche finale (Murmur3 fmix32)
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function creerPRNG(graine) {
  let etat = (typeof graine === 'number' ? graine : hashChaine(graine)) >>> 0;

  function next() {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    entre(min, max) {
      return min + next() * (max - min);
    },
    entier(min, maxInclus) {
      return min + Math.floor(next() * (maxInclus - min + 1));
    },
    choix(liste) {
      return liste[Math.floor(next() * liste.length)];
    },
    gauss() {
      // Box-Muller borné
      const u1 = Math.max(1e-7, next());
      const u2 = next();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    },
  };
}
