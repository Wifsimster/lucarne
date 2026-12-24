## But

Passer lucarne à la direction tvOS de [docs/identite/direction-tvos.md](../identite/direction-tvos.md) : cartes qui se soulèvent sans anneau, hero sur l'accueil, fiches centrées sur l'image de fond, matériau translucide, texte plus grand. Maquettes : `docs/identite/maquette/tvos/`. Jetons proposés : `docs/identite/propositions/tokens-tvos.json` et son diff.

Les tickets sont dans l'ordre : chacun s'appuie sur le précédent et laisse `bash scripts/check.sh </dev/null` vert. Les mesures sur la clé (07.1, puis chaque ticket marqué « clé ») demandent l'accord de Damien pour toucher à la clé : aucun agent ne lance `vega run-app`, `vega exec vda` ni `vega devmode` sans cet accord.

## 07.1 Mesure des trois effets sur la clé (risque : élevé, clé)

Avant tout changement d'écran, un écran de test caché (route de dev, absente du build de production) avec :

- une rangée de 6 cartes 384 × 216, la carte qui a le focus à 1,10 avec `shadowColor`, `shadowOpacity`, `shadowRadius` et `shadowOffset` ;
- la même rangée avec une ombre en PNG pré-calculée ;
- une image de fond 1280 × 720 en plein écran avec deux voiles `experimental_backgroundImage` et un fondu enchaîné entre deux images ;
- un panneau de matériau : image 320 × 180 demandée à `/photo/:/transcode` avec `blur=12`, agrandie, et teinte `material`.

Mesurer la mémoire PSS (objectif : moins de 400 Mio, appli entière) et la fluidité en parcourant la rangée 30 s (Vega App KPI Visualizer, ou à défaut les journaux). Noter aussi si l'ombre s'affiche vraiment.

Preuve : un tableau dans `docs/env-vega.md` (effet, affiché oui ou non, PSS, images perdues), et la décision pour chaque repli : ombre vivante ou PNG, flou de Plex ou `blurRadius`.

Mesure du 8 novembre 2026 faite (résultats dans `docs/env-vega.md`). Second passage le même jour : `row-shadow-live` seule, ombre vue par Damien, donc `focus.shadowFallback` vaut `live` (fait). Reste à faire :
- `material-plex-blur` : la scène n'affiche qu'une image et ne se termine jamais ; la cause est cherchée sur la branche `fix/bench-plex-blur`, puis la mesure sera refaite sur la clé avec un œil sur l'écran ;

## 07.2 Jetons et générateur de thème (risque : moyen)

- Recopier `propositions/tokens-tvos.json` dans `tokens.json`, en tenant compte de la décision de 07.1 (`focus.shadowFallback`).
- Vérifier ce que `packages/shared-ui/scripts/generate-theme.mjs` produit pour les nouveaux groupes : `gradient` (tableaux de `stops`), `image`, `elevation`, `motion.easing` et `motion.reduced`, et les booléens (`focus.parallax.enabled`). Une copie du générateur pointée sur la proposition s'exécute sans erreur (essai du 7 novembre 2026, sortie dans `/tmp`), mais la forme des types produits n'a pas été relue. Les clés de doc (`usage`, `$description`) restent filtrées.
- `docs/identite/src/build.py` (`build_contrast`) réécrit la liste des contrastes : y reporter les six paires du matériau calculées par `src/tvos.py`, sinon elles disparaissent à la prochaine génération.
- Ajouter dans `src/theme/` une aide qui transforme un jeton `gradient` en `experimental_backgroundImage`.
- Mettre à jour le test du thème et `source-rules.mjs` si une règle bute sur les nouveaux jetons.
- `systeme-visuel.md` : reporter les nouvelles valeurs (focus, type, matériau, contrastes).

Preuve : `yarn theme`, puis `scripts/check.sh` vert. Les tailles de texte changent, donc les instantanés et les hauteurs calculées (`captionHeight`) aussi : corriger les tests, sans baisser les seuils.

## 07.3 Réglages d'accessibilité (risque : faible)

- `useMotionPreference()` : réglage « Réduire les animations » de lucarne (AsyncStorage), ou `AccessibilityInfo.isReduceMotionEnabled()` dans un `try` (pas implémenté sur Vega d'après la doc).
- `useContrastPreference()` : réglage « Contraste renforcé », ou `isHighTextContrastEnabled()`. Ajouter le privilège `com.amazon.devconf.privilege.accessibility` dans `manifest.toml`.
- Les deux réglages se trouvent derrière Se déconnecter, dans un petit écran Réglages. Textes à valider avec l'UI/UX, au tutoiement.

Preuve : tests des deux hooks (réglage seul, API qui répond, API qui rejette).

## 07.4 MediaCard : soulèvement sans anneau (risque : moyen)

- Échelle `focus.scale`, ombre (vivante ou PNG selon 07.1), reflet `focusSheen` sur `focus.sheen.height`, appui `focus.pressedScale`, durées `motion.focus` et `motion.focusOut`.
- Animer seulement `transform` et `opacity`, en Reanimated (`@amazon-devices/react-native-reanimated`, déjà déclaré) ou `Animated` avec `useNativeDriver`, et une seule mise à jour React par changement de focus.
- L'anneau ne s'affiche qu'en Contraste renforcé (garder `testID="focus-ring"` dans ce mode).
- Mouvement réduit : échelle sans animation.
- Recalculer `captionShift` pour l'échelle 1,10.

Preuve : `Ecrans-test.tsx` (focus visible dans les deux modes), capture web dans les quatre états de `maquette/tvos/etats_focus_1920x1080.png`, puis un passage sur la clé (clé).

## 07.5 FocusablePressable et ChoiceButton (risque : faible)

- Rayon `radius.lg`, hauteur `layout.buttonHeight`, échelle `focus.scaleButton` au focus, appui à 0,97.
- Prop `surface: 'plain' | 'image'` : au repos, `surfaceRaised` sur fond uni, `control` sur une image ou sur le matériau.
- Les onglets de la barre du haut gardent le soulignement `accent` de l'onglet actif.

Preuve : tests existants, et capture des quatre états de bouton.

## 07.6 Backdrop et Material (risque : moyen)

- `photoUrl` de `@lucarne/plex` : options `blur`, `saturation`, `opacity`, `background`, avec leurs tests.
- `Backdrop` : image de fond `image.backdrop` en plein écran, voiles `gradient.heroSide` et `gradient.heroBottom`, fondu enchaîné `motion.hero`. Jamais plus de deux images chargées.
- `Material` : image `image.backdropBlur` floutée par Plex et agrandie, teinte `material`, filet `materialEdge`, `materialSolid` sans image ou en Contraste renforcé, apparition `motion.panel`.
- Repli d'après 07.1 si Plex refuse `blur`.

Preuve : tests de `photoUrl`, rendu dans `Ecrans-test.tsx`, pire cas (élément sans `art`, image en erreur).

## 07.7 Fiche film (risque : moyen)

D'après `maquette/tvos/fiche_film_1920x1080.png` : `Backdrop` plein écran, sur-titre, titre `hero`, métadonnées, puce de qualité et pastilles, 3 lignes de résumé, progression, boutons (Reprendre à 41:12 avec le focus par défaut), panneau `Material` « Fichier · Audio · Sous-titres ». L'affiche disparaît de la fiche film.

Preuve : `Ecrans-test.tsx` (focus par défaut, Retour, micro-copie), break-ui (titre de 80 caractères, résumé vide, pas de piste, pas d'`art`).

## 07.8 Fiche série : saisons et épisodes (risque : élevé)

D'après `maquette/tvos/fiche_serie_1920x1080.png` : même haut que la fiche film. Panneau `Material` d'un bord à l'autre avec les pastilles de saison (`ChoiceButton`) et une rangée horizontale d'épisodes 384 × 216, ouverte sur l'épisode à reprendre. Sous l'épisode qui a le focus : titre, durée, temps restant, une ligne de résumé. Elle remplace la liste verticale `EpisodeRow`. Garder la pagination des épisodes (`EPISODE_PAGE`, `EPISODE_LOOKAHEAD`), dans une liste virtualisée horizontale.

Risque : c'est le plus gros changement de navigation (saison vers épisodes, retour sur la bonne saison, une saison de 24 épisodes ou plus). Preuve : parcours à la télécommande sans piège dans `Ecrans-test.tsx`, pire cas (une saison, 40 épisodes, épisode sans image), puis un passage sur la clé (clé).

## 07.9 Accueil : hero (risque : élevé, clé)

D'après `maquette/tvos/accueil_1920x1080.png` : `Backdrop` derrière tout l'écran, hero de `layout.hero.height` qui montre la carte qui a le focus dans Reprendre ou À suivre après `motion.hero.delayMs` d'arrêt. Le focus par défaut reste sur la première carte de Reprendre. Les rangées montent par-dessus le hero au défilement. Sans Reprendre ni À suivre, le hero montre le premier élément d'Ajoutés récemment, ou rien.

Risque : la mémoire (deux images de 3,7 Mo en plus des cartes) et la fluidité pendant le défilement. Preuve : tests (hero qui suit le focus, pas de changement pendant un défilement rapide, accueil vide), mesure PSS et fluidité sur la clé (clé), comparée à 07.1.

Fait le 16 novembre 2026, sauf la mesure sur la clé : hero, fond et tests (`apps/expo/__tests__/AccueilHero-test.tsx`), captures web dans `docs/captures/accueil-hero/`. Quand le focus quitte la première rangée, les rangées montent par-dessus le hero : son texte s'efface et le fond reçoit un voile `scrim` pour que les légendes des cartes restent lisibles. Vérifié sur le VVD le 16 novembre 2026 avec des données de test et une image locale (scène de banc temporaire, non gardée dans le dépôt) : le fond passe derrière la barre du haut, le hero suit le focus après Droite, les rangées montent et le fond se voile après Bas, puis tout revient après Haut (`vvd-hero.png`, `vvd-rangees-montees.png`). Reste à faire : PSS et fluidité sur la clé, avec l'accord de Damien.

## 07.10 Barre du haut et bibliothèques (risque : faible)

- `TopBar` : posée sur le `Backdrop`, sans fond, nouvelles tailles de `label`.
- `LibraryContent` : nouvelles tailles de texte et nouvelle carte, grille inchangée.

Preuve : `scripts/check.sh` vert, captures web.

## 07.11 Parallaxe (palier 2, risque : moyen, clé, facultatif)

Seulement si 07.1 et 07.9 laissent de la marge. Image agrandie à `focus.parallax.overscan` dans la carte, glissement de `focus.parallax.shift` dans le sens du dernier appui, coupé avec le mouvement réduit. `focus.parallax.enabled` reste `false` tant que la mesure sur la clé n'est pas faite.

## Hors ticket

- Lecteur : ses commandes et le bouton Passer le générique (ticket 05, section « Passer le générique ») utilisent `Material` et `motion.skip` ; ils dépendent de 07.2, 07.5 et 07.6.
- Contrôle à 3 m sur la télé du salon, par Damien : focus visible sans anneau, sur un fond clair et sur un fond sombre. Si le résultat est mauvais, l'anneau revient par défaut (un jeton à changer).
