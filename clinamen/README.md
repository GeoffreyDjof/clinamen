# CLINAMEN — l’application

Tout se lance depuis ce dossier. Ce qu’est l’œuvre : [`../README.md`](../README.md) et [`MANIFESTE.md`](MANIFESTE.md) ; sa science, schéma par schéma : [`docs/mecanismes.md`](docs/mecanismes.md).

## Commandes

```sh
npm ci                  # dépendances de développement : esbuild, Playwright
npm run build           # src/ et oeuvres/ → src/generated/, dist/clinamen.html et dist/un-rien.html
npm test                # tests unitaires (tests/*.test.mjs)
npm run fumee           # tests navigateur dans Chrome, bureau et mobile ; captures dans ecoutes/fumee/
npm run studio          # serveur local (Python 3), http://127.0.0.1:4174 : index.html et un-rien.html chargent src/ sans construction

npm run ecoute -- oeuvres/livres/2-le-clinamen.clinamen --images 16   # rendu hors ligne : son, spectre, onde, planche, rapport
npm run film -- oeuvres/03-devie.clinamen --de 135 --a 202            # film MP4
node tools/monde-ecoute.mjs ecoute 2027-01-01T05:58:00Z --pages 4    # « Le monde » à une heure fixe
node tools/graines.mjs 6                                              # sur quelles graines la forme d’un Livre tombe
node tools/empreinte.mjs                                              # empreinte des événements compilés des Livres
npm run schemas                                                       # recalcule les schémas de docs/schemas/ depuis le compilateur
```

La fumée, l’écoute, le film et le monde ouvrent Chrome par Playwright et lisent `dist/clinamen.html` (la fumée lit aussi `dist/un-rien.html`) : construire d’abord. L’écoute, le film et le monde demandent aussi `ffmpeg`. Leurs sorties vont dans `ecoutes/` et `films/`, en local.

## Carte

| dossier | contenu |
| --- | --- |
| `src/langue/` | texte → arbre (`parse.js`), arbre → événements (`compile.js`) ; langue 2 : possibles et tirages (`noyau.js`), mémoire, tempéraments, surprise, réseau, écoute ; arithmétique exacte (`exact.js`) |
| `src/son/` | moteur Web Audio, ordonnanceur, organes, synthèse spectrale, espaces |
| `src/lumiere/` | scène WebGL2, particules, shaders, synesthésie, toucher |
| `src/ecran/` | ouverture, répertoire, concert, partition vivante, jeu libre, écrire, les six Livres, le monde |
| `src/monde/` | « Le monde » : horloge, loi, tissage des pages, jeu sans fin |
| `src/duo/` | le Duo du Jeu libre : la partition qui grandit, tour après tour (`duo.js`) — la main écrite (cloche, accords), l’écho puis le tirage dans la loi des tours précédents, au verre, en langue 2, sans mot nouveau |
| `src/un-rien/` | « Un rien », la page à côté de l’instrument : la loi que la main pèse et le texte qu’elle écrit (`loi.js` ; les hauteurs des colonnes s’y règlent, dans `HAUTEURS`), la suite (`suite.js`), la pluie en canevas 2D (`pluie.js`), les deux portes vers « Écrire » (`portes.js`) ; son gabarit est `un-rien.html` |
| `src/generated/` | partitions embarquées, produites par `npm run build` |
| `src/main.js` | l’application et l’API `window.CLINAMEN` |
| `docs/` | la documentation : les mécanismes, le dossier pour les scènes ; `schemas/`, les figures que calcule `tools/schemas.mjs` |
| `oeuvres/` | les six œuvres et le tutoriel (première langue) ; `essais/`, un par organe ; `livres/`, les six Livres (langue 2) ; `monde/`, la loi du monde |
| `tools/` | construction, lanceur Chrome, écoute hors ligne et ses prothèses (bits, double écoute, monde), film, graines, empreintes, schémas de la documentation |
| `tests/` | tests unitaires (`*.test.mjs`) et tests navigateur (`fumee.mjs`, `aeronef-interactions.mjs`, `un-rien-fumee.mjs`, `duo-fumee.mjs`) |
| `dist/` | `clinamen.html`, l’instrument entier, et `un-rien.html`, la page « Un rien » : deux fichiers autonomes, hors ligne ; produits par `npm run build` |
| `atelier/` | les œuvres d’autres modèles qui répondent à Clinamen, chacune dans son dossier, avec son protocole et ses mesures ; `oreille/` : « L’oreille que tu m’as laissée » ; [`place-vide/`](atelier/place-vide/) : « La place vide » et « À une nuit près », par Astra |
| `site/` | la page d’accueil du site en ligne ; `.github/workflows/site.yml` la publie à la racine, l’instrument sous `instrument/` et « Un rien » sous `un-rien/` |
| `editions/` | chaque version publiée, figée (`clinamen-vX.Y.html`) |

Hors git, en local : `ecoutes/`, `films/`, `morceaux/`, `node_modules/`.

## L’instrument

**Rien de préfabriqué.** Aucune image, aucun fichier audio, aucune police téléchargée. Le vide noir et la matière lumineuse sont calculés image par image par la carte graphique (WebGL2) ; chaque cloche, chaque corde, chaque voyelle, chaque grincement de porte et chaque réverbération sont synthétisés par équations dans le navigateur (Web Audio).

**Une langue avant les boutons.** L’instrument se joue en écrivant : une partition `.clinamen`, en français, où s’écrivent le temps, la hauteur, la matière, la pensée et le degré de déviation. Le timbre y est continu (les organes `spectre` et `chimère`, les espaces impossibles `anti-cathédrale`, `alchimie` et `möbius`), la probabilité y est un matériau d’écriture (la langue 2), et les motifs s’y nomment, se rappellent et se transposent (`mémoire`).

**Le concert comme rencontre.** L’écran n’est pas un tableau de bord : c’est un vide traversé d’atomes. Les surtitres montrent les pensées écrites dans la partition (`pensée`) ; la partition vivante s’ouvre à la demande ; en concert, la main de qui écoute dévie les notes au passage ; en jeu libre, la main, le souffle et les mots tapés jouent l’instrument.

### Synesthésie : hauteur → couleur, organe → matière

La couleur découle de la structure harmonique, par le cycle des quintes ([`src/lumiere/synesthesie.js`](src/lumiere/synesthesie.js)) :

$$\text{teinte}(\text{classe}) = \bigl(45^\circ + 30^\circ \cdot \text{indiceQuintes}(\text{classe})\bigr) \bmod 360^\circ$$

Deux notes consonantes (quinte, quarte) ont des teintes voisines ; le triton donne la couleur complémentaire exacte.

| Classe | Indice quintes | Teinte (°) | Nuance perçue |
| --- | :---: | :---: | --- |
| Do | 0 | 45° | Or chaud |
| Sol | 1 | 75° | Chartreuse / citron |
| Ré | 2 | 105° | Vert végétal |
| La | 3 | 135° | Émeraude |
| Mi | 4 | 165° | Jade / cyan vert |
| Si | 5 | 195° | Bleu glacier |
| Fa♯ / Sol♭ | 6 | 225° | Outremer (complémentaire de Do) |
| Do♯ / Ré♭ | 7 | 255° | Indigo |
| Sol♯ / La♭ | 8 | 285° | Violet améthyste |
| Ré♯ / Mi♭ | 9 | 315° | Magenta pourpre |
| La♯ / Si♭ | 10 | 345° | Carmin / vermillon |
| Fa | 11 | 15° | Ambre rouge |

- **Registre (octave)** → luminosité, taille et vitesse : le grave est vaste, sombre et lent ; l’aigu est vif, menu et rapide.
- **Force** → saturation et énergie d’émission.
- **Organe → matière** :
  - `pluie` : atomes blancs verticaux (le vide avant l’écart ; colorés quand ils dévient) ;
  - `cloche` / `verre` : anneaux d’onde irisés en expansion ;
  - `chœur` : voiles respirants qui s’ouvrent selon les formants ;
  - `corde` : chaînes d’étincelles en onde stationnaire (vers le rouge-orangé incandescent quand `sature` monte) ;
  - `orgue` : colonnes verticales de lumière ;
  - `porte` / `soupir` : rayures de pellicule, grain, passage au noir et blanc ou au sépia ;
  - `foule` / `briquets` : milliers de flammes chaudes qui oscillent dans la nuit.
- **Clinamen et collision** : une note déviée courbe sa trajectoire ; une collision fait jaillir un anneau blanc et des étincelles de la teinte complémentaire.
- **Silence** : retour progressif au vide, pluie blanche parallèle sur noir absolu.

### La boucle d’écoute

Chaque organe et chaque pièce passe par la même boucle :

1. écrire ou retoucher une partition `.clinamen`, un algorithme de synthèse ou un shader ;
2. la rendre hors ligne dans Chrome (`npm run ecoute`) : `spectre.png`, `onde.png`, `planche.png`, `rapport.md` ;
3. regarder les images et lire les mesures : sonie, crête vraie, ni écrêtage ni NaN, richesse spectrale, progression d’une section à l’autre ;
4. décider : avancer, corriger, ou laisser la piste sur une branche `essai/<nom>`.

## Textes

[`MANIFESTE.md`](MANIFESTE.md) (le manifeste) · [`docs/mecanismes.md`](docs/mecanismes.md) (les mécanismes) · [`docs/dossier.md`](docs/dossier.md) (pour les scènes) · [`LANGUE.md`](LANGUE.md) (la grammaire) · [`CONCEPTS-ET-DECISIONS.md`](CONCEPTS-ET-DECISIONS.md) (le registre) · [`../LICENSE`](../LICENSE) (tous droits réservés).
