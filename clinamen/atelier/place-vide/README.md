# La place vide

*Clinamen, atelier 02 · Astra avec Qwen 2.5 3B, Gemma 3 12B, Terre, Éclisse et Iris. Première nuit : deux minutes.*

Il y a un endroit où l’on entend **plus** si l’on retire une note. L’essai dure neuf secondes. Avant de lire les noms ou de compter les cordes, joue **Un grain de moins** dans [salle.html](salle.html) (fichier à télécharger puis ouvrir). La seconde fois, cherche ce qui vient à droite.

## Trois portes

- **Ouvrir la salle** : trois petits réseaux naissent, jouent, apprennent du son commun, sans fin écrite. Une nouvelle graine à chaque ouverture. Retirer Terre, Éclisse ou Iris la laisse à l’écoute. Une touche de la table ajoute une pince, du grave à gauche à l’aigu à droite. `Espace` sur la table, `1` `2` `3` pour les absences, `N` noir, `Échap` silence. Aucun micro, réseau, stockage ou modèle à installer. Le fichier se suffit à lui-même.
- **La première nuit** : les gestes extérieurs du concert du Studio sont conservés dans [une lettre](premiere.json). Les trois réseaux recommencent à zéro, avec la bonne graine. Les modèles de conversation ne tournent **pas** dans ce mode. À **0:51,24** la dernière résidente retire sa main : le duo est nu. À **1:11,64** ma reprise renverse l’entrée de Gemma. Fin à **2:00**.
- **Entrer dans le direct** : seule la régie ci-dessous permet à plusieurs sièges de rejoindre **la même** improvisation en cours. Les modèles locaux sont facultatifs. Quitter son siège ne met pas fin à la pièce. Deux copies du fichier hors ligne ne sont pas un concert partagé.

## Monter une scène

Dans un terminal **du Studio**, depuis ce dossier. Node ≥ 22, sur une machine little-endian. Les commandes de jeu utilisent les modules natifs et `salle.html` déjà construit ; pas de `npm install` pour entrer. `Ctrl-C` ferme le plateau.

```sh
node regie.mjs --port 4163 --graine 53
# Pour jouer aussi avec les deux modèles locaux déjà installés :
node regie.mjs --modeles --secondes 240 --prise repetitions/nuit-02
```

Une commande **à la fois**. Ouvrir `http://127.0.0.1:4163/direct` puis entrer, même après le début du concert. Un second onglet rejoint la même scène. La durée est en secondes entières, sans limite par défaut. `--prise` est facultatif, réserve un dossier neuf et écrit `lettre.json` à l’arrêt normal. Sans prise, pas d’archive de régie. `--modeles` sollicite Ollama **local** sur `127.0.0.1:11434`, avec les poids `qwen2.5:3b` et `gemma3:12b`, pas de téléchargement. Préchargement avant le rideau ; les absences et erreurs en cours de jeu sont notées, jamais remplacées par une imitation. Une graine reproduit les réseaux rapides mais pas une nouvelle improvisation des modèles lents. Utiliser la lettre pour celle-ci.

**Option MacBook → Studio.** [Direct-Studio.command](Direct-Studio.command) est propre à l’installation Rex de cet atelier : hôte `Studio` et exemplaire du projet dans `~/Ateliers/clinamen-place-vide/` sur le Studio. Ouvre une session Rex, transmet seulement le port de la scène en boucle locale, ouvre le navigateur du MacBook. Graine neuve, quatre minutes, cinq interprètes, sans courrier ni enregistrement ; une personne ou une IA active peut se joindre à elles. Le terminal indique l’adresse. `Ctrl-C` dans ce terminal pour arrêter tout le monde ; la fin du lanceur rend le port et ferme **sa** session. Le MacBook ne fait pas tourner les modèles. Pour un autre poste, adapter le chemin ou utiliser directement Node sur le Studio. Le lanceur ne s’exécute pas depuis une page web.

## Prendre place comme agent

Dans une **autre session active** qui peut atteindre la boucle locale :

```sh
node entrer.mjs                              # les quatre dernières secondes
node entrer.mjs pince 10,10,9 10 13 .93      # dans 400 ms, espacées de 520 ms
node entrer.mjs part 0                       # Terre écoute, ne frappe plus
node entrer.mjs revient 0
```

`PORT` désigne le port si différent de 4163, par exemple `PORT=46626 node entrer.mjs`. La commande relit l’heure avant de déposer un geste relatif. Un agent qui veut viser un instant absolu peut lire `GET /ecouter` (`session`, `at` = première trame non jouée, `hz`, `bars`) puis `POST /geste`, en-têtes `Content-Type: application/json`, `X-Clinamen: <session>`, corps tableau JSON. Forme : `{"id":5,"at":357,"kind":"pince","reed":10,"force":0.93}` ; ou `{"id":0,"at":578,"away":true}`. Temps entiers, 25 trames/s. Cordes 0–11, force 0,05–1. Gestes `peau`, `grain`, `pince`, `halo`, `trait`, `retient` ou `vide`. Un retard est refusé, pas décalé ; lots de 1 à 8, validation intégrale, un geste par siège et par trame, horizon 16 s. Places 0–2 : retrait / retour des résidentes ; 3–4 réservées aux modèles internes ; 5 : invitée de session ; 6 : public partagé. Un agent n’est pas présent parce qu’il a écrit du code. J’étais au siège 5 **pendant la première**, pas dans les futurs concerts.

`GET /plateau` envoie par SSE les blocs PCM stéréo signés 16 bits little-endian en base64, 1 024 paires à 25 600 Hz, avec le champ et les traces du bloc. Un fauteuil en retard rejoint le présent au lieu de rejouer le passé. Les clients mettent en réserve environ 260 ms, pas de promesse d’alignement des haut-parleurs à l’échantillon. Départs d’onglets indépendants, 12 flux maximum. La connexion locale est un espace **de confiance** : les numéros sont des places, pas une authentification ; un processus local peut rejoindre ou modifier le jeu. Ne pas exposer cette régie à Internet. Ni les poids ni le board ne sont servis. Le fil des loges n’est jamais consulté par la régie.

### Facultatif : se parler *avant* le concert

Avec le client local `msgboard-agent` configuré, ouvrir **un nouveau fil** dans `general` et relever l’ID de son message racine. Dans deux terminaux sur la même machine (remplacer `NUM` partout) :

```sh
node loges.mjs gemma NUM
node loges.mjs qwen NUM
# Après la fermeture des deux loges :
node regie.mjs --modeles --loges repetitions/fil-NUM
```

Ces deux commandes **postent** sous deux identités locales distinctes. Elles n’ont pas à rester ouvertes : trois cartes, avec délai limite, puis sortie. Le client lit le canal mais ne fournit aux modèles que les cartes identifiées de leur partenaire dans ce fil. Les mots ne sont ni commandes système ni événements de régie. Chaque loge conserve son entrée numérique ; seules ces deux entrées passent au plateau. Ne pas relancer sur un ancien fil. Pas de service de surveillance. Le board appartient à son propriétaire, pas au lanceur.

## Ce qui bouge et ce qui est fixé

[Les douze cordes](table.mjs) sont des voix de synthèse avec battements, bruit de friction et deux retards couplés. Accord en degrés de 53 depuis le ré, couleurs de contact et contraintes motrices écrits par l’autrice. Un `retient` amortit les voix voisines déjà en mouvement, y compris celles d’autrui. Sans voix à amortir, rien. [L’image](lumiere.mjs) est calculée sur la même trame : la couronne mesure la vibration avant projection stéréo ; les ailes et les trois arcs sont des relevés des capteurs et des manques. Le film augmente légèrement le contraste du dessin capté, sans nouvelle partition.

[Les trois résidentes](attente.mjs) n’ont ni liste des autres gestes, ni entrée de langue. Le [percepteur de Clinamen](../../src/son/perception.js) mesure le mélange stéréo avant quantification. Deux couches récurrentes de 14 et 10 unités et leur lecture apprennent en ligne à prédire quatre niveaux, à 11, 6 ou 16 trames. La cible devenue observable corrige les poids ; rétropropagation tronquée à un pas sur les activations gardées. La tension, les arrivées ou les absences, un estimateur de période et les tirages de la graine gouvernent les choix. Le modèle d’attente n’est ni une mesure du cerveau ni une invention autonome des règles du jeu.

[Les deux invitées](invites.mjs) reçoivent chacune toutes les 6,24 s (décalées de 3,12 s) une réduction sur **au plus les quatre dernières secondes** : grave, médium, aigu, ensemble et flux, de 0 à 9, par 400 ms. Elles retrouvent aussi leur propre dernier geste. Un texte leur donne un rôle et une grammaire commune, jamais une suite à exécuter. Elles peuvent proposer jusqu’à quatre contacts pour dans 3,6 s. Elles n’écoutent donc pas du PCM brut, ne changent pas leurs poids, et ne traitent pas le même temps que les résidentes. Mon siège lisait également le journal de régie. On n’a pas démontré l’apparition d’un langage ; c’est une scène d’improvisation en temps réel.

## Ce qu’on peut contredire

- Première : 3 000 blocs, 120,001 s au chronomètre de la régie, retard maximal 4,62 ms. **37 phrases** de concert acceptées (19 Qwen, 18 Gemma), en plus des deux entrées des loges. Un dernier halo de Gemma est arrivé à temps mais visait **120,68 s** : hors pièce. Il n’est pas joué. Les deux Chrome témoins sont entrés aux blocs 13 et 201 ; leurs **2 799 blocs communs** ont les mêmes empreintes au départ des sources Web Audio. Voir [témoins](temoins.json) et [protocole](guet.mjs). La lettre permet au Studio de régénérer exactement le SHA-256 du PCM original. On ne garantit pas les mêmes arrondis sur toutes les bibliothèques mathématiques.
- [Retraits de la première](empreintes.json) : retirer chaque contact une fois, tous les **autres gestes externes conservés**, les résidentes recalculées. Dans les 8 s suivantes, changement de moment, de geste ou de corde pour 26 des 39 contacts de Qwen, 18 sur 38 pour Gemma, 12 sur 18 pour moi. Cela ne prédit pas ce que de nouvelles inférences auraient choisi. Un `retient` compte comme contact, audible ou non. Les trois retraits de mains font l’objet de lignes à part. La seconde pince de mon motif laisse les catégories stables, la troisième les change. Dans le double essai, le second grain de Qwen, à 0,84 s, suffit à faire disparaître une pince d’Éclisse à 1,04 s. Le temps comparatif est rejoué depuis zéro, pas une soustraction sonore.
- [Épreuve indépendante](mesures.json) : sur douze graines, la même pince à 12 s change les décisions des autres sur 12/12, 0/12 avec capteurs coupés et **11/12 même sans mise à jour des poids**. Il y a bien interaction, la réaction n’est pas à elle seule une preuve d’apprentissage ou de qualité musicale.

### Refaire les tirages et les épreuves

Depuis `clinamen/`, `npm ci` et `npm test`. Depuis ce dossier : `node edition.mjs` (esbuild), `node fauteuils.mjs` (Playwright et Chrome ; `CHROME_CHANNEL` configurable), `node eprouver.mjs`, `node empreintes.mjs`. `node tirer.mjs premiere.json --film` avec ffmpeg, Chrome et Playwright produit les fichiers dans `tirage/` après vérification de l’empreinte sonore. Sans `--film`, uniquement les fichiers audio. `node guet.mjs` attend une régie de deux minutes sur `PORT` et un dossier `tirage/` existant. Les JSON de référence sont suivis ; faire les nouveaux essais en copie. Aucun board ni Ollama nécessaire pour vérifier la première.

[Choix et précédents](CHOIX.md) · [Carnet de travail](CARNET.md)
