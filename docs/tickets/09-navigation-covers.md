## But

Rendre la navigation dans les covers (rangées de l'accueil, grilles Films et Séries, fiches) fluide et lisible sur la Fire TV Stick 4K Select (Vega, armv7, 1 Go). **Priorité : animations et transitions.** Les designs sont approuvés d'avance par Damien (demande du 21 novembre 2026) : dev-mobile implémente tel quel, sans tour de validation. Ce ticket ne change aucun code.

Numérotation : le fichier s'appelle `09-navigation-covers.md` comme demandé, mais `08-recherche.md` existe déjà. Les étapes ci-dessous sont donc nommées **N1 à N4** (lots) et **N1.1…** (étapes), pour ne pas entrer en collision avec 08.x.

Références : [direction-tvos.md](../identite/direction-tvos.md) (principes 1, 2, 3, 7 et contraintes de la clé), [tokens.json](../identite/tokens.json) (`motion`, `focus`, `card`), [env-vega.md](../env-vega.md) (mesures de la clé du 8 novembre 2026, limites du VVD), [04-navigation.md](04-navigation.md), [07-design-tvos.md](07-design-tvos.md).

## Ce qui a été fait pour cette spec, et ce qui ne l'a pas été

- **Lu** : `MediaCard.tsx`, `useLift.ts`, `MediaRow.tsx`, `LibraryContent.tsx`, `HomeContent.tsx`, `HomeScreen.tsx`, `Backdrop.tsx`, `PlexImage.tsx`, `Skeletons.tsx`, `Material.tsx`, `useServerResource.ts`, `VegaRootNavigator.tsx`, `packages/plex/src/images.ts`, et le moteur `react-tv-space-navigation` 6.0.0-beta1 avec `@bam.tech/lrud` (`ScrollView`, `CustomScrollView.hooks`, `useVirtualizedListAnimation`, mémoire `activeChild`).
- **Mesuré sur le VVD** (x86_64, rendu logiciel) : scène de banc `accueil` (accueil réel, données synthétiques, compilée de `main` 22d37c4 avec `bench-tvos.sh build --scene accueil`, installée avec `deploy.sh --vvd --vpkg`). Deux captures gardées dans `docs/captures/navigation-covers/`. **Le VVD ne dit rien de la fluidité** (`env-vega.md` : rendu llvmpipe, animations saccadées, aucune mesure valable) : aucune image par seconde n'est annoncée depuis le VVD.
- **Mesuré en jest** (x86 Node, scènes jetables non gardées, `Profiler` de React) : commits et rendus de cartes par appui dans la grille. Les durées en ms sont celles de Node, pas de l'armv7 : elles ne servent qu'à comparer entre elles.
- **Repris de la clé** (mesures déjà faites le 8 novembre 2026, `env-vega.md`) : fluidité des rangées et du fond. Rien n'a été lancé sur la clé.
- **Non fait** : grille réelle et fiches sur le VVD (pas de session Plex : `HomeContentView` et `LibraryContent` ne chargent rien) ; transition d'écran réelle de `native-stack` (non observable sans session) ; image de maquette (aucune n'était nécessaire, les captures VVD suffisent). Le VVD a été démarré par cette session (il était arrêté à 19:40 UTC) ; une session dev-mobile y a déployé sa scène « pistes » pendant mes captures, je n'y ai plus touché et je ne l'ai pas arrêté.

## Constats

Chemins relatifs à `packages/shared-ui/src/`.

| # | Constat | Preuve |
|---|---|---|
| C1 | Le soulèvement de carte est déjà conforme à la direction tvOS : échelle 1,10 / 1,12 / 1,15, reflet, filet, voisines à 55 %, titre en `text` gras, `Animated` en pilote natif (opacité et transformation seulement), 200 ms à la prise et 150 ms à la perte, appui à 0,97 en 100 ms, une seule mise à jour React par déplacement. | `components/MediaCard.tsx:109-179`, `components/useLift.ts:20-78`. Capture `docs/captures/navigation-covers/vvd-accueil-focus-resume.png` (carte Reprendre à 1,10, filet clair en haut, voisines atténuées) et `vvd-accueil-focus-poster.png` (affiche à 1,15, voisines atténuées, rangée remontée). |
| C2 | **Les durées ne dépendent pas de la cadence.** Touche tenue : le premier `repeat` arrive après environ 240 ms (`CLAUDE.md:112`) ; la cadence des `repeat` suivants n'est écrite nulle part (**non vérifiée**, à mesurer avec le champ `ms` de `LUCARNE_NAV` sur la clé). Si elle est sous les 200 ms de prise et les 150 ms de perte, les animations se recouvrent. Chaque carte traversée lance donc trois `Animated.timing` (`lift`, `scale`, `fade`) qui se recouvrent : une traînée de cartes à demi agrandies derrière le focus, et 6 animations natives en vol par déplacement. | `useLift.ts:36-46` (durée fixe, `timing.stop()` au nettoyage). Effet non filmé : le VVD ne rend pas assez vite pour le voir (limite connue). |
| C3 | **L'ombre vivante apparaît et disparaît d'un coup.** `styles.liveShadow` n'est posé que si `isFocused` ; seuls l'échelle, le reflet et le filet sont animés. L'ombre ne suit pas `lift`. Le repli PNG (`shadowFallback: 'image'`) a son opacité animée par `lift`, donc un fondu. Sur la clé, la scène `row-shadow-live` a eu une image de rendu à 135 ms au démarrage et rien ensuite. | `MediaCard.tsx:124` et `:125-139`, `tokens.json` `focus.shadowFallback`, `env-vega.md` (second passage du 8 novembre). Pas filmé. |
| C4 | **Défilement des rangées.** Rangée horizontale : `FlashList.scrollToOffset({ animated: true })` à chaque focus, avec 1 carte laissée en tête (`LEADING_CARDS = 1`). Durée et courbe sont celles du système (non réglables) et un nouvel appel redémarre le défilement en cours. Défilement vertical de l'accueil : `SpatialNavigationScrollView` → `CustomScrollView`, `Animated.timing` de 200 ms avec la courbe par défaut de React Native (`inOut(ease)`, départ lent) et aucun réglage passé par lucarne. Grille : `VirtualizedList` de la bibliothèque, 200 ms, `Easing.out(sin)`. Trois courbes différentes pour trois défilements. | `components/MediaRow.tsx:12,52-53`, `node_modules/react-tv-space-navigation/src/spatial-navigation/components/ScrollView/CustomScrollView/CustomScrollView.hooks.ts:9-16`, `virtualizedList/hooks/useVirtualizedListAnimation.ts:14-20`, `virtualizedList/VirtualizedList.tsx:146`. |
| C5 | **Un déplacement vertical dans la grille monte une rangée entière.** Mesure jest (grille de 240 films, 8 colonnes, appuis espacés de 600 ms) : Droite = 1 commit et **2 rendus de carte** (l'ancienne et la nouvelle focalisée), 3,2 ms par appui. Bas = 1 commit et **8 rendus de carte**, 15,6 ms par appui (Haut : 10 rendus, 14,0 ms). Soit 5 fois le coût d'un déplacement horizontal, au moment précis où l'animation de défilement démarre. Sur armv7 le facteur est inconnu (non mesuré), mais le coût vertical est proportionnel. Une carte au repos fait 12 vues natives (11 mesurées sans l'image, plus l'image). | `screens/LibraryContent.tsx:223-233` (`additionalRenderedRows` 2). Mesure : scène jetable `ZMesureCovers.spec.tsx`, non gardée ; sortie `MESURE grid down x8: commitsPerPress=1.0 cardRendersPerPress=8.0 perPress=15.6ms` (Droite : `2.0` et `3.2ms`). |
| C6 | **Le hero change en deux temps mal accordés.** L'image fait un fondu de 400 ms après 400 ms d'arrêt (bon), mais le texte du hero (sur-titre, titre, faits, résumé) se remplace d'un coup : aucun `Animated` dans `HomeHero`. Mesuré sur la clé le 8 novembre : le fondu perd environ 2 images par fondu (28 perdues sur 337, rendu p95 64 ms). | `components/HomeHero.tsx` (pas d'animation), `components/Backdrop.tsx:348-380`, `env-vega.md` (ligne `backdrop`). Capture `vvd-accueil-focus-resume.png`. |
| C7 | **Les images apparaissent sans fondu.** `PlexImage` est une `Image` sur fond `surface` ; la prop `fade` n'est utilisée que par le fond. Une affiche qui arrive après la carte « saute ». Les squelettes sont des rectangles fixes remplacés d'un coup (pas de pulsation : voulu, « rien ne bouge sans appui »). | `components/PlexImage.tsx:71-80`, `components/Skeletons.tsx:22-50`. |
| C8 | **Aucune transition d'écran n'est réglée.** Vega : `createNativeStackNavigator` avec `headerShown: false` seulement ; ni `animation` ni `animationDuration`. Le jeton `motion.screen` (200 ms, « aucune animation par-dessus la lecture ») n'est lu que par `VideoOverlay`. Le comportement réel de Home → Fiche → Lecteur sur la clé n'est pas documenté et n'a pas pu être observé. | `apps/vega/src/navigation/VegaRootNavigator.tsx:15-27`, `tokens.json` `motion.screen`. **Non vérifié.** |
| C9 | **Feuille et panneaux : une entrée, pas de sortie.** `Material` fait un fondu de 250 ms avec glissement de 24 ux à l'apparition ; rien à la fermeture (démontage net). Pas de voile derrière la feuille Audio et sous-titres. | `components/Material.tsx:32-50`. |
| C10 | **Barre de progression** : largeur fixe posée au rendu, aucune révélation (cartes et fiches). La barre de décompte du lecteur anime `width`, ce qui n'est pas possible en pilote natif. | `MediaCard.tsx:147-151`, `components/player/SkipPrompt.tsx:119`. |
| C11 | **Mémoire du focus.** La bibliothèque LRUD garde `activeChild` par nœud : remonter dans une rangée retombe sur la carte quittée tant que les cartes restent montées. **Mais** `MainView` pose `<SpatialNavigationRoot key={tab}>` : changer d'onglet démonte et remonte tout. `useServerResource` repasse en `loading` à chaque montage et refait toutes les requêtes. Accueil → Films → Accueil : squelettes, rechargement, focus sur la première carte. Retour depuis une fiche garde l'accueil monté (la pile `native-stack` ne le démonte pas ; `isFocused` coupe la racine) : à vérifier sur la clé. | `screens/HomeScreen.tsx:52-53`, `plex/useServerResource.ts:15-27`. |
| C12 | **Images : déjà à la bonne taille, sans préchargement.** `photoUrl` arrondit largeur et hauteur au multiple de 16 supérieur (`IMAGE_SIZE_STEP`) et passe `minSize=1` : une affiche 180 × 270 demande 192 × 272. Aucun `Image.prefetch`, aucune file : la grille monte 7 rangées × 8 colonnes = environ 56 images d'un coup à l'entrée et en défilement rapide (chaque appui en demande 8 de plus). | `packages/plex/src/images.ts:29-45`, `components/PlexImage.tsx:35-62`, `LibraryContent.tsx:31` (`RENDERED_ROWS`). |
| C13 | **Lisibilité des titres hors focus.** Le voile à 55 % s'applique à toute la carte, légende comprise : un titre `textMuted` (#B4BAC6, 24 ux) tombe de 9,77:1 à **3,71:1** sur le fond (#0D1017). C'est sous 4,5:1 et seulement au-dessus du seuil de 3:1 du grand texte. | `MediaCard.tsx:118` (`opacity: fade` sur le conteneur entier), calcul : mélange 55 % de #B4BAC6 sur #0D1017. À 0,80 : 6,58:1. |
| C14 | **Saut de lettre : un repère, pas de saut.** `LetterIndicator` affiche la lettre pendant le défilement vertical (fondu 150 ms, masqué 800 ms après). Aucun moyen de sauter à une lettre ou de défiler par pages dans une bibliothèque de milliers de titres : la page suivante se charge par `onEndReached` (`END_REACHED_ROWS` = 3). | `components/LetterIndicator.tsx`, `hooks/useLetterHint.ts`, `LibraryContent.tsx:30,229`. |
| C15 | **Une touche tenue démarre avec un trou.** `HOLD_REPEAT_MS` ignore tout `repeat` dans les 500 ms qui suivent l'appui (correctif du double déplacement). Une touche tenue fait donc un pas, attend, puis défile : pas d'accélération et un temps mort visible. À garder (le correctif est justifié), à compenser par le mouvement (N1.1) et la montée en pas (N4). | `CLAUDE.md` (« Touches de la télécommande sur Vega »). |

Bilan de la clé (mesures du 8 novembre, rien relancé) : rangée sans ombre 0 saccadée sur 944 images (p95 17,6 ms) ; ombre vivante 0 sur 953 (p95 19,9 à 22,4 ms) ; ombre PNG 0 sur 959 (p95 27,1 ms) ; fond avec fondu 28 sur 337 (8 %, p95 64 ms) ; PSS maximal 109 Mio sur un objectif de 400. Les p95 au-dessus de 16,7 ms disent que **« 60 i/s tenus » n'est pas établi** pour les rangées : l'objectif de cette spec est un p95 sous 20 ms et zéro image saccadée, pas 60 i/s.

## Pile d'animation sur Vega (ce qui tourne où)

- **Règle** : on n'anime que `transform` et `opacity`, avec `Animated` (`useNativeDriver: true`). C'est ce que la clé a mesuré sans image saccadée. `@amazon-devices/react-native-reanimated` 4.1.3 est dans `apps/vega/package.json` mais rien ne l'exige : ne pas l'ajouter à `shared-ui` (règle « pas de bibliothèque native sans portage »).
- Sur le fil JS : seulement la décision (quelle carte, quelle durée), jamais une valeur par image. Aucun `requestAnimationFrame` (non calé sur le vsync sur Vega, `env-vega.md`), aucun `setState` par image.
- Interdit en animation : `width`, `height`, marges, `shadowRadius`, `blurRadius`, `filter` (pas de filtre sur Vega). Le décompte du lecteur (`SkipPrompt`) passe de `width` à `transform: scaleX` avec `transformOrigin: left` (N1.8).
- Une seule ombre à l'écran, celle de la carte qui a le focus (déjà le cas).
- **Cadence** : un petit module sans React, `utils/focusPace.ts`, garde l'heure du dernier changement de focus (`note()` rend l'intervalle). Pas d'état React : zéro rendu de plus. `useLift` et les défilements le lisent au moment de lancer leur animation.

## Valeurs de mouvement

Nouveaux jetons dans `docs/identite/tokens.json` (`motion`), puis `yarn theme`. Les anciens (`focus`, `focusOut`, `press`, `hero`, `panel`, `screen`, `letter`, `reduced`) ne changent pas, sauf `motion.screen` qui devient une vraie transition.

| Jeton | Valeur | Courbe | Usage |
|---|---|---|---|
| `motion.pace.fastGapMs` | cadence `repeat` mesurée + 40 ms (provisoire 280) | | deux changements de focus plus rapprochés que ce seuil = mode rapide (touche tenue ou appuis en rafale). Valeur à fixer après mesure de la cadence `repeat` sur la clé (`LUCARNE_NAV` `ms`), jamais en dur sans mesure |
| `motion.pace.settleMs` | 250 | | sans changement pendant 250 ms, retour au mode normal et fin de course |
| `motion.focusFast.inMs` / `outMs` | 110 / 90 | `montee` | prise et perte du focus en mode rapide : échelle et opacité seulement |
| `motion.focus` (inchangé) | 200 / 150 | `douce` | mode normal |
| `motion.settle.durationMs` | 160 | `douce` | à la fin de course : le reflet, le filet, la ligne de détail et l'ombre arrivent sur la carte qui s'arrête |
| `motion.rowScroll.durationMs` / `fastMs` | 240 / 120 | `douce` | rangée horizontale, un pas / mode rapide |
| `motion.stackScroll.durationMs` / `fastMs` | 280 / 160 | `douce` | défilement vertical des rangées de l'accueil (distance d'une rangée = 442 ux) |
| `motion.gridScroll.durationMs` / `fastMs` | 220 / 110 | `douce` | une rangée de grille (pas = `ROW_STEP`) |
| `motion.hero.textOutMs` / `textInMs` | 120 / 200 | `montee` | texte du hero ; l'image garde `motion.hero` (délai 400, fondu 400) |
| `motion.image.fadeMs` / `minLateMs` | 150 / 80 | `douce` | fondu d'une image qui arrive plus de 80 ms après le montage de sa carte |
| `motion.screen.durationMs` | 220 | `douce` | fondu entre écrans (était 200, inutilisé hors lecteur) |
| `motion.screen.rise` | 16 ux | `douce` | contenu de fiche qui monte à l'entrée |
| `motion.screen.stagger` | 60 ms | | décalage titre → boutons → rangée |
| `motion.sheet.closeMs` / `closeSlide` | 150 / 12 ux | `montee` | fermeture d'un panneau (l'ouverture reste `motion.panel` : 250, glissement 24) |
| `motion.sheet.dim` | 0,6 | | opacité du voile `scrim` derrière la feuille Audio et sous-titres, même durée que le panneau |
| `motion.progress.revealMs` / `delayMs` | 450 / 250 | `douce` | barre de progression de la fiche |
| Mouvement réduit | tout à 0 ms (échelle d'un coup), fondus de 120 ms (`motion.reduced.crossfadeMs`), aucun glissement, aucun décalage, mode rapide inactif | | réglage « Réduire les animations » de lucarne (07.3) |

Échelles, ombre, reflet, filet, dim : inchangés (`focus.scale` 1,10 ; `scaleLandscape` 1,12 ; `scalePoster` 1,15 ; `scaleButton` 1,05 ; `pressedScale` 0,97 ; `dim.opacity` 0,55 sur l'image).

Comparaison, références générales non mesurées ici : Apple TV (tvOS) soulève l'image d'environ 1,1 avec ombre et parallaxe, en 0,2 s environ, et zoome la carte vers la fiche ; Netflix agrandit la carte de 1,1 à 1,2 en 0,2 s et garde le focus sur la même carte au retour ; Plex (Fire TV, Android TV) agrandit peu (1,05 environ) et propose un saut par lettre sur les listes triées par titre ; Infuse (tvOS) a un index alphabétique au bord droit ; Google TV change le fond après un court temps d'arrêt avec un fondu. lucarne reprend la durée, le fond différé et le retour au même endroit, et n'a ni parallaxe ni zoom de carte (voir N1.6).

## Lot 1 : animations et transitions (N1)

### N1.1 Mouvement qui suit la cadence (risque : moyen)

- **Comportement.** `useLift` lit `focusPace` au changement de `isFocused`. Mode rapide : prise 110 ms, perte 90 ms (`montee`), animation de `scale` et `fade` seulement ; `lift` (reflet, filet, détail, ombre) reste à 0. À la fin de course (`settleMs` 250 sans changement), la carte focalisée joue `lift` 0 → 1 en `motion.settle` 160 ms. Mode normal : 200 / 150 ms, comme aujourd'hui. Au plus 2 `Animated.timing` par carte en mode rapide (au lieu de 3), et la carte qui perd le focus en mode rapide va directement à `scale` 1 et `fade` repos.
- **Interruptibilité.** Chaque animation repart de la valeur courante (`Animated.timing` le fait déjà ; garder `timing.stop()` au nettoyage). Une carte qui perd le focus avant la fin de sa prise rend la valeur atteinte, sans saut.
- **Appui OK** : inchangé (0,97 en 100 ms puis retour), même en mode rapide.
- **Acceptation (jest)** : `useLift` en temps simulé : deux changements à 100 ms d'écart → durées 110 et 90, `lift` jamais lancé ; 250 ms de silence → un seul `timing` de 160 ms sur `lift`. Un changement isolé : 200 ms et 3 animations. Mouvement réduit : `setValue` seulement, aucun `timing`.
- **Acceptation (VVD)** : `scripts/vvd-screenshot.sh` après une rafale de 8 appuis Droite espacés de 120 ms : la carte focalisée a reflet et filet (visibles sur la capture) après l'arrêt. Le « pas avant 400 ms » est vérifié par le test jest en temps simulé, le VVD ne tenant pas les durées. Les rafales simulées ne prouvent rien sur la cadence de la vraie télécommande.
- **Acceptation (clé, créneau de Damien)** : N1.10 `accueil-hold` : 0 image saccadée, rendu p95 ≤ 20 ms.

### N1.2 Ombre qui entre et sort en fondu (risque : moyen, clé)

- **Comportement.** L'ombre suit `lift` (opacité). `focus.shadowFallback` vaut `live`, décidé après la mesure du ticket 07.1 sur la clé et validé par Damien le 8 novembre (`tokens.json`, `env-vega.md:338,347`). Voie par défaut (A) : calque `Animated.View` portant `shadow*` en permanence, `opacity: lift`, monté seulement sous la carte qui a le focus et sous celle qui le perd pendant les 150 ms de sortie. Le PNG (`image`) reste le repli déjà documenté, sans essai A/B. Dans tous les cas, une ombre à l'écran, deux pendant 150 ms au plus.
- **Acceptation (VVD)** : trois captures à 0, 100 et 200 ms après un appui montrent une ombre d'opacité croissante (à comparer à l'image de départ qui la montre d'un coup). Limite : le VVD est lent, les durées sont indicatives.
- **Acceptation (clé)** : `row-shadow-*` p95 ≤ 20 ms, 0 saccadée.

### N1.3 Défilements : une seule courbe, un seul réglage (risque : moyen)

- **Comportement.** Les trois défilements prennent `douce` (cubic-bezier 0,2 0 0 1, départ vif, arrivée longue) et les durées du tableau : rangée 240 / 120 ms, pile de rangées 280 / 160 ms, grille 220 / 110 ms. Ancrage inchangé : la carte focalisée reste à sa position (1 carte laissée en tête dans les rangées, `LEADING_CARDS`), la rangée glisse dessous ; en butée (début, fin) pas de rebond ni de vide. Mise à jour de `direction-tvos.md` § 1 : la carte focalisée est à la **deuxième** place (x = 120 + pas), pas à x = 120, c'est ce que fait le code.
- **Rangées horizontales (`MediaRow`).** Voie B d'abord, sans changer de composant : en mode rapide, `scrollToOffset({ animated: false })` pour tout déplacement arrivé à moins de 120 ms du précédent, puis un `animated: true` à la fin de course. Voie A seulement si la clé montre un défilement en marches d'escalier : remplacer `FlashList` par `SpatialNavigationVirtualizedList` (translation native, `scrollDuration`, interruptible, déjà utilisée par la grille ; contrepartie connue : la recherche a abandonné `FlashList` pour `ScrollView` sur la clé, voir `CLAUDE.md`, Recherche).
- **Pile de rangées et grille.** Passer `scrollDuration` (prop existante de `SpatialNavigationScrollView` et `SpatialNavigationVirtualizedGrid`). La courbe n'est pas réglable : `CustomScrollView.hooks.ts` et `useVirtualizedListAnimation.ts` fixent `inOut(ease)` et `out(sin)`. Deux voies : `patch-package` (à introduire, absent aujourd'hui) pour accepter une prop `easing`, ou un composant de défilement à nous, réduit à `Animated.timing` sur `translateY`. Le plus simple qui tienne : le patch, car la bibliothèque est en bêta et figée dans `yarn.lock`.
- **Acceptation (jest)** : `Grille.spec.tsx` reste vert (pas de saut de rangée, un appui = une rangée) ; un test vérifie que `scrollDuration` reçu est celui du jeton, normal et rapide.
- **Acceptation (clé)** : N1.10 `grille-hold` : 0 image saccadée sur 300 images de défilement continu.

### N1.4 Fond et hero : texte et image d'un seul geste (risque : moyen)

- **Comportement.** Après 400 ms d'arrêt (inchangé, `motion.hero.delayMs`) : le texte du hero s'efface en 120 ms (`textOutMs`), l'image suivante fait son fondu de 400 ms dès son `onLoad`, le texte nouveau apparaît en 200 ms (`textInMs`) au même moment que l'image. Si l'image échoue, le texte change quand même, sans l'image. Pas de changement pendant un défilement (inchangé).
- **Préchargement.** À la fin des 400 ms d'arrêt dans Reprendre ou À suivre, `Image.prefetch` du fond (1280 × 720, `image.backdrop`) des deux voisins immédiats (gauche et droite), une fois par session et par élément (jeu de 30 clés au plus). `Image.prefetch` ne décode pas : la mémoire ne bouge que du disque, pas de 3,7 Mo par voisin. Pas de préchargement des affiches.
- **Fond de la fiche.** Même mécanisme pour la fiche : après 600 ms d'arrêt sur une carte, préchargement du fond de sa fiche (`art`), pour que la fiche arrive avec son image au lieu d'un fond uni qui se charge (N1.6).
- **Acceptation (jest)** : texte et image changent dans le même tour ; échec d'image → texte quand même ; un défilement rapide de 10 cartes ne lance qu'un préchargement par voisin.
- **Acceptation (VVD)** : capture 150 ms après l'arrêt : texte ancien disparu ou à demi, jamais ancien texte sous nouvelle image pleine.
- **Acceptation (clé)** : `accueil` : fondu avec au plus 1 image perdue en moyenne (28 sur 337 aujourd'hui, soit environ 2 par fondu).

### N1.5 Images : fondu à l'arrivée (risque : faible)

- **Comportement.** `PlexImage` des cartes : si `onLoad` arrive plus de 80 ms après le montage de la carte (`minLateMs`), l'image passe de 0 à 1 en 150 ms ; sinon (cache, disque) elle s'affiche tout de suite, sans valeur `Animated` créée. Le fond `surface` sert de squelette. Squelette → contenu (accueil, grille) : fondu de 200 ms (`motion.screen` de l'ancien jeton) au lieu du remplacement net. Pas de pulsation.
- **Contrôle du coût.** Au plus une valeur `Animated` par image tardive, créée au `onLoad`, jamais au montage.
- **Acceptation (jest)** : image immédiate → pas de `Animated.timing` ; image tardive → un `timing` de 150 ms ; mouvement réduit → 120 ms.
- **Acceptation (VVD)** : fiche de banc avec images locales lentes : le fondu se voit sur deux captures successives.

### N1.6 Transitions d'écran : Accueil → Fiche → Lecteur et retour (risque : élevé, clé)

- **Comportement.** Réglage explicite dans `VegaRootNavigator` et `RootNavigator` : `animation: 'fade'` et `animationDuration: 220` pour `Detail` et `Settings` ; `animation: 'none'` pour l'entrée dans `Player` (rien ne s'anime par-dessus la lecture, `motion.screen`) ; `fade` de 220 ms à la sortie du lecteur. Si `animationDuration` n'est pas honoré par le portage Vega de `native-stack` (non vérifié), repli : fondu `Animated` de 220 ms sur la racine de l'écran entrant.
- **Fiche.** À la première arrivée, sans rejouer après Retour du lecteur : titre, faits, résumé (fondu + montée de 16 ux, 220 ms), puis boutons à +60 ms, puis rangée d'épisodes ou panneau de matériau à +120 ms. Au total moins de 400 ms avant le focus visible ; le focus par défaut est posé dès le premier tour, jamais retardé par l'animation.
- **Continuité affiche → fiche.** Un élément partagé n'est pas possible : `native-stack` n'en a pas et la prise en charge de `sharedTransition` par `react-native-reanimated` sur Vega n'est documentée nulle part dans ce dépôt (non établi). Ce qu'on fait à la place : appui OK (carte à 0,97 en 100 ms, déjà fait), voile de l'accueil par le fondu de 220 ms, fond de la fiche déjà préchargé (N1.4). Pour les cartes Reprendre et À suivre, `artPath` est déjà `art`, le même chemin que le fond de la fiche : l'image est la même des deux côtés, d'où une continuité visuelle réelle sans élément partagé.
- **Retour.** L'accueil reste monté sous la fiche (C11) : focus sur la carte d'origine, pas de recharge. Retour arrive en fondu de 220 ms, la carte d'origine reprend sa prise de focus de 200 ms.
- **Acceptation (jest)** : options de navigation par écran (`Player` : `none`) ; décalages 0, 60, 120 ms ; mouvement réduit : fondu de 120 ms, aucun décalage.
- **Acceptation (VVD, avec session de test ou scène de banc de navigation)** : captures à 0, 110 et 220 ms de Accueil → Fiche : l'opacité croît de façon monotone ; le focus par défaut est visible à 400 ms.
- **Acceptation (clé)** : `bench` d'un aller-retour Accueil → Fiche → Accueil, 20 fois : 0 écran blanc, 0 image saccadée au-delà de 2 par transition.

### N1.7 Feuilles et panneaux (risque : faible)

- **Comportement.** Ouverture inchangée (250 ms, glissement 24 ux, `douce`). Ajouts : voile `scrim` à 0,6 derrière la feuille Audio et sous-titres, en fondu de la même durée ; fermeture en 150 ms (`montee`) avec glissement de 12 ux (`closeSlide`) au lieu d'un démontage net, le focus revenant sur le bouton qui l'a ouverte pendant la sortie. Un seul `Animated.Value` pilote le panneau, le voile et le glissement.
- **Acceptation (jest)** : fermeture : le panneau reste monté 150 ms, le focus est rendu au bouton d'origine dès la fermeture, pas à la fin ; mouvement réduit : 120 ms sans glissement.
- **Acceptation (VVD)** : captures à 0, 75 et 150 ms de la fermeture de la feuille (scène `pistes`, qui existe déjà : `pistes.bench.tsx`).

### N1.8 Barres de progression (risque : faible)

- **Comportement.** Fiche : la barre de progression se révèle de 0 à sa valeur en 450 ms (`douce`) après 250 ms de délai, une fois par arrivée (`transform: scaleX`, `transformOrigin` à gauche, jamais `width`). `transformOrigin` avec `scaleX` en pilote natif sur le portage Vega de RN 0.83 n'est **pas vérifié** ; repli connu : `translateX` de compensation, ou barre ancrée à gauche dans un conteneur `overflow: hidden`. Cartes : statiques (décision : 20 barres animées dans une rangée coûteraient plus qu'elles n'apportent). Décompte du lecteur (`SkipPrompt`) : même technique, `scaleX` au lieu de `width`.
- **Acceptation (jest)** : la valeur finale vaut `progressRatio` ; aucune animation sur `width` (règle de test sur les sources : `source-rules.mjs` étendu).

### N1.9 Mouvement réduit et accessibilité (risque : faible)

- **Comportement.** Chaque étape ci-dessus lit `useMotionPreference().reduced`. Réduit : échelle d'un coup, fondus à `motion.reduced.crossfadeMs` (120), aucun glissement, aucun décalage, aucun mode rapide, aucun préchargement de fond (le coût n'a plus d'objet). Le focus reste visible par le reflet, le filet, la taille et le titre : il ne dépend pas du mouvement. Contraste renforcé : anneau blanc inchangé.
- **Acceptation (jest)** : une table `étape → durée réduite` testée pour N1.1 à N1.8.

### N1.10 Scènes de banc pour mesurer sur la clé (risque : faible, clé pour la mesure)

- **Comportement.** Deux scènes de plus dans `apps/vega/src/bench/` (même mécanique qu'`AccueilScene.tsx`, jamais dans le build de production, `bench.spec.ts` le vérifie) : `accueil-hold` (accueil réel, Droite maintenue à 120 ms pendant 6 s dans Reprendre, 3 s de silence, puis Bas maintenu) et `grille-hold` (`LibraryContentView` avec 400 films synthétiques, Bas maintenu à 120 ms pendant 8 s, Haut de même). Images locales, aucune requête Plex.
- **Acceptation** : `bench-tvos.sh build --scene accueil-hold` et `--scene grille-hold` compilent ; sur le VVD les scènes tournent sans erreur (captures). La mesure de fluidité est faite par Damien (ou avec son accord) : `BENCH_I_HAVE_THE_SLOT=1 … bench-tvos.sh perf <adresse-de-la-cle> --restore <vpkg> --scene accueil-hold --scene grille-hold`. **Seuils** : 0 image saccadée sur 300 en régime établi ; rendu p95 ≤ 20 ms ; PSS ≤ 130 Mio (109 Mio aujourd'hui au pire, objectif Amazon 400).

## Lot 2 : mémoire du focus, états gardés, bords du D-pad (N2)

Impact : fort. Aujourd'hui revenir sur l'accueil après un onglet refait tout.

### N2.1 Onglets qui gardent leur état (risque : moyen)

- **Comportement.** `MainView` ne démonte plus l'onglet quitté : remplacer `key={tab}` par un état conservé par onglet (accueil, films, séries, recherche), ou, plus simple, un cache de ressource au niveau de `PlexProvider` (clé `(serveur, requête)`, durée de vie 5 minutes, revalidation silencieuse au retour : les cartes gardées s'affichent tout de suite, la mise à jour arrive en dessous sans squelette). Le focus revient sur la dernière carte de l'onglet (index gardé par onglet, pas par nœud LRUD : le nœud peut avoir été démonté).
- **Acceptation (jest)** : Accueil → Films → Accueil : aucune apparition de `loading`, focus sur la carte quittée ; une requête de revalidation seulement ; `fetch` simulé.
- **Acceptation (VVD)** : avec la scène de banc, capture après aller-retour d'onglet : pas de squelette.

### N2.2 Mémoire du focus par rangée et au retour (risque : faible)

- **Comportement.** Garder la règle LRUD (retour dans une rangée = carte quittée) et la rendre testable : monter dans la rangée du dessus après être allé jusqu'à la 6e carte, puis redescendre, retombe sur la 6e carte de la rangée du dessous. Retour depuis fiche, lecteur, Réglages ou feuille : carte d'origine, rangée à la même position (pas de défilement de remise).
- **Acceptation (jest)** : parcours accueil : Bas, 5 × Droite, Haut, Bas → focus sur la 6e carte ; Entrée, Retour → même carte. Grille : Bas ×3, Entrée, Retour → même rangée, même colonne.
- **Acceptation (clé)** : Retour depuis une fiche ouverte sur la 40e carte d'une grille : la carte est visible et focalisée, sans défilement en trop.

### N2.3 Bords et jamais perdre le focus (risque : faible)

- **Comportement.** Haut depuis la première rangée : barre du haut sur l'onglet courant ; Gauche à la première colonne : rien (pas de retour à la barre) ; Droite à la dernière carte d'une rangée : rien ; fin de grille : Bas ne bouge pas et ne perd pas le focus (le test de 25 rangées de `Grille.spec.tsx` le couvre déjà). Liste vide ou filtre sans résultat : le focus va sur les pastilles de filtre. Données qui changent sous le focus (page suivante, filtre) : le focus reste sur l'élément de même `ratingKey` s'il existe, sinon sur le plus proche voisin, jamais nulle part.
- **Acceptation (jest)** : chaque cas ci-dessus ; test « focus toujours quelque part » après chaque action d'un parcours aléatoire de 200 touches avec graine fixe.

## Lot 3 : images, préchargement, cache (N3)

### N3.1 File d'images et fin de défilement (risque : moyen)

- **Comportement.** En mode rapide (N1.1), les cartes qui entrent n'émettent pas leur requête d'image : elles montrent le fond `surface`. 120 ms après la fin de course, les images des rangées visibles se chargent, la rangée focalisée d'abord. Au plus 12 requêtes d'image à la fois (aujourd'hui environ 56 à l'entrée d'une grille). Les images déjà chargées pendant la course restent.
- **Tailles** : inchangées (déjà arrondies à 16, `minSize=1`). Une seule taille par variante de carte pour que le cache du système serve les deux écrans : affiche 192 × 272, Reprendre 384 × 224, À suivre 288 × 176 (arrondis de `photoUrl`).
- **Cache** : pas de cache applicatif en plus de celui de l'`Image` du système ; `Image.prefetch` seulement comme en N1.4. À mesurer avant d'aller plus loin : taux de réponses du serveur (`/photo/:/transcode`) en grille, hors périmètre de cette spec (serveur).
- **Acceptation (jest)** : un défilement de 30 rangées en mode rapide ne fait pas plus de 12 requêtes simultanées et en émet moins de 30 en tout ; une fois arrêté, les images visibles sont demandées après 120 ms.
- **Acceptation (clé)** : `grille-hold` : PSS ≤ 130 Mio et 0 saccadée.

### N3.2 Légèreté d'une carte (risque : faible)

- **Comportement.** Reflet et filet ne sont montés que pour la carte focalisée (et celle qui perd le focus pendant 150 ms) : 12 vues au repos passent à 10. Le voile de 55 % s'applique à l'image seulement (N4.2).
- **Acceptation (jest)** : 9 vues hôtes au repos et 11 focalisée, `PlexImage` simulée (mesure de départ : 11 dans les deux cas). Gain attendu : 2 vues sur 12 (environ 17 %) par carte montée pendant un déplacement vertical, soit 16 à 20 vues de moins par appui vers le bas.

## Lot 4 : grandes bibliothèques et lisibilité (N4)

### N4.1 Défilement rapide et saut par lettre (risque : moyen, serveur)

**État au 23 décembre 2026** : (c) le rail A à Z est fait avec le [ticket 10](10-emprunts-plex.md), sans essai sur le serveur ni sur la clé. (a) et (b) restent à faire.

- **Comportement.** Trois niveaux : (a) touche tenue : après le temps mort de 500 ms (C15, gardé), pas de 1 rangée par `repeat` ; à partir de 8 `repeat` d'affilée, pas de 2 rangées, durée de défilement du mode rapide ; retour au pas de 1 au relâchement. (b) Touches Avance rapide et Retour rapide de la télécommande (déjà lues par `RemoteControlManager`) : ± 4 rangées, une animation de `motion.gridScroll.fastMs`. (c) Rail A–Z : à droite de la grille, 27 entrées (# et A à Z, seulement celles qui existent), pas de 32 ux en `meta` 24 ux (864 ux de haut, tient dans la zone sûre) ; on y entre par Droite depuis la dernière colonne, Haut/Bas change de lettre (la grille suit après 250 ms d'arrêt), Gauche ou OK ramène à la grille sur le premier titre de la lettre. Données : `GET /library/sections/:id/firstCharacter` (nombre de titres par lettre) et page demandée à partir du décalage cumulé (`X-Plex-Container-Start`). **Ce point d'API n'a pas été essayé sur le serveur de Damien** : première étape = une requête en lecture seule, avec accord, comme 08.1 (le chemin est celui que Plex documente pour ses propres clients, non vérifié ici).
- **Comparaison** : Plex (Fire TV) et Infuse proposent un index par lettre ; Apple TV et Netflix n'en ont pas (catalogues courts ou recherche). Pour une bibliothèque de milliers de titres c'est le plus gros gain, d'où ce lot.
- **Acceptation (jest)** : (a) 12 `repeat` → 14 rangées au plus, jamais 2 rangées sur un appui court (le test « un appui un peu long ne saute pas de rangée » reste vert) ; (b) 1 appui Avance rapide → focus 4 rangées plus bas, bornes respectées ; (c) lettre « M » → focus sur le premier titre en M avec `fetch` simulé de `firstCharacter`.
- **Acceptation (clé)** : atteindre la lettre T d'une bibliothèque de 1 500 titres en 6 appuis au plus depuis le début.

### N4.2 Lisibilité à 3 m (risque : faible)

- **Comportement.** Le voile de 55 % ne s'applique qu'à l'image des cartes hors focus ; leur légende reste à 80 % (titre `textMuted` : 6,58:1 au lieu de 3,71:1). Sinon inchangé : titres de cartes à 24 ux (minimum Amazon), titre focalisé à 30 ux, `textSubtle` jamais sous 24 ux. Un test de source refuse un `opacity` inférieur à 0,7 sur un `Text`.
- **Acceptation (jest)** : légende hors focus à 0,80, image à 0,55 ; contraste calculé ≥ 4,5:1 dans `docs/identite/src/build.py` (`build_contrast`).
- **Acceptation (clé, par Damien à 3 m)** : le titre de la carte voisine se lit ; le focus se trouve d'un coup d'œil (critère de la direction tvOS, § Accessibilité).

## Découpage proposé

| Lot | Étapes | Taille estimée | Dépend de |
|---|---|---|---|
| **N1 : animations et transitions** (première PR, peut être coupée en deux au niveau N1.5 : N1.1 à N1.4 + N1.10, puis N1.5 à N1.9) | N1.1 à N1.10 | 600 à 800 lignes, `tokens.json` et thème généré compris | 07.4, 07.6, 07.9 faits |
| **N2 : mémoire du focus et états** | N2.1 à N2.3 | environ 300 lignes | N1 pour la durée de retour |
| **N3 : images** | N3.1, N3.2 | environ 250 lignes | N1.1 (mode rapide) |
| **N4 : grandes bibliothèques et lisibilité** | N4.1, N4.2 | environ 400 lignes, une requête serveur | N2, N3 |

## Règles pour l'implémenteur

- Pas de commentaires dans le code (règle du dépôt). Aucune durée, échelle ou couleur en dur : tout passe par `tokens.json` puis `yarn theme`.
- Chaque lot laisse `bash scripts/check.sh </dev/null` vert. Les nouveaux jetons sont couverts par le test du thème et `source-rules.mjs`.
- Pas de `Reanimated`, de bibliothèque native ou de flou en direct dans `shared-ui`.
- Rien sur la clé sans l'accord de Damien (`07-design-tvos.md`, en-tête) ; un observateur de journaux y tourne. Le VVD se partage entre sessions : vérifier `scripts/vvd.sh status` et ne jamais l'arrêter pour quelqu'un d'autre.
- Preuves à joindre à chaque PR : captures VVD (`scripts/vvd-screenshot.sh`) dans `docs/captures/navigation-covers/`, sortie de jest, et le tableau de `bench-tvos-table.mjs` quand la clé est disponible.

## Ce qui reste incertain

- La fluidité réelle sur la clé de chaque étape : seules les mesures du 8 novembre existent (rangées et fond), et elles n'établissent pas 60 i/s.
- Le comportement de `native-stack` de Vega (durée et type d'animation par défaut, honneur de `animationDuration`) : non observé.
- Cadence des `repeat` d'une touche tenue sur la vraie télécommande : non mesurée ; elle fixe `motion.pace.fastGapMs` (N1.1, N3.1, N4.1 a).
- Le coût des rendus verticaux sur armv7 : mesuré seulement en jest x86 (comptes de rendus fiables, durées relatives).
- `firstCharacter` du serveur et `X-Plex-Container-Start` : à essayer en lecture seule avant N4.1.
- Retour depuis une fiche garde-t-il l'accueil monté sur la clé : déduit du code (pile `native-stack`) et des tests existants, non observé.
