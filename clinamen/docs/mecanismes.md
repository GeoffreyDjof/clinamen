# Mécanismes

Clinamen n’a qu’un geste : donner des poids à des issues, puis en tirer une. Une note, un souvenir et la réponse d’un réseau sortent tous de ce geste, à une température.

```mermaid
flowchart LR
  T["tire : des possibles et leurs poids"] --> B
  M["rappelle ~ : des souvenirs, pesés par ressemblance"] --> B
  I["interroge : la sortie d’un réseau de neurones"] --> B
  B["loi de Boltzmann, à la température T"] --> N["une issue : une note, un souvenir, un degré"]
```

Les schémas sont calculés avec le compilateur, comme le son ([`tools/schemas.mjs`](../tools/schemas.mjs)) ; un test refait ce calcul à chaque version.

0. [Les mots viennent de l’intelligence artificielle, et de plus loin](#les-mots-viennent-de-lintelligence-artificielle-et-de-plus-loin)
1. [Une partition est une loi](#une-partition-est-une-loi)
2. [La température aplatit ou durcit une loi](#la-température-aplatit-ou-durcit-une-loi)
3. [La surprise se compte en bits](#la-surprise-se-compte-en-bits)
4. [L’attention relâchée mêle les souvenirs](#lattention-relâchée-mêle-les-souvenirs)
5. [L’oubli troue le souvenir](#loubli-troue-le-souvenir)
6. [Une loi tirée deux fois donne deux mondes](#une-loi-tirée-deux-fois-donne-deux-mondes)
7. [Une loi nourrie d’elle-même s’effondre](#une-loi-nourrie-delle-même-seffondre)
8. [Un réseau sait par cœur avant de comprendre](#un-réseau-sait-par-cœur-avant-de-comprendre)
9. [Cinquante-trois degrés, et le tour sans maître](#cinquante-trois-degrés-et-le-tour-sans-maître)
10. [Une mélodie se cache dans un timbre](#une-mélodie-se-cache-dans-un-timbre)
11. [L’heure universelle est une adresse](#lheure-universelle-est-une-adresse)
12. [Le dé tire dans ce qu’un réseau attend](#le-dé-tire-dans-ce-quun-réseau-attend)
13. [Le recuit : chauffer, laisser se lier, refroidir](#le-recuit--chauffer-laisser-se-lier-refroidir)
14. [Des neurones qui déchargent : un pouls que personne n’écrit](#des-neurones-qui-déchargent--un-pouls-que-personne-nécrit)

---

## Les mots viennent de l’intelligence artificielle, et de plus loin

Clinamen parle la langue de l’intelligence artificielle, et pas seulement celle de l’IA générative, qui écrit un texte mot après mot. La température et la loi de Boltzmann viennent de la physique statistique ; le recuit, de la métallurgie, puis de l’optimisation ; le bit, la surprise et l’entropie en bits, de la théorie de l’information ; le réseau, l’époque, l’attention, la mémoire associative et la généralisation, de l’apprentissage automatique. Un modèle de langue en emploie presque tous : appris époque après époque, il pèse par l’attention ce qu’il a déjà lu, puis tire son mot suivant à une température. Clinamen fait ce geste avec des notes.

- **Loi** (de probabilité) : la liste de ce qui peut arriver, les possibles, chacun avec sa chance. Ici, des notes et leurs poids.
- **Poids** : la part d’une issue dans la loi. `ré5 ×2 | la4` donne au ré deux chances sur trois.
- **Tirer** : choisir une issue au hasard, selon les poids, comme on tire au sort.
- **Graine** : le nombre qui fixe le hasard. Même graine, même suite ; autre graine, autre suite de la même loi.
- **Température** : rien à voir avec le climat. C’est le réglage qui durcit ou aplatit une loi. À 0, on prend toujours l’issue la plus probable ; à 1, on suit la loi telle qu’elle est écrite ; plus haut, toutes les issues se valent presque. Le sens vient de la physique statistique : dans la loi de Boltzmann, la température règle les chances des états d’un système d’atomes. L’apprentissage automatique l’emploie depuis le recuit simulé (1983) ; les modèles de langue s’en servent pour tirer leur mot suivant. Dans Clinamen, la température porte aussi le nom que Lucrèce donne à la déviation des atomes : le clinamen.
- **Loi de Boltzmann** : la règle de tous les tirages de Clinamen. La chance d’une issue est proportionnelle à son poids élevé à la puissance 1/T, où T est la température.
- **Bit** : l’unité d’information. Un pile ou face équilibré vaut un bit.
- **Surprise** : ce qu’une note apprend à qui l’attendait, en bits. Zéro si elle était certaine. C’est la grandeur qu’un modèle de langue apprend à réduire pendant son entraînement.
- **Entropie** : la surprise moyenne d’une loi, en bits : ce qu’elle laisse à deviner. Zéro quand l’issue est certaine.
- **Attention** : une machine compare ce qu’on lui présente à chacune des choses qu’elle garde, et donne à chacune un poids selon la ressemblance ; dans un modèle de langue, ce sont les mots déjà lus. Sa **netteté** est l’inverse d’une température : nette, un seul souvenir répond ; relâchée, tous se mêlent.
- **Modèle de langue** : un réseau de neurones entraîné sur des textes à prédire le mot suivant. C’est lui qui écrit, dans l’IA générative.
- **Réseau de neurones** : un programme qui apprend une règle à partir d’exemples, en ajustant des nombres. Celui de Clinamen part de zéro et n’apprend que la leçon que la partition lui donne.
- **Époque** : un passage de l’apprentissage sur tous les exemples. L’âge d’un réseau se compte en époques.
- **Par cœur, comprendre** : un réseau sait par cœur quand il répond juste aux exemples qu’il a vus ; il a compris quand il répond juste à ceux qu’il n’a jamais vus. On dit qu’il généralise.
- **Génération, effondrement** : une loi qui ne réapprend que de ses propres tirages perd ses issues rares, une à une. Des modèles d’IA réentraînés, génération après génération, sur leurs propres textes s’effondrent de la même façon.
- **Recuit** : chauffer un métal, puis le laisser refroidir lentement : ses atomes trouvent un arrangement plus stable. L’optimisation a repris le mot.
- **Tempérament, degré, cent** : un tempérament égal découpe l’octave en degrés égaux ; le piano en a douze, les Livres I et V de Clinamen cinquante-trois. Un cent est le centième d’un demi-ton du piano.
- **Décharge, seuil, inhibition** : un neurone artificiel accumule le courant qu’il reçoit et le perd peu à peu ; quand son potentiel passe un seuil, il décharge et retombe. L’inhibition : chaque décharge fait reculer les autres neurones.
- **Partiel, spectre, timbre** : un son tenu est fait de fréquences pures, ses partiels ; leur ensemble est son spectre, et leur mélange donne son timbre.

---

## Une partition est une loi

Dans la première langue de Clinamen, une ligne dit quelles notes jouer : c’est une liste. En langue 2, elle dit quelles notes sont possibles, et à quel poids : c’est une loi. Jouer, c’est tirer dans cette loi. La graine fixe le hasard : à la même graine, la même suite ; à une autre graine, une autre suite de la même loi.

```clinamen
langue 2
graine 9
possibles sort = ré5 ×2 | la4 | _
à 0s cloche tire sort toutes 2s répète 8 dévie 0
```

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/cloche-clair.svg">
  <img src="schemas/cloche.svg" alt="Une loi en trois barres (ré5 50 %, la4 25 %, silence 25 %) et trois rangées de huit cases : les suites tirées aux graines 9, 10 et 11.">
</picture>

- **Dans la langue** : `possibles`, `tire` ([`LANGUE.md`](../LANGUE.md), 8.4) ; `graine` (section 1).
- **À entendre** : chaque Livre. Un Livre publié est le tirage d’une graine choisie ; un outil compte les graines où sa forme tombe ([`tools/graines.mjs`](../tools/graines.mjs)).

---

## La température aplatit ou durcit une loi

Chaque tirage suit la loi de Boltzmann : la probabilité d’une issue est proportionnelle à son poids élevé à la puissance 1/T. À T = 0, l’issue la plus lourde sort toujours. À T = 1, la loi sort telle qu’elle est écrite. Plus T monte, plus les issues se valent.

En physique statistique, la même loi donne la probabilité qu’un système occupe un état d’énergie E : elle est proportionnelle à exp(−E / kT). Un modèle de langue tire son mot suivant de la même façon : il divise ses scores par une température avant de les changer en probabilités. Par défaut, toute la pièce suit une même température : la courbe `clinamen`, divisée par un étalon (0,15 par défaut, pour que le clinamen ordinaire donne T = 1). Une ligne peut écrire la sienne.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/temperature-clair.svg">
  <img src="schemas/temperature.svg" alt="Quatre barres par température, pour T = 0 ; 0,5 ; 1 ; 2 et 10. À T = 0, le ré5 seul ; à T = 10, quatre barres presque égales.">
</picture>

L’entropie, sous chaque groupe, mesure ce que la loi laisse à deviner, en bits : 0 quand une seule issue est possible, 1 pour un pile ou face, 2 pour quatre issues également probables.

- **Dans la langue** : `température`, `clinamen`, `étalon` (8.4).
- **À entendre** : Livre I, de 1:54 à 2:34. Quatre voix tirent dans la même loi de cinquante-trois degrés, et seule la température change, de 6 à 0,3 : le bruit se resserre sur les degrés les plus lourds. Livre II, jusqu’à 0:46 : à température nulle, la corde rejoue douze fois la même chute.
- **Source** : C. Shannon, « A Mathematical Theory of Communication » (1948), pour l’entropie en bits.

---

## La surprise se compte en bits

La surprise d’une note est ce qu’elle apprend à qui l’attendait : −log₂ p, où p est la probabilité qu’on lui donnait. Une note certaine vaut 0 bit. Clinamen mesure la surprise de chaque note pour un petit modèle qui suit la pièce et compte ce qui a suivi chaque contexte, de zéro à trois notes.

```clinamen
langue 2
graine 6
clinamen 0
à 0s corde motif do4 ré4 do4 ré4 do4 ré4 do4 ré4 do4 ré4 do4 ré4 sol4 ré4 do4 ré4 toutes 0.5s
```

La corde alterne do et ré. Le modèle apprend l’alternance, et la surprise tombe près de zéro. À la treizième note, un sol : le modèle n’en a jamais entendu, et la surprise monte à 13,9 bits.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/surprise-clair.svg">
  <img src="schemas/surprise.svg" alt="Seize barres, une par note. Elles décroissent de 3,6 et 4,6 bits jusqu’à zéro ; le sol de la treizième note monte à 13,9 bits.">
</picture>

Ces bits sont ceux d’un lecteur de hauteurs : le modèle ignore les durées, les silences, l’octave et le timbre. Un ré de corde à la place d’un ré de cloche ne change rien au compte.

- **Dans la langue** : le journal `surprises` ; le mot `surprise`, qui fait viser une courbe d’attente à une ligne qui tire (8.12).
- **Sources** : L. B. Meyer, *Emotion and Meaning in Music* (1956), pour l’idée que l’émotion musicale tient à l’attente ; M. Pearce, thèse (City University, Londres, 2005), pour la famille du modèle.

---

## L’attention relâchée mêle les souvenirs

`rappelle ~` présente un indice à la mémoire. Chaque souvenir reçoit un poids selon sa ressemblance à l’indice : softmax(netteté × ressemblance). Une note exacte ressemble à 1, une note à un demi-ton à 0,61, à un ton à 0,14. La netteté est l’inverse d’une température. Nette, la mémoire rend le souvenir le plus ressemblant, exact. Relâchée, elle mêle ses souvenirs, jusqu’à rendre un peu de tout ce qu’elle sait.

Ces poids ont la forme de ceux d’une tête d’attention, dans un réseau Transformer : un softmax des ressemblances. Le Transformer fait ensuite une moyenne pondérée ; Clinamen tire chaque note dans l’un des souvenirs, selon ces poids. La même règle met à jour une mémoire associative moderne, avec trois régimes : un souvenir seul, un mélange de souvenirs voisins, la moyenne de tous.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/attention-clair.svg">
  <img src="schemas/attention.svg" alt="Trois courbes de poids en fonction de la netteté, de 0,1 à 100. À netteté 0,5, les trois souvenirs pèsent presque autant ; à 40, l’appel pèse tout.">
</picture>

- **Dans la langue** : `rappelle ~`, `netteté` (8.7).
- **À entendre** : « Le recuit », de 1:28 à 1:59 : le même indice, trois nettetés. Livre III : la netteté tombe de 16 à 0,9 en quatre rappels ; chaque rappel retrouve surtout le précédent, mêlé à une ombre du chant et à une berceuse.
- **Sources** : A. Vaswani et al., « Attention Is All You Need » (2017) ; H. Ramsauer et al., « Hopfield Networks is All You Need » (2020).

---

## L’oubli troue le souvenir

`oubli D` donne une fenêtre au rappel. L’âge d’un souvenir est le temps écoulé depuis qu’on l’a rappelé, tiré ou capté pour la dernière fois. Chaque note revient avec la probabilité exp(−âge / D) ; les autres deviennent des silences, et le rythme reste. Le même facteur décide qui répond : un souvenir ancien pèse moins qu’un souvenir frais qui ressemble autant.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/oubli-clair.svg">
  <img src="schemas/oubli.svg" alt="Trois courbes exp(−âge / fenêtre) pour 80, 20 et 1 seconde, et à droite les huit notes d’un chant rappelé au bout de vingt secondes : 7, 4 et 0 reviennent.">
</picture>

- **Dans la langue** : `oubli`, `résumé` (8.7).
- **À entendre** : Livre III. La fenêtre passe de huit minutes à deux secondes. À 3:11, l’indice est posé une dernière fois, et rien ne revient.

---

## Une loi tirée deux fois donne deux mondes

`mondes 2` tire la même loi deux fois, avec les mêmes écarts et des tirages indépendants : le monde A à gauche, le monde B à droite. À température nulle, un `tire` donne le même possible dans les deux mondes ; un `choix` ou un `rappelle ~` peuvent pourtant les séparer. Quand la température monte, les mondes se séparent au premier tirage qui diffère.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/deux-mondes-clair.svg">
  <img src="schemas/deux-mondes.svg" alt="Deux rangées de phrases tirées, gauche et droite, sous une courbe de température. Identiques jusqu’à 1:28, puis différentes.">
</picture>

- **Dans la langue** : `mondes` (8.6) ; le journal `bifurcation` donne l’instant où les mondes se séparent.
- **À entendre** : Livre II, sur deux enceintes ou au casque. À 1:28, la gauche joue l’écart, la droite la chute. Sur une seule enceinte, les deux mondes se mêlent, et rien n’a été mesuré de ce mélange.

---

## Une loi nourrie d’elle-même s’effondre

`génération g` fait vieillir une loi. La génération suivante ne connaît de la précédente que quelques tirages (`échantillon`), et leurs comptes deviennent ses poids. Un possible rare peut ne pas être tiré : il disparaît, et ne revient jamais. Les rares meurent les premiers ; tôt ou tard, il n’en reste qu’un.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/peste-clair.svg">
  <img src="schemas/peste.svg" alt="Une grille de treize possibles sur vingt-neuf générations. Les lignes s’éteignent une à une ; à la génération 28, seule celle du mi4 reste allumée.">
</picture>

Des chercheurs ont décrit le même effondrement chez des modèles d’IA réentraînés, génération après génération, sur des données produites par la génération précédente : la queue de la distribution disparaît d’abord, puis le modèle se resserre sur quelques sorties.

- **Dans la langue** : `génération`, `échantillon` (8.10).
- **À entendre** : Livre VI, de 0:52 à 2:36. Treize possibles, quatorze tirages connus par génération. À la génération 28, une seule note : mi4. Le chœur perd ses mots, lui aussi. Dans « Le monde », chaque lignée use sa loi de la même façon, pendant ses vingt-quatre heures.
- **Source** : I. Shumailov et al., « AI models collapse when trained on recursively generated data », *Nature* (2024).

---

## Un réseau sait par cœur avant de comprendre

`réseau élève = prolonge` déclare un petit réseau de neurones. Il apprend, pendant la compilation, une règle sur les degrés d’un tempérament : de deux degrés a et b, donner 2b − a, le degré qui refait le même pas. Il ne voit que 30 % des paires possibles. On l’interroge à différents âges, sur des paires vues et sur des paires jamais vues.

Au Livre V, il est juste sur les paires vues dès l’époque 15 : il sait par cœur. Sur les paires jamais vues, il reste faux longtemps, puis devient juste à l’époque 241 : il a compris la règle. Ce retard s’appelle la généralisation tardive (*grokking*). Il a été observé sur de petits réseaux qui apprennent une arithmétique modulaire, la même famille de règles.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/par-coeur-clair.svg">
  <img src="schemas/par-coeur.svg" alt="Deux courbes de justesse en fonction des époques. Les paires vues atteignent 100 % à l’époque 15 ; les paires jamais vues restent près de zéro, puis montent jusqu’à 100 % à l’époque 241.">
</picture>

Aucun modèle n’est embarqué : le réseau part de zéro, ses poids naissent de la graine, et il apprend la seule leçon que la partition lui donne.

- **Dans la langue** : `réseau`, `interroge`, `époques`, `vues`, `inédites` (8.15, 8.16).
- **À entendre** : Livre V, de 0:42 à 3:22. À gauche, des questions déjà vues ; à droite, des questions jamais vues ; une cloche lointaine dit la bonne réponse. L’élève sait par cœur à 1:01, comprend à 2:40. Toute la classe est lue à la même température : seul l’âge de l’élève change. Avant la classe, un oiseau chante, et la pièce prend son pouls en l’écoutant ; la classe marche à ce pas. L’épilogue, « Les noms », enseigne l’autre leçon, l’addition des degrés, une convention que rien ne laisse deviner, et s’arrête quand elle est sue par cœur. Ces deux leçons sont celles de la première épreuve de la règle d’entrée (voir le [manifeste](../MANIFESTE.md#la-règle-dentrée--une-dette)).
- **Sources** : A. Power et al., « Grokking: Generalization Beyond Overfitting on Small Algorithmic Datasets » (2022) ; N. Nanda et al., « Progress measures for grokking via mechanistic interpretability » (2023), pour ce que le réseau a appris quand il a compris ; A. Gromov, « Grokking modular arithmetic » (2023), pour l’architecture.

---

## Cinquante-trois degrés, et le tour sans maître

`tempérament 53` divise l’octave en cinquante-trois degrés égaux de 22,64 cents. La quinte pure (3/2) tombe sur le degré 31, à 0,07 cent près ; la tierce pure (5/4), sur le degré 17, à 1,41 cent près. Les douze demi-tons du piano manquent cette tierce de 13,69 cents. Que cinquante-trois quintes font presque trente et une octaves a été observé par Jing Fang, puis par Nicolas Mercator.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/cercle-53-clair.svg">
  <img src="schemas/cercle-53.svg" alt="Un cercle de cinquante-trois degrés, les douze du piano en regard, et une table : pour chaque rapport simple, son degré et son écart en cents, en 53 et en 12.">
</picture>

Cinquante-trois est un nombre premier. Un élève qui a compris `prolonge` marche à pas constant : parti de 0° et 31°, il joue 9°, 40°, 18°… Sur un cercle d’un nombre premier de degrés, une marche à pas constant passe par tous les degrés avant de revenir au départ : cinquante-deux réponses, et la dernière retombe sur 0°. Un élève qui récite déraille à la première question qu’il n’a jamais vue.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/tours-clair.svg">
  <img src="schemas/tours.svg" alt="Trois cercles de cinquante-trois degrés. Premier tour : des traits au hasard. Deuxième : cinq pas justes, puis un autre pas répété. Troisième : une étoile régulière qui passe par tous les degrés.">
</picture>

- **Dans la langue** : `tempérament`, `seul`, `depuis` (8.9, 8.16).
- **À entendre** : Livre I, à 0:24 : l’alphabet de cinquante-trois degrés. Livre V : trois tours seuls, du même départ. À 1:48, il récite : zéro pas juste. À 2:22, il commence : cinq pas. À 3:02, il fait le tour.

---

## Une mélodie se cache dans un timbre

`chiffre` fait porter une mémoire à un `spectre` tenu. Le spectre sonne comme d’habitude. Chacun de ses partiels au-dessus du premier monte ou descend d’un demi-cent pendant une seconde : un bit par partiel et par seconde. Huit bits font une note. Le premier partiel ne bouge pas : il sert de diapason. Un demi-cent, c’est un rapport de fréquences de 1,0003 : à 1 000 Hz, 0,29 Hz.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/double-ecoute-clair.svg">
  <img src="schemas/double-ecoute.svg" alt="À gauche, les vingt-quatre partiels d’un spectre ; à droite, une grille de douze secondes où chaque case dit si un partiel monte ou descend. En bas, les huit premiers bits, 10111110, donnent ré4.">
</picture>

Le code porte sur la fréquence, pas sur la phase : la réverbération d’une salle change l’amplitude et la phase d’un partiel, pas sa fréquence. La durée d’un bit se choisit de l’ordre du temps de réverbération du lieu, ou plus longue, pour que la queue d’un bit ne brouille pas le suivant.

Le décodeur est publié ([`tools/double-ecoute.mjs`](../tools/double-ecoute.mjs)) : il relit les bits dans le son seul, partiel par partiel, et vote à la majorité sur les répétitions. La compilation annonce chaque message dans son journal `messages`, avec tout ce qu’il faut pour le relire. L’œuvre ne sait pas si une oreille humaine entend ce demi-cent.

- **Dans la langue** : `chiffre`, `delta`, `trame` (8.11).
- **À entendre** : Livre IV, de 1:40 à 2:44. Deux spectres tenus, et par-dessus une autre ligne, pour l’oreille. Le décodeur y lit le chant du Livre III. À 2:46, le chant sonne en clair.

---

## L’heure universelle est une adresse

« Le monde » est une pièce sans début ni fin. Sa partition est une page d’une minute, et seule elle ne compile pas : il lui manque l’heure. Une horloge calcule, depuis l’heure universelle et la graine du monde, tout ce que la page attend : sa graine, la région du jour, le temps qu’il fait, l’âge de ses voix. Elle ne somme rien depuis une origine et ignore ce qui a été joué. La même minute donne donc la même page, partout, sans serveur. On entre au milieu.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/horloge-du-monde-clair.svg">
  <img src="schemas/horloge-du-monde.svg" alt="Une horloge de vingt-quatre heures en six régions, une par Livre, avec les relèves à 6 h et 18 h UTC ; à droite, les lignées sur deux jours, chacune vivant vingt-quatre heures.">
</picture>

Le jour a six régions de quatre heures, une par Livre. Deux lignées vivent à la fois, vingt-quatre heures chacune, nées à douze heures d’écart. La cadette répond à son aînée : elle rejoue à l’envers ce qu’elle vient d’entendre. À 6 h et à 18 h UTC, l’aînée meurt. La survivante écoute encore sa place, et ne répond plus, puisque rien ne l’appelle. Puis le nom du nouveau-né sonne : trois notes d’orgue.

Deux choses entrent du dehors : l’heure, et la main du visiteur. La main y a les bornes du concert : gestes, réponses et noms sont écrits `dévie 0` ; le temps qu’il fait lui répond.

À Paris, les relèves tombent à 7 h et 19 h en hiver, à 8 h et 20 h en été.

- **Dans la langue** : `compiler(source, options)` (8.20) ; la partition du monde, [`oeuvres/monde/monde.clinamen`](../oeuvres/monde/monde.clinamen).
- **La limite** : l’arithmétique exacte garantit les décisions, non l’identité de deux haut-parleurs ; sans serveur, l’accord des horloges reste la condition du rendez-vous. Dans cette limite, l’orgue du monde est le même pour tous, jusqu’à la phase : chaque page marque ses sons d’orgue, et qui entre au milieu d’une page entend le même orgue que qui la joue depuis son bord ([`tests/monde-orgue.test.mjs`](../tests/monde-orgue.test.mjs)). Et la relève ne s’entend pas à toutes les dates : la mesure ne la retrouve pas toujours, et chaque manque n’a pas encore sa cause.

---

## Le dé tire dans ce qu’un réseau attend

« Ce qu’un réseau attend » fait dialoguer le dé de Clinamen avec un modèle de langue publié, à poids ouverts : OLMo 2, d’un milliard et demi de paramètres, entraîné sur du texte et jamais sur des sons. On lui dit cinq degrés écrits comme des nombres : « 0, 17, 31, 0, 43, ». Il donne sa loi du nombre suivant ; cette loi devient une ligne `possibles` ; le dé tire ; le degré tiré est rendu au réseau, qui donne la loi du pas d’après.

```mermaid
sequenceDiagram
  participant R as Le réseau
  participant P as La partition
  participant D as Le dé de la langue
  R->>P: sa loi du degré suivant, 53 probabilités
  P->>D: une ligne possibles
  D->>R: le degré tiré, ajouté à la suite
  R->>P: la loi du pas d’après
```

Le dialogue a eu lieu une fois, hors de l’instrument. Il est figé dans la partition, qui se joue sans le réseau ; l’outil qui l’a mené est publié ([`tools/attente/`](../tools/attente/)). Deux fois le même départ : le réseau net, puis le même réseau dont huit têtes d’attention sur deux cent cinquante-six sont tues. Net, il revient sans cesse à la première note qu’on lui a dite : 194 fois sur 292 tirages. Relâché, il ne la tire plus une seule fois, et tourne autour de 33°, un degré que personne ne lui a joué.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/reseau-attend-clair.svg">
  <img src="schemas/reseau-attend.svg" alt="Deux nuages de points : les degrés tirés. En haut, le réseau net, une ligne dense sur 0°. En bas, le réseau relâché, aucun point sur 0°, des points groupés autour de 33°.">
</picture>

Avant chaque note, la pièce attend un instant qui croît avec l’hésitation du réseau : 0,12 s, plus 0,022 s fois 2^H, où H est l’entropie de sa loi en bits. Le rythme seul des attaques laisse donc relire, dans le son, combien de bits chaque loi portait.

- **À entendre** : « Ce qu’un réseau attend », 3:40. Le réseau net de 0:13 à 1:42, le réseau relâché de 1:53 à 3:22.

---

## Le recuit : chauffer, laisser se lier, refroidir

En métallurgie, recuire, c’est chauffer un métal puis le laisser refroidir lentement : ses atomes trouvent un arrangement plus stable. En optimisation, le recuit simulé cherche un bon état en tirant à une température qu’on baisse peu à peu. Dans « Le recuit », chauffer, c’est baisser la netteté de l’attention ; refroidir, la remonter. La pièce emprunte le geste, pas la recherche : elle refroidit d’un coup.

Trois souvenirs sont écrits : une berceuse grave, un appel au médium, un carillon aigu. Trois notes, 31° 39° 53°, ne sont dans aucun. Présentées à une mémoire nette, elles rappellent l’appel, qui leur ressemble le plus. Chauffée, la mémoire rend sur le même indice un mélange des trois souvenirs, et l’on capte ce mélange tel qu’il a sonné. Les trois notes s’y trouvent. Refroidie, la mémoire leur rend le mélange tout entier. Une liaison qu’aucun souvenir ne contenait est devenue une adresse.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/recuit-clair.svg">
  <img src="schemas/recuit.svg" alt="En haut, les trois souvenirs dans leurs registres, et le mélange capté, où les trois notes de l’indice sont encadrées. En bas, les poids des souvenirs à quatre rappels : l’appel, l’appel aux trois quarts, les trois mêlés, puis le mélange seul.">
</picture>

- **Dans la langue** : `rappelle ~`, `netteté`, `mémoire … = écoute` (8.7, 8.8).
- **À entendre** : « Le recuit », 3:10. L’indice net à 1:28, la chaleur à 1:44 et à 1:59, le mélange rejoué à 2:12, le froid à 2:32.
- **Source** : S. Kirkpatrick, C. D. Gelatt, M. P. Vecchi, « Optimization by Simulated Annealing », *Science* (1983).

---

## Des neurones qui déchargent : un pouls que personne n’écrit

Partout ailleurs, le temps d’une partition est écrit : un instant, un pas, un tempo. `décharge` le laisse naître. Cinq neurones artificiels reçoivent un courant ; chacun l’accumule et le perd peu à peu, et quand son potentiel passe un seuil, il décharge : sa note sonne, et il retombe. Chaque décharge fait reculer les autres : c’est l’inhibition. Le bruit, que la graine donne et que la température règle, agite les potentiels.

Sous le seuil, seul le bruit fait décharger, rarement et sans pouls. Au-dessus, sans bruit, les neurones passent chacun à leur tour, et la grappe trouve un pouls de 0,344 s, alors qu’un neurone seul, sous le même courant, déchargerait toutes les 0,548 s. Quand l’inhibition passe le seuil, le premier qui décharge fait taire tous les autres : le gagnant prend tout.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="schemas/decharges-clair.svg">
  <img src="schemas/decharges.svg" alt="Les décharges de la pièce, une rangée par neurone, sous le courant et l’inhibition : d’abord rares et irrégulières, puis un pouls régulier où les cinq notes passent à tour de rôle, puis un neurone qui prend tout, puis la chaleur qui rend la main à chacun. En bas, trois secondes de près : 0,344 s entre deux décharges.">
</picture>

- **Dans la langue** : `neurones`, `décharge`, `courant`, `fuite`, `inhibition`, `réfraction` ([`LANGUE.md`](../LANGUE.md), 8.21). Aucune ligne de la pièce n’écrit `toutes`, `répète` ni de tempo.
- **À entendre** : « Décharges », 3:30. Jusqu’à 0:58, des décharges rares. De 1:30 à 2:00, le pouls de 0,344 s, et l’ordre 0° 9° 17° 31° 44°, en boucle. Vers 2:20, la note la plus grave, 0°, prend presque toutes les décharges ; à 2:30, la chaleur rend la main à chacun ; à 2:55, le courant retombe.
- **Source** : L. Lapicque, « Recherches quantitatives sur l’excitation électrique des nerfs traitée comme une polarisation », *Journal de physiologie et de pathologie générale* (1907), pour le neurone qui intègre et décharge.
