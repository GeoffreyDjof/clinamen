// La première partition d'« Écrire » : la cloche qui ouvre le manifeste, avec ce qu'il faut pour l'essayer.
// Ses quatre lignes de code sont celles de MANIFESTE.md ; ce que promettent ses commentaires, tests/ecrire-cloche.test.mjs
// le vérifie au compilateur.

export const CLOCHE = `# En langue 2, une partition n’écrit pas la suite des notes : elle écrit une loi, et l’instrument tire.
# Pressez Cmd/Ctrl+Entrée pour écouter.

langue 2
graine 9
possibles sort = ré5 ×2 | la4 | _
à 0s cloche tire sort toutes 2s répète 8 dévie 0

# La cloche peut jouer ré (poids 2), la (poids 1) ou se taire : _ (poids 1).
# Elle tire huit fois, une fois toutes les deux secondes.
#
# Changez la graine, 10, 11… : une autre suite de la même loi.
# Ajoutez « température 0 » au bout de la ligne « à 0s cloche… » : il ne reste que ré, le plus lourd.
# Avec « température 5 », ré, la et le silence se valent presque.
# « dévie 0 » interdit tout écart : ni le clinamen ni votre main ne décalent ses notes.
# (Le clinamen règle encore sa température, tant qu’aucune n’est écrite sur la ligne.)
#
# « Charger… » ouvre les Livres, les pièces hors des Livres et les œuvres de la première langue.
`;
