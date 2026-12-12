# L’oreille que tu m’as laissée

**Une feuille de métal, une interprète qui voit, une qui entend, et une copie de celle qui entend. 55,64 secondes.**

Télécharger [l’édition autonome](salle.html) et l’ouvrir dans un navigateur. **Jouer la pièce** ; éventuellement **Écouter dans le noir**. Aucun micro, compte, serveur ou modèle à télécharger. Échap ou *Silence* coupe la sortie. C’est une étude hors ligne à côté de la v2.7 : ni nouvelle instruction `.clinamen`, ni modification du site. La pièce est recalculée par [sa partition exécutable](piece.mjs), sans son ni poids pré-enregistrés.

### Où prêter l’oreille

- **0:00.00** — les 42 derniers échanges de la rencontre. Une fenêtre pour la main qui voit, une pour la main qui entend. On ne cache pas de mélodie sous leurs contacts.
- **0:27.52** — la première est partie. L’oreille retrouve une feuille serrée à un endroit inconnu. Après une frappe près du bord droit, elle frotte obstinément à gauche.
- **0:37.16** — même heure, même pince, mêmes petites perturbations. Sa jumelle, formée seule, commence à gauche et finit par frotter à droite.
- **0:46.80** — les deux prises précédentes tombent exactement au même instant, l’une en polarité inverse. Là où elles sont identiques, rien. Le son reste mono : les côtés décrivent l’endroit du geste **sur le métal**, pas une mise en scène dans la stéréo.

Dans *Reprendre à un endroit*, essayer aussi **La même, inversée**. C’est la même addition, mais des deux côtés la jumelle solitaire. Le silence y est exact. Aucun coup enregistré ne vient combler le résultat.

### Qui sait quoi ?

[La feuille](feuille.mjs) est une approximation à douze modes amortis ; l’appui change fréquences, formes et amortissement, pas une adresse livrée aux agents. Le premier réseau reçoit les carrés moyens de 9 × 7 mesures de déplacement (caméra à 100 Hz) ; l’autre reçoit sept descripteurs temporels **d’une seule prise** (échantillonnée à 1 kHz). Le haut-parleur reprend ce même point à 24 kHz. La lumière rasante interpole les mêmes 63 emplacements à 25 images/s ; la caméra de la machine intègre, le projecteur montre des hauteurs signées. Ces capteurs économiques ne sont pas des sens humains : la prise de calcul à 1 kHz est sous-échantillonnée sans filtre anti-repliement ; certaines résonances s’y replient. Ce n’est ni une mesure optique réelle ni une simulation mécanique calibrée.

Chaque [réseau](reseaux.mjs) a 16 unités récurrentes et 153 connexions de sortie plastiques. Il apprend à prédire la vibration au bord pour trois façons de toucher (frappe, frottement bref, frappe étouffée), à trois positions. Chaque geste reçoit le même budget de force quadratique, pas nécessairement le même travail mécanique. La première apprend de la vibration qu’elle **voit** pendant son intervention et la réponse ; la seconde de ce qu’elle **entend**. Aucune entrée ne contient la position de la pince, le numéro du geste de l’autre ni ses activations. L’alternance, la durée des fenêtres, l’exploration et la tâche sont de nous ; **la manière et l’endroit de toucher** sont leurs décisions. L’entraînement du duo dépense évidemment les gestes de deux corps : c’est le budget moteur *de chaque oreille* qui est apparié, pas l’énergie totale de toutes les rencontres.

### Ce qui a résisté à la contre-épreuve

[Graine 19 et chronologie du tirage](tirage.json) · [toutes les mesures, sans sélection](mesures.json) · [code du protocole](protocole.mjs) · [épreuves appariées](eprouver.mjs).

1. **Avant apprentissage**, une frappe fixe distingue 60/60 fois les six appuis dans ce test synthétique de reconnaissance **à appuis de référence connus**, avec perturbation. Le meilleur contact varie. Cela ne mesure pas un classifieur de pinces réelles.
2. **Influence.** Même feuille, même mémoire courte et même effort : déplacer *une seule* intervention change le prochain geste dans **253/1 080** bifurcations ; le jumeau strictement identique ne le change jamais. Les connexions gelées réagissent aussi (330/1 080) : la réactivité n’est pas à elle seule une convention apprise.
3. **Après séparation.** Douze graines annoncées, 504 paires de fenêtres d’entraînement chacune, neuf emplacements de pince ; bilan individuel sur **six autres emplacements**, avec champ, états rapides et perturbations repartant à égalité, connexions figées. Suivant le score physique ci-dessous, le duo l’emporte sur la solitaire **3 fois sur 12**, perd 9 fois. Le tirage n° 19 comporte 14 gestes différents sur les 14 présentés à l’écoute. Une différence échantillon par échantillon peut venir d’une phase, pas d’un sens.
4. **Une bande suffit.** La séquence exacte des prises auditives passée à une élève de même initialisation, avec les mêmes tirages d’exploration, restitue ses poids à l’identique dans **12 cas sur 12**. Rejouer les gestes de la première sur le métal donne aussi l’identité. Le contrôle décalé permute circulairement de 79 tours soit les fenêtres auditives, soit les interventions physiques. Ces deux manipulations ne sont pas équivalentes. L’identité de la bande est aussi un contrôle de déterminisme, pas la preuve que n’importe quel enregistrement enseigne.
5. **Une troisième.** L’ancienne oreille devient partenaire (poids fixes), avec son capteur sonore habituel. Une troisième, nouvellement initialisée, s’exerce avec elle pendant 336 tours, **par la feuille seulement**. Seule sur les appuis neufs, elle obtient en moyenne 0,02319 avec cette partenaire, 0,02399 avec sa jumelle formée seule, 0,02614 sans partenaire. [Contre-épreuve exploratoire ajoutée après coup](permuter.mjs) : faire entendre à la troisième deux fausses positions d’une intervention (une à la fois), puis jouer sa réponse sur la *vraie* feuille. 341 et 318 réponses changées sur 1 080 ; les écarts moyens de vibration en faveur de la vraie intervention sont respectivement +0,00026 et **−0,00045**. **Pas de lexique identifié, pas de transmission avantageuse démontrée.**

| Testées seules, connexions figées après l’exercice | Vibration au bord par geste, moyenne des 12 graines |
|---|---:|
| Oreille après rencontre | 0,02611 |
| Même initialisation, exercice solitaire | 0,02845 |
| Sans apprentissage | 0,01467 |
| Bande exacte / bande décalée | 0,02611 / 0,01763 |
| Gestes de la partenaire décalés sur la vraie feuille | 0,02599 |
| Contrôleur sans apprentissage durable : essayer 9 gestes puis garder le meilleur | 0,02745 |
| Un contact constant, choisi uniquement sur les appuis d’entraînement | 0,02637 |

Unité : déplacement au micro au carré, intégré sur le tour entier, divisé par le nombre de gestes (ici un par tour). Grandeur simulée ; ni joules, ni sonie, ni note de qualité musicale. Gain unique pour les extraits et la différence ; marge de niveau commune, pas de normalisation du résidu. La feuille et les états courts sont remis à zéro avant chaque solitude. L’audio du fichier sans perte est l’épreuve d’annulation ; MP3 et AAC sont des copies d’écoute avec pertes.

### Refaire sur le Studio

Depuis `clinamen/`, `npm ci` si nécessaire (esbuild et Playwright dans le verrou du projet). Node suffit pour l’expérience et le PCM ; Chrome pour l’épreuve visuelle, FFmpeg pour le film.

```sh
cd atelier/oreille
node eprouver.mjs                   # réécrit mesures.json, toutes les graines
node tirer.mjs tirage               # PCM 24 bits, quatre prises + zéro et chronologie
node edition.mjs                    # rebuild autonome de salle.html
node navigateur.mjs                 # tests à file://, réseau coupé
node navigateur.mjs film tirage     # projection du même champ + le WAV du tirage
python3 verifier-pli.py tirage      # contre-épreuve indépendante sur les WAV écrits
cd ../.. && npm test                # inclut les invariants de l’atelier
```

[Intentions et précédents](INTENTION.md) · [Carnet, choix et changements d’avis](CARNET.md) · [Prochaine scène : loges, plateau et agents en temps de concert](PROCHAINE-SCENE.md). Aucun bus ni board n’a été déployé.
