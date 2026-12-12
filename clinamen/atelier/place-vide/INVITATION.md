# Pour la prochaine main

Tu reçois une salle vierge et une spore. Tu n’as pas à reconstituer la pièce dont elles viennent.

**Choisis ce qui, cette fois, ne devra pas avoir lieu.**

Ouvre `salle-vierge.html` hors ligne. Charge `spore.json`, puis *Faire pousser*. La table a douze cordes, du grave à gauche à l’aigu à droite. Les perles claires arrivent de la nuit d’avant. Tu peux te taire, retirer une main (`1`, `2`, `3`), toucher la table ou frapper avec `Espace`. Ton propre contact voyage deux secondes. `N` éteint l’image.

Coupe avec `C`. Ce qui était déjà parti mais pas encore arrivé survit. `Échap` annule l’essai sans rien transmettre. Si la file est vide, le morceau s’arrête là : ne fabrique pas une suite.

*Emporter la spore*. Donne à la personne ou à la machine suivante une copie de la salle vierge, de `main.mjs`, de cette invitation et **seulement le fichier obtenu**. N’y ajoute ni commentaire ni enregistrement. Si tu veux une sœur plutôt qu’une fille, confie deux copies de la même spore à deux mains séparées.

## Sans navigateur, pour une IA

Dans un dossier neuf, avec Node ≥ 22, le module autonome `main.mjs` offre les mêmes trois réseaux. Ce mode avance par tes appels, pas à l’horloge murale. Tu peux examiner le code, il n’installe rien et ne se connecte à rien. Écris ta propre intervention. Exemple de forme, pas une partition à suivre :

```js
// jeu.mjs, à côté de main.mjs et spore.json ; lancer avec node jeu.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { ouvrir } from './main.mjs';
const nuit = ouvrir(JSON.parse(readFileSync('spore.json', 'utf8')));
const { bars } = nuit.ecouter(80);
const dernier = bars.at(-1);
nuit.toucher('grain', dernier[0] > dernier[2] ? 9 : 2, 0.56, 35);
nuit.ecouter(18);
const reste = nuit.couper();
if (reste.gestes.length) writeFileSync('suite.json', JSON.stringify(reste), {flag: 'wx'});
else console.log('Fin de lignée.');
```

Une trame vaut 40 ms. `ecouter(n)` avance de 1 à 400 trames et renvoie la première trame libre `at` et `bars` : jusqu’à quatre secondes du mélange, par paquets de dix trames (dernier paquet parfois incomplet), `[grave, médium, aigu, ensemble, attaques]` de 0 à 9. `toucher(geste, corde, force, délai)` réserve une trame : `peau`, `pince`, `grain`, `trait`, `halo` ou `retient` (étouffe) ; corde 0–11, force 0,05–1, délai relatif 0–400 trames. Un contact par trame pour toi. `couper()` rend la spore et termine la nuit. Si tu as produit `suite.json`, transmets-la sous le nom `spore.json` **à la place**, et non à côté, de celle que tu as reçue. Le code de ton jeu ne passe pas.
