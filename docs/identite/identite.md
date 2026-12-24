# lucarne : identité produit

Rédigé le 20 octobre 2026. Usage familial, sans publication. Système visuel : [systeme-visuel.md](systeme-visuel.md). Jetons : [tokens.json](tokens.json).

## Le nom

**Recommandation : garder lucarne.**

- **lucarne.** C'est la petite fenêtre du toit par laquelle on regarde dehors le soir, et au foot le coin du but où finit le tir parfait. Le mot est court, un enfant le prononce sans effort, il s'écrit sans accent (`lucarne` sert tel quel d'identifiant) et il donne le logo : une fenêtre éclairée. Homonymes connus : « La Lucarne », case documentaire d'Arte, et un dépôt GitHub sans rapport (tuchg/Lucarne). Ça ne gêne pas un usage privé. À revérifier avant toute publication.
- **veillée.** Le mot est chaleureux et familial, mais il perd son accent dans les identifiants (`veillee`) et ressemble beaucoup au module Veille de Solopilot, ce qui brouillera les échanges entre agents. Il évoque aussi la conversation au coin du feu plutôt qu'un écran.
- **bobine.** On pense tout de suite au cinéma, mais à la pellicule, à l'opposé d'une promesse 4K HDR, et « bobine » veut aussi dire « tête » en argot. Un client vidéo Linux porte déjà ce nom sur GitHub (KristenJestin/bobine), dans le même domaine.

## La promesse

> Ouvrir, reprendre, regarder : tes films et séries Plex sur la télé, dans leur qualité d'origine, sans pub ni bruit.

La qualité d'origine dépend du spike de lecture (ticket 2 du cadrage). Tant qu'il n'a pas tranché, l'appli n'affiche « 4K HDR » que si le fichier est lu en direct.

## Trois principes de design

1. **Le film d'abord.** Au lancement, le focus est déjà sur la première carte de Reprendre, et OK relance la lecture là où elle s'était arrêtée. Pas d'écran d'accueil promotionnel, pas de bande-annonce qui démarre seule, rien ne bouge sans qu'on appuie sur une touche.
2. **Lisible depuis le canapé.** Les phrases font au moins 28 px en 1080p et les libellés au moins 24. Un seul élément a le focus, et on le repère à 3 m : il est agrandi, avec une ombre et un reflet, et ses voisins sont atténués (l'anneau blanc ne sert qu'en Contraste renforcé). Rien d'important hors de la zone sûre.
3. **Dire ce qui se passe vraiment.** La qualité affichée est celle qui joue. Si Plex convertit le fichier, l'écran l'indique en clair (« Converti par Plex · 1080p »). Chaque erreur dit quoi faire ensuite.

## Ton et micro-copie

On tutoie, comme dans une maison. Phrases courtes, verbe d'action en tête, pas de point d'exclamation. On écrit « converti » plutôt que « transcodé », et « encore 32 min » plutôt que « 58 % ». Pendant le chargement, on voit des cartes vides de couleur `surface`, sans texte ni animation.

| Écran | Texte |
|---|---|
| Connexion (titre) | Relier lucarne à Plex |
| Connexion (consigne) | Sur ton téléphone, ouvre **plex.tv/link** et tape ce code : |
| Connexion (code) | `7K2P` (Inter Display 96 px, chiffres tabulaires), avec le QR code à droite |
| Connexion (aide) | Ou scanne le QR code. Le code se renouvelle tout seul. |
| Connexion réussie | C'est relié. Serveur : Maison |
| Rangée | Reprendre · À suivre · Ajoutés récemment |
| Carte Reprendre | Les Tilleuls · S2 · É4 · encore 32 min |
| Fiche (boutons) | **Reprendre à 41:12** (focus par défaut) · Depuis le début · Audio et sous-titres |
| Erreur réseau (titre) | Le serveur Plex ne répond pas |
| Erreur réseau (corps) | Vérifie que l'ordinateur qui fait tourner Plex est allumé et branché au même réseau. |
| Erreur réseau (boutons) | **Réessayer** (focus par défaut) · Changer de serveur |
| Fichier illisible | Ce fichier ne se lit pas tel quel sur la clé. · **Demander à Plex de le convertir** |
| Rien à reprendre | Rien en cours. Choisis un film dans Films ou Séries. |
| Bibliothèque vide | Cette bibliothèque est vide. Les fichiers ajoutés dans Plex apparaîtront ici. |

« À suivre » est le nom affiché du hub On Deck de Plex : l'écran n'affiche pas de mots en anglais.

## Ce que lucarne n'est pas

- **Une appli Plex complète.** Pas de musique (Plexamp s'en charge), pas de photos, pas de Live TV, pas de films gratuits de Plex, pas de gestion du serveur.
- **Un catalogue.** Pas de recommandations, pas de bandes-annonces, pas de pub, pas de notifications.
- **Un produit public.** L'appli est installée en mode développeur pour trois personnes. Elle n'est pas sur l'Appstore et rien n'est prévu pour la vendre.
- **Un remplaçant de Plex Media Server.** Le serveur Plex reste indispensable : lucarne n'est qu'une fenêtre dessus.
