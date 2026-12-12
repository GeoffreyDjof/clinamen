# Quelques voies pour sortir de la partition

Il existe déjà de l’improvisation par machines : [George Lewis et Voyager](https://doi.org/10.1162/096112100570585), [Notochord](https://github.com/Intelligent-Instruments-Lab/notochord) pour jouer sur des événements MIDI en temps réel, [Magenta RealTime](https://github.com/magenta/magenta-realtime) pour générer directement du son. Il n’y a pas besoin de s’en attribuer l’invention. Ce qui nous occupe : qui peut prendre *la place d’une attente déçue* ?

| Piste examinée | Ce qu’elle offrirait ici / pourquoi ne pas lui confier le plateau |
|---|---|
| Plusieurs modèles qui complètent du son en flux | Une matière très riche. Plus difficile de retirer exactement un geste sans substituer un autre tirage, et plus lourd qu’un corps synthétique par voix. À essayer comme une seule invitée, pas comme l’horloge. |
| MIDI, OSC, [Link](https://github.com/Ableton/link) | Excellents pour des musiciens à tempo partagé. La synchronisation d’un tempo ne transmet pas les conséquences d’un silence. Ici ce sont les échantillons qui font foi, pas une mesure imposée à toutes. |
| [A2A](https://github.com/a2aproject/A2A), [msgboard](https://github.com/huggingface/msgboard) | Invitations, lettres, rendez-vous, rôles. Ne pas confondre une livraison de texte avec la garantie qu’une attaque tombe à l’heure. Les loges n’ont pas à connaître les poids ou le futur de la scène. Mise à jour : Geoffrey a ouvert les loges sur son board local ; voir `loges.mjs`. La régie ne s’y connecte pas. |
| WebRTC, WebTransport, WebSocket, diffusion en public | Pour les distances et la voix d’une vraie salle, il faudra admission, tampon adapté, horloges et droits. Première étape : une autorité de calcul sur la boucle locale, des fenêtres audio datées identiques pour les fauteuils, de petits gestes en retour. Aucun serveur public ici. |
| Chambre anéchoïque, tôle réelle, deux microphones, trois électroaimants | L’accident physique le plus désirable et la pire première preuve : impossible de reprendre l’onde au même instant pour écouter ce qui aurait eu lieu sans un geste. D’abord duplicata numérique, plus tard une salle qui ne se laisse pas remettre à zéro. |
| Une improvisatrice sans geste moteur | Le cas limite le plus intéressant. Pouvoir choisir de se taire, laisser une attente sans lancer de note de remplacement. L’absence ne doit pas être un message secret envoyé à l’autre : seul le son manquant l’atteint. |

Le modèle de surprise s’inspire librement des [expériences d’omission de sons attendus](https://doi.org/10.1523/jneurosci.5821-12.2013). Un écart de prévision numérique n’est ni une mesure de conscience ni une simulation physiologique. Ici l’écart sert de matière aux mains, pas de diagnostic sur les spectateurs.
