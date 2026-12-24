## But

Parcourir la bibliothèque à la télécommande.

## À faire

- Accueil, trois rangées : Reprendre (`/hubs/continueWatching`), On Deck (`/hubs/home/onDeck`), Ajoutés récemment.
- Bibliothèques : films et séries (`/library/sections`), grille virtualisée avec FlashList.
- Fiche : affiche, résumé, durée, progression, pistes audio et sous-titres disponibles. Saisons et épisodes pour les séries.
- Images demandées à la bonne taille par `/photo/:/transcode`, jamais l'image d'origine (la clé a 1 Go de RAM).
- Écrans dans `packages/shared-ui`, communs à la clé, à Android TV et au web.
- Focus : `react-tv-space-navigation` comme dans le modèle, focus initial sur chaque écran, focus toujours visible, Retour géré partout, aucun piège de focus.
- États vides, d'erreur (serveur injoignable) et de chargement.

## Pastilles de langue

Demande de Damien (20 octobre 2026) : savoir d'un coup d'œil si un film est en VF ou en VA. Référence visuelle : `/root/.openclaw/workspace/media/lucarne/plex/plex-films.png` (hors dépôt).

Le calcul se fait sur les pistes de la Part Plex (`Media[].Part[].Stream[]`), jamais sur les métadonnées du film. `streamType` 2 désigne une piste audio, 3 une piste de sous-titres. La langue d'une piste est `languageTag`, ou à défaut `languageCode`, réduite à ses deux premières lettres.

| Pistes | Pastilles |
|---|---|
| audio `fr` | **VF** |
| audio `en` | **VA** |
| un autre audio | **VO** |
| plusieurs audios | chaque pastille une fois, dans l'ordre VF · VA · VO |
| pas d'audio `fr`, mais un sous-titre `fr` non forcé | **ST FR** en plus |
| audio `und`, `un` ou absent | aucune pastille |

Implémenté et testé dans ce lot, sans interface : `languageBadges(streams)` dans `packages/shared-ui/src/plex/languageBadges.ts`, testé par `apps/expo/__tests__/languageBadges-test.ts` (les six cas, plus `languageTag` prioritaire, la casse et les sous-titres forcés renvoyés en `1`, `true` ou `"1"`). Il reste à le brancher sur les cartes et la fiche.

Affichage :

- VF : fond `accent`, texte `onAccent`. VA, VO et ST FR : fond `scrim`, texte `text`.
- Texte en `textStyle('meta')` (24 ux, le minimum absolu des jetons), rayon `radius.sm`.
- Sur les cartes : coin haut-gauche, en dedans du bord et au-dessus de l'image. La pastille reste visible quand la carte a le focus et suit son agrandissement.
- Sur la fiche : à côté de la puce de qualité.
- Accessibilité : la pastille est décorative pour le lecteur d'écran. Le nom accessible de la carte dit la langue en clair (« version française », « version originale anglaise, sous-titres français »).

## Preuve attendue

- Captures de l'accueil, d'une bibliothèque, d'une fiche film et d'une fiche série, sur la TV ou le VVD, avec des données de test. Le web suffit pour itérer ; la preuve finale se fait sur la TV.
- Parcours complet à la seule télécommande, de l'accueil jusqu'à une fiche d'épisode et retour, filmé ou décrit pas à pas.
- Tests unitaires des transformations des réponses Plex, dont `languageBadges` sur des réponses `/library/metadata/:id` réelles anonymisées.

Dépend des tickets socle et connexion Plex.
