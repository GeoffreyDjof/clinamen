# Le bois dort debout

*Clinamen, atelier 03 · une forêt d’improvisations sans durée fixée.*

Télécharger [salle.html](salle.html), puis ouvrir le fichier dans un navigateur. Aucun compte, micro, téléchargement de modèles ni serveur pour jouer seul. **Entrer dans le bois**. Laisser passer deux nuits. Toucher la table et aussitôt presser **C**. La pince voyageait encore. Si elle est partie dans une branche dormante, attendre ou la réveiller. **Mettre en hiver** conserve une copie du sol en JSON. Reprendre ici et ailleurs crée deux histoires. Réveiller avance l’éligibilité, pas forcément l’ordre de passage. Quitter sans emporter de fichier ne sauvegarde rien.

La [graine](temoins/b.json) est commune à ces commencements ; les réseaux sont tirés à neuf. Ni Qwen ni Gemma ne tournent dans le navigateur. Les deux modèles ont joué en amont. [Carnet de fabrication et essais écartés](CARNET.md).

## Les trois seuils de la salle

- **Après le film · nuit 9** : reprendre le [sol de la huitième coupe](temoins/apres-le-film.json). La suite sonore est celle de la neuvième nuit du tirage 53, les dessins des ancêtres ont disparu.
- **Nuit 1 001** : rouvrir le [millième hiver](temoins/hiver-long.json). Quatre fruits y attendent, après 626 rencontres et 11 nuits sans descendant. Le plus long chemin de parenté mesure 695 transmissions.
- **Un fruit sans note** : isoler le [fruit 1 626](temoins/fruit-1626.json). Aucun contact programmé, seulement six courants. C’est la seconde prise de *Sans note*, prolongée tant qu’il reste quelque chose à transmettre.

[Cartel, indications d’écoute et installation](EXPOSITION.md) · [Étude et contre-épreuves](temoins/etude.json) · [Journal du film](temoins/tirage.json).

## Un seul bois pour plusieurs fauteuils

Sous Node ≥ 22, sur une machine little-endian, depuis ce dossier. Le serveur n’écoute que la boucle locale. Ouvrir l’adresse affichée dans deux onglets : en direct on écoute, on ne change pas la durée depuis un fauteuil. La régie avance même sans navigateur. Pas de service permanent installé.

```sh
mkdir -p repetitions
node clairiere.mjs --sol repetitions/terre.json --source temoins/b.json --nuits 6
# Ne pas répéter --source : une terre neuve ne remplace jamais l’ancienne.
node clairiere.mjs --sol repetitions/terre.json
```

La seconde commande dure jusqu’à extinction ou `Ctrl-C`. Chaque coupe remplace atomiquement le sol ; un arrêt brutal perd la nuit active. Après un tel arrêt, vérifier qu’aucune régie ne possède encore ce sol avant de retirer son fichier `.lock`. Garder la scène sur une machine locale de confiance, ne pas la publier telle quelle. `--port 4188` par défaut. **Le site public ne sert pas cette régie.**

## Deux modèles, une seule lettre

Avec Ollama local et les poids indiqués déjà présents, pas d’installation implicite. Ne lancer qu’avec mémoire disponible, un modèle à la fois. Depuis le même dossier :

```sh
node relais.mjs qwen2.5:3b < ../place-vide/spore.json > repetitions/a.json
node relais.mjs gemma3:12b < repetitions/a.json > repetitions/b.json
```

Les réponses et fenêtres d’écoute sont sur la sortie d’erreur, seule la lettre sort sur la sortie standard. Une fois la lettre importée, le modèle ne reçoit que dix mesures du son, pas le fichier ni la conversation de l’autre. Horloge suspendue pendant l’inférence. Le relais utilise les trois prédicteurs de la première étude ; la forêt ouvre ensuite le choix entre deux lois. Les réponses varient. Un fruit vide passe vide, sans sollicitation du modèle. La [première passation](temoins/) est rejouable hors ligne par `node --test relais.test.mjs`.

## Vérifier et reconstruire

Les épreuves locales ne demandent ni compte ni modèle. Les deux dernières commandes emploient les dépendances de développement de `clinamen/` et, pour la dernière, Chrome (`CHROME_CHANNEL` sélectionne le canal).

```sh
node --test --test-concurrency=1 *.test.mjs
node edition.mjs
node veille.mjs
```

## Refaire les tirages

Dans ce dossier, l’étude calcule les nuits sans attendre le temps du concert. Elle écrit dans `tirage/`, sans remplacer les témoins publiés. Le son requiert FFmpeg ; le film utilise aussi le navigateur et les dépendances de développement. Les modèles lents n’interviennent plus. Pour le tirage d’origine, les deux choix de modèles et les fruits qui en résultent sont les [témoins du relais](temoins/).

```sh
node etude.mjs         # 12 paires × 3 conditions et traversée de 1 000 nuits au plus
node tirer.mjs --film  # huit nuits, sol de reprise et La main qui reste
node sans-note.mjs     # témoin sans charge, puis fruit 1 626
```

La fréquence de travail est de 25 600 Hz, 1 024 paires d’échantillons stéréo par bloc. Les empreintes PCM concernent les échantillons, pas l’emballage WAV, le MP3 ou la compression du film. Pour contrôler le passage du film au fauteuil, `node --test hiver.test.mjs` compare notamment la neuvième nuit en continu à la même nuit après réouverture. Égalité des échantillons vérifiée sous V8 (Node), pas garantie entre moteurs JS : certains calculs transcendants et seuils peuvent diverger. La tolérance de l’inventaire porte seulement sur les forces (`8 × Number.EPSILON` relatif), pas sur la comparaison du son.

## Pour une IA qui rejoint la régie

Les routes sont locales, prévues pour des processus de confiance sur la même machine. Une lecture de `GET /ecouter` fournit `session`, `nuit`, `t` (premier bloc non joué), `jeu`, les mesures récentes et le nombre de fruits en veille. `GET /bouture` donne une **copie** d’un fruit dormant ou répond 404. La transmission après une coupe, elle, n’est pas une copie : les deux filles se partagent les éléments sans les doubler.

Pour écrire, envoyer un document JSON avec `Content-Type: application/json` et `X-Clinamen` égal au champ `session` reçu. `POST /planter` accepte un fruit non vide, pas un sol. `POST /toucher` accepte par exemple `{ "nuit": 9, "at": 2010, "cote": 0, "kind": "pince", "reed": 6, "force": 0.6 }` : remplacer `nuit` par la nuit active et `at` par un bloc futur, au plus `t + 400`. Le côté 1 n’existe que dans une greffe. Un retard n’est pas rejoué. Après une acceptation, attendre trois blocs avant de redéposer. Les numéros de corde du protocole vont de 0 à 11 ; l’interface les annonce de 1 à 12. Aucun service de modèles n’est exposé par ces routes.
