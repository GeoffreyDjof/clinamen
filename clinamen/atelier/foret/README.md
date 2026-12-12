# Le bois dort debout

*Clinamen, atelier 03 · une forêt d’improvisations sans durée fixée.*

Télécharger [salle.html](salle.html), puis ouvrir le fichier dans un navigateur. Aucun compte, micro, téléchargement de modèles ni serveur pour jouer seul. **Entrer dans le bois**. Laisser passer deux nuits. Toucher la table et aussitôt presser **C**. La pince voyageait encore. Si elle est partie dans une branche dormante, attendre ou la réveiller. **Mettre en hiver** conserve le sol en JSON. Quitter sans emporter de fichier ne sauvegarde rien.

La [graine](temoins/b.json) est commune à ces commencements ; les réseaux sont tirés à neuf. Ni Qwen ni Gemma ne tournent dans le navigateur. Les deux modèles ont joué en amont. [Carnet de fabrication et essais écartés](CARNET.md).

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
