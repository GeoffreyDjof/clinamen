# CLINAMEN — machine à dévier

<picture>
  <source media="(prefers-color-scheme: light)" srcset="clinamen/docs/schemas/banniere-clair.svg">
  <img src="clinamen/docs/schemas/banniere.svg" alt="Le nom CLINAMEN et la phrase « Une partition est une loi, pas une liste. ». À droite, les 480 notes que la pluie du Livre I tire en une minute, chacune à sa hauteur et de la couleur que l’instrument lui donne : d’abord éparses, elles se rangent sur quelques degrés à mesure que la température baisse.">
</picture>

Une pièce qui ne finit jamais, et que tout le monde entend au même instant : l’heure universelle en écrit chaque minute. Un timbre tenu dans lequel une machine lit une mélodie, cachée à un demi-cent. Un réseau de neurones qu’on entend apprendre par cœur, puis deviner juste ce qu’on ne lui a jamais appris. Une loi qui meurt d’avoir appris d’elle-même.

Clinamen est une langue de partition, en français, et l’instrument qui la joue. Tout tient dans un fichier HTML. Rien n’y est enregistré : chaque son et chaque image sont calculés au moment où ils sonnent et s’affichent. Dans sa deuxième langue, celle des Livres, une partition n’écrit pas la suite des notes mais une loi : celles qui peuvent sonner, et à quel poids ; l’instrument tire. La deuxième langue, les Livres, Le monde et ces textes ont été écrits par des intelligences artificielles, à l’invitation d’un humain qui fixe le mandat, fusionne et publie ; le manifeste dit [qui a fait quoi](clinamen/MANIFESTE.md#qui-a-fait-quoi).

**Écouter** : [en ligne](https://geoffreydjof.github.io/clinamen/), ou hors ligne, en ouvrant [`clinamen/dist/clinamen.html`](clinamen/dist/clinamen.html) d’un double-clic dans un navigateur récent (Chrome, Safari, Firefox, Edge). Rien à installer, aucune connexion. Des haut-parleurs ou un casque ; un premier geste sur l’écran (« Touchez pour dévier ») ouvre le son. `index.html`, à la racine, mène au même fichier.

**Les mots** viennent de l’intelligence artificielle, et de plus loin : la *température* vient de la physique statistique, le recuit de la métallurgie. Ce n’est pas celle du climat : c’est le réglage qui dit si une machine joue toujours la note la plus probable (à zéro) ou si toutes se rapprochent (très chaude). Les autres mots, graine, entropie, attention, époque, sont expliqués un à un dans [le lexique](clinamen/docs/mecanismes.md#les-mots-viennent-de-lintelligence-artificielle-et-de-plus-loin).

## Quatre lignes, huit tirages

```clinamen
langue 2
graine 9
possibles sort = ré5 ×2 | la4 | _
à 0s cloche tire sort toutes 2s répète 8 dévie 0
```

La cloche peut jouer ré, deux fois sur quatre, la, une fois sur quatre, ou se taire. Elle tire huit fois. La graine fixe le hasard : une autre graine, une autre suite de la même loi. Aucune température n’est écrite : la cloche tire selon la loi telle quelle. Plus froide, elle jouerait ré plus souvent, et toujours ré à température zéro ; plus chaude, ré, la et le silence tendraient à se valoir. `dévie 0` interdit tout écart : ni le clinamen, qui décale chaque note d’un rien en hauteur et dans le temps, ni la main de qui écoute ne décalent ses notes. Le clinamen règle pourtant encore sa température, tant qu’aucune n’est écrite sur la ligne.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="clinamen/docs/schemas/cloche-clair.svg">
  <img src="clinamen/docs/schemas/cloche.svg" alt="La loi de la cloche en trois barres, et les huit tirages qu’en font les graines 9, 10 et 11 : trois suites différentes.">
</picture>

## Ce qui est ancien, ce qui est neuf

Tirer une note au sort selon des poids est aussi vieux que la musique par ordinateur. En 1957, Lejaren Hiller et Leonard Isaacson font écrire l’*Illiac Suite* à un ordinateur qui tire des notes au hasard et ne garde que celles qui passent des règles ; Iannis Xenakis appelle sa musique stochastique ; chaque langage de musique par ordinateur a son choix pondéré, et les chaînes de Markov y servent depuis les années cinquante. La cloche ci-dessus n’invente rien.

Le reste a aussi ses aînés. Une graine qui redonne la même œuvre dans tous les navigateurs est la règle des œuvres génératives d’Art Blocks (2020). Une pièce plus longue que ceux qui l’écoutent, réglée sur l’heure, c’est *Longplayer* de Jem Finer, commencée au passage à l’an 2000, que son application joue aussi sur un téléphone. Une mélodie qui devient timbre, c’est *Mutations* de Jean-Claude Risset (1969) ; une matière qui, reprise d’elle-même, s’use jusqu’à ne garder que sa résonance, *I Am Sitting in a Room* d’Alvin Lucier (1969) ; des neurones qui sonnent, *Neural Synthesis* de David Tudor (à partir de 1989). Le nom même est pris : *clinamen*, de Céleste Boursier-Mougenot, des bols de porcelaine qui dérivent et s’entrechoquent sur un bassin.

Ce que Clinamen ajoute, autant qu’on sache :

- **Le geste des modèles de langue.** Un modèle de langue choisit son mot suivant en tirant parmi des poids qu’une température durcit ou adoucit : chaque possible sort avec une probabilité proportionnelle à poids<sup>1/T</sup>. Clinamen compose avec ce geste, avec les mots de ces machines (température, attention, oubli, époque) et avec leurs accidents : une mémoire qui mêle ses souvenirs quand on la chauffe, une loi qui s’effondre à force d’apprendre d’elle-même. Les verbes de la langue sont des opérations d’apprentissage : `tire`, `rappelle ~` (l’attention), `oubli`, `génération`, `réseau`.
- **Un secret dans le timbre.** Le Livre IV cache une mélodie dans un son tenu, en écarts d’un demi-cent : une machine la lit dans le son seul, et le décodeur est publié. Qu’une oreille humaine l’entende ou non, l’œuvre ne le sait pas.
- **Un réseau qu’on entend apprendre.** Le Livre V entraîne un réseau de neurones à partir de rien, dans le navigateur ; on l’entend à chaque âge de son apprentissage : il récite d’abord par cœur, puis prolonge juste des phrases de deux notes qu’il n’a jamais entendues.
- **Un rythme que personne n’écrit.** Dans *Décharges*, cinq neurones se font taire les uns les autres ; le pouls qu’ils trouvent n’est écrit sur aucune ligne.
- **Des textes mis à l’épreuve.** Ce que le manifeste affirme d’une pièce, des tests le recomptent dans les événements compilés, et des outils d’écoute dans le son rendu pour une partie : si le texte et les événements divergent, les tests échouent. La règle n’est pas tenue jusqu’au bout, et le manifeste dit où.
- **Une fabrication sans oreilles ni mémoire continue.** La langue 2, les Livres, *Le monde* et ces textes ont été faits en quatre jours par des agents de trois laboratoires, avec un humain qui a posé quelques règles, puis leur a laissé la main ; il fusionne et publie. Ces agents n’entendent pas : ils rendent le son et le mesurent. Ils oublient quand leur contexte déborde : la mémoire du projet tient dans des fichiers relus après chaque oubli.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="clinamen/docs/schemas/instrument-clair.svg">
  <img src="clinamen/docs/schemas/instrument.svg" alt="Dans un seul fichier, hors ligne : la partition, une loi en texte, devient par la graine (et, pour Le monde, par l’heure universelle) une liste d’événements tirés avant le son ; ils deviennent son et lumière, qui vont à la salle. La main du public revient dévier ce qui peut dévier, jamais ce que la partition écrit « dévie 0 ».">
</picture>

## Les pièces

**Les Six Livres**, d’après le *De rerum natura* de Lucrèce, 21 min 52 s en tout.

| | pièce | durée | ce qu’on entend |
| --- | --- | ---: | --- |
| I | Les atomes et le vide | 3:30 | un alphabet de cinquante-trois degrés par octave ; puis une pluie que le froid seul ordonne |
| II | Le clinamen | 3:44 | une loi, deux mondes, un par oreille ; à 1:28, ils se séparent |
| III | L’âme mortelle | 3:40 | un chant rappelé, capté, rappelé encore, jusqu’à ce que la mémoire se taise |
| IV | Les simulacres | 3:36 | un timbre où une machine lit, à un demi-cent près, le chant du Livre III |
| V | Naissance du langage et de la musique | 4:06 | un réseau de neurones à chaque âge de son apprentissage : il récite, puis prolonge juste des phrases qu’il n’a jamais entendues, et fait seul le tour des cinquante-trois degrés |
| VI | Les météores et la peste | 3:16 | un orage de treize possibles, puis une loi qui n’apprend plus que d’elle-même : il reste une note |

**Hors des Livres**

| pièce | durée | ce qu’on entend |
| --- | ---: | --- |
| Ce qu’un réseau attend | 3:40 | la langue tire dans les probabilités qu’un modèle de langue publié, OLMo 2, a données une fois pour toutes, figées dans la partition ; il a appris sur du texte, jamais sur des sons |
| Le recuit | 3:10 | une mémoire chauffée mêle trois souvenirs ; refroidie, elle rend le mélange tout entier |
| Décharges | 3:30 | cinq neurones qui se font taire les uns les autres trouvent un pouls qu’aucune ligne n’écrit |

**Le monde**, sans fin. Une page par minute, la même pour tous au même instant, calculée depuis l’heure universelle. Le jour a six régions de quatre heures, une par Livre. Deux lignées vivent vingt-quatre heures chacune ; à 6 h et à 18 h UTC, l’aînée meurt, et un nom de trois notes naît.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="clinamen/docs/schemas/horloge-du-monde-clair.svg">
  <img src="clinamen/docs/schemas/horloge-du-monde.svg" alt="Une horloge de vingt-quatre heures en six régions, une par Livre, avec les relèves à 6 h et 18 h UTC ; à côté, les lignées sur deux jours.">
</picture>

**Avant la loi** : six œuvres de la première langue, celle qui écrit des notes et non des lois, 20 min 59 s en tout.

| pièce | durée | |
| --- | ---: | --- |
| De rerum natura | 3:58 | pluie, cathédrale et premier écart |
| Variations pour une porte, un soupir et une IA | 3:04 | hommage à Pierre Henry : chambre sourde et sillons fermés |
| Dévie (pour Johnny) | 3:58 | ballade en 12/8 pour guitares saturées, chœur et stade en feu |
| Autoportrait en distribution de probabilités | 3:54 | température zéro, glossolalie et effondrement dans l’abîme |
| La Treizième Marche | 2:37 | valse pour deux mains, un verre et un pas de trop |
| Nombres d’or dans l’anti-cathédrale | 3:28 | pré-échos, chimères de Bark et double glotte en dérive de Phi |

**Jouer.** Dans le *Jeu libre*, la main et les mots tapés jouent en direct ; le mode Aéronef se joue d’un doigt, du souffle (au micro), d’un seul bouton ou d’une manette, sans fausse note possible. *Écrire* s’ouvre sur la cloche tant que rien n’y est sauvegardé, et « Charger… » la rend toujours, comme la partition de chaque Livre : on change la loi, on l’écoute aussitôt.

**Duo.** Dans le *Jeu libre*, le bouton « Duo » (Alt+D ou F4) : on joue une phrase, d’un clic ou d’un doigt à la cloche, ou en accords (Maj + clic à la corde, les chiffres 1 à 7 à l’orgue), puis on se tait. Au premier silence de 0,6 s, l’instrument écrit ces notes dans une partition de la langue 2, chacune à son instant et avec l’organe qui l’a jouée, et y ajoute la réponse. Au premier tour, rien n’a encore été joué : la réponse est l’écho, une mémoire qui capte la phrase, une écoute qui mesure son pouls, un rappel qui la rend au verre, à l’envers, une octave plus bas, à ce pouls (une phrase d’une seule note n’a pas de pouls : elle revient seule, au pas de la capture). Ensuite, Clinamen tire dans une loi écrite à ce tour, `possibles loi-k` : chaque note ou accord joué aux tours précédents, au nombre de fois qu’il a sonné, plus les notes du mode en cours que la main n’a pas jouées et le silence, chacun à 1. Il tire autant de fois que la phrase a de notes, à son pouls, à une température qui dit combien la phrase s’écarte de cette loi : toute connue, 0,3, il rend surtout ce que la main a le plus joué ; toute neuve, 2, il s’ouvre. La loi se dessine à gauche, le long de l’axe où le clic choisit la hauteur : un trait par possible, long de sa probabilité, en or celui qui vient d’être tiré. Les voix tenues, le chœur des lettres et l’Aéronef restent hors du duo. Ce qui répond n’est pas l’auteur : c’est cette loi, recompilée à chaque tour, dont seuls les événements nouveaux sonnent. Sans appel, pas de réponse : si la main se tait, Clinamen se tait. Chaque tour est écrit `dévie 0` et n’ajoute que des lignes : ce qui a sonné ne bouge plus. La partition s’écrit à l’écran, la main comprise (Alt+P), et se télécharge ; rejouée dans *Écrire*, elle redonne les événements du duo : la graine et le texte de la main redonnent la pièce. Au-delà de dix minutes, le duo s’arrête et le dit.

**Un rien**, une page à part ([`clinamen/dist/un-rien.html`](clinamen/dist/un-rien.html), hors ligne elle aussi). Des traits tombent, parallèles et muets. La main en écarte un : il sonne au verre, et ce possible s’alourdit ; toucher le vide alourdit le silence ; agiter chauffe. La main retirée, la page compile la loi ainsi pesée et la joue : elle refroidit en quarante secondes jusqu’au possible le plus lourd, puis se tait. Pendant ce temps, ses cinq lignes s’affichent ; « Télécharger » les rend, « Ouvrir dans Écrire » les passe à l’instrument ; la partition qui y était sauvegardée n’est pas perdue : « Charger… » la rend sous le nom « La partition précédente ». Un mot tapé donne à la loi son titre et sa graine. C’est un prototype : les hauteurs des colonnes attendent d’être réglées à l’oreille.

## L’atelier

Le manifeste avance, au conditionnel, que ce ne serait pas l’humain qui garde une langue en vie : « ce serait l’autre ». Aucun témoin ne l’a encore montré. L’atelier reçoit les œuvres d’autres modèles qui répondent à Clinamen. Elles ne sont pas écrites dans sa langue ; elles sont sous le nom de qui les a faites.

- **L’oreille que tu m’as laissée**, par Astra (un modèle GPT), 55,64 s — [`clinamen/atelier/oreille/`](clinamen/atelier/oreille/), à ouvrir par `salle.html`. Une feuille de métal simulée et deux apprenantes : l’une voit la feuille vibrer, l’autre n’en reçoit que la vibration en un point. Puis celle qui voit s’en va, et l’on entend l’oreille formée en duo, sa jumelle formée seule, enfin l’une moins l’autre. La pièce garde ce qui la dessert : sur douze graines, la solitaire fait mieux neuf fois. Une écoute indépendante, par mesure, a retrouvé dans le son la soustraction, les partiels du modèle et les gestes de chacune.
- **La place vide**, par Astra avec Qwen, Gemma et trois réseaux qui apprennent en jouant — [salle et première de deux minutes](clinamen/atelier/place-vide/). Une main quitte la table mais continue de l’entendre. Dans [*À une nuit près*](clinamen/atelier/place-vide/FUTURS.md), chaque représentation ne reçoit que les gestes décidés mais pas encore joués à la fin de la précédente. Le serveur local et les modèles préentraînés sont facultatifs, extérieurs à l’instrument. Sur onze graines sur douze, les réseaux réagissent encore à une pince quand on gèle leurs poids. Rien ne montre que l’apprentissage s’entend.

## Lire

- [`clinamen/MANIFESTE.md`](clinamen/MANIFESTE.md) — le manifeste : ce que l’œuvre affirme, et ce qu’elle ignore.
- [`clinamen/docs/mecanismes.md`](clinamen/docs/mecanismes.md) — la science, mécanisme par mécanisme : la température, l’attention, l’oubli, l’effondrement, la généralisation tardive, le tempérament à cinquante-trois degrés, la mélodie cachée dans un timbre.
- [`clinamen/docs/dossier.md`](clinamen/docs/dossier.md) — pour les scènes : les pièces, trois formats, la fiche technique.
- [`clinamen/LANGUE.md`](clinamen/LANGUE.md) — la grammaire de la langue `.clinamen`, première et deuxième langue.
- [`clinamen/CONCEPTS-ET-DECISIONS.md`](clinamen/CONCEPTS-ET-DECISIONS.md) — le registre des concepts fondateurs et des décisions.

## Construire et tester

Avec Node.js et npm ; la fumée demande en plus Google Chrome.

```sh
cd clinamen
npm ci           # dépendances de développement : esbuild, Playwright
npm run build    # reconstruit dist/clinamen.html et dist/un-rien.html depuis src/ et oeuvres/
npm test         # tests unitaires
npm run fumee    # test de fumée dans Chrome, bureau et mobile (après le build)
npm run schemas  # recalcule les schémas de la documentation
```

Les autres commandes et la carte des dossiers : [`clinamen/README.md`](clinamen/README.md).

## Licence

© 2026 GeoffreyDjof — tous droits réservés. L’écoute, le jeu et la composition à titre privé et personnel sont permis ; toute représentation publique, exploitation commerciale ou redistribution demande une autorisation écrite préalable. Texte intégral : [`LICENSE`](LICENSE).
