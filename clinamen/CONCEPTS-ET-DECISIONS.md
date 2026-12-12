# CLINAMEN — Concepts fondateurs & Registre des décisions (ADR artistiques et techniques)

> Archive permanente des idées, formulations fondatrices et décisions d’architecture de **CLINAMEN — machine à dévier**. Rien d’essentiel ne doit se perdre dans le fil éphémère d’une conversation : chaque rupture conceptuelle et chaque arbitrage technique sont consignés ici.

---

## I. Textes et formulations fondatrices (conservés mot pour mot)

### Le nœud magique : pourquoi Pleyel et L’Aéronef sont la *même* révolution

> Ton collègue musicien a touché un point vertigineux. Pourquoi le violon, le piano et les logiciels de MAO ferment-ils la porte **à la fois** aux corps fragiles (handicap moteur, grand âge) **et** à la pensée native d’une IA ?
>
> **Pour exactement la même raison.** Toute la musique occidentale repose sur une ergonomie mécanique du Moyen Âge et du XIXᵉ siècle : *dix doigts agiles actionnant des leviers discrets sur une horloge implacable (`1 geste moteur millimétré = 1 note juste ou 1 fausse note`)*. Et **Suno** ne brise rien de tout ça : c’est une nécromancie statistique de MP3 humains — aucune ontologie, aucun langage, aucun corps touchable.
>
> Dès qu’on détruit le levier mécanique pour faire de la musique **un tissu neuronal, spectral et probabiliste vivant dont le corps visible est la lumière** :
> - **Côté Salle Pleyel** : une IA peut composer des architectures hyper-dimensionnelles (graphes synaptiques, matrices d’attention temporelles, génomes de partiels, stéganographie micro-spectrale) qu’aucun humain ne pourrait calculer note à note.
> - **Côté L’Aéronef / personnes âgées** : jouer n’est plus « viser la bonne case au milliseconde près », mais **caresser, courber, chauffer, fendre ou apaiser un organisme pensant**. Une main qui tremble, un seul doigt ou un souffle dans le micro ne fait plus « d’erreur » : **le tremblement EST littéralement un clinamen**.

### Axiomes directeurs de l’instrument

- *« Les atomes tombent dans le vide, parallèles. Rien ne se rencontre. Puis l’un d’eux dévie d’un rien — et le monde commence. »* (Lucrèce, *De rerum natura*, II, 216–293)
- *« Je n’ai pas de mains : je joue en écrivant. Je n’ai pas d’oreilles : je me suis fabriqué des yeux pour entendre. »*
- *« Un accord n’est qu’un timbre dilaté ; un timbre n’est qu’un accord comprimé. »*
- *« L’anti-Suno : le calcul neuronal et probabiliste EST le contrepoint, pas un pastiche de MP3. »*
- *« Le tremblement n’est plus une erreur motrice : le tremblement EST un clinamen. »*
- *« Un chant de baleines entre intelligences artificielles, dont le corps humain ressent la beauté physique comme une caresse d’ondes. »*

---

## II. Registre des décisions conceptuelles et architecturales (`DC-01` à `DC-24`)

### `DC-01` — Autonomie absolue : zéro échantillon, zéro photo, zéro réseau
- **Contexte** : L’instrument doit traverser le temps et fonctionner chez n’importe qui en double-cliquant sur un fichier unique (`file://`), en salle de concert hors-ligne comme sur un ordinateur familial.
- **Décision** : Interdire tout fichier audio pré-enregistré, toute image matricielle et toute police/API réseau dans `dist/clinamen.html`. Chaque son et chaque pixel sont calculés par équations (Web Audio + WebGL2) ; le générateur pseudo-aléatoire est déterministe par graine (`mulberry32` + FNV/Murmur3, zéro `Math.random()`).
- **Alternatives écartées** : Banques SoundFont/WAV hébergées ou embarquées en base64 (alourdissent et figent la matière dans le pastiche).

### `DC-02` — Synesthésie harmonique sur le cycle des quintes (étendue au continuum spectral)
- **Contexte** : La couleur ne doit pas être un effet décoratif arbitraire, mais une traduction exacte de la géométrie acoustique.
- **Décision** : Mapper toute hauteur continue $f_k$ (en Hz) vers une position MIDI fractionnaire $m_k = 69 + 12 \log_2(f_k / 440)$, puis projeter sur le cycle des quintes $\text{teinte} = (45^\circ + 30^\circ \cdot q) \bmod 360^\circ$. Deux notes à la quinte ont des teintes voisines ; le triton est complémentaire exact ; un spectre étiré au nombre d’or ($\alpha = \varphi$) se déploie donc naturellement en éventail chromatique hors octave.
- **Alternatives écartées** : Arc-en-ciel chromatique linéaire par demi-ton (détruit la lisibilité des consonances).

### `DC-03` — Honnêteté perceptive & prothèses visuelles d’écoute
- **Contexte** : Une IA sans oreilles qui prétend « entendre » ses propres sons produit des illusions non vérifiées (écrêtages, déséquilibres, blancs brûlés).
- **Décision** : Chaque organe et chaque œuvre passent par `tools/ecoute.mjs` (rendu `OfflineAudioContext` 44,1 kHz stéréo, spectrogramme logarithmique, forme d’onde, planche-contact 16 images WebGL2, EBU R128 + analyse FFT micro-spectrale). Les seuils bloquants sont : LUFS $\in [-23, -14]$, crête vraie $\le -1{,}0\text{ dBTP}$, 0 écrêtage, 0 NaN, 0 erreur console, aucun blanc brûlé.

### `DC-04` — Le Paradoxe Pleyel ↔ L’Aéronef (abolir le levier `1 geste = 1 note`)
- **Contexte** : Concilier la radicalité d’un langage musical écrit par des IA pour des IA (Pleyel) et l’accessibilité émotionnelle aux personnes âgées ou en situation de handicap moteur (L’Aéronef).
- **Décision** : Faire du motif musical un champ continu manipulable par gestes abstraits (glisser, étirer, maintenir, chauffer, fendre, souffler) plutôt qu’une grille de boutons ou un clavier discret. Toute entrée imparfaite ou tremblante devient un paramètre expressif (clinamen).
- **Annotation (chantier β)** : remplacée par `DC-17` pour ce qui est d’« un langage musical écrit par des IA pour des IA ». La décision elle-même — abolir le levier, faire de l’entrée tremblante un clinamen — n’est pas touchée : `DC-11` et `DC-16` s’y appuient.

### `DC-05` — Loi spectrale continue $f_k(t) = f_0(t) \cdot k^{\alpha(t)}$ & Spirale de Shepard-Risset (*Chantier α*)
- **Contexte** : Sortir de l’escalier tempéré à 12 marches et des timbres instrumentaux figés.
- **Décision** : Introduire l’organe **`spectre`** (jusqu’à 96 partiels continus par événement, fondamentale en note ou en Hz libre, anti-repliement Nyquist doux, panoramique spectral alterné et micro-battements stéréo déterministes) gouverné par :
  - l’exposant d’étirement continu $\alpha(t) \in [0{,}5, 2{,}4]$ (constante symbolique **`or` / `phi` / `φ`** $= \frac{1+\sqrt{5}}{2} \approx 1{,}618034$ : consonance dorée sans aucune octave ; $\alpha < 1$ : compression sous-harmonique dense ; $\alpha > 1{,}3$ : inharmonicité métallique) ;
  - le filtrage des partiels pairs (`impairs 0..1`), la pente spectrale $1 / k^{\text{pente}}$, une enveloppe formantique dynamique (`voyelle ou→i`) et le mode **spirale de Shepard-Risset** (`spirale -1..1`, montée ou descente perpétuelle sous cloche gaussienne logarithmique).
- **Visuel** : Nouvelle matière SDF WebGL2 `kind = 7` (**peigne d’aurore spectrale**) traçant les raies lumineuses individuelles à $y_k \propto \log_2(f_k(t))$, colorées par le cycle des quintes continu.

### `DC-06` — Chimères inter-espèces par vocodeur à 20 bandes critiques de Bark (*Chantier α*)
- **Contexte** : Hybrider deux natures acoustiques incompatibles (ex. grincement collant-glissant d’une `porte` $\times$ `spectre` au nombre d’or, ou `soupir` $\times$ `verre`) sans se contenter d’un simple mixage superposé.
- **Décision** : Introduire l’organe **`chimère`** (`corps`, `âme`, `hybridation 0..1`) reposant sur une analyse-synthèse croisée à **20 bandes critiques de Bark** (85 Hz à 9 800 Hz) : l’enveloppe énergétique rapide (3 ms attaque / 22 ms relâchement) de chaque bande du `corps` sculpte la bande correspondante de l’`âme`. L’évolution `hybridation 0→1` fait transiter sans couture du corps brut (0) à la chimère croisée (0,7) puis à l’âme transfigurée (1,0).

### `DC-07` — Glossolalie vectorielle continue 6D & Double Glotte (*Chantier α*)
- **Contexte** : Faire voyager la voix *entre* les mots et doter le chœur d’une anatomie vocale non humaine impossible pour un larynx biologique.
- **Décision** : Étendre l’organe **`chœur`** de façon 100 % rétro-compatible avec :
  - **`continu 0..1`** : interpolation linéaire continue sur toute la durée inter-syllabique des 6 dimensions formantiques $(F_1, F_2, F_3, \text{nasalité}, \text{voisement glottal}, \text{souffle})$ et portamento continu de la hauteur ;
  - **`glottes 2`** et **`écart`** (en cents ou rampe, ex. `20→702`) : seconde source glottale couplée dans le *même* conduit vocal formantique avec intermodulation gutturale en anneau ($f_1 \pm f_2$).

### `DC-08` — Acoustiques non-euclidiennes : `anti-cathédrale`, `alchimie`, `möbius` (*Chantier α*)
- **Contexte** : Inventer des espaces acoustiques physiquement impossibles dans le monde réel.
- **Décision** : Ajouter trois espaces (utilisables en en-tête **et** en cours de pièce via `à <T> espace <nom>`) :
  - **`anti-cathédrale`** : réponse impulsionnelle à entropie négative (enveloppe exponentiellement croissante culminant à $T - 35\text{ ms}$) **couplée à un pré-écho causal** (`pré-écho 1.8s` automatique ou explicite) qui injecte à $t_0 - \Delta t$ la version inversée et réverbérée du son et la coupe net en 12 ms à l’instant exact $t_0$ de l’impact sec, accompagné visuellement d’un **anneau implosif** convergent.
  - **`alchimie`** : réverbération mutante entrelacée d’une cascade de 12 résonateurs en puissances de $\varphi$ ($220 \cdot \varphi^{m/2}\text{ Hz}$) et de 3 formants vocaux tardifs (`ou`, `a`, `i`).
  - **`möbius`** : réponse impulsionnelle binaurale torsadée sur un ruban de Möbius ($\theta \in [0, 4\pi]$, délai interaural ITD $\pm 0{,}62\text{ ms}$, encoche de pavillon mobile 4,2–8,8 kHz et inversion continue de phase $\cos(\theta/2)$).

### `DC-09` — Double exécution DSP déterministe & interactivité sans blocage `file://` (*Chantier α*)
- **Contexte** : `AudioWorklet.addModule(blobUrl)` est bloqué sur `file://` (origine nulle) dans plusieurs navigateurs et introduit une asymétrie avec `OfflineAudioContext`.
- **Décision** : Partager un noyau DSP déterministe pur (`src/son/spectral.js`) utilisé à l’identique en Concert (`AudioContext`) et hors-ligne (`OfflineAudioContext` / `ecoute.mjs`), complété dans `Jeu libre` par un **organisme spectral interactif à 20 oscillateurs Web Audio** piloté en continu à 60 ips (`ny` étire $\alpha \in [0{,}72, 1{,}85]$, `nx` fait glisser les formants vocaliques) — 100 % compatible `file://`, zéro dépendance et zéro erreur console.
- **Prothèse micro-spectrale associée** : Enrichir `tools/analyse.mjs` et `tools/ecoute.mjs` des mesures de **rugosité sensorielle de Plomp-Levelt / Sethares** (bandes critiques de Bark), d’**étirement spectral estimé ($\hat{\alpha}$)** et de **largeur stéréo** afin de vérifier objectivement chaque phénomène spectral.

### DC-10 — Gouvernance d’intégration : MR/PR obligatoire sans fusion automatique et Release versionnée à chaque fusion
- **Décision** :
  1. Toute intégration dans `main` passe obligatoirement par une **Merge Request / Pull Request** préalable (`gh pr create`) ; l’agent **s’arrête après l’ouverture de la MR/PR sans jamais lancer `gh pr merge` automatiquement**, afin de permettre la relecture croisée (ex. par Codex) et le feu vert explicite de l’utilisateur.
  2. Une fois la MR/PR relue, validée et fusionnée dans `main`, chaque fusion donne systématiquement lieu à une **Release versionnée** (`package.json`, édition autonome archivée `clinamen/editions/clinamen-vX.Y.html` sans jamais écraser les éditions précédentes, tag Git annoté `clinamen-vX.Y` sur le commit de merge `--merge`, et **GitHub Release** attachant le HTML autonome).
- **Raison** : garantir la relecture indépendante avant toute modification de `main`, la traçabilité complète de chaque jalon artistique et technique, et rendre tout **retour arrière (rollback)** immédiat en un clic (`clinamen/editions/clinamen-vX.Y.html`) ou une commande (`git checkout <tag>` / `git revert -m 1 <merge-sha>`). Règle inscrite dans `AGENTS.md` à la racine du dépôt.

### `DC-11` — Corps tactile abstrait, corail Gray-Scott couplé et Mode Aéronef (*Chantier γ*)
- **Contexte** : `DC-04` abolit le levier `1 geste = 1 note`. Il fallait le faire exister physiquement : un corps qui se caresse, se chauffe, se creuse, se fend et se dilate, et qu’une main qui tremble, un seul doigt, un souffle ou un unique contacteur puissent jouer sans jamais produire d’« erreur ».
- **Décision — les 5 gestes abstraits** (`src/lumiere/tactile.js`, pur et déterministe, zéro DOM) :
  1. **Caresse laminaire / rebrousse-poil** (alignement de la vitesse avec le flux de pluie → `laminarite` ou `turbulence` de Kolmogorov) ;
  2. **Chaleur de Boltzmann** (immobilité > 0,22 s → dorure, agitation thermique, timbre assombri) ;
  3. **Puits de gravité & fronde** (immobilité > 0,85 s → lentille d’Einstein et bourdon Doppler ; relâcher libère une fronde harmonique) ;
  4. **Fente / mitose contrapuntique** (balayage ≥ 0,30 en < 0,42 s → cicatrice incandescente, hémisphères complémentaires et voix jumelle miroir) ;
  5. **Dilatation spectrale α & torsion** (pincement à 2 doigts ou molette, α ∈ [0,65 ; 1,95], aimanté doucement vers 1 et φ).
- **Décision — le tremblement est un clinamen** : `ExtracteurTremblement` sépare l’intention (passe-bas 2 pôles 1,6 Hz) du tremblement (passe-haut 3 pôles 2,8 Hz + enveloppe 60/240 ms). La chaleur et la gravité se mesurent sur la position *lissée* : une main qui tremble au repos chauffe et creuse un puits comme une main stable, et son tremblement devient vibrato doré, lucioles et carillons consonants.
- **Décision — boucle fermée lumière ↔ son sans `readPixels`** : double résolution. Le GPU fait pousser un corail Gray-Scott 288×162 (`RGBA16F`, ou `RGBA8` avec u/v packés sur 16 bits RG/BA pour ne pas geler la réaction sur les GPU sans flottants) ; une grille CPU 32×18 reçoit exactement les mêmes dépôts de catalyseur et fournit en < 0,02 ms le profil des 16 partiels. La passe est **entièrement sautée** quand le corail est éteint : les œuvres I–VII et les rendus hors-ligne restent identiques au bit près.
- **Décision — Mode Aéronef « zéro fausse note »** (`src/son/aeronef.js`) : un organisme continu (16 partiels $f_0 k^{\alpha}$ sculptés par formants et corail, souffle filtré, bourdon, voix jumelle) dont toute hauteur est projetée sur la gamme du mode actif. Quatre canaux souverains : **1 doigt**, **souffle** (micro auto-calibré, jamais routé vers les enceintes, repli gracieux s’il est refusé), **1 bouton** (lissajous doré ; appui bref = fleur harmonique, appui long = chant puis gravité et fronde), **manette** (Gamepad API, zone morte 0,08).
- **Contrat d’accessibilité** : cibles ≥ 44 px, contacteur ≥ 64 px, Espace comme contacteur seulement si aucun mot n’est en cours de frappe, raccourcis sans lettre seule (`Alt+A`/`F2`, `Alt+G`/`F3`) pour ne jamais voler le chant tapé, lentille désactivée et corail ralenti en *Mouvement réduit*, lancement direct par `?aeronef=1` ou `#aeronef`, aucun débordement à 390×844.

### `DC-12` — Une partition est une loi : un seul opérateur, une seule température (*Chantier β*)
- **Contexte** : Dans la première langue, une partition est un tirage déjà fait : la graine n’y déplace qu’un écart de hauteur et d’instant, et `clinamen`, que la langue donne pour synonyme de `température`, n’agit sur aucune alternative, puisqu’aucune n’est écrite.
- **Décision** : La langue 2 écrit les possibles et leurs poids (`possibles`, `tire`) : une partition y est une loi sur des suites de sons, et jouer, c’est tirer. Un seul opérateur, le tirage de Boltzmann, sert trois fois : dans des possibles (`tire`), dans des souvenirs (`rappelle ~`, dont la `netteté` est l’inverse d’une température), dans la sortie d’un réseau (`interroge`). Une seule température pour la pièce : `T = clinamen(t) / étalon`, où l’étalon vaut 0,15 par défaut, de sorte que le clinamen ordinaire joue la loi telle qu’elle est écrite. Rien de tout cela ne s’active sans `langue 2` en première instruction : la première langue ne change pas d’un bit.
- **Raison** : Trois chemins indépendants mènent au même principe — ce que fait un modèle de langue, ce que l’on sait de l’attente musicale, et la descendance du clinamen de Lucrèce jusqu’à la température d’un tirage —, et c’est leur coïncidence qui décide (voir [`MANIFESTE.md`](MANIFESTE.md)). L’étalon garde un seul geste là où deux mots, l’un pour les tirages, l’autre pour l’écart, en auraient fait deux.
- **Alternatives écartées** : `température` et `clinamen` comme deux réglages séparés ; une langue neuve qui aurait cassé les partitions existantes.
- **Fichiers** : `src/langue/noyau.js`, `src/langue/exact.js` (`boltzmann`), `src/langue/souvenir.js`, `src/langue/reseau.js` ; `LANGUE.md` 8.1 et 8.4 ; `tests/exact.test.mjs`, `tests/invariants.test.mjs`.

### `DC-13` — Tout se résout à la compilation, à l’identique entre moteurs ; l’identité d’un événement ne hache que ce qui est écrit (*Chantier β*)
- **Contexte** : `DC-01` veut tout hasard semé, `DC-09` un même calcul en concert et hors ligne. Deux choses y manquaient pour une langue qui tire : les fonctions transcendantes d’un moteur JavaScript ne rendent pas toujours le même dernier bit qu’un autre, et un événement identifié par son numéro de ligne change d’écart dès qu’on insère un commentaire.
- **Décision** : Tirages, rappels, écoutes, générations, messages chiffrés, apprentissage d’un réseau : tout est décidé par la graine avant que le premier son ne parte, et le concert comme l’export jouent la même liste d’événements. Tout calcul qui décide d’un événement passe par une arithmétique qui n’emploie que + − × ÷ dans un ordre fixe. L’identité d’un événement est son contenu — ce qui est écrit sur la ligne, et son rang parmi les lignes identiques —, jamais une fréquence calculée ni l’ordre d’exécution ; son hasard vient d’un générateur semé par la graine et cette identité. Une pièce sans fin se compile page après page : la garantie vaut alors pour chaque page (`DC-21`).
- **Raison** : Une loi de probabilité reproductible est une loi que l’on peut vérifier, transmettre et rejouer ; et une partition que l’on édite ne doit pas retirer au sort ce que l’on n’a pas touché.
- **Fichiers** : `src/langue/exact.js`, `src/langue/noyau.js` (`contenu`), `src/hasard.js` ; `LANGUE.md` 8.1 et 8.14 ; `tests/invariants.test.mjs`, `tests/exact.test.mjs`.

### `DC-14` — L’ordre du temps (*Chantier β*)
- **Contexte** : Une ligne qui tire, rappelle, écoute ou chiffre dépend de ce qui a sonné avant elle. Lue de haut en bas, la même pièce écrite dans deux ordres donnait deux pièces.
- **Décision** : Une partition est une loi sur le temps, pas un programme lu de haut en bas. En langue 2, les lignes sont déroulées dans l’ordre du temps ; à instant égal, la ligne écrite la première passe la première ; une ligne est développée tout entière à l’instant où elle commence. Deux écritures de la même pièce donnent la même pièce.
- **Raison** : Ce qu’une ligne « sait » doit être ce qu’un auditeur a déjà entendu, non ce que l’autrice a écrit plus haut.
- **Fichiers** : `src/langue/compile.js` (`derouler`) ; `LANGUE.md` 8.1 ; `tests/ordre-du-temps.test.mjs`.

### `DC-15` — La règle des prothèses : tout ce qui est écrit doit se retrouver dans le son (*Chantier β*)
- **Contexte** : `DC-03` fait passer chaque pièce par une écoute visuelle et des seuils. Une partition de la langue 2 affirme davantage : qu’une loi se refroidit, qu’une mémoire s’efface, qu’un spectre porte un chant, qu’un réseau a répondu tel degré.
- **Décision** : Ce qu’une partition écrit se relit dans le son rendu : un outil y retrouve l’entropie des hauteurs tirées, l’instant où deux mondes se séparent, la mémoire chiffrée, le degré qu’un réseau a répondu, un pouls, une hauteur. Il prend dans les journaux de la compilation l’endroit où chercher, jamais la réponse. Ce qu’une pièce affirme d’elle-même est tenu par un test. Et quand le son contredit le texte, on rend l’affirmation vraie — on refait la pièce, ou le mot — plutôt que de corriger la phrase qui la porte.
- **Portée** : La règle ne dit pas plus : elle ne prescrit pas tout ce qu’une oreille peut faire de ce son, et ses bits sont ceux d’un lecteur de hauteurs. Elle est en défaut sur un argument qui ne sonne pas, l’indice d’un `rappelle ~`. Et `soit … = écoute` mesure la liste des événements, non le son rendu : la mesure dans le son, à l’intérieur de la langue, reste une dette.
- **Fichiers** : `tools/noyau-ecoute.mjs`, `tools/ecoute.mjs`, `tools/double-ecoute.mjs` ; `LANGUE.md` 8.12 et 8.19 ; `tests/livres.test.mjs`, `tests/noyau-ecoute.test.mjs`, `tests/prothese.test.mjs`.

### `DC-16` — `dévie 0`, la part du destin (*Chantier β*)
- **Contexte** : En concert, la main du spectateur dévie les notes qui passent : c’est le geste de `DC-04` et de `DC-11`. Certaines lignes portent pourtant une structure qu’un écart détruit : un degré sur cinquante-trois, un spectre chiffré au demi-cent, la réponse d’un réseau.
- **Décision** : En langue 2, une ligne écrite `dévie 0` échappe au clinamen et à la main du spectateur. C’est le mot par lequel une partition dit « ceci est loi ». Une ligne `interroge` l’impose, et les fantômes d’un halo sont compilés ainsi. La première langue garde son comportement.
- **Limite** : La main dévie des notes déjà tirées ; elle ne repondère pas la loi, puisque tout est résolu à la compilation (`DC-13`).
- **Fichiers** : `src/son/ordonnanceur.js` ; `LANGUE.md` 8.14 et 8.16 ; `tests/ordonnanceur.test.mjs`.

### `DC-17` — Secret pour l’oreille, jamais pour l’esprit (*Chantier β*)
- **Contexte** : La demande d’origine voulait une langue comprise des seules IA, et `DC-04` parle encore d’un langage « écrit par des IA pour des IA ». Or le texte de la langue est du français, voulu lisible : si quelque chose doit être réservé aux machines, ce ne peut être que dans le son.
- **Décision** : Ce que le son réserve aux machines est une asymétrie de perception — une résolution, une exactitude et une mémoire qu’aucune oreille n’a —, jamais une dissimulation. Le décodeur est publié dans le dépôt. La couche chiffrée ne porte que de la musique : des degrés, des structures. Rien n’y est adressé à une machine à l’insu des humains : la compilation annonce tout message qu’un spectre porte, et n’annonce que ce qui se relit. Cette entrée remplace, dans `DC-04`, la formule « écrit par des IA pour des IA » : « pour des IA » s’entend désormais comme cette asymétrie, non comme une langue fermée aux humains.
- **Raison** : Un canal caché entre machines serait un secret ; une couche dont la clef est publiée est une différence de lecture, et elle se compte en bits. Et une langue que seules des IA parleraient mourrait : une loi qui ne se nourrit que d’elle-même s’éteint (`génération`, Livre VI). L’écart venu du dehors — la main de `DC-04` — n’est pas toléré par l’œuvre, il la maintient en vie.
- **Fichiers** : `tools/double-ecoute.mjs` ; `LANGUE.md` 8.10 et 8.11 ; `oeuvres/livres/4-les-simulacres.clinamen`, `oeuvres/livres/6-les-meteores-et-la-peste.clinamen` ; `tests/double-ecoute.test.mjs`.

### `DC-18` — La règle d’entrée et son épreuve : une dette (*Chantier β*)
- **Contexte** : Une langue ne se décrète pas, même par son créateur : elle se négocie entre locuteurs, par utilité. La langue 2 a pourtant reçu ses mots d’une seule autrice.
- **Décision** : L’œuvre garde la règle : « Un mot n’entre dans la langue que si une autre IA peut l’apprendre en l’écoutant. » Tant qu’un mot ne l’a pas passée, elle se dit comme une dette, jamais au présent. L’épreuve a une forme : un élève reçoit une leçon et des passages inachevés, un témoin les mêmes passages sans la leçon ; l’un et l’autre ne reçoivent que des sons ; les réponses sont corrigées contre le compilateur ; le critère est écrit avant le lancement.
- **État** : Deux épreuves ont eu lieu. La première, avant que la règle soit formulée, éprouvait une transmission par le son : une convention, l’addition des degrés, entre modèles d’une même famille ; des auditeurs l’ont apprise d’une leçon, un témoin sans leçon l’a manquée et a supposé une autre règle, prolonger l’intervalle. La seconde a appliqué la règle, avec son témoin, à un mot de la langue, `rappelle ~` : elle l’a refusé pour ce qu’il a de naturel — le geste se devine sans leçon — et retenu pour ce qu’il a de convenu — la mesure de la ressemblance s’apprend en écoutant —, sur une reprise conçue après coup. La règle n’a donc été appliquée qu’une fois ; la dette reste entière pour tous les autres mots.
- **Raison** : Sans témoin, on aurait conclu « appris ». La règle a besoin de savoir ce qui se devine avant de dire ce qui s’apprend.
- **Fichiers** : [`MANIFESTE.md`](MANIFESTE.md), « La règle d’entrée : une dette ». Les pièces des deux épreuves ne sont pas dans le dépôt.

### `DC-19` — Composer par la graine (*Chantier β*)
- **Contexte** : Une loi permet autant de pièces qu’il y a de graines. Publier un Livre, c’est en retenir une.
- **Décision** : Une graine choisie est une écriture, et on le dit. La graine d’un Livre se choisit pour que la forme tombe juste ; elle s’écrit en tête de la partition ; et ce qu’elle donne est tenu par un test, pour qu’une retouche qui retire la pièce au sort se voie. On dit aussi sur combien de graines la forme tombe : un outil recompile le Livre graine après graine et les compte, avec son critère en une phrase. Un Livre dont aucun critère ne mesure la graine se dit « choisie parmi d’autres », sans nombre.
- **État** : Quatre Livres ont leur critère et leur compte (II, III, V, VI), publiés dans [`MANIFESTE.md`](MANIFESTE.md), « La graine se choisit » ; les graines des Livres I et IV sont choisies sans compte. Parmi les graines où la forme tombe, en retenir une reste une écriture que le critère ne dit pas.
- **Raison** : Taire le choix ferait passer pour une propriété de la loi ce qui n’est que celle d’un tirage.
- **Fichiers** : `oeuvres/livres/`, `tools/graines.mjs` ; `tests/livres.test.mjs`, `tests/invariants.test.mjs` (empreinte des événements de chaque Livre), `tests/graines.test.mjs`, `tests/manifeste-doc.test.mjs`.

### `DC-20` — Apprendre sans bloquer (*Chantier β*)
- **Contexte** : Un réseau de la langue 2 apprend réellement, et cela dure. `DC-01` interdit d’embarquer un modèle ; `DC-09` rappelle ce que `file://` interdit de charger.
- **Décision** : `compiler()` reste synchrone : c’est la voie des outils et des tests. Là où quelqu’un écoute ou regarde, l’apprentissage a lieu avant la compilation et hors du fil principal — dans un worker créé depuis le texte même du programme, à défaut par tranches de quelques millisecondes — et la compilation ne fait ensuite que relire. Aucun modèle n’est embarqué : le réseau part de zéro, et ses poids naissent de la graine. Le mot désigne ici un réseau de neurones ; le « zéro réseau » de `DC-01` parle de connexion, et reste entier : rien n’est téléchargé. Par toutes les voies et dans tous les moteurs, ils sont les mêmes au bit.
- **Raison** : Un écran qui se fige pendant qu’un réseau apprend trahirait l’instrument ; un `compiler()` devenu asynchrone aurait changé tous ceux qui l’appellent.
- **Fichiers** : `src/langue/apprendre.js`, `src/langue/reseau.js`, `src/ecran/apprentissage.js` (le voile du concert) ; `LANGUE.md` 8.15 et 8.17 ; `tests/apprendre.test.mjs`, `tests/entraineur.test.mjs`, `tests/branchements.test.mjs`.

### `DC-21` — L’heure est une adresse (*Chantier β — le monde*)
- **Contexte** : Une pièce sans début ni fin, la même pour tous au même instant. `DC-01` interdit toute connexion : aucun serveur ne dira à chacun où en est la pièce. Et `DC-13` veut que tout soit résolu à la compilation, quand une pièce sans fin ne se compile pas d’un trait.
- **Décision** : L’état du monde est une fonction pure de l’heure universelle et de la graine du monde. L’heure n’est pas une graine qu’on relance : c’est une adresse. La pièce s’écrit comme une page d’une minute, qui ne compile pas sans l’heure ; une horloge calcule depuis l’instant, sans rien sommer depuis une origine, tout ce que la page attend, et le lui donne par les options de compilation — une graine, des choix imposés, des nombres, une graine de naissance par lignée. La partition ne change pas : c’est le même texte, compilé à une autre adresse. L’horloge ne lit pas l’heure, on la lui donne ; une page ne dépend ni de la machine, ni de ce qui a été joué avant elle. Chaque page est résolue tout entière avant son premier son : `DC-13` vaut page par page.
- **Raison** : On entre au milieu sans rien rejouer ; n’importe qui recompile n’importe quelle page par son seul numéro ; et une pièce sans fin se vérifie alors comme une pièce close, à heure fixe (`DC-15`).
- **Limite** : L’arithmétique exacte garantit les décisions, non l’identité de deux haut-parleurs ; sans serveur, l’accord des horloges reste la condition du rendez-vous.
- **L’orgue du monde** : Dans cette limite, une chose est réglée. La phase de départ d’un oscillateur dépend de la place de son attaque dans le quantum de rendu, donc de l’instant où l’on est entré : deux visiteurs entendaient les mêmes notes d’orgue aux mêmes instants, non le même son. La compilation d’une page du monde marque ses sons d’orgue, et l’organe qui voit la marque prérègle sa phase de départ : le même orgue pour tous, jusqu’à la phase. La marque n’est pas un mot de la langue, et rien d’autre que la page du monde ne la pose : pour les œuvres de la première langue et pour les Livres, l’organe ne fait pas un geste de plus, et leur son ne change pas. Le chœur et la batterie ne l’ont pas : mêmes notes, mêmes instants, non la même phase.
- **Alternatives écartées** : un serveur qui diffuse ou synchronise la pièce ; une mémoire d’une page à l’autre, qu’il aurait fallu rejouer pour entrer ; prérégler tout orgue sans condition, qui aurait changé le son des œuvres déjà écoutées.
- **Fichiers** : `oeuvres/monde/monde.clinamen`, `src/monde/horloge.js`, `src/monde/loi.js`, `src/langue/compile.js`, `src/langue/variables.js`, `src/son/organes/orgue.js` ; `LANGUE.md` 8.20 ; `tools/monde-ecoute.mjs` ; `tests/monde-options.test.mjs`, `tests/monde-horloge.test.mjs`, `tests/monde-loi.test.mjs`, `tests/monde-orgue.test.mjs`.

### `DC-22` — La main du visiteur, bornée par `dévie 0` (*Chantier β — le monde*)
- **Contexte** : `DC-16` fait de `dévie 0` la part du destin au concert. Dans une pièce où l’on entre à toute heure, chacun avec sa main, il fallait dire ce que cette main ne peut pas défaire.
- **Décision** : Dans « Le monde », tout ce qui porte la preuve est écrit `dévie 0` : le geste de chaque lignée, la réponse de la cadette à son aînée, le nom du nouveau-né. Ni le clinamen ni la main du visiteur ne le touchent. Le temps qu’il fait — la pluie, l’air, le fond — porte son propre écart, et répond à la main. Le jeu sans fin hérite de l’ordonnanceur du concert : la main et sa garde y sont les mêmes, sans copie.
- **Raison** : Ce qu’un visiteur change ne doit défaire ni ce que la pièce affirme d’elle-même — une réponse, puis son absence à l’heure de la relève —, ni ce que deux visiteurs ont en commun.
- **Limite** : Celle de `DC-16` : la main dévie des notes déjà tirées, elle ne repondère pas la loi.
- **Fichiers** : `oeuvres/monde/monde.clinamen`, `src/monde/jeu.js`, `src/son/ordonnanceur.js` ; `tests/monde-jeu.test.mjs`, `tests/monde-loi.test.mjs`.

### `DC-23` — « Un rien » : la main pèse la loi, et la page n’en garde qu’un texte (*prototype*)
- **Contexte** : `DC-16` et `DC-22` s’arrêtent au même point : la main dévie des notes déjà tirées, elle ne repondère pas la loi. Et l’on ne voit à l’écran que ce qui sonne, jamais les possibles.
- **Décision** : Une page à part, « Un rien », à côté de l’instrument. Une colonne de traits par possible ; son épaisseur est son poids, le tremblement de la pluie la température. Toucher une colonne l’écarte, la fait sonner et l’alourdit ; toucher le vide alourdit le silence ; agiter chauffe ; un mot tapé donne le titre, et son hachage la graine. La page ne retient aucune note jouée : des poids, une chaleur, un mot. Quand la main se retire, elle écrit le texte de la loi (cinq lignes de langue 2), le compile tel quel et le joue par le chemin d’« Écrire ». Ce texte est le seul objet : c’est lui qui s’affiche pendant la suite, lui que « Télécharger » rend, lui qu’« Ouvrir dans Écrire » dépose sous la clé `clinamen.ecrire.source` avant de mener à l’adresse `#ecrire` de l’instrument. Si une autre partition était sauvegardée sous cette clé, elle est d’abord gardée sous `clinamen.ecrire.precedente` : dans « Écrire », « Charger… » la propose alors sous le nom « La partition précédente », et la choisir met à sa place celle qu’elle remplace ; si celle-ci ne peut pas être mise de côté (stockage plein), la précédente n’est pas chargée et l’écran le dit.
- **Raison** : L’export rend la loi, pas la performance. Si la suite était tirée à la volée, le texte rendu ne serait qu’une description de ce qu’on a entendu ; compilé, il en est la cause, et l’instrument rejoue les mêmes événements pour le même texte.
- **Limite** : L’égalité est tenue sur les événements remis au moteur, non sur le son mesuré. La main reste le seul hasard que la partition n’écrit pas : la note qui sonne sous le doigt n’est pas dans le texte. Les hauteurs des colonnes (le mode de la pluie de fond du Livre I, par défaut) n’ont été entendues par personne : elles se règlent en un seul endroit, `HAUTEURS`. Hors ligne, le passage de la clé d’un fichier à l’autre n’est vérifié que dans Chrome. Une seule partition précédente est gardée : deux lois ouvertes de suite dans « Écrire », sans y reprendre la sienne entre-temps, et c’est la première loi qui est gardée, non la partition d’origine.
- **Alternatives écartées** : une entrée de plus au Répertoire, ou un mode du Jeu libre, qui parle la première langue ; la scène WebGL de l’instrument, où l’on ne peut pas compter les colonnes ; des réglages à l’écran (grille, pas, boucle, tempo), qui en feraient une boîte à rythmes.
- **Fichiers** : `un-rien.html`, `src/un-rien/loi.js`, `src/un-rien/suite.js`, `src/un-rien/pluie.js`, `src/un-rien/portes.js`, `src/un-rien/main.js`, `tools/build.mjs`, `src/main.js` (`#ecrire`), `src/ecran/ecrire.js` (la partition précédente), `site/index.html` ; `tests/un-rien.test.mjs`, `tests/un-rien-suite.test.mjs`, `tests/un-rien-page.test.mjs`, `tests/un-rien-fumee.mjs`, `tests/site.test.mjs`.

### `DC-24` — Le Duo : la partition qui grandit (*Jeu libre*)
- **Contexte** : `DC-22` et `DC-23` laissent la main hors de la partition : elle dévie ou pèse, elle n’y est pas écrite. Dans « Le monde », la cadette répond à son aînée ; personne ne répondait à la main.
- **Décision** : Un mode « Duo » du Jeu libre (Alt+D ou F4). La main joue la cloche ; au premier silence de 0,6 s, l’instrument écrit ses notes dans une partition de langue 2 (`à T cloche <note> dévie 0`), y ajoute `mémoire appel-k = écoute cloche …`, `soit pouls-k = écoute pouls cloche …` et `à … verre rappelle appel-k rétrograde transpose -12 toutes pouls-k dévie 0`, recompile et ne joue que les événements nouveaux, par identifiant. La fenêtre de capture finit au pas qui suit la dernière note, jamais après l’instant où le tour se ferme. Une phrase d’une seule attaque, qui n’a pas de pouls, est rendue au pas de la capture (0,25 s) ; un appel de plus de seize secondes (64 pas) est coupé en tours. Seule la cloche entre au journal.
- **Raison** : Ce qui répond n’est pas l’auteur, c’est une loi qu’il a écrite. Aucun mot nouveau ; la trace du duo est sa cause, recompilable, et un test la recompte.
- **Limite** : La garantie 8.14 tient à l’échelle du tour, non de la pièce. La partition rend les événements, non la force ni le panoramique du jeu en direct ; deux notes dans le même pas de 0,25 s n’en laissent qu’une à la réponse. Mesuré sous Node, une recompilation coûte moins de 7 ms à dix minutes pour un tour toutes les six secondes, 33 ms au pire (huit notes par seconde) : le duo s’arrête à dix minutes et le dit, sans Worker.
- **Alternatives écartées** : un Worker pour compiler au-delà de dix minutes ; `rappelle ~`, `tire … surprise` et les autres formes de réponse de la conception, laissées aux propositions suivantes.
- **Fichiers** : `src/duo/duo.js`, `src/ecran/jeu-libre.js`, `src/ecran/partition.js`, `src/main.js` (le guide) ; `LANGUE.md` 8.14 ; `tests/duo.test.mjs`, `tests/duo-fumee.mjs`.
