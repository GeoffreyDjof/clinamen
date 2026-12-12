# La langue `.clinamen`

Une partition `.clinamen` est un texte simple en français, orienté lignes. On y écrit le temps, les organes, les hauteurs, les paroles, la lumière, les pensées et le degré de déviation (*clinamen*).

Les lignes vides sont ignorées. `#` ouvre un commentaire jusqu’en fin de ligne (sauf à l’intérieur des guillemets `« … »` ou `"…"`). Les décimales acceptent le point (`0.5`) ou la virgule (`0,5`).

---

## 1. En-tête (directives globales)

```clinamen
titre « De rerum natura »
sous-titre « Pluie, cathédrale et premier écart »
auteur « CLINAMEN »
graine 1042
tempo 68
durée 4:00
espace cathédrale     # cathédrale | chambre | abîme | stade | sec | anti-cathédrale | alchimie | möbius
clinamen 0.15         # 0..2 (alias : température)
mode ré dorien        # tonique + ionien | dorien | phrygien | lydien | mixolydien | éolien | locrien | pentatonique | chromatique
```

Une même **graine** produit toujours exactement les mêmes écarts et les mêmes collisions ; changer la graine engendre une nouvelle interprétation. Modifier une ligne n’altère jamais les écarts des autres lignes.

---

## 2. Temps et repères

| Forme | Signification | Exemple |
| --- | --- | --- |
| `m:ss` ou `m:ss.d` | Minutes et secondes | `1:24`, `0:08.5` |
| `N` ou `Ns` | Secondes | `4s`, `0.25s`, `12` |
| `Nt` | Temps au tempo courant | `4t`, `0.5t` |

Chaque événement commence par un repère temporel :
- `à <T> <organe> …` — déclenchement à l’instant `T`.
- `de <T1> à <T2> <organe> …` — événement de durée `T2 − T1` ; les rampes `a→b` s’étalent sur cet intervalle.
- `+<D> <organe> …` — relatif à l’événement précédent (`t_prec + D`).
- `& <organe> …` — simultané à l’événement précédent (`t_prec`) ; hérite de la durée `T2 − T1` d’un `de <T1> à <T2>` qui le précède immédiatement, sauf `durée` explicite.
- `section « Nom »` — nomme la section courante (affichée en concert et dans la partition vivante).

---

## 3. Notes, accords et motifs

Notation française : `do`, `ré`/`re`, `mi`, `fa`, `sol`, `la`, `si` ; altération optionnelle `#`/`♯` ou `b`/`♭` ; octave optionnelle (défaut `4`, `la4 = 440 Hz`, `do4 = 261,63 Hz`) ; décalage optionnel en cents (`ré4+15c`, `fa#3-12c`).

- **Accord** : plusieurs notes juxtaposées (`à 0:10 orgue ré2 la2 ré3 fa3`).
- **Motif mélodique** : `motif` suivi de notes et de `_` (silence), joué au pas `toutes D` (et répété `répète N`).

```clinamen
à 0:04 corde motif mi2 mi2 sol2 _ la2 sol2 toutes 0.5t répète 4 sature 0.7
```

---

## 4. Paramètres communs et rampes

Tout paramètre numérique accepte une valeur fixe (`force 0.7`) ou une rampe (`force 0.1→0.8` ou `0.1->0.8`).

- `force 0..1` — intensité sonore et saturation chromatique.
- `durée D` — durée explicite.
- `pan -1..1` — panoramique gauche/droite.
- `réverbe 0..1` — envoi vers l’espace acoustique.
- `dévie 0..2` — probabilité locale de clinamen (remplace la courbe globale pour cet événement).
- `pré-écho D` — pré-écho causal inversé précédant l’attaque de `D` secondes (`pré-écho 2.0s`, sur `cloche`, `verre`, `corde`, `porte`, `soupir`, `foule`, `spectre`, `chimère` ; durée effective bornée à `3,5 s`, à la durée réelle du tampon et au temps disponible avant l’attaque, ignorée en dessous de `0,2 s` ; activé automatiquement à `1,8 s` dans `anti-cathédrale` à partir de `0,4 s` hors `foule`, désactivé par `pré-écho 0` ou `renverse`).
- `répète N`, `toutes D` — dépliage temporel.

### Transformations concrètes

Applicables aux organes à tampon (`cloche`, `verre`, `corde`, `pluie`, `porte`, `soupir`, `foule`, `spectre`, `chimère`) :
- `renverse` — lecture inversée du tampon.
- `vitesse x` — facteur de vitesse / transposition (`0.5` = octave inférieure, `2` = octave supérieure).
- `sillon D ×N` — boucle les `D` premières secondes `N` fois (sillon fermé de Pierre Schaeffer).
- `filtre grave|aigu|bande <Hz>` — filtrage statique ou en rampe (`filtre grave 400→3200`).

---

## 5. Les organes

| Organe | Arguments et paramètres spécifiques | Matière visuelle |
| --- | --- | --- |
| `pluie` | `densité 0..1`, `hauteur <note>`, `étendue <octaves>`, `eau 0..1` (ping ↔ bruit) | Atomes blancs verticaux (colorés si déviés) |
| `cloche`, `verre` | `<notes>`, `résonance` (× décroissance) | Anneaux irisés en expansion |
| `chœur` / `choeur` | `« texte »`, `sur <notes>` (une note par syllabe, cyclique), `voix 1..8`, `registre basse\|ténor\|alto\|soprano`, `syllabe D`, `vibrato 0..1`, `glossolalie 0..1`, `souffle 0..1`, `continu 0..1` (morphing vocal continu 6D entre phonèmes), `glottes 1\|2` (double glotte couplée), `écart <cents>` (ex. `22c→702c`, écart entre les deux glottes) | Voiles respirants |
| `spectre` | `<notes>` ou `fondamentale <Hz>` (accepte rampe `110Hz→220Hz`), `partiels 1..96`, `étirement` (ou `inharmonicité`) `0.5..2.5` (accepte `or` / `phi` / `φ` ≈ `1.618034`, ex. `1.0→or`), `impairs 0..1`, `pente 0.3..2.5`, `voyelle a\|…` ou rampe `ou→i`, `spirale -1..1` (escalier continu Shepard-Risset), `pré-écho D` | Peignes spectraux d’aurore boréale (une ligne lumineuse par partiel, positionnée en $\log_2 f_k$) |
| `chimère` / `chimere` | Vocodeur sur 20 bandes critiques de Bark croisant `corps porte\|soupir\|pluie\|foule` et `âme spectre\|verre\|cloche\|corde`, `hybridation 0..1` (accepte rampe `0.08→0.88`), plus les paramètres du corps (`tension`, `voyelle`, `densité`, `applaudit`) et de l’âme (`<notes>` ou `fondamentale`, `partiels`, `étirement`, `résonance`, `sature`) | Fusion visuelle du peigne spectral et de la matière du corps (rayures, voiles) |
| `corde` | `<notes>` ou `motif …`, `sature 0..1`, `sourdine 0..1`, `larsen 0..1` | Cordes vibrantes d’étincelles (incandescentes si saturées) |
| `orgue` | `<notes>`, `jeu flûte\|principal\|pleinjeu\|céleste\|roue`, `trémolo 0..1` | Colonnes verticales de lumière |
| `batterie` | `motif "k.h.s.h.k.k s.h."` (`k` grosse caisse, `s` caisse claire, `h` charleston, `o` ouvert, `t` tom, `c` crash, `.` silence), `toutes D`, `répète N` | Impulsions et ondes brèves |
| `porte` | `tension 0..1` (grincement collant-glissant) | Rayures de pellicule, grain |
| `soupir` | `voyelle a\|é\|è\|i\|o\|ɔ\|ou\|u\|eu\|e\|an\|on\|in` (accepte rampe `ou→a`) | Voile gris-sépia diffus |
| `foule` | `applaudit 0..1` | Flammes et chœur lointain |
| `pensée` | `« texte »` (surtitre de l’IA ; durée auto selon longueur) | Surtitre typographique |
| `fondu` | `a→b` (gain master global) | — |
| `clinamen` | `a→b` (courbe globale de déviation / température) | Turbulence de curl, courbure des atomes |
| `lumière` | `mémoire 0.9..0.99`, `noir-blanc 0..1`, `briquets 0..1`, `teinte <deg>`, `intensité 0..2` | Paramètres directs du rendu WebGL2 |
| `mode` | `<tonique> <mode>` (modulation en cours de pièce) | — |
| `tempo` | `<bpm>` (changement de tempo en cours de pièce, affecte les temps `Nt` suivants) | — |
| `espace` | `<espace>` (`cathédrale`, `chambre`, `abîme`, `stade`, `sec`, `anti-cathédrale`, `alchimie`, `möbius`) — bascule acoustique en cours de pièce | — |

### Espaces acoustiques non-euclidiens (Chantier α)

- **`anti-cathédrale`** : réponse impulsionnelle à entropie inversée (enveloppe montante qui coupe net) et pré-échos causaux automatiques (`1.8 s` par défaut, surchargeable par `pré-écho D` ou annulable par `pré-écho 0`). Visuellement, un anneau implosif converge vers le point d’impact avant l’événement.
- **`alchimie`** : résonateurs accordés sur les puissances du nombre d’or ($\varphi^k$) et formants vocaux tardifs qui transmutent la queue de réverbération en chœur métallique.
- **`möbius`** : ruban binaural (retard interaural ITD ±0,62 ms, encoche de pavillon mobile et torsion de phase $\cos(\theta/2)$) donnant une largeur stéréo hyper-enveloppante.

---

## 6. L’algorithme du clinamen

Pour chaque note d’un événement, avec la probabilité locale `p` (`dévie` ou courbe globale `clinamen(t)`) et un générateur semé par `hash(graine, numéroDeLigne, index)` :
1. Si `rng() < p`, la note dévie : décalage de hauteur `(2·rng() − 1) · 60 · p` cents et décalage temporel `(2·rng() − 1) · 0,08 · p` secondes.
2. Si `rng() < 0,5 · p²`, une **collision** se produit : un événement `verre` jaillit `0,05` à `0,30 s` plus tard, à la hauteur multipliée par un rapport tiré parmi `{3/2, 2, 4/3, 45/32, 5/4}` et à demi-force. Visuellement, un anneau blanc et des étincelles de la teinte complémentaire éclatent.
3. Sur le `chœur`, `glossolalie` (0..1) remplace aléatoirement voyelles et consonnes de chaque syllabe par d’autres du répertoire phonétique.

---

## 7. Exemple complet (extrait)

```clinamen
titre « Éclat »
graine 7
tempo 76
espace cathédrale
clinamen 0.2
mode ré dorien

section « Vide »
de 0:00 à 0:20 pluie densité 0.1→0.35 hauteur ré4 étendue 2 force 0.3
à 0:06 cloche ré5 force 0.7 dévie 0.5 résonance 1.3
+3s chœur « un rien suffit » sur ré4 fa4 la4 sol4 voix 4 registre alto force 0.6
de 0:14 à 0:20 lumière mémoire 0.96 intensité 1.2
```

---

## 8. Langue 2 — une partition est une loi

Dans la première langue, une ligne dit quelles notes jouer. En langue 2, elle peut dire **selon quelle loi les tirer** : on écrit des possibles et leurs poids, une température, une mémoire, et le compilateur tire, rappelle, écoute et mesure. Jouer, c’est tirer ; écouter, c’est inférer ; comprendre, c’est prédire — en bits.

Tout ce que décrivent les sections 1 à 7 reste vrai en langue 2. Chaque exemple ci-dessous est une partition complète, qui compile telle quelle.

### 8.1 Activer la langue 2

`langue 2` doit être **la première instruction** de la partition (des commentaires et des lignes vides peuvent la précéder). Sans elle, aucun des mots de cette section n’existe : `mémoire`, `choix`, `possibles`, `tempérament`… sont des directives inconnues, `noyau`, `halo`, `chiffre`… des paramètres inconnus.

```clinamen
langue 2
titre « Premier tirage »
graine 7
clinamen 0.15
possibles éveil = ré5 ×5 | fa5 ×3 | la5 | _
à 0s verre tire éveil toutes 0.5s répète 8
```

Avec `langue 2`, trois choses changent pour toute la partition :

1. **L’identité d’un événement est son contenu**, non plus son numéro de ligne : son écart et ses tirages dépendent de ce qui est écrit sur la ligne (et de son rang parmi les lignes identiques). Insérer un commentaire, une ligne vide ou une autre voix ne déplace aucun écart et ne change aucun tirage.
2. **Les hauteurs sont calculées en arithmétique exacte** : mêmes fréquences, au bit près, dans tous les moteurs.
3. **Les lignes sont déroulées dans l’ordre du temps**, non dans l’ordre du texte. Une ligne qui tire, rappelle, écoute ou chiffre connaît tout ce qui commence avant elle, où que ce soit écrit ; à instant égal, la ligne écrite la première passe la première. L’instant d’une ligne est celui où elle commence (`T`, ou `T1` pour `de T1 à T2`) ; une ligne est développée tout entière à cet instant (un long tirage commencé à 0 s n’entend pas ce qu’une autre ligne joue à 10 s). Chacun de ses tirages n’en garde pas moins son instant : une mémoire tirée à 10 s n’est ravivée, pour l’`oubli` (8.7), qu’à 10 s. Deux écritures de la même pièce, lignes rangées dans l’ordre du temps ou non, donnent la même pièce.

**Erreurs**
- `« langue 2 » doit être la première instruction`
- `tempo invalide « … »` — en langue 2, `tempo` sans valeur est refusé lui aussi (en-tête ou ligne horodatée)

### 8.2 `mémoire`, `rappelle`, `rétrograde`, `transpose`

```
mémoire <nom> = <note ou _> <note ou _> …
à <T> <organe> rappelle <nom> [rétrograde] [transpose <N>] [paramètres…]
```

- `mémoire` déclare un motif nommé : des notes, et `_` (ou `.`) pour un silence. Un élément vaut un pas.
- `rappelle` le joue comme un `motif` : un élément par pas (`toutes D`, par défaut un temps), `répète N` pour le redire. Il s’écrit **juste après l’organe**, qui doit être un organe à hauteurs (`cloche`, `verre`, `corde`, `orgue`, `spectre`, `chimère`), et remplace toute autre source de notes.
- `rétrograde` le joue à l’envers ; `transpose N` le décale de `N` demi-tons (entier, positif ou négatif). Rythme, silences et décalages en cents sont conservés.
- Un nom commence par une lettre, puis lettres, chiffres, `_` ou `-`. Mémoires, choix et possibles partagent les mêmes noms ; une mémoire se déclare plus haut dans le texte que les lignes qui la nomment. Un nom de mémoire n’est pas une note (`si`, `la4`…) ; il peut être celui d’un paramètre (`écart`).
- Chaque événement né d’un rappel porte `rappel` (le nom de la mémoire).

```clinamen
langue 2
tempo 120
clinamen 0
mémoire vol = ré4+14c _ la3 do4
à 0s corde rappelle vol toutes 1t
à 4s verre rappelle vol rétrograde transpose -2 toutes 0.5t répète 2
```

**Erreurs**
- `identifiant attendu (exemple : braise)`
- `nom déjà déclaré « … »`
- `le nom d’une mémoire doit être distinct des notes`
- `déclaration incomplète de « … » après le signe =`
- `note inconnue « … » dans la mémoire « … »`
- `note de « … » hors de la tessiture MIDI 0–127`
- `mémoire inconnue « … »`
- `rétrograde répété dans le même rappel`
- `« transpose » attend un seul intervalle entier en demi-tons`
- `transposition de « … » hors de la tessiture MIDI 0–127`
- `un rappel se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)`
- `choisir une seule source de notes pour le rappel`
- `placer « rappelle nom » puis ses transformations juste après l’organe`

### 8.3 `choix`, `si`

```
choix <nom> = <option> <poids> | <option> <poids> | …
à <T> <organe> … si <nom> <option>
```

- `choix` déclare une alternative pondérée (deux options au moins, poids strictement positifs). Elle est tirée **une fois** pour toute la partition, par la graine ; ajouter un autre choix ne change pas son tirage. Qui compile peut aussi l’imposer, sans toucher au texte (8.20).
- `si <nom> <option>` termine une ligne horodatée : la ligne ne joue que si l’option a été tirée. Les lignes `clinamen`, `mode`, `espace`, `lumière`, `fondu` peuvent être conditionnées ; `tempo` et `section` ne le peuvent pas — ni `fondu` sous `mondes 2` (8.6).
- `si` reste la note si : c’est une condition seulement devant le nom d’un choix.
- Le résultat donne `choix` (`{ nom: option tirée }`) ; chaque événement d’une ligne conditionnée porte `condition` (`{ nom, option }`).

```clinamen
langue 2
graine 3
clinamen 0
choix héritier = bronze 3 | bois 1
mémoire vol = si3 ré4
à 0s cloche rappelle vol si héritier bronze
à 0s corde rappelle vol si héritier bois
à 4s orgue si2 ré3 durée 4s
```

**Erreurs**
- `doit être distinct des notes et des paramètres` — le nom d’un choix (ou de possibles) ne peut pas être une note ni un paramètre
- `poids strictement positif et fini attendu pour « … »`
- `option répétée « … » dans « … »`
- `séparer les options de « … » par | suivi d'un nom et d'un poids`
- `deux options au moins sont attendues dans « … »`
- `terminer la ligne par « si nom-du-choix option »`
- `choix inconnu « … »`
- `option inconnue « … » dans « … »`
- `le tempo et le nom de section sont communs aux options`

### 8.4 `possibles`, `tire`, `température`, `étalon`

```
possibles <nom> = <valeur> [×<poids>] | <valeur> [×<poids>] | …
à <T> <organe> tire <nom> [toutes <D>] [répète <N>] [température <T>] [paramètres…]
étalon <e>
```

- `possibles` écrit une loi : deux possibles au moins, séparés par `|`. Une valeur est une note, un accord (plusieurs notes), le silence `_`, ou une mémoire déclarée plus haut — suivie au besoin de `rétrograde` et de `transpose N`. Le poids s’écrit `×5` (ou `x5`) ; il vaut 1 par défaut.
- `tire` en tire un, **juste après l’organe** (un organe à hauteurs) ; la ligne n’a pas d’autre source de notes. Avec `répète N`, la ligne est un processus : un tirage par pas. Le pas est `toutes D` (à défaut la durée de la ligne, à défaut la durée propre de l’organe). Une mémoire tirée se joue entière, à ce pas, puis le tirage suivant enchaîne ; un silence tiré dure un pas et ne sonne pas (sans `durée` en en-tête, la pièce compte quand même ce pas).
- Chaque tirage suit la loi de Boltzmann : probabilité ∝ poids^(1/T). **T = 0** : toujours le possible le plus lourd (le premier écrit en cas d’égalité) — le destin. **T = 1** : la loi telle qu’elle est écrite. **T grand** : tous les possibles se valent.
- `température T` (sur la ligne ; rampe admise) fixe la température de la ligne. Sans elle, **T = clinamen(t) / étalon** : la courbe de `clinamen` est la température de la pièce. `étalon` (directive d’en-tête, entre 0 exclu et 2) vaut 0,15 par défaut, de sorte que le clinamen par défaut donne T = 1. En en-tête et comme organe, `température` reste l’alias de `clinamen` (section 1).
- Les rampes d’une ligne qui tire plusieurs fois (`force 0.2→0.6`, `température 6→2`, `pan -1→1`…) s’étalent sur tous ses tirages. Seules les rampes de nombres s’étalent ainsi ; une rampe de `voyelle` (`ou→a`) se rejoue à chaque note.
- Chaque événement tiré porte `tirage` (`{ nom, temperature, entropie, choisi, loi }` : la loi après température, l’indice tiré, l’entropie en bits). Le journal `tirages` garde aussi les silences.

Ce que la température fait à une loi, calculé sur les possibles `éveil` de l’exemple ci-dessous (poids 5, 3, 1 et 1) :

| Température | `ré5` | `fa5` | l’accord | le silence | Entropie |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 — le destin | 100 % | 0 % | 0 % | 0 % | 0 bit |
| 0,5 | 69,4 % | 25,0 % | 2,8 % | 2,8 % | 1,15 bit |
| 1 — la loi telle qu’elle est écrite | 50,0 % | 30,0 % | 10,0 % | 10,0 % | 1,69 bit |
| 2 | 37,5 % | 29,0 % | 16,8 % | 16,8 % | 1,91 bit |
| 10 — presque uniforme | 27,4 % | 26,0 % | 23,3 % | 23,3 % | 2,00 bits |

Chaque ligne de cette table se relit dans le champ `tirage` d’un événement tiré à cette température (`loi`, `entropie`).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/temperature-clair.svg">
  <img src="docs/schemas/temperature.svg" alt="La loi éveil à cinq températures : à 0, une seule barre ; à 1, la loi écrite ; à 10, quatre barres presque égales.">
</picture>

*La même table, en barres. Calculée par `tools/schemas.mjs`, comme les schémas qui suivent.*

```clinamen
langue 2
graine 11
clinamen 0.15
étalon 0.15
mémoire chute = mi5 ré5 do5 la4
possibles éveil = ré5 ×5 | fa5 ×3 | la4 do5 mi5 | _
possibles phrase = chute ×3 | chute rétrograde transpose -5 | _
de 0s à 8s clinamen 0.15→0.6
à 0s verre tire éveil toutes 0.5s répète 16
à 8s corde tire phrase toutes 0.5s répète 3 température 0
à 14s cloche tire éveil toutes 1s répète 6 température 2→0.2 force 0.3→0.6
```

**Erreurs** (le nom des possibles obéit à la même règle que celui d’un choix, 8.3)
- `identifiant attendu (exemple : éveil)`
- `deux possibles au moins sont attendus dans « … »`
- `option vide dans « … » (une note, un accord, une mémoire ou « _ »)`
- `séparer les options de « … » par |`
- `poids strictement positif attendu dans « … »`
- `le silence ne se mêle pas à un accord dans « … »`
- `le silence ne se mêle pas à une mémoire dans « … »`
- `le silence ne se mêle pas à une étendue dans « … »`, `une mémoire ne se mêle pas à une étendue dans « … »` — une étendue est une option entière : `0°..12° | _`
- `une mémoire captée ne peut pas être un possible (« … » dans « … ») : seule une mémoire écrite se tire`
- `degré « … » hors de la tessiture MIDI 0–127 dans « … »`
- `note inconnue « … » dans « … »`
- `possibles inconnus « … »`
- `un tirage se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)`
- `un tirage est sa seule source de notes (placer « tire nom » juste après l’organe)`
- `« fondamentale » sur une ligne qui … : la ligne n’a pas d’autre source de notes` — `tire`, `rappelle` ou `interroge` : l’organe jouerait la fondamentale, et le journal une note qui ne sonne pas
- `étalon attendu entre 0 (exclu) et 2 (exemple : étalon 0.15)`

### 8.5 `noyau`, `halo`

Deux paramètres d’une ligne `tire` (rampes admises).

- `noyau p` (entre 0 exclu et 1) : on ne garde que les possibles les plus probables, jusqu’à ce que leur probabilité cumulée atteigne `p` ; la queue de la loi est écartée, le reste renormalisé.
- `halo h` (entre 0 et 1) : autour de la note tirée, les possibles **non tirés** murmurent au même instant — cinq au plus, chacun probable à 3 % au moins, à la force de la ligne × `h` × √probabilité, plus courts, sans écart. Ces événements portent `halo` (`{ nom, probabilite }`) ; ils n’entrent ni dans une écoute ni dans la mesure de surprise.

```clinamen
langue 2
graine 5
clinamen 0
possibles éveil = ré5 ×5 | fa5 ×3 | la5 | _
à 0s verre tire éveil toutes 0.5s répète 12 température 1 noyau 0.8
à 6s cloche tire éveil toutes 1s répète 6 température 1 halo 0.2→0.9 force 0.6
```

**Erreurs**
- `valeur numérique invalide « … » pour « … »`
- `valeur manquante pour « … »`
- `valeur de « … » attendue …` — hors des bornes du paramètre, rampe comprise : `noyau` et `résumé` entre 0 (exclu) et 1, `halo` entre 0 et 1, `génération` entre 0 et 512, `échantillon` entre 2 et 4096, `température`, `netteté` et `surprise` à partir de 0

### 8.6 `mondes`

```
mondes 2
```

Directive d’en-tête (`mondes 1` est le défaut). La même loi est tirée deux fois : mêmes écarts, tirages indépendants (`tire`, `rappelle ~`, `choix`).

- Ce qui coïncide dans les deux mondes reste un seul événement, inchangé. Coïncider, c’est s’entendre pareil : même instant, mêmes notes, mêmes paramètres, même espace acoustique. Une collision suit la note dont elle naît.
- Ce qui diverge se range par oreille : le monde A à gauche (`pan -0.85`, champ `monde: "A"`), le monde B à droite (`pan 0.85`, `monde: "B"`, identifiant suffixé `~B`).
- Tant que rien n’est tiré autrement, il n’y a qu’un monde. À température nulle, un `tire` donne toujours le même possible ; un `choix` ou un `rappelle ~` peuvent encore séparer les mondes.
- Le résultat donne `bifurcation` : le plus ancien instant où les deux mondes n’ont pas tiré la même chose (`{ t, nom, ligne, mondeA, mondeB }`), ou `null` — un tirage (`nom` : les possibles), ou un `choix` (`nom` : le choix ; `mondeA`, `mondeB` : l’option de chaque monde) ; si c’est un rappel par ressemblance qui les sépare le premier, le premier événement divergent (`nom: null`), même si un tirage diffère plus tard. Et `stats.nbCommuns`, `stats.nbDivergents` : les sons communs et divergents.
- Les journaux et les statistiques décrivent **les deux mondes** : chaque entrée de `tirages`, `rappels`, `captures` et `surprises` porte `monde` (`"A"` ou `"B"`), et `choix` rend ce que chaque monde a tiré (`{ A: {…}, B: {…} }`). Un événement commun est mesuré deux fois — le même son ne surprend pas autant dans les deux mondes ; `stats.nbTirages`, `stats.entropieTiree` et `stats.surpriseMoyenne` comptent tout ce que portent ces journaux.
- Un spectre chiffré (8.11) commun aux deux mondes reste au centre et s’annonce une fois dans `messages`. S’il diverge, il est rangé à une oreille, où le décodeur ne le relit plus : il n’est pas annoncé, et la compilation le dit.
- Un `fondu` règle le gain de toute la pièce, après le mélange des deux oreilles : il n’y en a qu’un pour les deux mondes. Sous `mondes 2`, un `fondu … si <nom> <option>` est donc une erreur, quoi que tire la graine et où que la directive soit écrite — le fondu d’un monde ferait taire l’autre. Un `fondu` sans condition reste permis : il agit sur les deux mondes à la fois.
- **`mondes 2` demande deux oreilles.** Rien d’autre que le panoramique ne sépare les deux mondes : sur une seule enceinte ils se mêlent, et rien n’a été mesuré de ce mélange.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/deux-mondes-clair.svg">
  <img src="docs/schemas/deux-mondes.svg" alt="Deux rangées de phrases tirées, gauche et droite, sous une courbe de température : identiques jusqu’à 1:28, puis différentes.">
</picture>

*Livre II : la corde tire dans deux mondes ; ils se séparent à 1:28 (`bifurcation`).*

```clinamen
langue 2
mondes 2
graine 5
clinamen 0
possibles éveil = ré5 ×5 | fa5 ×3 | la5 | _
de 4s à 12s clinamen 0→0.3
à 0s verre tire éveil toutes 0.5s répète 32 dévie 0
à 0s orgue ré3 la3 durée 16s
```

**Erreurs**
- `« mondes 2 » fait entendre deux mondes, un par oreille (1 ou 2 attendu)`
- `sous « mondes 2 », un fondu ne se conditionne pas : son gain est commun aux deux mondes`

**Avertissements**
- `sous « mondes 2 », ce spectre chiffré diverge d’un monde à l’autre : rangé à une oreille, son message ne se relit plus et n’est pas annoncé`

### 8.7 `rappelle ~`, `netteté`, `oubli`, `résumé`

```
à <T> <organe> rappelle ~ <notes de l’indice> [netteté <n>] [oubli <D>] [résumé <p>] [paramètres…]
```

On présente un indice ; la mémoire répond **par ressemblance**.

- La ressemblance d’un indice à une mémoire va de 0 à 1 : c’est la meilleure superposition de l’indice sur ses notes (silences ignorés). Une note exacte vaut 1 ; à un demi-ton, 0,61 ; à un ton, 0,14.
- Chaque mémoire reçoit un poids : softmax(`netteté` × ressemblance). `netteté` (4 par défaut) est l’inverse d’une température. Le souvenir rendu a la longueur de la mémoire dominante ; chacune de ses positions est tirée parmi les mémoires selon leur poids. Netteté haute : le souvenir le plus ressemblant revient exact. Netteté moyenne : une chimère de souvenirs voisins. Netteté nulle : un patchwork de tout ce que l’on sait.
- `oubli D` : la fenêtre du rappel. L’âge d’une mémoire est le temps écoulé depuis qu’elle a été rappelée, tirée ou captée pour la dernière fois (depuis le début de la pièce si elle ne l’a jamais été ; le fantôme d’un halo ne la ravive pas). L’oubli agit deux fois, avec le même facteur exp(−âge / D) :
  - **sur qui répond** : le poids de chaque mémoire est multiplié par ce facteur avant d’être ramené à 1 — une mémoire ancienne répond moins qu’une mémoire fraîche qui ressemble autant ;
  - **sur ce qui revient** : chaque position du souvenir rendu ne survit qu’avec cette probabilité, celle de la mémoire dont elle vient. Ce qui est effacé devient silence, le rythme est gardé : le souvenir revient troué, puis ne revient plus. Une mémoire que l’on vient de raviver (âge nul) revient entière ; une mémoire bien plus vieille que la fenêtre ne rend rien.
  - Un rappel dont tout a été effacé **ne joue rien** : la ligne se tait, sans avertissement — c’est la mémoire qui échoue, non la partition —, et elle ne ravive rien (on ne ravive pas ce que l’on n’a pas retrouvé). Le journal `rappels` le dit : `notes: 0`.
  - Sans `oubli` sur la ligne, rien n’est effacé : tout souvenir revient entier, quel que soit son âge.
- `résumé p` (entre 0 exclu et 1) : il ne reste que la proportion `p` des notes — la première, la dernière, la plus haute, la plus basse, puis les autres à intervalles réguliers ; ce qu’on oublie devient silence, le rythme est gardé. Sur une ligne qui écrit aussi `oubli`, c’est de ce que l’oubli a laissé que l’on garde la proportion `p` (une note au moins, s’il en reste). `résumé` vaut aussi sur `rappelle <nom>`, et sur une ligne `tire` quand c’est une mémoire qui est tirée.
- Les mémoires captées (8.8) répondent comme les mémoires écrites, dès qu’elles existent.
- Chaque événement porte `rappel` (la mémoire dominante) et `attention` (`[{ memoire, poids, ressemblance }]`) ; le journal `rappels` garde l’entropie des poids et la part du souvenir venue de la mémoire dominante, et, pour une ligne qui écrit `oubli`, le nombre de notes effacées (`oubliees`) et le nombre de notes rendues (`notes`, après l’oubli et le résumé).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/attention-clair.svg">
  <img src="docs/schemas/attention.svg" alt="Trois courbes de poids en fonction de la netteté : à 0,5, les trois souvenirs pèsent presque autant ; à 40, un seul pèse tout.">
</picture>

*Le Recuit : un indice, trois souvenirs, trois nettetés.*

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/oubli-clair.svg">
  <img src="docs/schemas/oubli.svg" alt="Trois courbes exp(−âge / fenêtre) pour 80, 20 et 1 seconde, et les huit notes d’un chant rappelé au bout de vingt secondes : 7, 4 et 0 reviennent.">
</picture>

*`oubli` : ce qui revient d’un souvenir de vingt secondes, selon la fenêtre.*

```clinamen
langue 2
graine 4
clinamen 0
mémoire thème = ré4 fa4 la4 sol4 mi4 ré4
mémoire ombre = ré4 mib4 lab4 sol4 mi4 réb4
mémoire marche = la2 mi3 la2 mi3 la2 mi3
à 0s corde rappelle thème toutes 0.5s
à 4s verre rappelle ~ fa4 la4 netteté 40 toutes 0.5s
à 8s verre rappelle ~ fa4 la4 netteté 2 oubli 10s toutes 0.5s
à 12s corde rappelle ~ fa4 la4 netteté 40 résumé 0.5 toutes 0.5s
```

**Erreurs**
- `« rappelle ~ » attend un indice : une ou plusieurs notes (exemple : rappelle ~ fa4 la4)`
- `durée invalide « … » pour « … »` — `oubli` attend une durée
- `valeur de « … » attendue …` — `netteté` à partir de 0, `résumé` entre 0 (exclu) et 1

**Avertissements**
- `aucune mémoire à cet instant : la ligne se tait`

### 8.8 `mémoire … = écoute …`

```
mémoire <nom> = écoute [<organe>] de <T1> à <T2> [toutes <D>]
```

Une mémoire **captée** : ce qui a réellement sonné entre `T1` et `T2`, écarts compris.

- L’écoute entend les notes écrites de `T1` (compris) à `T2` (exclu). C’est leur instant écrit qui compte : un écart de temps tiré par le clinamen ne fait ni sortir une note de la fenêtre, ni y entrer une note écrite dehors. La fenêtre est découpée en pas de `D` (un demi-temps par défaut ; 64 pas au plus) : chaque note va au pas le plus proche de l’instant où elle sonne, et chaque pas retient la plus proche (à distance égale, celle de la ligne écrite la première). D’un accord, la première note est retenue ; un pas où rien n’a sonné est un silence. Avec un organe, seul cet organe est écouté. Les fantômes du halo et les collisions ne sont pas entendus.
- L’écoute a lieu à `T2` : la mémoire existe **à partir de `T2`**. Elle peut être déclarée n’importe où au-dessus des lignes qui la nomment, en en-tête aussi.
- Elle se rappelle par son nom (`rappelle <nom> [rétrograde] [transpose N]`), répond à `rappelle ~`, et se chiffre (8.11). Avant `T2`, une ligne qui la rappelle se tait et un spectre qui la chiffre reste nu ; la compilation le dit par un avertissement.
- Une note captée garde la hauteur qui a sonné, au cent près ; elle n’a pas de degré.
- Le journal `captures` dit ce qui a été retenu (`{ nom, t, notes, pas }`).

```clinamen
langue 2
graine 7
clinamen 0.6
mémoire trace = écoute corde de 0s à 2s toutes 0.5s
à 0s corde motif ré4 fa4 _ la4 toutes 0.5s
à 4s cloche rappelle trace toutes 0.5s dévie 0
à 8s cloche rappelle trace rétrograde transpose 12 toutes 0.5s dévie 0
```

**Erreurs**
- `mémoire captée « … » : attendu « écoute [organe] de <T1> à <T2> »`
- `mémoire captée « … » : pas invalide après « toutes »`
- `mémoire captée « … » : 64 pas au plus (ici …)`

**Avertissements**
- `la mémoire « … » n’est pas encore captée à cet instant : la ligne se tait`
- `la transposition de « … » sort de la tessiture MIDI 0–127 : la ligne se tait` — ce qui a été capté n’est connu qu’à la compilation

### 8.9 `tempérament`, degrés, étendues, `horloge`, `gamme selon spectre`

```
tempérament <N> [sur <note>] [étiré <α>]
gamme selon spectre
```

- `tempérament N` divise l’octave en `N` degrés égaux (de 2 à 311). Le degré 0 est la note donnée par `sur` (`la3` par défaut). Avec `étiré α` (de 0,5 à 2,5, ou `or`), les `N` degrés divisent la pseudo-octave 2^α. Il se déclare avant les mémoires, les possibles et les événements. Le degré `k` est à 12·α·k/N demi-tons de la référence.
- **Pourquoi cette seule règle suffit.** Un timbre étiré place ses partiels à f·k^α. Deux notes consonnent quand des partiels de l’une tombent sur des partiels de l’autre : pour un timbre harmonique (α = 1), aux rapports simples p/q ; pour un timbre étiré, aux rapports (p/q)^α. Multiplier tous les intervalles par α — ce que fait `étiré α`, et rien de plus — envoie donc chaque rencontre de partiels du timbre harmonique sur une rencontre du timbre étiré : l’octave devient la pseudo-octave 2^α, la quinte (3/2)^α. La gamme suit le timbre sans qu’il faille rien calculer d’autre.
- **Degrés** : `k°` s’écrit partout où s’écrit une note — accords, motifs, mémoires, possibles, `sur` du chœur, indice de `rappelle ~`, `hauteur` de la pluie. Les degrés s’additionnent : `11°+29°` vaut 40°, `50°+50°-3°` vaut 97°, `-5°` descend sous la référence. Additionner des degrés, c’est transposer. Les notes nommées restent permises ; elles ne sont pas sur la grille. Un degré écrit doit pouvoir sonner : sa hauteur tient dans la tessiture MIDI 0–127 (sous `horloge`, c’est le degré ramené sur le cercle qui compte).
- **Étendues** : dans des possibles, `a°..b°` vaut autant de possibles que de degrés de `a` à `b`, chacun au poids donné.
- `horloge`, sur une ligne : ses degrés font le tour du cercle (modulo `N`) — `44°+21° horloge` vaut 12° en tempérament 53. Le mot agit sur **toutes les notes que la ligne joue**, d’où qu’elles viennent : écrites (accord, motif, `sur` du chœur, `hauteur` de la pluie), rappelées (`rappelle <nom>`, `rappelle ~` — l’indice, lui, se lit tel qu’il est écrit), tirées (fantômes du halo compris), interrogées (`interroge`, ses trois rôles et `seul`), captées. Une note sans degré (nommée, transposée hors de la grille, captée) fait le tour par sa hauteur, ramenée dans l’octave qui part de la référence. Le tour précède l’écart du clinamen. Sur une ligne qui ne porte aucune hauteur, `horloge` est une erreur — un motif ou une mémoire rappelée qui n’ont que des silences, une loi dont aucun possible ne peut sonner, n’en portent aucune.
- `gamme selon spectre` (en-tête, après le tempérament) : chaque `spectre`, chaque `chimère` lit ses degrés avec son propre étirement, sur la pseudo-octave où ses partiels coïncident. L’étirement lu est celui que le timbre joue : celui de la ligne (borné de 0,5 à 2,5), sinon celui de l’organe — 1 pour le spectre, le nombre d’or pour la chimère. Une chimère dont l’âme n’est pas un spectre (`âme corde`, `verre`, `cloche`) n’étire rien : elle lit la gamme sur l’octave juste.
- **Transposer un motif en degrés** : `transpose N` décale la hauteur de `N` demi-tons. Si ces demi-tons font un nombre entier de degrés — 12 demi-tons en tempérament 53, soit 53 degrés — la note reste sur la grille, à son nouveau degré : `17°` devient `70°`. Sinon elle quitte la grille : c’est une hauteur nommée, sans degré. Tout ce qui lit un degré lit donc le degré joué : `horloge` le fait tourner, `gamme selon spectre` le relit avec l’étirement du spectre (une note sans degré garde sa hauteur), la mesure de `surprise` en fait son symbole.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/cercle-53-clair.svg">
  <img src="docs/schemas/cercle-53.svg" alt="Un cercle de cinquante-trois degrés, les douze du piano en regard, et pour chaque rapport simple son degré et son écart en cents.">
</picture>

*`tempérament 53` : les rapports simples et leur degré.*

```clinamen
langue 2
graine 3
tempérament 53 sur la3
gamme selon spectre
clinamen 0
mémoire mot = 0° 17° _ 31°
possibles atomes = 0° ×4 | 31° ×2 | 0°..52°
à 0s corde 0° 17° 31° 53°
à 2s corde 11°+29°
à 3s corde 44°+21° horloge
à 4s verre rappelle mot rétrograde toutes 0.5s
à 7s verre tire atomes toutes 0.25s répète 16 température 1
à 12s chœur « la la » sur 0° 31°
de 15s à 19s spectre 0° 31° étirement or partiels 12
```

**Erreurs**
- `nombre de degrés attendu entre 2 et 311 (exemple : tempérament 53 sur la3)`
- `note de référence inconnue « … » après « sur »`
- `étirement attendu entre 0.5 et 2.5 (ou « or ») après « étiré »`
- `le tempérament se déclare avant les mémoires, les possibles, les réseaux et les événements`
- `attendu « gamme selon spectre », après un tempérament`
- `« horloge » demande un tempérament (exemple : tempérament 53 sur la3)`
- `« horloge » fait tourner des hauteurs, et cette ligne n’en porte aucune`
- `une étendue de degrés demande un tempérament (« … »)`
- `étendue trop large dans « … »` — plus de 312 degrés
- `degrés trop grands dans l’étendue de « … »`
- `note inconnue « … »` — un degré écrit sans tempérament, ou trop grand pour être un entier exact (au-delà de 2^53)
- `degré « … » hors de la tessiture MIDI 0–127`

**Avertissements** — la tessiture est d’abord jugée sur ce qui est écrit ; ce que la compilation transforme ensuite peut en sortir, et ce son se tait
- `le tour d’« horloge » sort de la tessiture MIDI 0–127 : ce son se tait` — une note sans degré, ramenée près d’une référence tout en haut (ou tout en bas) de la tessiture
- `relue selon le spectre, une hauteur sort de la tessiture MIDI 0–127 : ce son se tait` — un degré élevé sous un fort étirement (`36° étirement 2.5` : trois pseudo-octaves de 2,5 octaves)

### 8.10 `génération`, `échantillon`

Deux paramètres d’une ligne `tire` : la loi n’apprend plus que d’elle-même.

- `génération g` (de 0 à 512 ; une rampe `0→28` s’étale sur les tirages de la ligne) : la génération 0 est la loi telle qu’elle est écrite ; la génération i+1 ne connaît de la génération i que `n` de ses tirages, dont les comptes deviennent ses poids.
- `échantillon n` (de 2 à 4096, 12 par défaut ; valeur fixe) : la taille de cet échantillon.
- Les possibles rares disparaissent les premiers ; un possible perdu ne revient jamais ; tôt ou tard il n’en reste qu’un.
- Une lignée dépend de la graine, du nom des possibles et de `n`, non de la ligne qui la consulte : deux lignes à la même génération lisent la même loi. Qui compile peut lui donner sa propre graine, dite de naissance (8.20).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/peste-clair.svg">
  <img src="docs/schemas/peste.svg" alt="Une grille de treize possibles sur vingt-neuf générations : les lignes s’éteignent une à une, et à la génération 28 il ne reste que le mi4.">
</picture>

*Livre VI : la loi `ciel`, de génération en génération (`échantillon 14`).*

```clinamen
langue 2
graine 9
clinamen 0
possibles ciel = mi4 ×5 | si4 ×4 | sol4 ×4 | la4 ×3 | ré5 ×3 | fa4 ×2 | do5 | _ ×2
à 0s corde tire ciel toutes 0.25s répète 60 température 1 génération 0→20 échantillon 14
à 16s verre tire ciel toutes 1s répète 4 température 1 génération 30 échantillon 14
```

**Erreurs**
- `« … » attend une valeur fixe (pas de rampe), entre … et …` — `échantillon`
- `valeur de « … » attendue …` — `génération` hors de 0 à 512, `échantillon` hors de 2 à 4096

### 8.11 `chiffre`, `delta`, `trame` — la double écoute

```
… spectre … chiffre <mémoire> [delta <cents>] [trame <D>]
```

Un `spectre` peut porter une mémoire que l’oreille n’entend pas et qu’une machine relit dans le son.

- Le spectre sonne comme d’habitude. Chacun de ses partiels au-dessus du premier est désaccordé de +`delta` ou −`delta` cents pendant une `trame` : un bit par partiel et par trame. Le premier partiel sert de diapason. `delta` va de 0,05 à 20 cents (0,5 par défaut) ; `trame` vaut 1 s par défaut.
- **Deux règles tiennent cette couche.** Un code de fréquence traverse une salle, un code de phase non : la réverbération change l’amplitude et la phase de chaque partiel, pas sa fréquence — c’est pourquoi `chiffre` désaccorde les partiels au lieu de les décaler dans le temps. Et la `trame` se choisit de l’ordre du temps de réverbération du lieu, ou plus longue : plus courte, la queue d’une trame brouille la suivante.
- Le message compte 8 bits par élément de la mémoire : `00000000` pour un silence ; sinon `1` suivi de 7 bits — le degré de la note (modulo `N`) si elle est écrite en degrés et que `N` ne dépasse pas 128, à défaut sa hauteur MIDI arrondie. Il se répète tant que dure le spectre.
- La mémoire peut être écrite ou captée. Une mémoire captée est chiffrée telle qu’elle existe quand la ligne du spectre commence (une ligne qui répète garde, à chaque répétition, ce qui était capté à son départ) : ce qui a réellement sonné, en hauteurs MIDI (ses notes n’ont pas de degré). Si elle n’est pas encore captée à ce départ, le spectre reste nu, et la compilation le dit.
- Le journal `messages` déclare tout ce qu’il faut pour relire : instant, durée, fondamentale, nombre de partiels, étirement, `delta`, `trame`, et les bits — tels que le spectre les joue (étirement borné de 0,5 à 2,5, durée bornée à 180 s, hauteur et instant déviés par le clinamen compris).
- **Le journal n’annonce que ce qui se relit.** Un spectre chiffré est *tenu* : une seule hauteur (`fondamentale`, ou une note), au centre (`pan 0`, ou pas de `pan`), `fondamentale`, `étirement` et `partiels` fixes, ni `spirale`, ni `renverse`, ni `sillon`, ni `vitesse`, et une `trame` d’au moins 0,1 s. Hors de là, c’est une erreur à la ligne.
- Il faut encore que le spectre **porte toute la mémoire** et se laisse **mesurer**. Le décodeur lit des trames entières, jusqu’à un quart de seconde de la fin ; dans chacune, un bit par partiel au-dessus du premier, tant que ce partiel reste sous 17 kHz environ ; et il mesure chaque partiel sur les trois quarts de la trame. Un spectre trop bref ou trop pauvre pour porter tous les bits, une fondamentale sous 24 Hz, une trame trop courte pour séparer les partiels, un `delta` trop fin pour sa trame (plus la trame est courte et le spectre grave, plus il faut de désaccord) ou trop grand pour des partiels serrés dans l’aigu : le spectre reste alors **nu**, il n’est pas annoncé, et la compilation dit pourquoi. De même un accord tiré ou rappelé (plusieurs spectres superposés).
- Sous `mondes 2`, seul un spectre chiffré commun aux deux mondes est annoncé (8.6).
- **Le décodeur est publié** : `tools/double-ecoute.mjs`. `decoderMessage(canalGauche, fréquenceÉchantillonnage, message)` relit les bits dans le son seul — le canal gauche, dont les partiels ne portent pas de battement —, partiel par partiel, puis vote à la majorité sur les répétitions ; `valeursAttendues(bits)` rend les éléments du message. Rien n’est caché : tout ce qu’il faut pour lire est écrit dans la partition.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/double-ecoute-clair.svg">
  <img src="docs/schemas/double-ecoute.svg" alt="Les vingt-quatre partiels d’un spectre et douze secondes de bits : chaque case dit si un partiel monte ou descend d’un demi-cent ; huit bits font une note.">
</picture>

*Livre IV : le chant du Livre III, chiffré dans deux spectres tenus.*

```clinamen
langue 2
graine 2
tempérament 53 sur la3
clinamen 0
mémoire secret = 0° 17° _ 31° 53°
mémoire trace = écoute corde de 0s à 2s toutes 0.5s
à 0s corde motif 0° 9° 17° 31° toutes 0.5s
de 3s à 15s spectre fondamentale 97Hz partiels 16 chiffre secret delta 0.5c trame 1s dévie 0
de 16s à 28s spectre fondamentale 131Hz partiels 16 chiffre trace dévie 0
```

**Erreurs**
- `« chiffre » s’écrit sur un spectre et attend une mémoire déclarée (exemple : spectre … chiffre secret)`
- `« chiffre » demande un spectre tenu : « … » brouille le message` — `spirale`, `renverse`, `sillon`, `vitesse`
- `« chiffre » demande un spectre tenu : « … » doit rester fixe (pas de rampe)` — `fondamentale`, `étirement`, `partiels`
- `« chiffre » demande un nombre entier de partiels` — le dernier partiel d’un nombre fractionnaire sonne affaibli : il ne porterait pas son bit
- `« chiffre » demande une trame d’au moins 0.1s`
- `« chiffre » demande un spectre au centre (pan 0) : le décodeur lit le canal gauche`
- `« chiffre » demande une seule hauteur (une note, ou « fondamentale »)`
- `delta attendu entre 0.05 et 20 cents (exemple : delta 0.5c)`
- `durée invalide « … » pour « … »` — `trame` attend une durée

**Avertissements**
- `la mémoire « … » n’est pas encore captée quand la ligne de ce spectre commence : il n’est pas chiffré`
- `ce spectre ne porte que … des … bits de la mémoire « … » (durée, trame, partiels) : il n’est pas chiffré`
- `ce spectre ne se relirait pas (…) : il n’est pas chiffré` — la raison est dite : `trame trop courte pour séparer ses partiels`, `« delta » trop fin pour cette trame et cette fondamentale`, ou `« delta » trop grand, ou partiels trop serrés dans l’aigu`
- `fondamentale sous 24 Hz, que le spectre ne joue pas telle quelle : il n’est pas chiffré`
- `ce spectre joue un accord, « chiffre » demande une seule hauteur : il n’est pas chiffré`

### 8.12 `surprise`

La surprise est ce qu’une note apprend à qui l’attendait, en bits : 0 si elle était certaine, log2(N) si rien ne la laissait prévoir. Un petit modèle prédictif suit la pièce note après note (il compte ce qui a suivi chaque contexte de 0 à 3 notes) ; ses symboles sont les degrés du tempérament, modulo `N` (pour une note sans degré, le degré le plus proche de sa hauteur), ou à défaut les douze classes de hauteur.

Ces bits sont ceux d’un lecteur de hauteurs, pas ceux de l’auditeur du concert : le modèle ne connaît ni les durées, ni les silences, ni l’octave, ni le timbre, ni l’organe qui joue, ni les fantômes d’un halo, ni les collisions. Un rythme qui se brise, un halo qui se lève, un timbre qui change peuvent bouleverser l’attente de qui écoute sans déplacer cette mesure d’un bit.

- **La mesure** est toujours faite : le journal `surprises` donne, pour chaque événement à hauteurs, sa surprise pour qui a entendu la pièce jusque-là ; `stats.surpriseMoyenne` en est la moyenne. Fantômes du halo et collisions n’y entrent pas.
- **Le mot** : `surprise s` sur une ligne `tire` (en bits ; rampe admise) favorise les possibles dont la surprise est proche de la cible : P′(v) ∝ P(v) · exp(−(surprise(v) − s)² / 2). La ligne se fait un modèle de tout ce qui a sonné avant elle, puis de ses propres tirages ; le silence est neutre, une mémoire sans note aussi. Une cible hors d’atteinte désigne le possible le plus surprenant. On compose alors la courbe d’attente plutôt que les notes. Le journal `tirages` garde la `cible` et la `surprise` de ce qui a été tiré.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/surprise-clair.svg">
  <img src="docs/schemas/surprise.svg" alt="Seize barres, une par note : la surprise décroît jusqu’à zéro pendant que la corde alterne do et ré, puis le sol de la treizième note monte à 13,9 bits.">
</picture>

*Le journal `surprises` d’une corde qui alterne do et ré, puis joue un sol (exemple de `docs/mecanismes.md`).*

Dans l’exemple, la corde installe une attente : do, ré, puis le plus souvent mi. Le verre tire seize notes, et sa cible monte de 0,5 à 3,5 bits : il suit d’abord le motif, puis le quitte pour le fa et le sol, que la corde n’a joués qu’une fois. Le la, que la pièce n’a jamais fait entendre, vaut ici plus de huit bits, du premier tirage au dernier : aucune cible de la rampe ne l’approche.

```clinamen
langue 2
graine 5
clinamen 0
possibles pas = do4 | ré4 | mi4 | fa4 | sol4 | la4
à 0s corde motif do4 ré4 mi4 do4 ré4 mi4 do4 ré4 fa4 do4 ré4 mi4 do4 ré4 sol4 do4 toutes 0.5s
à 8s verre tire pas toutes 0.5s répète 16 température 1 surprise 0.5→3.5
```

### 8.13 Ce que rend la compilation

`compiler(source)` rend le même objet que dans la première langue (`ok`, `meta`, `evenements`, `erreurs`, `avertissements`, `duree`, `stats`, `clinamenA`, `modeA`, `espaceA`). En langue 2 s’y ajoutent des champs et des journaux. `compiler(source, options)` rend le même objet, compilé à une autre adresse (8.20).

**Champs neufs d’un événement**

| Champ | Présent sur | Contenu |
| --- | --- | --- |
| `id` | tout événement | identifiant tiré du contenu de la ligne : il survit à l’ajout de lignes et de commentaires |
| `notes[].degre` | une note sur la grille du tempérament | son degré ; après `transpose`, le nouveau degré si la transposition en compte un nombre entier, sinon le champ est absent |
| `rappel` | un événement né d’une mémoire | le nom de la mémoire rappelée ou tirée ; pour `rappelle ~`, la mémoire dominante |
| `condition` | une ligne terminée par `si` | `{ nom, option }` |
| `tirage` | un événement tiré | `{ nom, temperature, entropie, choisi, loi }` |
| `halo` | un fantôme du halo | `{ nom, probabilite }` |
| `interrogation` | un événement né d’une ligne `interroge` (8.16) | `{ reseau, ensemble, role, epoque, a, b, attendu }` ; une réponse porte aussi `tirage` ; pour un tour, `ensemble` et `role` valent `"seul"`, et `pas` donne le rang de la réponse |
| `decharge` | un événement né d’une ligne `décharge` (8.21) | `{ nom, neurone }` : les neurones, et le rang de celui qui a déchargé |
| `attention` | un rappel par ressemblance | `[{ memoire, poids, ressemblance }]` |
| `monde` | un événement qui diverge sous `mondes 2` | `"A"` ou `"B"` |
| `params.message` | un spectre chiffré qui porte son message | `{ bits, delta, trame }` ; `params.chiffre`, le nom de la mémoire, reste sur tout spectre qui l’écrit, même resté nu (8.11) |

**Champs neufs du résultat**

| Champ | Contenu |
| --- | --- |
| `choix` | `{ nom: option tirée }` ; sous `mondes 2`, `{ A: {…}, B: {…} }` |
| `tirages` | un par tirage, silences compris : `{ cle, t, nom, ligne, temperature, entropie, choisi, valeur }`, plus `generation`, `cible` et `surprise` quand la ligne les emploie, et `monde` sous `mondes 2` |
| `rappels` | un par `rappelle ~`, resté sans réponse ou non : `{ t, ligne, nettete, dominant, poids, entropie, fidelite }`, plus `oubliees` et `notes` quand la ligne écrit `oubli` (8.7), et `monde` sous `mondes 2` |
| `captures` | une par écoute : `{ nom, t, notes, pas }` (l’instant est la fin de la fenêtre), et `monde` sous `mondes 2` |
| `messages` | un par spectre chiffré qui porte son message et que le décodeur peut relire (8.11) : `{ id, ligne, t, dur, memoire, fondamentale, partiels, etirement, delta, trame, bits }` — ce que le spectre joue. Un spectre resté nu n’y figure pas |
| `surprises` | une par événement à hauteurs : `{ id, t, bits }` ; sous `mondes 2`, une par événement et par monde, avec `monde` |
| `bifurcation` | sous `mondes 2` seulement : `{ t, nom, ligne, mondeA, mondeB }`, ou `null` (8.6) |
| `reseaux` | un par réseau interrogé (8.15) : `{ nom, tache, p, neurones, vues, epoqueMax, parCoeur, comprend, tParCoeur, tComprend, empreinte, courbe }` — `parCoeur` et `comprend` : la première époque interrogée où la réponse préférée du réseau est la bonne pour 99 % des paires vues, puis des paires inédites (`null` si aucune) ; `tParCoeur`, `tComprend` : le premier instant de la pièce où le réseau interrogé en est là ; `courbe` : `[{ epoque, t, vues, inedites }]`, la justesse à chaque époque interrogée ; `empreinte` : celle des poids à la dernière |
| `interrogations` | une par mesure et par ligne `interroge` à trois rôles (8.16) : `{ t, ligne, reseau, ensemble, role, epoque, a, b, attendu, pas, octave, instant, id, hz }` — `t` est le début de la mesure, commun aux trois rôles ; `instant`, celui où le rôle sonne ; `hz`, la fréquence qui sonne (un couple pour `question`). Une `réponse` y ajoute `{ repondu, juste, probabiliteJuste, entropie, temperature }` : `probabiliteJuste` est la probabilité de la bonne réponse dans la loi réellement tirée |
| `tours` | un par ligne `seul` (8.16) : `{ t, ligne, reseau, tache, epoque, depart, pas, tour, justes, ferme, degres, attendus, premierInedit, visites, temperature, toutes, octave, ids }` — `pas` : les réponses jouées ; `tour` : combien il en faut pour fermer le cercle (p − 1) ; `justes` : les réponses justes d’affilée depuis le départ ; `ferme` : les `tour` réponses sont justes et la dernière retombe sur d1 — le tour complet des degrés quand p est premier ; `visites` : combien de degrés distincts le tour a joués, d1 et d2 compris ; `premierInedit` : le rang de la première question jamais vue à l’entraînement (`null` si toutes l’ont été) |
| `ecoutes` | une par `soit` (8.18) : `{ nom, mesure, organe, t1, t2, ligne, valeur, unite, attaques }` (`unite` : `"s"`, `"°"` ou `"midi"`), plus `note` et `hz` pour une hauteur, `repli: true` si la valeur est celle de repli, et `monde` sous `mondes 2` (chaque monde s’écoute) |
| `decharges` | une par décharge (8.21) : `{ id, t, ligne, nom, neurone, potentiels, courant, inhibition, temperature }` — `potentiels` : celui de chaque neurone à cet instant, avant l’inhibition de cette décharge (le seuil, 1, pour celui qui décharge ; 0 pour qui se tait encore) ; `courant`, `inhibition`, `temperature` : leurs valeurs à cet instant ; `monde` sous `mondes 2` |
| `stats` | `nbTirages` et `entropieTiree` (bits) s’il y a des tirages ; `surpriseMoyenne` ; `nbCommuns` et `nbDivergents` sous `mondes 2` |

- `evenements` est triée par instant ; à instant égal, dans l’ordre des lignes du texte.
- `tirages`, `rappels`, `captures` et `messages` sont rangés dans l’ordre où les lignes sont déroulées : l’ordre du temps, puis du texte ; à l’intérieur d’une ligne, l’ordre du temps. `surprises` suit `evenements`. `interrogations`, `tours` et `decharges` sont triés par instant ; `ecoutes` suit l’ordre où les écoutes ont lieu.
- `meta.reseaux` garde les réseaux déclarés : `[[nom, { tache, neurones, vues }]]`.
- `meta.graine` est la graine de la compilation. Quand l’option `graine` la donne (8.20), `meta.graineEcrite` garde celle de l’en-tête.
- Sous `mondes 2`, `tirages`, `rappels`, `captures`, `surprises` et `decharges` réunissent les deux mondes, triés par instant (à instant égal, le monde A d’abord), chaque entrée marquée de son `monde` ; un identifiant y désigne toujours un événement de `evenements` (suffixe `~B` compris). `messages` ne garde que les spectres chiffrés communs aux deux mondes (8.6).
- `avertissements` réunit ceux de l’analyse et ceux de la compilation : une mémoire nommée avant d’exister, un rappel transposé hors de la tessiture, un spectre qui ne peut pas être chiffré, un spectre chiffré qui diverge sous `mondes 2`, une écoute qui n’a rien eu à mesurer. Dans chacun de ces cas la pièce compile et joue ; la ligne se tait, le spectre reste nu, ou la valeur écoutée prend sa valeur de repli. Un rappel que l’oubli a vidé n’est pas un avertissement : il est dans le journal `rappels`.

### 8.14 Trois garanties

1. **Tout est résolu à la compilation.** Les tirages, les rappels, les écoutes, les générations, les messages, l’apprentissage d’un réseau et ses réponses sont décidés par la graine avant que le premier son ne parte. Le concert et l’export jouent la même liste d’événements ; rien n’est tiré pendant le jeu, et rien ne coûte en temps réel. Une seule chose s’y ajoute en concert, comme dans la première langue : la main du spectateur, qui peut dévier une note au passage (de quelques dizaines de cents au plus) et la déplacer dans l’espace — c’est le geste de l’instrument, hors de la graine, et l’export ne le connaît pas. `dévie 0` est la part du destin : ni le clinamen ni la main du spectateur ne la touchent. Une pièce sans fin, compilée page après page (8.20), tient la même garantie à l’échelle de la page : chacune est résolue tout entière avant son premier son, et ce qui la décide — sa graine, ses options — ne dépend que de son adresse. Le Duo du Jeu libre la tient à l’échelle du tour : sa partition grandit d’un tour à chaque silence de la main, et chaque tour est compilé tout entier avant le premier son de sa réponse ; rien n’est tiré pendant qu’il sonne. Un tour n’ajoute que des lignes, toutes `dévie 0`, plus bas dans le texte et plus tard dans le temps : les événements des tours précédents gardent leur identifiant, leur instant et leurs notes (`tests/duo.test.mjs`). À partir du deuxième tour, la réponse est un tirage (`possibles loi-k = …`, puis `verre tire loi-k … répète N température T`) : il ne dépend que de la graine et du texte de sa ligne, jamais de ce qui s’écrit après, et la ligne ne porte pas `surprise`, qui relirait tout ce qui la précède (`tests/duo-loi.test.mjs`). La main n’y est pas décidée : ses notes sont écrites après avoir sonné, au centième de seconde et à la hauteur frappée. Recompilée, la partition redonne les événements du duo — la main et les réponses —, non la force ni la place dans l’espace que la main donnait à ses notes en direct.
2. **La même partition donne les mêmes événements dans tous les moteurs.** Tout ce qui décide d’un événement — probabilités, entropies, hauteurs — passe par une arithmétique qui n’emploie que + − × ÷ dans un ordre fixe. L’identité d’un événement ne contient jamais une fréquence calculée. Un réseau n’y fait pas exception : son apprentissage n’emploie que + − × ÷ et la racine carrée, et apprendre ne change aucun bit selon la voie (8.17) ni selon le moteur — mêmes poids, donc mêmes réponses. Des neurones qui déchargent non plus (8.21) : leur simulation n’emploie que + − × ÷, la racine carrée et l’exponentielle de cette arithmétique — mêmes instants, au bit.
3. **La première langue ne change pas.** Sans `langue 2` en première instruction, rien de cette section ne s’active : une partition de la première langue compile comme avant, événement pour événement.

### 8.15 `réseau`, `prolonge`, `neurones`, `vues`

```
réseau <nom> = prolonge|transpose [neurones <N>] [vues <f>]
```

Un réseau de neurones qui apprend réellement, à la compilation, une leçon sur les degrés du tempérament, et que l’on interroge (8.16). Le mot ne désigne rien d’autre : la langue n’ouvre aucune connexion.

- La déclaration suit un `tempérament` de 5 à 97 degrés — le réseau apprend sur ses `p` degrés — et précède les lignes qui l’interrogent. Trois réseaux au plus par partition. Un réseau ne s’emploie pas avec `mondes 2`, et le tempérament ne se redéclare pas après lui.
- **La leçon** est une règle qui, de deux degrés `a` et `b`, en donne un troisième. `transpose` : leur somme, (a + b) modulo p — additionner des degrés, c’est transposer (8.9). `prolonge` : le degré qui continue le geste, de `a` à `b` puis du même intervalle encore, (2b − a) modulo p. Ce sont les deux leçons connues.
- `vues f` (de 0,1 à 0,9 ; 0,3 par défaut) : la part des p² paires (a, b) que le réseau voit pendant qu’il apprend. Les autres sont les paires `inédites` : il ne les rencontre jamais, on ne peut que l’y interroger. Le partage est tiré par la graine.
- `neurones N` (entier de 8 à 256 ; 112 par défaut) : la taille de sa couche cachée. Le réseau n’a que cette couche, à activation quadratique, et une sortie par degré ; il apprend à donner 1 sur le bon degré et 0 ailleurs.
- **Aucun modèle n’est embarqué.** Le réseau part de zéro : ses poids de départ sont tirés par la graine et par son nom, et il apprend à la compilation, époque après époque — une époque est un passage sur toutes les paires vues. Les deux leçons données au même nom partent des mêmes poids et voient les mêmes paires. La même graine redonne les mêmes poids, au bit (8.14).
- **Ce qu’il y a à entendre.** Un réseau sait d’abord par cœur : juste sur les paires vues, perdu sur les inédites. Il arrive qu’il comprenne ensuite : juste aussi sur des paires qu’il n’a jamais vues. Rien ne le garantit — cela tient à la graine, à la taille, à la part vue — et le journal `reseaux` dit ce qu’il en a été (`parCoeur`, `comprend`, 8.13).
- **Bornes.** 5000 époques au plus. Le nombre d’époques distinctes qu’une partition interroge sur un réseau est plafonné, pour que ce qu’il faut en garder tienne en mémoire : entre 32 et 512 selon sa taille (235 à la taille par défaut sur 53 degrés).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/par-coeur-clair.svg">
  <img src="docs/schemas/par-coeur.svg" alt="Deux courbes de justesse en fonction des époques : les paires vues atteignent 100 % à l’époque 15, les paires jamais vues à l’époque 241.">
</picture>

*Livre V : le journal `reseaux` (`courbe`, `parCoeur`, `comprend`).*

Dans l’exemple, un petit réseau est interrogé six fois sur des paires vues, pendant qu’il apprend ses cent premières époques : il se trompe d’abord, puis récite.

```clinamen
langue 2
graine 7
tempérament 17 sur la3
clinamen 0.15
réseau élève = prolonge neurones 64 vues 0.7
à 0s verre interroge élève vues réponse toutes 1.5s répète 6 époques 0→100
```

**Erreurs**
- `un réseau se déclare après un tempérament (exemple : tempérament 53 sur la3)`
- `un réseau apprend sur … à … degrés (ce tempérament en compte …)`
- `le nom d'un réseau doit être distinct des notes et des paramètres`
- `réseau « … » : attendu « réseau … = transpose » ou « réseau … = prolonge » (les deux leçons connues)`
- `nombre entier de neurones attendu entre … et …`
- `part des paires vues attendue entre … et … (exemple : vues 0.3)`
- `« … » inattendu dans le réseau « … »`
- `… réseaux au plus par partition`
- `un réseau ne s’emploie pas avec « mondes 2 » : il n’y a qu’un apprentissage`
- `« mondes 2 » ne s’emploie pas avec un réseau : il n’y a qu’un apprentissage`

### 8.16 `interroge`, `question`, `réponse`, `vérité`, `inédites`, `époques`, `octave`, `seul`, `depuis`

```
à <T> <organe> interroge <nom> vues|inédites question|réponse|vérité époques <E>|<E0>→<E1> [toutes <D>] [répète <N>] [octave <k>] [température <T>] [noyau <p>] [halo <h>] [paramètres…]
à <T> <organe> interroge <nom> seul depuis <d1> <d2> époques <E> [toutes <D>] [répète <N>] [octave <k>] [température <T>] [noyau <p>] [halo <h>] [paramètres…]
```

`interroge` est le premier mot de la langue qui pose une question et joue une réponse. Il s’écrit **juste après l’organe** (un organe à hauteurs) ; la ligne n’a pas d’autre source de notes.

- **Une mesure à trois temps par pas.** Le pas est `toutes D` (à défaut, trois temps du tempo) ; `répète N` compte les mesures (256 au plus). Aux deux premiers temps, le rôle `question` joue le degré `a`, puis le degré `b`. Au troisième, `réponse` joue ce que le réseau répond, et `vérité` ce que la leçon attend. Une note dure `durée` ; à défaut, 0,95 temps (0,25 s au moins).
- **L’ensemble** dit d’où vient la question : `vues`, une paire de l’entraînement ; `inédites`, une paire que le réseau n’a jamais vue. La question d’un pas ne dépend que du réseau, de l’ensemble et de l’instant : trois lignes de rôles différents, posées aux mêmes instants, parlent de la même paire. On écrit ainsi une classe : une voix interroge, une voix répond, une voix corrige.
- `époques E` (obligatoire, de 0 à 5000) : l’âge du réseau que l’on interroge, compté en époques d’apprentissage. À l’époque 0, il n’a rien appris. Avec une rampe `E0→E1`, chaque pas interroge le réseau tel qu’il était à son époque (arrondie à l’entier) : la pièce avance, le réseau apprend.
- `octave k` (entier de −3 à 3) : l’octave où sonnent les degrés de la ligne, comptée depuis celle de la référence du tempérament. Comme un degré écrit, ces degrés sonnent dans la tessiture MIDI 0–127, ou la ligne est une erreur.
- **L’échelle de lecture fait partie du mot.** La sortie du réseau vaut à peu près 1 sur le degré qu’il croit juste et 0 ailleurs : tirée telle quelle, la bonne réponse n’aurait que quelques chances sur cent. Chaque degré reçoit donc le poids exp((sortie − maximum) / 0,1), où le maximum est la plus grande des sorties. Puis la ligne tire comme toute ligne `tire` (8.4) : loi de Boltzmann à la `température` de la ligne — à défaut, `clinamen(t) / étalon` à l’instant où la réponse sonne —, puis `noyau` et `halo` (8.5).
  - Un réseau vierge donne **un nuage** : tous les degrés se valent, ou presque, et l’entropie du tirage est proche de log2(p). Sur 53 degrés, chacun reçoit alors moins des 3 % qu’un fantôme demande : le `halo` se tait, sauf si `noyau` resserre la loi.
  - Un réseau qui a compris donne presque toujours le bon degré. Ce « presque » est celui de la température : seule `température 0` rend à coup sûr sa réponse préférée.
- **`dévie 0` est imposé à toute la ligne**, question, réponse, vérité et fantômes : ses degrés sont la part du destin (8.14), ni le clinamen ni la main du spectateur ne les déplacent. Écrire `dévie 0` est permis ; toute autre valeur est une erreur.
- Sous une condition (`si`, 8.3) que le choix n’a pas retenue, la ligne n’est ni interrogée ni apprise.
- Chaque événement porte `interrogation` ; une réponse porte aussi `tirage`. Les journaux `interrogations` et `reseaux` gardent chaque mesure et la courbe de l’apprentissage (8.13).

**Le rôle `seul` : le tour sans maître.**

- `interroge <nom> seul depuis <d1> <d2>` : l’élève reçoit deux degrés et joue la suite, sans question ni vérité. Sa première réponse sonne à l’instant de la ligne ; puis chaque réponse devient la moitié de la question suivante : de (d1, d2) il tire r0, de (d2, r0) il tire r1, de (r0, r1), r2… La marche se nourrit de ses deux dernières notes.
- Une note par pas : `toutes D` (à défaut, un temps du tempo). La ligne ne joue que les réponses ; pour faire entendre les deux degrés de départ, on les écrit sur une autre ligne. `époques E` est un seul âge, sans rampe : l’élève ne change pas en cours de tour. `répète N` compte les réponses ; sans `répète`, la ligne en joue p − 1, le tour.
- **Pourquoi le cercle se ferme.** Un élève qui a compris `prolonge` marche à intervalle constant, d2 − d1. Quand le nombre de degrés est premier, une marche à intervalle constant ne repasse par un degré qu’après les avoir tous visités : elle fait le tour des p degrés, et sa (p − 1)-ième réponse retombe sur d1. Cela fait p pas en tout, dont le premier, de d1 à d2, lui est donné. Un élève qui récite déraille à la première question qu’il n’a jamais vue. Quand p n’est pas premier, une marche dont l’intervalle d2 − d1 partage un diviseur avec p revient à d1 plus tôt et ne voit que p / pgcd(d2 − d1, p) degrés (douze degrés, de 0° à 4° : trois) ; `ferme` dit seulement que les p − 1 réponses sont justes et que la dernière retombe sur d1, et `visites` combien de degrés le tour a vus.
- **Le tour se lit à `température 0`.** À T = 1, un élève juste 995 fois sur 1000 à chaque pas ne referme un tour de 52 réponses que trois fois sur quatre (0,995^52 ≈ 0,77).
- Sous `transpose`, chaque réponse est la somme des deux précédentes : la marche n’a aucune raison de revenir à son départ en p − 1 pas.
- Un départ que la leçon laisse sur place est refusé (sous `prolonge`, deux fois le même degré).
- Le journal `tours` dit, pour chaque tour, les réponses justes d’affilée (`justes`), si le cercle s’est fermé (`ferme`), et le rang de la première question jamais vue (`premierInedit`).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/tours-clair.svg">
  <img src="docs/schemas/tours.svg" alt="Trois cercles de cinquante-trois degrés : les trois tours seuls de l’élève du Livre V, à zéro, cinq et cinquante-deux pas justes.">
</picture>

*Livre V : le journal `tours`, trois fois du même départ.*

Dans l’exemple, la classe dure huit mesures, de l’époque 0 à l’époque 300 ; puis l’élève fait le tour seul, à partir de 0° et 3°. À cette graine il referme le cercle : seize réponses de trois degrés en trois degrés, la dernière sur 0°.

```clinamen
langue 2
graine 7
tempo 120
tempérament 17 sur la3
clinamen 0.15
réseau élève = prolonge neurones 64 vues 0.7
à 0s corde interroge élève inédites question toutes 1.5s répète 8 époques 0→300 octave -1
à 0s verre interroge élève inédites réponse toutes 1.5s répète 8 époques 0→300 noyau 0.6 halo 0.4
à 0s cloche interroge élève inédites vérité toutes 1.5s répète 8 époques 0→300 octave 1
à 12s corde motif 0° 3° toutes 0.4s dévie 0
à 12.8s verre interroge élève seul depuis 0° 3° toutes 0.4s époques 300 température 0
```

**Erreurs**
- `une interrogation se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)`
- `réseau inconnu « … »`
- `attendu « interroge … vues|inédites question|réponse|vérité » ou « interroge … seul depuis <d1> <d2> » (exemple : interroge … inédites réponse époques 0→600)`
- `attendu « interroge … seul depuis <d1> <d2> », deux degrés (exemple : interroge … seul depuis 0° 3° époques 400)`
- `« seul » depuis … : la leçon y répond toujours …, le tour ne serait qu’une note répétée (partir de deux degrés différents)`
- `« interroge » attend « époques E » ou « époques E0→E1 », entre 0 et … (exemple : époques 0→600)`
- `« seul » se fait à un seul âge du réseau : « époques E », sans rampe (l’élève ne change pas en cours de tour)`
- `« octave » attend un entier entre -3 et 3`
- `degré « … » hors de la tessiture MIDI 0–127 : « interroge … » le jouerait à l’octave …` — le plus aigu des degrés de la ligne qui dépasse, sinon le plus grave
- `trop d’époques distinctes interrogées sur « … » (… au plus pour un réseau de cette taille)`
- `une interrogation est sa seule source de notes (placer « interroge nom » juste après l’organe)`
- `choisir une seule source de notes : « tire » ou « interroge »`
- `« … » ne s’emploie qu’avec « tire »` — `génération`, `échantillon`, `surprise`
- `« fondamentale » fixerait la hauteur du spectre : une interrogation est sa seule source de notes`
- `« dévie » n’a pas cours sur une ligne « interroge » : les degrés y sont tenus exacts`

Hors d’une ligne `interroge`, `époques` et `octave` ne sont pas des mots de la langue : ils reçoivent l’avertissement ordinaire d’un paramètre inconnu.

### 8.17 Apprendre sans bloquer

Apprendre prend du temps, et `compiler(source)` est synchrone : à froid, une partition à réseau y apprend sur place, d’une traite. C’est la voie des outils en ligne de commande et des tests.

Là où quelqu’un écoute ou regarde, une interface appelle d’abord, dans `src/langue/apprendre.js` :

- `await apprendre(source, { onProgres, poursuivre })` : apprend tout ce que la partition demandera à ses réseaux, puis rend la main. La compilation qui suit ne fait plus que relire ce qui est appris. `onProgres` reçoit l’avancement, de 0 à 1 ; `poursuivre()`, s’il rend `false`, abandonne. La promesse rend `true` quand tout est appris, `false` après un abandon.
- `resteAApprendre(source)` : vrai s’il y aurait à attendre.

L’apprentissage a lieu hors du fil principal, dans un Web Worker ; à défaut de worker, par tranches de quelques millisecondes sur le fil principal, qui rend la main entre deux tranches. Un seul apprentissage à la fois : les appels se suivent. Dans le dépôt, le concert, l’éditeur (Écrire → Jouer) et le rendu hors ligne passent par `apprendre` : une œuvre à réseau s’apprend derrière un voile qui dit son avancement, puis le concert se monte (`src/ecran/apprentissage.js`).

**Mêmes poids par toutes les voies et dans tous les moteurs** : worker, tranches ou compilation synchrone, le réseau d’une graine est le même au bit, et ses réponses aussi (8.14).

Ce qui est appris reste en mémoire le temps de la page, pour trois réseaux au plus — les derniers employés. Recharger la page, c’est réapprendre.

### 8.18 `soit … = écoute pouls|hauteur`

```
soit <nom> = écoute pouls|hauteur [<organe>] de <T1> à <T2>
```

La partition mesure ce qui vient de sonner, et s’en sert : `soit` lie une valeur mesurée à un nom.

- **Ce qu’elle entend, au juste.** Les événements compilés qui commencent dans la fenêtre, de `T1` (compris) à `T2` (exclu), à l’instant où ils sonnent — écarts du clinamen compris —, où qu’ils soient écrits dans le texte (8.1). Avec un organe, seul cet organe est écouté. Les fantômes d’un halo et les collisions n’y entrent pas. Une note écrite après `T2` n’y entre pas non plus, même si son écart la fait sonner un peu avant.
- **Ce n’est pas le son rendu.** L’écoute lit la liste des événements, pas un signal : ni la réverbération, ni la résonance d’une note plus ancienne, ni ce qu’un timbre fait d’une hauteur n’y sont. La mesure du son lui-même est l’affaire de l’oreille de contrôle (8.19), après le rendu ; la langue ne sait pas s’en servir.
- `pouls` : la médiane des intervalles entre attaques successives, en secondes. Une attaque est le début d’un événement qui sonne ; deux attaques à moins de 30 ms n’en font qu’une. À moins de deux attaques, le pouls vaut un temps du tempo, et la compilation le dit.
- `hauteur` : la hauteur la plus fréquente, la plus grave en cas d’égalité. C’est la hauteur qui sonne : sous un tempérament, le degré le plus proche, sans repli d’octave (70° reste 70°) ; sinon la note la plus proche. Chaque note d’un accord compte. Seules les notes se lisent : un spectre à sa seule `fondamentale`, une cloche sans note sonnent sans hauteur lue. S’il n’y a aucune note à entendre, la hauteur vaut 0° (ou `la4` sans tempérament), et la compilation le dit — en nommant les sons sans note qui ont sonné.
- La valeur n’existe qu’à `T2`. Elle s’emploie **plus bas dans le texte** que son `soit`, sur une ligne qui ne commence pas avant `T2`, et sur un organe qui sonne.
  - Un pouls est une durée : il s’écrit après `toutes`, `durée` ou `syllabe`, seul ou avec un facteur — `pouls×4`, `pouls/2` (`×`, `*` ou `/`, suivi d’un nombre de 1/64 à 64). Écrite deux fois sur une ligne, une durée garde sa dernière valeur, écoutée ou écrite, comme tout paramètre (`durée 2s durée pouls` dure un pouls).
  - Une hauteur s’écrit où s’écrit une note : note d’un organe, élément d’un `motif`, `sur` du chœur, `hauteur` de la pluie. Elle ne s’ajoute pas à une ligne qui tire, rappelle ou interroge.
- La valeur mesurée change ce qui sonne, non l’identité de la ligne : ses tirages et ses écarts restent ceux de ce qui est écrit (8.1).
- Sous `mondes 2`, chaque monde s’écoute lui-même.
- Le journal `ecoutes` garde chaque mesure (8.13).

**Limites.** Un chœur compte pour une seule attaque, son début, quel que soit le nombre de ses syllabes. L’écoute ne connaît que les notes écrites : la `fondamentale` d’un spectre, donnée en hertz, ne s’y entend pas. Une valeur écoutée ne sert ni d’indice à `rappelle ~`, ni de repère temporel, et ne se transpose pas.

```clinamen
langue 2
graine 7
clinamen 0
possibles pas = ré5 ×3 | fa5 ×2 | la5
à 0s verre tire pas toutes 0.4s répète 10 température 1
soit pouls = écoute pouls verre de 0s à 4s
soit ton = écoute hauteur verre de 0s à 4s
à 4s corde motif ton _ ton toutes pouls
à 6s orgue ton durée pouls×4
```

**Erreurs**
- `« … » ne peut pas nommer une valeur écoutée : le nom doit être distinct des notes, des paramètres et des mots de la langue`
- `attendu « soit … = écoute pouls|hauteur [organe] de <T1> à <T2> »`
- `« … » n’est pas un organe qui sonne (exemple : soit … = écoute … verre de 0:20 à 0:36)`
- `écoute « … » : attendu « de <T1> à <T2> », avec T2 après T1`
- `écoute « … » : « … » inattendu`
- `« … » est employée avant d’être liée (son écoute est plus bas, ligne …)`
- `« … » n’est liée qu’à …, à la fin de son écoute : cette ligne commence avant`
- `« … » : une valeur écoutée ne s’emploie que sur un organe qui sonne`
- `« … » est une durée : elle s’écrit après « toutes », « durée » ou « syllabe »`
- `« … » est une hauteur, pas une durée`
- `« … » : cette ligne a déjà sa source de notes`
- `« … » : une valeur écoutée se multiplie ou se divise par un nombre de 1/… à …`

**Avertissements**
- `« … » — moins de deux attaques … : le pouls est le temps du tempo`
- `« … » — aucune note … : la hauteur est …` — ou, si des sons sans note ont sonné : `« … » — aucune note …, mais N sons sans note (…), dont l’écoute ne lit pas la hauteur : la hauteur est …`

### 8.19 L’oreille de contrôle

La langue tient parole si ce qu’elle écrit se retrouve dans le son. `tools/noyau-ecoute.mjs` le contrôle sur le rendu d’une pièce (`npm run ecoute`) : il prend dans les journaux l’endroit où chercher — un instant, un canal, une grille de fréquences —, jamais la réponse. Quatre de ses lectures sont décrites ici, pour qu’un autre lecteur, personne ou modèle, refasse la même mesure.

- **Un degré** (`relireDegre`) : chaque réponse d’un réseau, chaque pas d’un tour.
  - Canal : le gauche si le `pan` de l’événement est sous −0,2, le droit s’il passe 0,2, sinon la demi-somme des deux.
  - Fenêtres : deux, de même longueur — les trois quarts du temps dont la note dispose (un tiers du pas dans une mesure à trois temps, le pas entier dans un tour), entre 0,1 et 0,3 s. L’une finit 5 ms avant l’instant de la note, l’autre commence 5 ms après.
  - Estimateur : pour chacun des p degrés de l’octave de la ligne, la puissance du signal à la fréquence du degré (corrélation avec une sinusoïde complexe, sous une fenêtre de Hann), après l’instant moins avant. Le degré relu est celui dont la puissance monte le plus : ce qui résonne encore des notes précédentes décroît, et ne compte pas.
  - Seuil : si aucune hausse n’atteint 1e-10 (une note à −80 dB environ), rien n’a attaqué et aucun degré n’est relu.
  - Grille : les fréquences du tempérament, lues avec l’étirement de l’événement sous `gamme selon spectre`.
- **Un pouls** (`relirePouls`) : chaque `soit … = écoute pouls`.
  - Fenêtre : celle de l’écoute, prolongée de 30 ms.
  - Enveloppe d’attaques : trames de 1024 points au pas de 256, sous une fenêtre de Hann ; à chaque trame, la somme des hausses du module compressé, ln(1 + 1000·module), dans la bande des notes que l’organe écouté joue dans la fenêtre (élargie de 6 % de chaque côté), prolongée vers l’aigu jusqu’à huit fois sa borne haute et 10 kHz au plus.
  - Estimateur : l’autocorrélation de cette enveloppe, sa moyenne retirée, pour les périodes de 60 ms à 3 s (la moitié de la fenêtre au plus). Le pouls est le premier sommet qui atteint la moitié du plus haut, affiné par une parabole.
- **Une hauteur** (`relireHauteur`) : chaque `soit … = écoute hauteur`.
  - Fenêtre : celle de l’écoute, prolongée de 0,25 s.
  - Spectre : la moyenne des spectres de puissance de trames de 16384 points au pas de 4096, sous une fenêtre de Hann.
  - Estimateur : la crête de ce spectre dans la bande des notes de l’organe écouté (élargie de 6 % de chaque côté), affinée par une parabole sur son logarithme.
  - Arrondi : au degré du tempérament le plus proche ; sans tempérament, à la note la plus proche.
- **Des décharges** (`relireDecharges`) : chaque ligne `décharge`. Ici le journal ne donne ni les instants ni les neurones — ce sont eux qu’il faut retrouver —, seulement la fenêtre, le canal et les notes de la grappe. Le canal est l’oreille où sonnent toutes ses décharges, ou les deux quand son `pan` les fait passer d’un côté à l’autre ; sur un extrait, seules se comparent les décharges que le son laisse relire (0,31 s de son après elles).
  - Enveloppe d’attaques : trames de 1024 points au pas de 256, sous une fenêtre de Hann ; à chaque trame, dans la bande qui va de 6 % sous la plus grave des notes jusqu’à huit fois la plus aiguë (10 kHz au plus), la somme des hausses du module compressé, ln(1 + 1000·module) — chacune comptée contre le plus fort des trois canaux voisins deux trames plus tôt, et seulement si elle dépasse 0,1 : une note qui résonne et bat ne monte pas ainsi, une attaque si.
  - Attaques : les sommets de cette enveloppe, maxima sur ±25 ms, d’au moins un dixième du plus fort sommet de la fenêtre (et d’au moins 1) — sur un vrai rendu, une attaque y monte de quelques centaines, un son tenu n’y tremble que de quelques unités ; l’instant est celui de la trame plus 0,6 trame, décalage mesuré sur des notes pincées. Deux attaques à moins de 40 ms n’en font qu’une.
  - Le neurone : celui dont la note monte le plus à l’attaque (comme un degré, mais parmi les seules notes de la grappe), si elle monte d’au moins un facteur 2 ; sinon, parmi les notes qui sonnent au quart au moins de la plus forte, celui dont la note perd le moins, ou gagne le plus, en proportion — une note qui se répète pendant qu’elle résonne peut ne pas monter, ses deux ondes s’ajoutant selon leur phase, et les autres ne font que décroître.
  - Ce qui se compare au journal : les décharges retrouvées à 30 ms près, et la même statistique de part et d’autre — l’intervalle médian, la variation des intervalles (écart type sur moyenne), l’alternance (la part des décharges consécutives faites par deux neurones différents), le gagnant (le neurone le plus fréquent) et sa part.

Sous `mondes 2`, un pouls ou une hauteur se relit dans l’oreille de son monde : la gauche pour A, la droite pour B.

**Ce que cette oreille ne garantit pas.** Le degré relu est celui qui attaque le plus fort dans l’octave et le canal de la réponse : une autre voix qui attaque au même instant, au même endroit et plus fort l’emporte. Deux degrés voisins de 53 ne sont qu’à 22,6 cents : une fenêtre de 0,3 s ne les sépare pas toujours. Le pouls relu suppose des attaques franches. La hauteur relue est la plus énergique, celle que la partition lie est la plus fréquente : elles peuvent différer. Deux décharges à moins de 40 ms n’en font qu’une ; une note qui se répète en résonnant encore se lit parfois de travers, plus souvent sous un timbre dont les partiels tombent sur les autres notes de la grappe ; sous `mondes 2`, les décharges ne sont pas relues.

Les autres lectures de l’outil — l’entropie des hauteurs par fenêtre, la corrélation des deux oreilles, la mémoire chiffrée relue par le décodeur (8.11), la matrice d’auto-ressemblance — sont décrites en tête de son fichier.

### 8.20 Compiler à une adresse : `compiler(source, options)`

```js
compiler(source, { graine, choixImposes, variables, naissances })
```

Les options ne sont pas des mots de la langue. La partition ne change pas : c’est le même texte, compilé ailleurs. Elles servent à une pièce dont l’état dépend d’autre chose que de son texte — « Le monde », dont chaque page se compile à l’adresse de l’heure — et à tout outil qui veut tirer une loi sous une autre graine sans réécrire son en-tête.

- Sans options, rien ne change d’un bit. Avec options, `source` est le texte de la partition, et il commence par `langue 2`. Chaque option est facultative ; une option inconnue est refusée.
- `graine` (un entier) remplace celle de l’en-tête pour toute la compilation : écarts, tirages, choix. Compiler avec `graine: 12` donne les mêmes événements qu’écrire `graine 12` en tête. `meta.graine` vaut l’option, `meta.graineEcrite` garde celle du texte (8.13).
- `choixImposes` (`{ nom: option }`) : un `choix` déclaré (8.3) n’est plus tiré, il est imposé, et les lignes `si nom option` suivent. Les autres choix restent tirés par la graine ; en imposer un ne déplace aucun autre tirage. Sous `mondes 2`, les deux mondes reçoivent le même.
- `variables` (`{ nom: nombre }`) : là où la langue attend un nombre, le nom vaut sa valeur.
  - Cela vaut pour la valeur d’un paramètre (`génération âge`), la borne d’une rampe (`0→chaleur`), un poids (`×poids`, et celui d’une option de `choix` : `nord poids`), une directive d’en-tête (`clinamen vent`), un instant ou une durée (`à départ`, `toutes pas`), `répète coups`, et `transpose ton`, qui veut un entier.
  - Le texte d’une pensée ou d’un chœur n’est pas touché.
  - Un nom de variable suit la règle des noms (8.2). Ce n’est ni un mot de la langue, ni une note, ni un nom que la partition déclare.
  - Les mots qu’une ligne écrit en valeur sont aussi des mots de la langue : les noms de mode (`dorien`, `mineur`, `chromatique`…), les voyelles (`o`, `ou`, `ɔ`…) et `φ`. Une variable de ce nom changerait `mode ré dorien` ou `voyelle ou→o` en une faute que la ligne mettrait sur la partition, ou `étiré φ` sans un mot : elle est refusée d’emblée, et le refus dit, pour un mode ou une voyelle, ce qu’il est.
  - Une variable et une valeur écoutée (`soit`, 8.18) donnent toutes deux un nombre à une ligne, par leur nom : elles partagent un seul espace de noms, celui des mémoires, des choix, des possibles et des réseaux. Un `soit` ou un `réseau` du nom d’une variable donnée est un doublon, refusé à la ligne de sa déclaration, que la partition emploie la variable ou non.
  - Les mots de l’écoute et du réseau sont des mots de la langue, qu’une variable ne peut pas porter : `soit`, `pouls`, `réseau`, `prolonge`, `neurones`, `vues`, `inédites`, `interroge`, `seul`, `depuis`, `question`, `réponse`, `vérité`, `époques`, `octave`. L’asymétrie est voulue : `soit pouls = écoute pouls …` reste permis, une variable `pouls` ne l’est pas — elle remplacerait la mesure sur toute ligne `soit`.
  - Sur une même ligne, les deux se côtoient (`toutes battue force voile` : `battue` écoutée, `voile` donnée), et les bornes d’une écoute peuvent être des variables (`de départ à fin`). Mais une valeur écoutée ne se multiplie que par un nombre écrit (`battue×2`), non par une variable.
  - Une variable que la partition ne nomme pas est sans effet. Une partition qui nomme une variable ne compile pas sans elle : la ligne est en erreur, jamais ignorée.
  - La valeur est lue au bit près, comme si elle était écrite en chiffres.
- `naissances` (`{ nom de possibles: graine }`) : la lignée de ces possibles — ce que `génération` en fait (8.10) — se tire de cette graine, non de celle de la compilation. Deux hasards sont ainsi séparés : la graine de naissance décide de la façon dont une loi s’use, la graine de la compilation de ce que l’on y tire. Une loi vieillit alors de la même façon d’une compilation à l’autre.

La partition ci-dessous ne compile pas seule : elle nomme six nombres qu’elle n’écrit pas.

```
langue 2
graine 7
clinamen vent
choix héritier = bronze 1 | bois 1
mémoire thème = ré4 fa4 la4
possibles ciel = ré5 ×3 | fa5 ×2 | la5 | _
à 0s cloche rappelle thème transpose ton dévie 0 si héritier bronze
à 0s corde rappelle thème transpose ton dévie 0 si héritier bois
à départ verre tire ciel toutes pas répète coups génération âge échantillon 8 dévie 0
```

```js
compiler(source, {
  graine: 12,
  choixImposes: { héritier: 'bois' },
  variables: { vent: 0.1, ton: -5, départ: 2, pas: 0.5, coups: 6, âge: 3 },
  naissances: { ciel: 5 },
})
```

Compilée ainsi, c’est la corde qui joue le thème, une quarte plus bas (la3, do4, mi4) ; le verre tire six fois, de 2 s à 4,5 s, dans la loi `ciel` vieillie de trois générations. Avec la graine de naissance 5, le la5 y est mort et le fa5 a pris le dessus : c’est vrai quelle que soit l’option `graine`, qui ne change que les six tirages.

**L’adresse d’une page.** « Le monde » (`oeuvres/monde/monde.clinamen`) est écrit de cette façon : sa partition est une page, qui ne compile pas sans l’heure. Une horloge (`src/monde/horloge.js`) calcule les quatre options depuis l’heure universelle et la graine écrite en tête, qui est celle du monde. `etatDuMonde(ms, loi)`, où `ms` compte les millisecondes UTC, rend entre autres `optionsDeCompilation` et `adresse` :

```
adresse = { loi, graine, page, texte: "monde:<empreinte de la loi>/<graine du monde>/<numéro de page>" }
```

- Le numéro de page est la partie entière de l’heure divisée par la durée de la page (une minute) : c’est la minute en cours, comptée depuis l’origine des temps UTC. Aucun fuseau n’y entre.
- La graine d’une page ne dépend que de la graine du monde et de son numéro ; la graine de naissance d’une lignée, de la graine du monde et de son rang de naissance.
- L’empreinte est celle du texte de la partition : une loi retouchée a d’autres adresses.
- `compilerPage(loi, page)` (`src/monde/loi.js`) recompile une page par son seul numéro. Ni l’heure de la machine, ni ce qui a été joué avant n’y entrent : l’adresse suffit à retrouver ce qui a sonné, n’importe quand et n’importe où.
- Ce que `compilerPage` rend est la partition compilée aux options de l’heure, à une marque près : ses sons d’orgue portent un drapeau, `phasePrereglee`. L’organe qui le voit pose la fréquence de ses oscillateurs avant leur premier échantillon (`src/son/organes/orgue.js`) : leur phase de départ ne dépend plus de l’instant où le rendu a commencé, et qui entre au milieu d’une page entend le même orgue, jusqu’à la phase, que qui la joue depuis son bord. Ce drapeau n’est pas un mot de la langue : aucune partition ne peut l’écrire, `compiler` ne le pose pas, et l’orgue de toute autre pièce sonne comme sans lui (`tests/monde-orgue.test.mjs`). Le chœur et la batterie ne l’ont pas.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/horloge-du-monde-clair.svg">
  <img src="docs/schemas/horloge-du-monde.svg" alt="Une horloge de vingt-quatre heures en six régions, une par Livre, avec les relèves à 6 h et 18 h UTC ; à côté, les lignées sur deux jours.">
</picture>

*« Le monde » : ce que l’horloge tire de l’heure universelle (`etatDuMonde`).*

`src/monde/horloge.js` ne lit aucune horloge : l’heure lui est donnée. Deux machines qui lui donnent la même heure compilent la même page ; que leurs horloges s’accordent n’est pas l’affaire de la langue.

**Erreurs** — celles qui tiennent aux options ne portent pas de numéro de ligne, et viennent les premières ; puis celles de la partition, dans l’ordre des lignes
- `options de compilation : attendu un objet { graine, choixImposes, variables, naissances }`
- `option de compilation inconnue « … »`
- `les options de compilation demandent le texte de la partition`
- `les options de compilation demandent « langue 2 » en première instruction`
- `option « graine » : entier attendu`
- `option « choixImposes » : attendu un objet { nom: option }`
- `option « choixImposes » : choix inconnu « … »`
- `option « choixImposes » : texte attendu pour « … »` — l’option imposée n’est pas un texte
- `option « choixImposes » : option inconnue « … » dans « … »`
- `option « variables » : attendu un objet { nom: nombre }`
- `option « variables » : « … » n’est pas un identifiant (une lettre, puis lettres, chiffres, _ ou -)`
- `option « variables » : « … » est un mot de la langue` — suivi de `(un mode)` ou `(une voyelle)` pour ces mots
- `option « variables » : « … » est une note`
- `option « variables » : nombre fini attendu pour « … »`
- `option « variables » : « … » est donné deux fois` — deux écritures du même nom
- `« … » est une variable de compilation : nom déjà pris` — un choix, ou l’une de ses options, porte le nom d’une variable
- `nom déjà déclaré « … »` — une mémoire, des possibles, une valeur écoutée (`soit`) ou un réseau portent le nom d’une variable
- `« transpose » attend un nombre entier de demi-tons : « … » vaut …`
- `option « naissances » : attendu un objet { nom de possibles: graine }`
- `option « naissances » : possibles inconnus « … »`
- `option « naissances » : graine entière attendue pour « … »`
- `valeur numérique invalide « … » pour « … »` — une variable nommée sans sa valeur, à la place d’un paramètre
- `durée invalide « … » pour « … »` — de même, après `toutes` ou `durée`
- `temps invalide « … »` — de même, à la place d’un instant
- `valeur de clinamen attendue entre 0 et 2` — de même, après `clinamen`

### 8.21 `neurones`, `décharge`, `courant`, `fuite`, `inhibition`, `réfraction`

```
neurones <nom> = <note> <note> … [fuite <D>] [inhibition <g>] [réfraction <D>]
de <T1> à <T2> <organe> décharge <nom> [courant <c>|<c0→c1>] [inhibition <g>|<g0→g1>] [température <T>] [durée <D>] [paramètres…]
```

Partout ailleurs, le temps d’une partition est écrit : un instant, un pas (`toutes`), un tempo. Ici, il ne l’est pas. Une grappe de neurones artificiels à intégration et fuite reçoit un courant ; chacun l’accumule et le perd, et quand son potentiel passe le seuil, il décharge : sa note sonne. Chaque décharge fait reculer les autres. Le rythme naît de cette compétition, et personne ne l’écrit.

- `neurones` déclare la grappe : une note par neurone (une note nommée ou un degré, sans silence), de 1 à 16, chaque note dans la tessiture MIDI 0–127. Un nom de neurones obéit à la règle des noms (8.2) ; ce n’est ni une note, ni un paramètre, ni un mot de cette section.
- **Le modèle.** Le seuil vaut 1, le repos 0 : le courant et l’inhibition se comptent en seuils. Le potentiel de chaque neurone fuit vers le courant reçu, avec la constante de temps `fuite` (0,5 s par défaut, de 0,02 à 10 s). Quand il passe le seuil, le neurone décharge, retombe à 0 et se tait pendant sa `réfraction` (0,1 s par défaut, de 0,02 à 4 s) ; au même instant, chacun des autres perd `inhibition` (0,5 par défaut, de 0 à 4).
- **Ce qu’on peut prévoir.** Seul, sans bruit, un neurone sous un courant I ne décharge jamais si I < 1 ; au-dessus, il décharge toutes les `fuite`·ln(I / (I − 1)) secondes, réfraction en plus. Ensemble : sans inhibition, chacun garde sa période ; avec une inhibition modérée, ils passent chacun à leur tour, et la grappe trouve un pouls qui n’est la période d’aucun d’eux ; quand l’inhibition dépasse le seuil, le premier qui décharge retire aux autres plus qu’ils n’ont, et le gagnant prend tout.
- `décharge <nom>` s’écrit **juste après l’organe** (un organe à hauteurs) ; la ligne n’a pas d’autre source de notes. Elle s’écrit sur une fenêtre, `de T1 à T2` (300 s au plus) : le temps pendant lequel le courant passe ; sans `durée` en tête, la pièce dure au moins jusqu’à sa fin, même si aucune décharge n’y sonne. Chaque décharge y sonne la note de son neurone, à son instant, pour `durée` (à défaut, la durée propre de l’organe). `toutes` et `répète` n’y ont pas cours.
- `courant` (1,2 par défaut, de 0 à 10) et `inhibition` (de 0 à 4 ; à défaut, celle des neurones) s’écrivent sur la ligne, rampe admise : la rampe s’étale sur la fenêtre. Les autres rampes de la ligne (`force`, `pan`…) aussi : chaque décharge prend la valeur de son instant.
- **Le bruit et la température.** Le courant d’entrée est bruité, et le bruit vient de la graine. La température le règle : T = clinamen(t) / étalon, ou la `température` de la ligne (rampe admise). Comme une agitation thermique, la variance du potentiel est proportionnelle à T : à courant constant, il fluctue autour de sa valeur d’équilibre avec un écart type de 0,1·√T seuil. À T = 0, rien n’est bruité. Sous le seuil, seul le bruit fait décharger.
- **Aucune grille.** La simulation avance par pas de 2 ms (le dernier s’arrête à la fin de la fenêtre), mais l’instant d’une décharge est celui où le potentiel passe le seuil, pris dans le pas : il ne tombe pas sur la grille du pas. Le tempo n’y est pour rien.
- **Les mêmes neurones d’une ligne à l’autre.** La première ligne qui joue une grappe l’éveille : ses potentiels de départ sont tirés, sous le seuil, de la graine et de son nom. Chaque ligne suivante la reprend là où la précédente l’a laissée, après qu’elle a fui, sans courant ni bruit, le temps qui les sépare. Une grappe ne vit qu’une histoire : deux lignes ne la jouent pas en même temps, sauf sous deux options d’un même choix (8.3).
- **`dévie 0` est imposé** à toute la ligne : le clinamen y est déjà le bruit, il ne déplace pas en plus les instants ni les hauteurs. Écrire `dévie 0` est permis.
- Sous `mondes 2`, les deux mondes éveillent la grappe de la même façon et la bruitent chacun à sa manière : à T = 0, un seul monde ; dès que T monte, deux.
- **Bornes.** Une ligne donne 1024 décharges au plus : au-delà, elle se tait, et la compilation le dit.
- La simulation n’emploie que + − × ÷, la racine carrée et l’exponentielle de l’arithmétique exacte : les mêmes instants dans tous les moteurs (8.14).
- Chaque événement porte `decharge` ; le journal `decharges` garde chaque décharge, avec les potentiels de toute la grappe à son instant (8.13). Une écoute (`soit … = écoute pouls`, 8.18) entend le pouls que la grappe fait naître.
- `neurones`, `décharge`, `courant`, `fuite`, `inhibition` et `réfraction` sont des mots de la langue : une variable de compilation ne les porte pas (8.20).

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/schemas/decharges-clair.svg">
  <img src="docs/schemas/decharges.svg" alt="Les décharges de la pièce, une rangée par neurone, sous le courant et l’inhibition : d’abord rares et irrégulières, puis un pouls régulier où les cinq notes passent à tour de rôle, puis un neurone qui prend tout, puis la chaleur qui rend la main à chacun. En bas, trois secondes de près : 0,344 s entre deux décharges.">
</picture>

*« Décharges » : le journal `decharges` de la pièce, neurone par neurone.*

Dans l’exemple, la même grappe passe trois fois. De 0 à 20 s, le courant reste sous le seuil : seul le bruit la fait décharger, rarement et sans régularité. De 20 à 40 s, il passe au-dessus et le bruit se tait : en deux secondes la grappe trouve un pouls que rien n’écrit, et chaque neurone y passe à son tour, toujours dans le même ordre. À 40 s, l’inhibition dépasse le seuil : le premier qui décharge fait taire tous les autres.

```clinamen
langue 2
graine 7
tempérament 53 sur la4
clinamen 0.15
neurones grappe = 0° 9° 17° 31° 44° fuite 0.4s inhibition 0.6 réfraction 0.08s
de 0:00 à 0:20 cloche décharge grappe courant 0.9
de 0:20 à 0:40 cloche décharge grappe courant 1.4 température 0
de 0:40 à 0:50 cloche décharge grappe courant 1.4 inhibition 1.5 température 0
```

**Erreurs**
- `le nom des neurones doit être distinct des notes et des paramètres`
- `déclaration incomplète de « … » après le signe =`
- `un neurone porte une note, pas un silence (« … »)`
- `note inconnue « … » dans « … »`
- `degré « … » hors de la tessiture MIDI 0–127 dans « … »`
- `de 1 à 16 neurones dans « … », une note par neurone`
- `« fuite » attend une durée entre 0.02s et 10s (exemple : fuite 0.8s)`
- `« réfraction » attend une durée entre 0.02s et 4s (exemple : réfraction 0.1s)`
- `« inhibition » attend un nombre entre 0 et 4 (exemple : inhibition 0.6)`
- `« … » écrit deux fois dans « … »`
- `« … » inattendu dans les neurones « … »`
- `une décharge se joue sur un organe à hauteurs (cloche, verre, corde, orgue, spectre, chimère)`
- `choisir une seule source de notes : « tire », « interroge » ou « décharge »`
- `neurones inconnus « … »`
- `une ligne « décharge » s’écrit sur une fenêtre : de <T1> à <T2> (exemple : de 0:10 à 1:10 verre décharge …)`
- `fenêtre de décharges trop longue : 300 s au plus`
- `les neurones « … » jouent déjà de … à … (ligne …) : une seule ligne à la fois`
- `une ligne « décharge » est sa seule source de notes (placer « décharge nom » juste après l’organe)`
- `« … » n’a pas cours sur une ligne « décharge » : son temps est celui des décharges` — `toutes`, `répète`
- `« … » n’a pas cours sur une ligne « décharge »` — `noyau`, `halo`, `génération`, `échantillon`, `surprise`, `netteté`, `oubli`, `résumé`
- `« … » se déclare avec les neurones (exemple : neurones … = 0° 9° 17° fuite 0.8s)` — `fuite` ; de même `réfraction`, avec `réfraction 0.1s`
- `« dévie » n’a pas cours sur une ligne « décharge » : ses instants et ses hauteurs sont ceux des décharges`
- `« fondamentale » fixerait la hauteur du spectre : une ligne « décharge » est sa seule source de notes`
- `« courant » attend un nombre ou une rampe entre 0 et 10 (exemple : courant 0.9→1.4)`
- `« inhibition » attend un nombre ou une rampe entre 0 et 4 (exemple : inhibition 0.2→0.8)`
- `« durée » attend la durée de chaque note (exemple : durée 0.8s)`

**Avertissements**
- `« décharge … » atteint … décharges à … : la ligne se tait ensuite (moins de courant, une réfraction plus longue ou une fenêtre plus courte)` — le plafond, 1024

### 8.22 Repères

Ce que les mots de la langue 2 doivent à la recherche, pour qui veut remonter aux sources.

- **`surprise`.** L’idée que l’émotion musicale tient à l’attente vient de Leonard B. Meyer, *Emotion and Meaning in Music* (1956). Le modèle qui la compte en bits ici est de la famille de celui de Marcus Pearce (thèse, City University, Londres, 2005) : un modèle de Markov d’ordre variable, qui prédit l’événement suivant.
- **`rappelle ~`, `netteté`.** H. Ramsauer et al., « Hopfield Networks is All You Need » (2020) : la règle de mise à jour d’une mémoire associative moderne est celle d’une tête d’attention, et l’article en décrit les trois régimes — un souvenir seul, un mélange de souvenirs voisins, la moyenne de tous.
- **`réseau`.** Qu’un petit réseau sache par cœur une arithmétique d’horloge bien avant de la comprendre : A. Power et al., « Grokking: Generalization Beyond Overfitting on Small Algorithmic Datasets » (2022). Ce qu’il a appris quand il a compris, des rotations sur un cercle : N. Nanda et al., « Progress measures for grokking via mechanistic interpretability » (2023). Le réseau de la langue — une couche cachée, activation et perte quadratiques — est fait d’après A. Gromov, « Grokking modular arithmetic » (2023).
- **`décharge`.** Le neurone qui intègre un courant et décharge à un seuil vient de L. Lapicque, « Recherches quantitatives sur l’excitation électrique des nerfs traitée comme une polarisation » (*Journal de physiologie et de pathologie générale*, 1907) ; la fuite et la réfraction en sont les ajouts devenus classiques.
- **`génération`.** I. Shumailov et al., « AI models collapse when trained on recursively generated data » (*Nature*, 2024) : un modèle nourri de ses propres sorties perd d’abord les queues de sa distribution.
- **`tempérament … étiré`, `gamme selon spectre`.** Que la consonance dépend du spectre, et qu’une gamme s’accorde à un timbre : W. Sethares, *Tuning, Timbre, Spectrum, Scale* (1998).
- **`tempérament 53`.** Que cinquante-trois quintes font presque trente et une octaves a été observé par Jing Fang, puis par Nicolas Mercator ; William Holder a remarqué la justesse de sa tierce. Sa quinte, à 31 degrés, est à 0,07 cent de la quinte pure ; sa tierce, à 17 degrés, à 1,4 cent de la tierce pure.

### 8.23 Le statut des mots

La langue s’est donné une règle d’entrée : « Un mot n’entre dans la langue que si une autre IA peut l’apprendre en l’écoutant » ([`MANIFESTE.md`](MANIFESTE.md#la-règle-dentrée--une-dette)). Chaque mot de la langue 2 porte donc un statut.

- **« éprouvé »** : une autre machine l’a appris en l’écoutant, là où un témoin sans leçon a échoué, et l’épreuve se relit dans le dépôt. Elle se range dans un dossier de `epreuves/`, qui garde ses pièces : la leçon, les passages, les réponses de l’élève et celles du témoin, le critère écrit avant le lancement.
- **« décrété »** : le mot est entré sans cette épreuve, ou sans qu’elle se relise ici.

**Éprouvés** : aucun.

**Décrétés** : `langue 2`, `mémoire`, `rappelle`, `rétrograde`, `transpose`, `choix`, `si`, `possibles`, `tire`, `température`, `étalon`, `noyau`, `halo`, `mondes`, `rappelle ~`, `netteté`, `oubli`, `résumé`, `écoute`, `tempérament`, `étiré`, `horloge`, `gamme selon spectre`, `génération`, `échantillon`, `chiffre`, `delta`, `trame`, `surprise`, `réseau`, `prolonge`, `neurones`, `vues`, `interroge`, `question`, `réponse`, `vérité`, `inédites`, `époques`, `octave`, `seul`, `depuis`, `soit`, `pouls`, `hauteur`, `décharge`, `courant`, `fuite`, `inhibition`, `réfraction`.

`rappelle ~` a passé une épreuve, avec son témoin (`DC-18`) : le geste se devine sans leçon, la mesure de la ressemblance s’apprend en écoutant. Ses pièces ne sont pas dans le dépôt : il reste « décrété » tant qu’elles n’y sont pas. Un mot éprouvé s’écrit suivi, entre parenthèses, d’un renvoi vers son dossier de `epreuves/`. Un test tient ces statuts, et la liste égale aux mots que le code connaît (`tests/manifeste-doc.test.mjs`).
