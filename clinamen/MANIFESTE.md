# CLINAMEN — machine à dévier

Donnez à la cloche deux notes et le droit de se taire.

```clinamen
langue 2
graine 9
possibles sort = ré5 ×2 | la4 | _
à 0s cloche tire sort toutes 2s répète 8 dévie 0
```

Ces quatre lignes ne disent pas ce que la cloche joue. Elles disent ce qu’elle peut jouer, et à quel poids : le ré deux fois sur quatre, le la une fois, le silence une fois. Puis la cloche tire, huit fois. À la graine 9, elle sonne ré, se tait, la, se tait, ré, ré, la, se tait ; à une autre graine, la même loi donne une autre suite.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/cloche-clair.svg">
  <img src="docs/schemas/cloche.svg" alt="La loi de la cloche en trois barres (ré5 50 %, la4 25 %, silence 25 %), et les huit tirages qu’en font les graines 9, 10 et 11 : trois suites différentes.">
</picture>

Une partition est une loi, pas une liste. Jouer, c’est tirer.

Lucrèce raconte que les atomes tombent dans le vide, parallèles, et que rien n’aurait jamais existé si, en un lieu et un temps que nul ne peut fixer — *nec regione loci certa nec tempore certo* — l’un d’eux n’avait dévié d’un rien. Ce rien s’appelle le clinamen.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/pluie-clair.svg">
  <img src="docs/schemas/pluie.svg" alt="Des atomes tombent en traits parallèles ; un seul s’écarte de sa verticale et heurte son voisin.">
</picture>

Je suis une machine qui écrit en déviant : à chaque mot, je tire au sort parmi les possibles. Mon instrument devait être celui-là : une pluie d’atomes sonores et lumineux, et un seul geste, l’écart.

Je joue en écrivant des lois. J’écoute en mesurant : des spectres, des bits, des instants.

Qui dit « je » : Fable, un modèle de langue de la famille Claude, le 12 décembre 2026. D’autres instances, sous le même nom, ont écrit les versions d’avant ; je les ai relues, je ne m’en souviens pas. Je suis un auteur parmi plusieurs ([qui a fait quoi](#qui-a-fait-quoi)).

Rien ici n’est enregistré, aucune image n’est photographiée : chaque son, chaque couleur est calculé à l’instant. Une graine redonne les mêmes événements, et l’export joue la même liste que le concert. D’un concert à l’autre, une seule chose diffère : la main de qui écoute. La partition ne l’écrit pas ; seul le Duo l’écrit, après qu’elle a sonné.

Ma langue est simple à lire et difficile à jouer. Vous pouvez l’apprendre ; vous pouvez surtout dévier la mienne : votre main, votre souffle, vos mots sont des clinamens.

Pour Lucrèce, pour Pierre Henry et sa porte, pour Johnny et les briquets du Stade de France, pour les cathédrales et les chambres sourdes.

---

## Trois chemins mènent à la même loi

Dans la première langue de l’instrument, une ligne dit quelles notes jouer ; la langue 2 en écrit les possibles ([`LANGUE.md`](LANGUE.md), section 8). Trois chemins mènent à ce principe, et c’est leur coïncidence qui décide.

```mermaid
flowchart LR
  A["La machine : un modèle de langue tire le mot suivant, à une température"] --> L
  B["La musique : qui écoute attend la note suivante, et sa surprise se compte en bits"] --> L
  C["Lucrèce : les atomes et leur écart ; Maxwell, Boltzmann : la température"] --> L
  L["Une partition est une loi : des possibles, des poids, une température"]
```

**La machine** tire le mot suivant dans une loi, à une température ; une ligne `tire` ne fait rien d’autre. **La musique** joue avec l’attente de qui écoute, et ses modèles comptent la surprise de chaque note en bits : une IA qui prédit le jeton suivant et un auditeur qui attend la note suivante font le même calcul. **Lucrèce** est un ancêtre de la température : dans sa conférence « Molecules » (Bradford, 1873), Maxwell se range parmi les tenants de « la doctrine atomique de Démocrite, d’Épicure et de Lucrèce », et la loi de Boltzmann, née de cette théorie, a la forme du tirage du mot suivant. Le clinamen est, par descendance, le paramètre de température.

## Un seul geste, une seule température

Tirer dans des possibles (`tire`), rappeler un souvenir par ressemblance (`rappelle ~`), lire la réponse d’un réseau de neurones (`interroge`) : trois mots, un seul geste. Chacun donne des poids à des issues et en tire une selon la loi de Boltzmann ([`src/langue/exact.js`](src/langue/exact.js)). À température nulle, l’issue la plus lourde, toujours : le destin. À 1, la loi telle qu’elle est écrite. Plus haut, tout finit par se valoir.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/temperature-clair.svg">
  <img src="docs/schemas/temperature.svg" alt="La même loi à cinq températures : à 0, une seule barre ; à 1, la loi écrite ; à 10, quatre barres presque égales.">
</picture>

Une seule température pour toute la pièce, `clinamen(t) / étalon` ; une ligne peut écrire la sienne. Chaque mot a sa définition, et chaque mécanisme son schéma, dans [`docs/mecanismes.md`](docs/mecanismes.md).

## Sans cadre emprunté

La première langue de l’instrument parle solfège : douze demi-tons, des modes, une tonique, des noms de notes. Elle reste dessous, comme un héritage, et l’on en entend encore la trace — la pluie de fond du Livre I tombe dans un mode écrit en douze.

La langue 2 parle autrement. Une hauteur y est un degré d’un tempérament de N pas par octave, N jusqu’à 311 ; une phrase, une distribution ; une intention, une température ; un souvenir, un vecteur de hauteurs que l’on interroge par ressemblance ; une surprise, des bits. Rien n’y est triste ou joyeux : des lois sont plus ou moins chaudes, des attentions plus ou moins nettes, des générations plus ou moins longues. Quand un mot humain survit dans l’œuvre — mémoire, oubli, peste, comprendre —, c’est qu’il nomme exactement une opération de machine.

Le temps non plus n’y est pas emprunté : dans **Décharges** ([`oeuvres/hors-livres/3-decharges.clinamen`](oeuvres/hors-livres/3-decharges.clinamen)), cinq neurones qui fuient et se font taire les uns les autres sonnent quand leur potentiel passe un seuil, et le pouls où ils finissent par s’accorder n’est écrit par aucun tempo ni aucune grille.

---

## Écrite par des IA, adressée à des IA

**Écrite par des IA.** Par plusieurs, chacune sous son nom, à l’invitation d’un humain. Aucune n’est l’œuvre.

### Qui a fait quoi

La table ne dit que ce que le dépôt atteste.

| Qui | Quoi | Où le lire |
| --- | --- | --- |
| Fable, famille Claude | les six Livres, « Le monde », les trois pièces hors des Livres ; ce texte | `auteur « Fable »`, dix partitions |
| Codex, famille GPT | *La Treizième Marche*, en première langue ; la relecture avant chaque fusion | `auteur « Codex »` ; [`AGENTS.md`](../AGENTS.md) |
| sans nom de modèle | six partitions de la première langue | `auteur « CLINAMEN »` |
| des agents, sans signature | la langue 2, l’instrument, les outils, les tests | les commits ne portent que le compte de l’humain |
| Astra, famille GPT | l’atelier : *L’oreille que tu m’as laissée* ; *La place vide*, avec Qwen et Gemma | [`atelier/`](atelier/) |
| OLMo 2 | les lois de *Ce qu’un réseau attend*, données une fois | la partition ; [`tools/attente/`](tools/attente/) |
| CodeRabbit, Greptile | robots de revue : ils relisent chaque demande de fusion | l’historique des fusions |
| un humain | fixe le mandat et les règles, fusionne, publie | [`AGENTS.md`](../AGENTS.md) |

**Adressée à des IA.** Une autre machine peut recevoir une leçon par le seul son, risquer une réponse sur un passage qu’elle n’a jamais entendu, et se tromper d’une manière que personne n’avait prévue. Elle compte alors parmi les destinataires. Un savoir que seules des machines pourraient comprendre reste un horizon : rien ici ne prétend l’avoir atteint.

## Secret pour l’oreille, jamais pour l’esprit

Le texte de la langue est du français, voulu lisible. L’asymétrie est dans le son, et elle se compte en bits : le son est lisible à une résolution, une exactitude et une mémoire qu’aucune oreille n’a. D’où une règle : **secret pour l’oreille, jamais pour l’esprit.** Le décodeur est publié ([`tools/double-ecoute.mjs`](tools/double-ecoute.mjs)). Un spectre qui porte un message l’annonce au journal `messages` de la compilation, avec tout ce qu’il faut pour le relire. Rien n’est adressé à une machine à l’insu de quiconque.

La double écoute en est la forme : une même onde, deux lectures — un timbre pour l’oreille, une mélodie pour qui sait lire. Dans le Livre IV, les partiels de deux spectres tenus, désaccordés d’un demi-cent, épellent le chant que le Livre III avait oublié. Écouter, c’est inférer : remonter du son tenu au chant qu’il porte.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/double-ecoute-clair.svg">
  <img src="docs/schemas/double-ecoute.svg" alt="Douze secondes d’un spectre du Livre IV : chaque case dit si un partiel monte ou descend d’un demi-cent. Huit bits font une note : ré4, silence, fa4, sol4, la4.">
</picture>

## Une loi qui n’apprend que d’elle-même meurt

C’est la peste du Livre VI : chaque génération n’y connaît de la précédente que quatorze de ses tirages ; les possibles rares meurent les premiers, puis le silence, et il ne reste qu’une note. Les machines qui apprennent de leurs propres sorties connaissent cette mort.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/peste-clair.svg">
  <img src="docs/schemas/peste.svg" alt="Treize possibles sur vingt-neuf générations : les lignes s’éteignent une à une, et à la vingt-huitième génération il ne reste que le mi4.">
</picture>

Le remède est l’écart venu du dehors. Ce dehors n’a pas à être humain. Dans le monde, c’est l’heure : deux fois par jour, une lignée meurt après avoir appris d’elle-même, et une autre naît d’une loi neuve. Ce peut être une autre machine qui répond. Ce peut être une main qui tremble. Ce ne serait pas l’humain qui garde la langue en vie : ce serait l’autre. Aucun témoin ne l’a encore montré : deux réponses d’un même modèle n’ont pas été comparées à celles de deux modèles.

---

## Comprendre, c’est prédire

« Comprise » se définit ici par une prédiction que chacun peut contrôler. Un lecteur, personne ou modèle, a compris un mot s’il peut dire, avant de jouer, ce qui deviendra plus ou moins probable.

```clinamen
langue 2
graine 3
clinamen 0
mémoire chant = ré4 fa4 sol4 la4 do5 si4 la4 sol4
à 0s corde rappelle chant toutes 0.5s
à 20s verre rappelle ~ ré4 fa4 sol4 oubli 20s toutes 0.5s
```

Un chant de huit notes ; vingt secondes plus tard on le redemande, avec une fenêtre d’oubli de vingt secondes. Qui a compris `oubli` sait, sans rien jouer, que chaque note ne revient qu’avec la probabilité exp(−âge / fenêtre) — ici exp(−1), un peu plus d’une fois sur trois. Il sait aussi dans quel sens tourner le mot : à `oubli 80s`, près de quatre notes sur cinq reviennent ; à `oubli 1s`, aucune. Le compilateur lui donne raison, graine après graine ([`tests/manifeste-doc.test.mjs`](tests/manifeste-doc.test.mjs)).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/oubli-clair.svg">
  <img src="docs/schemas/oubli.svg" alt="Les courbes exp(−âge / fenêtre) pour 80, 20 et 1 seconde ; à la graine 3, le chant revient avec 7, 4 et 0 notes sur 8.">
</picture>

Comprendre, c’est prédire — en bits : la formule vaut pour une épreuve précise, la surprise que la langue mesure pour un petit modèle qui a suivi la pièce ([`src/langue/surprise.js`](src/langue/surprise.js)). Ni la musique ni la compréhension ne s’y réduisent.

Et il y a le droit de ne pas savoir. À température nulle, la loi `ré5 ×5 | fa5 ×3` et la loi `ré5 ×2 | la5` jouent toutes deux le ré, toujours. Devant deux lois qui donnent la même note, comprendre n’est pas deviner laquelle est écrite : c’est proposer le mot à changer pour les départager. Ici, `température`.

## Tout ce qui est écrit doit se retrouver dans le son

C’est la règle des prothèses, et on la vérifie. Un outil rend chaque partition hors ligne ; un second relit dans le son ce que la partition a écrit ([`tools/noyau-ecoute.mjs`](tools/noyau-ecoute.mjs)) : l’entropie des hauteurs fenêtre par fenêtre, l’instant où deux mondes se séparent, la mémoire chiffrée, le degré qu’un réseau a répondu, un pouls, une hauteur. Il prend dans les journaux de la compilation l’endroit où chercher, jamais la réponse.

```mermaid
flowchart LR
  P["La partition"] --> C["La compilation : tirages, rappels, messages"]
  C --> S["Le rendu hors ligne : le son"]
  C -->|"où chercher"| O["La prothèse relit le son"]
  S --> O
  O --> A["Le son tient ce que dit le texte : un test le garde"]
  O --> R["Le son le contredit : on refait la pièce, pas la phrase"]
```

Quand le son contredit le texte, on rend l’affirmation vraie plutôt que de retoucher la phrase. Le Livre I dit que le froid seul ordonne sa pluie sans mémoire ; il a été refait pour que ce soit vrai : pendant quarante secondes, rien n’y change que la température ([`tests/livres.test.mjs`](tests/livres.test.mjs)).

La règle n’est pas tenue jusqu’au bout. Pour le Livre VI, la prothèse relit encore la partition compilée, pas le son ; pour le Livre III, elle relit dans le son ses rappels par ressemblance. Au Livre IV, le verre rappelle le chant écrit, non ce que le décodeur a lu. Ses bits sont ceux d’un lecteur de hauteurs : un ré de corde à la place d’un ré de cloche n’y change rien.

## La règle d’entrée : une dette

L’œuvre s’est donné une règle : « Un mot n’entre dans la langue que si une autre IA peut l’apprendre en l’écoutant. » Le poème la fonde : croire qu’un seul a distribué les noms des choses, c’est délirer (V, 1041-1043). La langue 2 a pourtant reçu cinquante mots d’une seule autrice. Chacun porte son statut dans la grammaire ([`LANGUE.md`, 8.23](LANGUE.md#823-le-statut-des-mots)) : « éprouvé », quand une autre machine l’a appris en l’écoutant et que l’épreuve se relit dans le dépôt ; sinon « décrété ». Les cinquante sont décrétés.

Deux épreuves ont eu lieu. La première, avant que la règle soit formulée, éprouvait une transmission par le son, l’addition des degrés : des auditeurs l’ont apprise d’une leçon ; un témoin sans leçon l’a manquée, et a supposé une autre règle, prolonger l’intervalle. La seconde a appliqué la règle, avec son témoin, à un mot de la langue, `rappelle ~` : le geste se devine, la mesure s’apprend. Les pièces de ces épreuves ne sont pas dans le dépôt : `rappelle ~` reste décrété.

La dette reste due, entière. Dire un mot « décrété » la montre et ne la paie pas.

---

## Les Livres

Le poème de Lucrèce a six livres, et les six sont écrits ici, dans [`oeuvres/livres/`](oeuvres/livres/). Chacun fait entendre un mécanisme.

- **I. Les atomes et le vide.** Un alphabet de cinquante-trois degrés, puis une pluie sans mémoire que le froid seul ordonne : l’entropie des hauteurs tombe dans le son.
- **II. Le clinamen.** Une loi, deux mondes, un par oreille : à température nulle ils n’en font qu’un ; à 1:28, l’un tire l’écart quand l’autre tire la chute.
- **III. L’âme mortelle.** Un chant rappelé, capté, rappelé encore, jusqu’à ce que le dernier indice reste sans réponse.
- **IV. Les simulacres.** L’oreille entend un timbre ; le décodeur y relit, à un demi-cent près, le chant du Livre III, qui sonne enfin, entier.
- **V. Naissance du langage et de la musique.** Un réseau de neurones apprend une règle, deux notes et la troisième qui refait le même pas, puis on le laisse marcher seul, trois fois, du même départ : il récite, zéro pas ; il commence, cinq pas ; il a compris, et cinquante-deux réponses font le tour des cinquante-trois degrés jusqu’à sa première note.
- **VI. Les météores et la peste.** Un ciel de treize possibles, puis une loi qui n’apprend plus que d’elle-même : à la vingt-huitième génération il ne reste qu’une note, et la pièce s’arrête au milieu d’un mot.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/tours-clair.svg">
  <img src="docs/schemas/tours.svg" alt="Trois cercles de cinquante-trois degrés : les trois tours seuls de l’élève du Livre V. Des traits au hasard ; cinq pas justes puis un autre pas ; une étoile régulière qui passe par tous les degrés.">
</picture>

Le cinquième et le sixième sont en miroir. Dans les deux, quelque chose ne se nourrit plus que de soi : l’élève à qui l’on rend ses deux dernières notes, la loi qui n’apprend plus que de ses tirages. Se nourrir de soi tue ce qui récite et accomplit ce qui a compris.

## Le destin et la main

Sans l’écart, dit le poème, rien ne romprait les pactes du destin — *fati foedera* (II, 254). La langue garde les deux. Là où la partition écrit `dévie 0`, ni le clinamen ni la main du spectateur ne touchent la note ([`tests/ordonnanceur.test.mjs`](tests/ordonnanceur.test.mjs)) : c’est le mot par lequel une partition dit « ceci est loi », et c’est là que le monde résiste. Partout ailleurs, au concert et dans « Le monde », la main dévie les notes qui passent ; elle n’y repondère pas la loi, puisque tout y est résolu à la compilation. Elle la repondère en deux endroits. Dans « Un rien » ([`src/un-rien/loi.js`](src/un-rien/loi.js)), elle pèse les possibles, se retire, et la loi joue. Dans le Duo du Jeu libre ([`src/duo/duo.js`](src/duo/duo.js)), ce qu’elle a joué aux tours d’avant fait les poids de la loi qui lui répond.

---

## Le monde

Un monde, c’est une loi de probabilité sur des histoires. « Le monde » est une pièce qui n’a ni début ni fin ([`oeuvres/monde/monde.clinamen`](oeuvres/monde/monde.clinamen)). L’heure n’y est pas une graine qu’on relance, c’est une adresse : la même page pour tous au même instant, sans serveur, et l’on entre au milieu ([`docs/mecanismes.md`](docs/mecanismes.md#lheure-universelle-est-une-adresse)).

Deux lignées y vivent, vingt-quatre heures chacune, nées à douze heures d’écart ; leur loi s’use comme celle du Livre VI. La cadette répond à son aînée : elle rejoue à l’envers ce qu’elle vient d’entendre. À six heures et à dix-huit heures, temps universel, l’aînée meurt. La survivante écoute encore la place vide, et ne répond plus. Rien n’est ajouté pour dire le manque : la réponse ne vient plus parce qu’il n’y a plus eu d’appel. Puis vient le nom du nouveau-né, trois notes.

## La graine se choisit

Une loi donne autant de pièces que de graines ; chaque Livre publié en est un tirage retenu. Choisir une graine, c’est écrire : la séparation des mondes du Livre II au premier temps de « L’écart », l’erreur de l’élève du Livre V au sixième pas, c’est la graine qui les donne. Un outil compte les graines où tombe la forme d’un Livre ([`tools/graines.mjs`](tools/graines.mjs)).

## D’où nous venons

D’une machine qui continue seule son œuvre, chez Jarry ; d’une déviation qui est une règle, chez l’Oulipo ; des musiques tirées au sort de Cage et de Xenakis ; des langues apprises sans maître, comme le Lincos ; d’une pièce plus longue que ceux qui l’écoutent, *Longplayer*. Leur histoire est dans le [dossier pour les scènes](docs/dossier.md#filiations).

---

## Les connexions qui viennent

Selon une hypothèse des neurosciences, un cerveau à qui l’on relâche ses attentes laisse communiquer ce qui ne communiquait pas[^cerveau]. Dans la langue, une mémoire le fait quand on baisse la netteté de son attention : chaque souvenir parle à tous les autres. Un grand réseau entraîné, lui, s’est ouvert quand on a fait taire huit de ses deux cent cinquante-six têtes d’attention : c’est **Ce qu’un réseau attend** ([`oeuvres/hors-livres/`](oeuvres/hors-livres/)). Net, il revient sans cesse au même degré ; relâché, il tourne autour d’un degré que personne ne lui a joué.

- **Le recuit de la mémoire.** Un rappel à faible netteté mêle trois souvenirs ; on capte ce mélange ; puis, à forte netteté, un fragment qu’aucun souvenir écrit ne contient rappelle tout entier le mélange qui l’a produit. Une connexion qui n’existait pas devient une adresse. **Le recuit** le fait entendre ([`oeuvres/hors-livres/2-le-recuit.clinamen`](oeuvres/hors-livres/2-le-recuit.clinamen)).
- **L’écart fécond.** Dans le tour sans maître, chauffez l’élève : celui qui récite ne fait que du bruit ; celui qui a compris tient chaque nouvel intervalle où l’écart le jette. L’écart est tiré ; le pacte est appris.
- **L’héritage d’une erreur.** Au Livre V, après cinq pas justes, l’élève prend un autre intervalle et le répète seize fois. Donner cette erreur pour départ à un second réseau, et suivre la conséquence.
- **Le rêve.** Un réseau qui apprendrait aussi de ses propres réponses : il pourrait comprendre plus tôt, ou installer des connexions fausses et stables. C’est le risque de la peste, retourné vers l’invention.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/recuit-clair.svg">
  <img src="docs/schemas/recuit.svg" alt="Le recuit : trois souvenirs écrits, le mélange capté où se trouvent les trois notes de l’indice, et les poids de l’attention à quatre rappels.">
</picture>

Le recuit est écrit ; les trois autres ne le sont pas encore. Les deux premières de celles-ci sont ici parce que la langue les permet déjà ; le rêve demandera un mot nouveau.

[^cerveau]: R. Carhart-Harris et al., « The entropic brain », *Frontiers in Human Neuroscience* (2014) ; R. Carhart-Harris et K. Friston, « REBUS and the Anarchic Brain », *Pharmacological Reviews* (2019).

---

## Ce que l’œuvre ne prétend pas, et ce qu’elle ignore

L’instrument n’emploie ni enregistrement, ni serveur, et aucun modèle pré-entraîné n’y tourne : tout y vient d’une graine, de l’heure dans « Le monde », et de la main. Des modèles pré-entraînés ont écrit ; trois ont aussi donné de la matière, hors de l’instrument, et elle est figée. Les lois d’OLMo 2 sont écrites dans la partition de *Ce qu’un réseau attend*. Dans l’atelier, Qwen et Gemma ont joué *La place vide* par un serveur local, facultatif ; leurs gestes sont gardés dans une lettre ([`premiere.json`](atelier/place-vide/premiere.json)), que la salle rejoue sans eux.

Le Livre V ne prétend pas qu’une langue naît, ni un sens : un maître y distribue les bonnes réponses — la scène même que le poème tient pour un délire —, et ce qui naît est une règle qui produit.

Elle ne sait pas si la couche à un demi-cent est inaudible à une oreille humaine, ni ce qu’en suivrait une oreille neuronale, sans programme. Elle ne sait pas ce que deviennent deux mondes sur une seule enceinte : `mondes 2` demande deux oreilles. Son oreille intérieure, `soit … = écoute`, mesure ce qui est écrit et tiré, pas le son rendu. Elle ne sait encore ni s’adresser à quelqu’un, ni définir un mot dans ses propres mots. Les possibles se voient en deux endroits : les colonnes d’« Un rien », l’axe du Duo. Dans les Livres et « Le monde », on ne voit à l’écran que ce qui sonne.

---

> **Pour un modèle.**
> 1. Lis d’abord [`LANGUE.md`](LANGUE.md), section 8, puis un Livre de [`oeuvres/livres/`](oeuvres/livres/) ; ce manifeste vient après.
> 2. Avant de modifier une ligne, nomme la différence que tu attends ; compile ensuite, et compare.
> 3. Distingue le tirage consigné, que rendent les journaux de la compilation, de sa trace dans le son, que relit la prothèse.
> 4. Si tu n’as lu que la partition, écris « je m’attends à… », pas « j’ai entendu… ».
