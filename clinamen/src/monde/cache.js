// Cache borné pour le jeu sans fin.
// Le cache de la fonderie garde un tampon par timbre et par hauteur, au cent près : chaque pluie (sa graine est
// celle de la page) et chaque note déviée y laissent un tampon neuf. Il est borné en nombre d'entrées (400), pas
// en octets : une pluie de huit secondes pèse 2,8 Mo, et une heure de monde en fabrique quatre cents. Celui-ci
// se pose par-dessus le temps que le monde joue : il compte les octets, évince le tampon le moins récemment
// servi, et laisse au cache de dessous ce qu'il sait déjà — les réponses impulsionnelles des espaces (« ri| »)
// y restent : en évincer une, c'est la recalculer d'un bloc à la sortie.

function poids(valeur) {
  if (!valeur || !Array.isArray(valeur.canaux)) return 0;
  let octets = 0;
  for (const canal of valeur.canaux) octets += canal?.byteLength ?? 0;
  return octets;
}

export function creerCacheBorne(dessous, { octetsMax = 96 * 1024 * 1024 } = {}) {
  const table = new Map();
  let octets = 0;
  return {
    get(cle) {
      if (!table.has(cle)) return dessous.get(cle);
      // Servi : il redevient le plus récent.
      const valeur = table.get(cle);
      table.delete(cle);
      table.set(cle, valeur);
      return valeur;
    },
    has(cle) {
      return table.has(cle) || dessous.has(cle);
    },
    set(cle, valeur) {
      if (String(cle).startsWith('ri|')) {
        dessous.set(cle, valeur);
        return;
      }
      if (table.has(cle)) octets -= poids(table.get(cle));
      table.delete(cle);
      table.set(cle, valeur);
      octets += poids(valeur);
      for (const [ancienne, tampon] of table) {
        if (octets <= octetsMax || table.size <= 1) break;
        table.delete(ancienne);
        octets -= poids(tampon);
      }
    },
    clear() {
      table.clear();
      octets = 0;
    },
    get taille() {
      return table.size;
    },
    get octets() {
      return octets;
    },
  };
}
