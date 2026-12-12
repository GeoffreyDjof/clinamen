# Deux noms pour la même pluie

*La faute juste*, pour deux pinces, douze duos et leurs voisines. 12,24 secondes, puis libre jeu. Le mouvement d’une oreille à l’autre est la pièce.

Dans `prises/Deux-noms.html` après tirage, appuyer sur **Écouter**. Ensuite, sous **Changer d’oreille**, essayer la table 1702 : demander le trait médium puis la peau médium. Changer d’auditrice. Aucune autorisation, aucun réseau. Les pinces entendues et les gestes de réponse sont de vraies prises de la table de *La place vide*. Les spectres des prises ont été préparés hors ligne ; les politiques gelées et le prédicteur d’imitation font les choix dans le navigateur. Le mouvement sur le papier est tracé avec les échantillons, sans microphone. Ce n’est pas une improvisation de la forêt, ni de l’apprentissage dans le navigateur.

### La pièce, après écoute

Un départ toutes les 2,04 secondes. Les six fois, le même signal : pince grave, pince aiguë. L’auteur choisit les entrées, les demandes et les personnes dans la salle ; il n’écrit pas les réponses. Les numéros désignent des entraînements distincts, pas des LLM.

| Temps | Demande privée et oreille | Réponse |
|---|---|---|
| 0 s | 1701 demande une peau grave à sa partenaire. C’est leur case inédite. | Peau grave. |
| 2,04 s | Même appel, reçu cette fois par 1703. | Trait grave. |
| 4,08 s | Même appel, voisine ayant écouté 1701. | Grain grave. |
| 6,12 s | 1702 demande un trait médium à sa partenaire. | Trait médium. |
| 8,16 s | 1702 demande une **peau** médium à sa voisine. | Le même trait médium. L’appel est identique. |
| 10,20 s | Les trois premières réponses sur le même appel. | Leur moyenne acoustique. |

Le concert est une sélection après mesure, **pas** un nouvel essai. Les neuf demandes correspondent au produit de trois timbres et trois registres. Les deux pinces sont jouées sur les cordes d’indices 0, 6 ou 11 ; les réponses utilisent les indices 2, 5 ou 9. Il ne suffit donc pas d’imiter le son de la question.

### Ce qui a été appris

**A.** [Protocole antérieur aux mesures](PROTOCOLE.md), commit `66e7278` · [scores des douze duos](resultats.json) · [poids](duos.json). Deux politiques linéaires à deux têtes chacune, apprises par REINFORCE avec une récompense commune, un peu d’entropie et Adam. Le premier réseau reçoit deux attributs, le second seulement les deux spectres extraits de l’onde. Entraînement sur huit demandes, jamais sur la neuvième. Ni mot, ni correspondance, ni ordre fournis. Douze grilles distinctes.

- Jeu naturel : **92,59 %** de réponses exactes (97,92 % sur les huit vues). Changer d’auditrice sans changer le signal : **8,75 %**. Signal à zéro : **11,11 %**. La tâche, les deux fenêtres et l’espace de choix restent imposés.
- Appels systématiquement substitués : **0,93 %**. Il s’agit d’une substitution *excluant* la bonne demande. Sur cette grille équilibrée, sa moyenne vaut algébriquement `(1 − naturel) / 8` : ce n’est ni le hasard ni une preuve statistique supplémentaire. Le gain préannoncé est 91,67 points, p descriptif 1/4096 sous les hypothèses du contraste. La permutation des partenaires apporte une comparaison distincte.
- **Productivité : échec du seuil de 8/12.** Six duos réussissent 32 fois sur 32 la combinaison inédite, les six autres jamais. Dans trois duos le timbre vient en premier, dans trois autres le registre. Ce jeu favorise la factorisation ; aucune conclusion sur une grammaire générale.

**B.** [Second protocole](TRANSMISSION.md), `7f61912` · [mesures](transmission.json). Dans un processus distinct, chaque apprentie reçoit un concert mono de 128 tours de son duo, sans étiquette, ni accès aux poids dans le code d’apprentissage. Elle connaît le découpage temporel. Elle apprend par régression à prédire le spectre d’une réponse. À l’épreuve, elle compare cette prédiction aux neuf gestes qu’elle sait produire. Ce n’est pas un apprentissage de la demande privée.

- Accord 91,46 % ; réponse juste à la demande 84,06 %. Réponses du concert décalées d’un tour lors de l’apprentissage : 12,93 % d’accord. Autre élève : 8,66 %. Gain au contrôle décalé : 78,53 points, 12 écarts positifs sur 12, p descriptif 1/4096.
- 256/256 erreurs reprises : **huit associations** sur 32 prises chacune, pas 256 observations indépendantes. Les six élèves qui retrouvent la réponse du duo à la neuvième demande l’ont déjà entendue pour une autre demande ! Aucune des six voisines d’un duo réellement factorisé ne retrouve sa réponse à la neuvième. [Carnet de création](CARNET.md).

Ces chiffres décrivent une convention locale apprise et son imitation par voie acoustique **dans ce jeu**. Ni les référents, ni le besoin de communiquer ne sont nés spontanément. Pas de preuve qu’un langage autonome soit apparu dans la forêt.

### Refaire les prises

Dans ce dossier, sous Node 22 ou plus récent (little-endian), Python ≥ 3.9 avec NumPy (tirage : 2.0.2). Les PCM et les sorties locales vont dans `prises/`. Le script de B emploie les poids publiés `duos.json` ; jamais de réentraînement caché. Travailler dans une copie si l’on veut garder les petits témoins JSON de référence inchangés.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
node pinces.mjs && node banc.mjs
python3 -m unittest -v
python3 rencontre.py concert
python3 rencontre.py apprendre
python3 rencontre.py mesurer  # écrit transmission.json
python3 ecouter.py            # prises/{Deux-noms.html,La-faute-juste.wav}
node visite.mjs               # option : Playwright du dépôt + Chrome installé
```

Pour **réentraîner A**, exécuter `python3 pluie.py jouer` puis `python3 pluie.py mesurer` après `node pinces.mjs`. La seconde commande écrit `resultats.json`. Son empreinte correspond au fichier `prises/poids.json` indenté d’origine ; `duos.json` est le même contenu numérique compacté pour l’édition. Les mathématiques de la plateforme peuvent déplacer les derniers bits, voire changer l’entraînement. Toute nouvelle série doit rester distincte de l’édition.
