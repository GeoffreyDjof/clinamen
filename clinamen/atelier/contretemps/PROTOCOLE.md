# La boucle · protocole A, déposé avant les mesures

Question étroite : après deux histoires différentes, les associations entre l’ouïe d’une main et ses doigts se répondent-elles **davantage entre anciennes partenaires** ? Pas de demande à nommer, de score pour se comprendre, de place réservée pour émettre ni répondre. Les deux jouent continûment. L’aller-retour est ma question d’après-coup, pas une tâche donnée aux réseaux. Des neurones qui lient avant et après un contact **favorisent** la réciprocité : le résultat ne prouverait ni l’invention de ce penchant, ni l’attribution d’un sens.

## Corps et épreuves

- Deux insulaires, six gestes différents par rive, deux tables de *La place vide*. Une main ne reçoit de sa voisine qu’un flux d’échantillons stéréo, jamais le nom de l’action, son instant de décision, une récompense ni son générateur aléatoire. Un pas de 40 ms. Excitabilité, repos, adaptation et plasticité associative locale sont écrits. Les partenaires peuvent se recouvrir, s’ignorer ou se taire.
- 12 familles (2401–2412), deux duos 0 et 1 par famille. Mêmes corps et synapses initiales entre sœurs de la même rive, tirages internes indépendants. 180 s par duo, sans arrêt sur un résultat. Hors série pour régler la facture : 501–503. Les constantes du circuit seront publiées avant d’ouvrir les douze familles. Ne pas traiter les milliers de sons comme des observations indépendantes.
- Témoin **bande** : mêmes corps, mêmes synapses au départ, exactement la suite d’entrées acoustiques de la main correspondante du direct (analyse mise en cache), nouveaux tirages moteurs indépendants. Une nouvelle frappe ne peut plus changer l’air reçu. En rejouant à tirages identiques il faut en revanche retrouver les mêmes poids, témoin technique. Témoins secondaires : synapses initiales, capteur éteint. Conserver même les silences et les familles non concluantes.
- Après gel, **réinitialiser le corps** (aucune fatigue, écho ou mémoire brève du dernier tour). Isoler chaque main. Pour chacune des six frappes de la rive opposée, lui faire entendre 32 prises fraîches au repos. Compter son premier contact dans 40 blocs de réception (1,60 s), ou aucun. Mêmes prises et mêmes tirages de sondage entre les six questions, jumelles et témoins d’un même côté, sauf les changements de son requis. Test commun : deux copies d’un même son, toutes choses égales, donnent la même réponse. Aucune mise à jour aux sondes.

## Compter la part du geste, non celle de la fatigue

Soit P[i,j] la probabilité empirique de répondre j à i. Les absences ne disparaissent pas : chaque ligne somme à une valeur ≤ 1. Pour P et Q de directions opposées, `trace(PQ)/6` est la probabilité reconstituée d’un retour à l’effecteur de départ, à contacts de départ uniformes, en supposant une nouvelle prise indépendante sur la deuxième rive. **Ce n’est pas un comptage de triplets entendus dans le direct.**

Une relectrice a objecté que deux mains souvent silencieuses ensemble suffiraient. Remplacer donc P par `C(P) = P − E(P)` où `E(P)[i,j] = sommeLigne(i) × sommeColonne(j) / sommeTotale` (zéro si personne ne répond). C’est retirer à chaque rive l’espérance sous redistribution des seuls gestes émis, sans bouger un seul silence. Score `S = trace(C(P) C(Q))/6` : excès signé, **pas** un taux de réussite. Il est nul si l’une des deux ne fait que moduler sa probabilité de répondre et non le choix du doigt. Vérifier le leurre de deux duos répondant toujours ou une fois sur cinq uniformément (prime brute 0,0533, corrigée nulle).

Par famille, `D = (S00 + S11 − S01 − S10) / 2`, natives moins croisées. Deux exigences conjointes fixées ici :

1. D du direct strictement positif dans au moins **10 familles sur 12** et sa moyenne ≥ **0,04** ;
2. D du direct moins D sur bandes strictement positif dans au moins **10 sur 12** et sa moyenne ≥ **0,04**.

Tolérance numérique pour les signes 1e-10. 10/12 donne 79/4096 sous un nul de signes indépendants et équiprobables, une convention de décision pour ce banc, pas une inférence à d’autres architectures. Une bande à nouveaux tirages diffère aussi par l’alignement bruit–écoute ; il s’agit d’une comparaison appariée de trajectoires, pas d’une preuve d’intention. Si un seuil manque, le dire. Garder les matrices, le code et tout écart au protocole. Séparer explicitement toute sélection d’écoute des décisions portant sur les douze familles.

### Précisions de facture avant ouverture

`rives.mjs` fixe toutes les constantes. Pour le sondage du doigt i, la prise k utilise la même graine de table, pression et bruit de décision qu’aux autres doigts pour k. Le bruit et la phase internes de la corde dépendent aussi du contact, comme dans la table publique. `mesurer.mjs` fait écouter à deux autres mains **pendant** l’échange les mêmes entrées d’oreille, sans jamais rendre leurs sons aux interprètes du direct. C’est la bande, sans compression et sans montage ; seules les nouvelles mains changent de tirages. Le témoin à tirages identiques vérifie chaque geste et tous les poids à la fin. `initial` utilise les poids de départ au sondage, `sourd` les poids adultes avec l’entrée coupée au sondage. Le score n’est lu ni par le circuit, ni pour décider quand interrompre un entraînement.
