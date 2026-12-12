# À une nuit près

*Les futurs empêchés · deux lignées de trois nuits, 32 secondes*

*La greffe · trois auditions, 13,2 secondes*

Ouvrir [la salle](salle.html) hors ligne et choisir **À une nuit près**. Un peu après la deuxième seconde, quelque chose passe le noir. À la reprise, le noir tombe un peu plus tard. Il faut écouter l’autre côté du noir.

## Un temps qui ne se dépense qu’une fois

Gemma a répondu quand la régie de [La place vide](premiere.json) en était à la trame **2 949**. Son halo devait toucher la corde à la trame **3 017**. Le concert en comportait 3 000, numérotées de 0 à 2 999. Il lui restait donc **17 trames**, soit **680 ms**. C’est le début de la nouvelle pièce, même si on la joue un an après la première.

La représentation suivante ne reçoit pas le dernier son. Elle reçoit le premier qu’on n’a pas entendu. Les autres mains n’ont pas à l’imiter. Elles ne voient même pas qu’il vient d’une autre salle. Elles entendent ce qu’il fait au mélange, comme n’importe quel contact.

En mode **Faire pousser**, chaque résidente commence un mouvement six fois plus long que son horizon de prévision. Il dure 2,64 s pour Terre, 1,44 s pour Éclisse et 3,84 s pour Iris. Une fois le geste parti, même si l’on retire la main, elle ne peut plus le reprendre. Le public a deux secondes de trajet. Ces délais sont composés, pas appris. Dans l’image, chaque point évidé est un contact **déjà décidé**, en route vers la corde ; un centre clair signale qu’il a traversé une coupe.

## Ce qui peut passer

À l’arrêt, `T` est la première trame non rendue. Pour chaque contact en attente à `t ≥ T`, la [spore](spore.json) emporte `at = t − T`, `kind` (matière ou geste), `reed` (corde 0–11) et `force`. Le fichier contient un identifiant de format et cette liste, sans ordre d’auteur, nom, horloge absolue, graine, poids, son, état du résonateur, texte ni journal. À égalité les deux contacts restent deux. La nouvelle salle instancie trois réseaux et une table neufs. Les contacts hérités ont tous la même place anonyme, proche du centre.

- Si le geste a commencé, même d’une trame, il est dépensé. La fin de sa résonance ne compte pas comme un geste à venir. Si l’on coupe à nouveau avant qu’il ne commence, il traverse encore, amputé uniquement du temps écoulé.
- Une intention n’est pas une possibilité statistique. Pas d’échantillonnage après le rideau pour remplir une spore. Ni une réponse tardive, ni un `vide`, ni un retrait de main, ni un texte des loges ne passent. Un `retient` décidé passe : il peut ne rien trouver à étouffer. **Décidé ne veut pas dire audible.**
- L’ancienne régie refusait toute phrase débordant sur la fin. [L’extraction de la première](invites.mjs) ne retient que le suffixe hors temps d’une proposition valide arrivée à temps, sans conflit. Pour les nouvelles nuits, la régie en mode `--spore` accepte les contacts à venir ; ils passent directement de la [file d’attente](futurs.mjs) à la spore. Elle exige une prise et refuse les loges.
- Hors ligne, `C` arrête la génération ; les quelques blocs déjà confiés au navigateur vont au bout. `Silence` ou `Échap` ne transmet rien. La spore reste en mémoire de la page tant qu’on ne l’a pas emportée. En direct, `Ctrl-C` ou la limite de durée coupe la régie pour tous. L’archive séparée sert à vérifier le son, jamais à ensemencer la suite.
- Liste vide : fin de lignée. Aucune reprise automatique. Dans l’édition complète, *Repartir du halo* ouvre délibérément une autre branche. Dans l’édition vierge il n’existe pas de parent de secours. Le format rejette les champs supplémentaires, les délais supérieurs à 16 s, les listes de plus de 4 096 contacts et les fichiers de plus de 512 Kio. Il ne certifie pas la provenance d’une spore écrite à la main.

## La partition des deux branches

Pour cette seule pièce, j’ai fixé les mêmes trois graines dans les deux branches, afin de ne pas attribuer au rideau un écart de hasard. Aucune graine ne vient de la spore. Les nuits durent 43 ou 44 trames, puis 177 et 125 ; les noirs ne font tourner aucun réseau. [Partition exécutable](coupe.mjs).

| Nuit | Branche I | Branche II | Ce que l’on peut suivre |
| --- | ---: | ---: | --- |
| 1 · graine 17 | 0,00 s | 16,64 s | Le halo arrive après 680 ms. À 1,72 s dans chaque nuit, un grain touche la corde 1 si la nuit dure encore. |
| 2 · graine 31 | 2,48 s | 19,16 s | Dans I, la nuit commence par ce grain. Dans II, il a déjà joué. Les deux autres gestes hérités arrivent 40 ms plus tôt dans II. |
| 3 · graine 53 | 10,32 s | 27,00 s | Deux pinces puis une peau. Un halo commence à **12,00 s** sur la corde 1 dans I, à **28,64 s** sur la corde 10 dans II. |

Le grain n’a pas été supprimé de l’œuvre. Il a changé de génération. Le tirage ajoute au bord des coupes une rampe de 96 échantillons, après l’écoute des réseaux. Il n’y a aucun raccord traité comme une mémoire.

### La greffe

Déplacer la coupe modifie deux choses : le grain et la date des autres rendez-vous. Pour les séparer, *Qu’est-ce qui joue → La greffe* présente les héritages de la **troisième** nuit, sur la même table vide, sans nouvelle intervention. Les deux premiers viennent des branches I et II. Pour le troisième, on a greffé le grain de I à l’entrée de la **deuxième** nuit de II, sans déplacer ses deux autres gestes. Ce montage expérimental n’est pas la règle de succession.

| Écoute | Peau | Premier halo |
| --- | --- | --- |
| I | corde 9 | à 1,68 s, corde 1 |
| II | corde 8 | à 6,24 s, corde 10 |
| III | corde 8 | à 10,88 s, corde 1 |

Aucun grain ne sonne dans ces trois écoutes. Le remettre **une nuit avant** ramène le halo grave mais pas la première peau. On ne retrouve pas tout le passé en lui rendant une cause.

## Jusqu’où cela pousse

[Douze paires](lignees.json), six reprises de 177 trames chacune. Une nouvelle graine pour chaque paire à chaque génération, commune aux deux côtés. Les gestes initiaux ont expiré avant chaque coupe : les comparaisons portent sur les décisions suivantes. Dans [le calcul](lignees.mjs), `+` indique des instants, cordes, gestes ou effectifs différents, `f` la force seule, `=` deux spores identiques, `x` une extinction. À la sixième coupe :

| Épreuve | Gestes distincts | Force seule | Identiques |
| --- | ---: | ---: | ---: |
| Écoute et apprentissage | 9 | 0 | 3 |
| Écoute, poids fixes | 5 | 2 | 5 |
| Capteurs coupés | 0 | 0 | 12 |

Sans capteurs les douze convergent dès la première reprise. Avec les capteurs, la paire 11 ne diffère d’abord que par la force ; les gestes divergent ensuite. La paire 83 ne diffère aussi que par la force, puis les deux branches deviennent identiques. Une convergence n’est pas une extinction : les deux continuent de jouer. Aucune des douze paires ne s’est éteinte naturellement dans cet essai. Pour éteindre volontairement une lignée, retirer les trois mains, ne plus toucher et laisser les derniers gestes arriver avant la coupe.

Cette petite série sur deux coupes choisies n’est pas une preuve d’avantage de l’apprentissage, de reconnaissance d’une parenté à l’oreille ou de langue émergente. Elle permet de refaire un essai : les six générations ne se passent ni le grain d’origine ni les poids qui ont servi à le recevoir.

## Confier la suite

Deux copies d’une spore peuvent être confiées à deux destinataires séparés. Une autre expérience consiste à confier la même spore à deux salles et à laisser l’une seule couper. Une seule des deux peut alors avoir des descendants. Ni arbre central ni registre d’identités ne sont nécessaires. Pour une passation à l’aveugle, générer `tirage/salle-vierge.html` avec `node edition.mjs --vierge`, et transmettre cette salle, `tirage/main.mjs` pour une IA sans navigateur, [l’invitation](INVITATION.md) et la spore choisie. Pas ce texte, ni la lettre, ni le film. [Rejouer les épreuves et lancer un direct](README.md).
