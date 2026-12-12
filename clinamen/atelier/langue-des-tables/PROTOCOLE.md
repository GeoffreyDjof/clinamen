# Deux noms pour la même pluie · protocole A, avant les mesures

12 décembre 2026. Un objet pour deux interprètes de Clinamen, hors du cycle des fruits.
Je voudrais pouvoir déplacer le même son d’une table à une autre et en changer le sens.
Avant de parler de langue, distinguons trois propositions, dont chacune peut échouer.

1. **Canal** : sans voir la demande, la répondante sait produire le bon geste parce qu’elle entend l’appel. Au gel des poids, remplacer l’appel par celui d’une autre demande doit nuire.
2. **Convention locale** : des duos entraînés séparément ne se comprennent pas aussi bien lorsqu’on échange leurs répondantes. Un code acoustique universel par construction serait un échec ici.
3. **Productivité** : le duo réussit une demande jamais présentée, par recombinaison. Ce n’est ni la création des intentions ni une langue ouverte. L’architecture (additive) et un retour de jeu partiel favorisent expressément cette possibilité.

### Jeu fixé

- Une demande privée : l’une de trois matières (peau, trait, grain) sur l’un de trois registres. L’émettrice reçoit les deux propriétés, pas le son de la réponse. Elle choisit **deux** frappes successives parmi trois pinces sur la table de *La place vide*. Les deux choix voient les deux propriétés. Personne n’assigne à une frappe le rôle de nommer une propriété.
- Les pinces durent chacune 240 ms, avec relâchement à la fin de chaque prise. L’auditrice reçoit seulement le spectre extrait du PCM mono des deux frappes. Ni identifiant, ni seed, ni gradient partagé, ni horloge, ni accès au générateur pendant la décision. Pendant l’entraînement seulement, la table rend un seul score aux deux politiques : 0, ½ ou 1 selon le nombre de propriétés rendues. Pas de correction ni de cible dans l’entrée de l’auditrice. Les deux apprennent par gradient de politique sur des tirages ; pas de dictionnaire fourni.
- 12 duos indépendants, graines 1701 à 1712, sans tri. 8 demandes sur 9, uniformes, 1 retirée à tour de rôle (indice du duo modulo 9, numérotation depuis 0). 2 000 mises à jour de 32 essais par duo. Pas d’arrêt sur les scores. Poids gelés ensuite. Réponse au maximum de probabilité. Test équilibré, neuf demandes × 32 prises acoustiques nouvelles et par duo ; aucune des prises de test ne sert à ajuster une normalisation. Réussite = **les deux propriétés** correctes. Hasard uniforme : 1/9. Une statistique par duo, pas par son.

### Décisions avant ouverture des résultats

- Primaire : gain moyen sur le contrôle où **chaque autre demande** remplace l’appel (huit substitutions circonscrites à la même prise, score de la demande d’origine). Seuil : naturel ≥ 70 %, gain ≥ 40 points et p unilatéral ≤ 0,01 au test exact de permutation des signes des douze écarts. Ce p suppose la symétrie des différences sous le nul. Calculer aussi silence, et la précision d’une réponse constante. Ces témoins ne remplacent pas le test primaire.
- Spécificité : comparer au passage du même PCM aux onze autres répondantes ; demander un écart moyen ≥ 30 points et au moins six dictionnaires de production distincts. Descriptif : les échanges ne sont pas indépendants.
- Productivité : au moins 8 duos sur 12 réussissent la neuvième demande sur ≥ 24 des 32 prises. Publier aussi les huit vues à part et le nombre de codes où chaque position représente une propriété différente sur toute la grille, permutations comprises. L’architecture rend le facteur commun possible mais ne l’impose pas.
- Si un seuil manque, le dire. Garder toutes les graines. Toute variante portera une autre lettre. Aucun résultat de ce jeu ne permet d’attribuer un langage spontané à la forêt de la PR 18, ni de dire que les machines ont inventé la nécessité de communiquer.
