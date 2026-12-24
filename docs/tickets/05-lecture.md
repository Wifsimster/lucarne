## But

Regarder un film ou un épisode, reprendre là où on s'est arrêté, sur la TV comme sur les autres appareils Plex.

## À faire

- Le lecteur Vega reste dans `PlayerScreen.vega.tsx` et `VideoHandler.kepler.ts` ; Android TV passe par `PlayerScreen.tsx` (react-native-video, avec son propre profil de codecs). La décision de lecture et la timeline sont communes.
- Décision de lecture à partir du profil sorti du spike : direct play en mode URL si `decodingInfo()` accepte le conteneur et les codecs, sinon transcodage HLS Plex en mode MSE avec le lecteur choisi.
- Choix des pistes audio et sous-titres. Texte (SRT, WebVTT) rendu par `KeplerCaptionsView`. Image (PGS, VobSub) incrustée par Plex.
- Reprise à `viewOffset`, avec le choix "Reprendre / Depuis le début".
- `POST /:/timeline` toutes les 10 s, à la pause et à l'arrêt. L'épisode est marqué vu quand Plex le décide.
- Commandes : lecture/pause, avance et recul par pas de 10 s à l’appui court, défilement accéléré à l’appui tenu, barre de progression (`seekbar` Vega), épisode suivant.
- `deinitialize()` du lecteur à chaque sortie et quand l'appli passe en arrière-plan (un seul décodeur sécurisé sur la clé).

## Passer le générique

Demande de Damien (7 novembre 2026) : « Ajoute un bouton passer le générique ». Maquettes : `docs/identite/maquette/tvos/lecteur_1920x1080.png` (les deux variantes), `lecteur_intro_1920x1080.png` et `lecteur_suivant_1920x1080.png` en taille réelle. Jetons : `motion.skip` dans `docs/identite/propositions/tokens-tvos.json`.

- **Marqueurs.** Les lire dans `GET /library/metadata/:id?includeMarkers=1`. Chaque `Marker` porte un `type` (`intro` ou `credits`), et `startTimeOffset` et `endTimeOffset` en millisecondes. Les ajouter au type `PlexItem` de `@lucarne/plex`. On ignore un marqueur d'un autre type, un marqueur sans l'un des deux décalages et un marqueur dont la fin ne dépasse pas le début. Plex ne crée ces marqueurs que si l'analyse du serveur les a détectés : pas de marqueur, pas de bouton.
- **Fenêtre.** Un marqueur est actif quand `startTimeOffset ≤ position < endTimeOffset`. Le calcul est une fonction pure, `activeMarker(markers, positionMs)`, appelée à chaque mise à jour de la position du lecteur. Elle vaut aussi après un saut en arrière dans la fenêtre : le bouton revient.
- **Apparition.** Le bouton n'existe que dans la fenêtre. Il apparaît en fondu de `motion.skip.fadeMs` (250 ms ; 120 ms avec le mouvement réduit), sur un panneau de matériau en bas à droite, au-dessus d'une barre de progression fine, et il prend le focus dès qu'il apparaît. Les commandes du lecteur restent cachées tant qu'il est là, sauf sur Haut et Bas : ces deux touches cachent le bouton, annulent le compte à rebours et font venir les commandes.
- **Générique de début (`intro`).** Le panneau dit « Générique · encore 46 s » et porte un seul bouton : **Passer le générique**. OK saute à `endTimeOffset`, puis le bouton disparaît.
- **Générique de fin (`credits`), avec un épisode suivant.** Le panneau montre l'image de l'épisode suivant, « Épisode suivant · dans 8 s », son numéro et son titre, et le bouton **Épisode suivant**. Une barre fine en bas du panneau se remplit pendant le compte à rebours de `motion.skip.countdownS` (10 s). À zéro, ou sur OK, l'épisode suivant démarre (sans le choix « Reprendre / Depuis le début »). Toute autre touche annule le compte à rebours (Haut et Bas cachent en plus le bouton et font venir les commandes) : sinon le bouton reste, sans décompte, et suit ensuite la règle des 5 s. L'épisode suivant est le suivant dans la saison (le plus petit index supérieur dans les enfants de la saison, la numérotation pouvant avoir des trous), sinon le premier de la saison suivante.
- **Générique de fin sans épisode suivant** (film, dernier épisode). Pas de compte à rebours, et le bouton **Passer le générique** saute à `endTimeOffset`. Si cette fin est à moins d'une seconde de la durée, la lecture s'arrête et l'appli revient sur la fiche.
- **Disparition.** Après `motion.skip.idleMs` (5 s) sans appui, le bouton s'efface en fondu et le focus revient au lecteur. Tant que la position est dans la fenêtre, Gauche, Droite ou Lecture/Pause le font revenir avec le focus et agissent aussi (défilement ou pause) ; OK ne fait que le montrer. Haut et Bas ne le montrent pas : ils font venir les commandes du lecteur. Pendant le compte à rebours, le bouton ne s'efface pas.
- **Retour.** Retour cache le bouton et annule le compte à rebours. Un deuxième Retour suit le comportement habituel du lecteur.
- **Textes.** « Passer le générique », « Épisode suivant », « Générique · encore 46 s », « Épisode suivant · dans 8 s ». Le nom lu par VoiceView reprend le libellé, plus le titre de l'épisode suivant.

Tests (dans `apps/expo/__tests__/`, `activeMarker` et le comportement de l'écran avec un lecteur simulé) :

- bornes de la fenêtre : `start − 1` (rien), `start` (actif), `end − 1` (actif), `end` (rien) ;
- deux marqueurs (`intro` puis `credits`), marqueurs non triés, marqueur invalide ignoré, aucun marqueur ;
- OK sur Passer le générique appelle le saut à `endTimeOffset` ;
- compte à rebours : épisode suivant lancé à 10 s, lancé tout de suite sur OK, annulé par une autre touche, absent sans épisode suivant ;
- disparition après 5 s sans appui, retour sur une touche dans la fenêtre, pas de retour hors de la fenêtre ;
- focus sur le bouton à son apparition ;
- micro-copie : pas de vouvoiement, pas d'anglais, pas de point d'exclamation.

## Preuve attendue

- Tests unitaires de la décision de lecture et de l'envoi de la timeline.
- Tests du bouton Passer le générique (section ci-dessus), et sur la TV un épisode dont Plex a détecté le générique.
- Sur la TV : un film en direct play et un en transcodage, avec un sous-titre texte et un sous-titre image. Le tableau de bord Plex montre "Direct Play" pour le premier et "Transcode" pour le second.
- Un film arrêté à mi-parcours sur la TV reprend à la même minute dans Plex Web.

## Bloqué par Damien

Essais sur la TV.

Dépend des tickets spike lecture et navigation.
