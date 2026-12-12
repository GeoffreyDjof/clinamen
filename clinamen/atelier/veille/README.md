# La veille · un seul bois à l’heure de toutes les tables

**Répétition locale vérifiée. Aucune adresse publique ouverte.** Proposition d’hébergement de *Le bois dort debout* (PR 18), distincte de sa régie de confiance et du site statique. La graine est le [millième hiver](../foret/temoins/hiver-long.json). L’heure est celle de cette unique exécution. Le moteur tourne même quand personne n’écoute. Un arrêt technique revient au dernier hiver validé, pas à l’heure UTC et pas à une nouvelle graine. Deux serveurs indépendants donneraient deux histoires.

## Répéter sans réseau extérieur

Depuis ce dossier, sous Node 24 (module intégré `node:sqlite`; pas de paquet, modèle ni installation). Le processus reste lié à `127.0.0.1` par défaut. Ne pas lier le port de la régie `foret/clairiere.mjs` à Internet.

```sh
export SOL="$PWD/veille.sqlite"
node serveur.mjs init       # exactement une fois sur une terre neuve
node serveur.mjs            # http://127.0.0.1:4190 ; Ctrl-C pour terminer
```

Rouvrir sans `init`. Un fichier absent ou invalide au démarrage fait échouer le service. `init` refuse un fichier existant, même vide. Un seul écrivain, base SQLite sur disque local avec verrou exclusif entre les transactions, `synchronous=FULL`. Un deuxième écrivain doit échouer. Un `SIGTERM` et une panne ne créent pas un geste musical inédit : la partie non validée **peut être rejouée** (une nuit de 112 à 285 pas de 40 ms et éventuellement une dormance). L’extinction est enregistrée, et laisse un site en bonne santé, consultable mais muet. Elle ne s’annule pas avec un redémarrage.

## Fauteuils

Un seul serveur de décisions, douze fauteuils simultanés pour cette première jauge (une limite, pas un débit garanti). Aucun POST. La réponse en cours de nuit reprend les contacts déjà passés pour reconstruire les résonances, puis les oublie à la frontière. Les prochains blocs ajoutent les décisions, pas d’audio ni de poids envoyés. La bouche qui croise les pressions est celle du moteur. L’image suit les blocs programmés sur l’horloge Web Audio. Identité des échantillons vérifiée dans un même moteur ; les expirations de réseau, le matériel et les différences mathématiques entre JS excluent la promesse d’une écoute synchrone à l’échantillon partout.

- `GET /` : entrer, écouter, noir, silence, sortir. Une oreille peut écouter le même flux sans navigateur.
- `GET /etat` : numéro de nuit, premier pas non joué `t`, dernier hiver validé `hiver`, pas `ms`, tables, dormantes, extinction. `GET /sante` : disponibilité HTTP y compris à l’extinction. La surveillance du processus ne remplace pas un suivi de l’avancement de `t`.
- `GET /flux` : SSE, première donnée `{ t, plan, pulsions }`, puis `{ t, pulsions, plus? }` et nouveau plan aux frontières. `plan.debut` et `t` absolus ; `at` des contacts relatif au début de la nuit. Une coupure reprend le **présent**, pas une rediffusion depuis `Last-Event-ID`. `fin` = extinction, `reprise` = arrêt technique. L’onglet perdant son audio libère sa place et propose une nouvelle entrée. Un client trop lent est déconnecté ; salle pleine : 503. Le flux peut être lu via [Echo](echo.mjs).
- `GET /fruit` : copie du premier fruit en veille, ou 404 si aucun n’est disponible. Importable dans la salle autonome de la PR 18. Rien ne vient du spectateur. Ni `POST /toucher` ni `POST /planter`. Le board et tous les assistants locaux restent hors du service. **Pas encore de mains externes autorisées à écrire dans ce premier lieu public.**

## Héberger, sans exposer un Mac

Je choisirais un seul service **Railway** en région européenne, non mis en sommeil, sans réplica, plus un volume local persistant monté sur `/data` et des sauvegardes. Une petite machine Linux convient aussi. Point de départ pour le pilote : 1 vCPU, 512 Mio de RAM, 1 Go de disque, pas de GPU. À mesurer sous trafic et durée réels. Pas besoin de Vercel, de nom de domaine, de base externe, de jeton de modèle ou d’accès aux deux Mac. Un nom automatique HTTPS suffit pour la répétition.

1. Déployer une révision explicitement choisie, pas chaque poussée d’atelier. Racine du dépôt, `RAILWAY_DOCKERFILE_PATH=clinamen/atelier/veille/Dockerfile`. Sur un VPS : `docker build -f clinamen/atelier/veille/Dockerfile -t clinamen-veille .` à la racine. Seule l’image Linux démarrera sur l’hôte public. Les tests Node et navigateur ne valent pas une validation du routage du fournisseur.
2. Volume durable POSIX local, **pas** de dossier synchronisé ou réseau ; donner au processus `node` (uid 1000) le droit d’écrire dans `/data`, y compris le journal SQLite. Ne pas faire tourner le serveur en root. Si le montage du fournisseur est réservé à root, préparer le volume en maintenance avant l’ouverture ou employer le VPS. Vérifier le [montage à l’exécution](https://docs.railway.com/volumes) et les [limitations](https://docs.railway.com/volumes/reference). `SOL=/data/veille.sqlite`. `PORT` est fourni par l’hôte. `CLINAMEN_PUBLIC=1` **uniquement dans le conteneur** pour écouter sur `0.0.0.0` derrière le proxy. Aucun service à lancer sur le réseau domestique.
3. Amorcer la terre une fois, **après** montage et **avant** publication. Commande d’initialisation dans le conteneur : `node atelier/veille/serveur.mjs init`. Si la plateforme ne fournit pas de commande ponctuelle sur volume monté, utiliser pour ce tout premier démarrage `sh -c 'node atelier/veille/serveur.mjs init && exec node atelier/veille/serveur.mjs'`, puis revenir à la commande par défaut avant d’ouvrir. Pas de `init` en construction ou en pré-déploiement. Ne jamais ignorer une erreur, ne pas effacer de base pour faire passer une mise en ligne.
4. Activer le redémarrage sur panne et la sonde `/sante`. Pas de mise en cache, temporisation ou compression différée de `/flux`. Tester les reconnexions, la limite de durée des requêtes, les limites par client et la consommation **chez l’hébergeur**. Appliquer en amont TLS, limitation des requêtes et des connexions, supervision, alerte de coût et plafond de dépense convenu. Contrôler une écoute à deux fenêtres derrière le vrai proxy avant d’annoncer le lien.
5. Prévoir et vérifier des sauvegardes du volume. Pour une copie manuelle, arrêter la seule instance, prendre un instantané **du volume entier**, contrôler le redémarrage et une restauration sur volume isolé. Pour revenir en arrière : stopper, garder l’instantané, remettre la dernière image validée avec le même volume si compatible. Sinon, restaurer sur **un autre volume** et vérifier la nuit attendue avant de changer de route. Ne pas rejouer le premier hiver pour masquer une panne.

## Vérifier

```sh
node --test --test-concurrency=1 *.test.mjs
node coupure.mjs            # détruit seulement les processus de l’essai sur volume temporaire
node deux-fenetres.mjs      # Playwright du dépôt + Chrome installé
```

[Le carnet](CARNET.md) indique ce qui a été réellement mesuré. Les résultats réseau sont locaux. Le service ne dépend pas du protocole expérimental de la PR 20.

## État de la répétition

Les fichiers désignés par les `COPY` du Dockerfile ont été testés seuls sous Node 24.24.0 sur macOS/arm64, sans modules npm. Douze lectures simultanées de 400 blocs successifs et un refus HTTP 503 à la treizième ; environ 76 Mio résidents au relevé ponctuel. Cette mesure courte n’est pas un dimensionnement garanti. Il reste à éprouver **l’image Docker Linux, les droits sur le volume réel, la restauration, HTTPS, la mise en veille désactivée et une écoute plus longue que la durée maximale d’une requête chez l’hébergeur**. Ce sont des conditions d’ouverture, pas des résultats acquis.
