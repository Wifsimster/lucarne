# lucarne : système visuel (TV, 3 m)

Toutes les mesures sont en unités « ux », les pixels d'un écran de référence 1920×1080. Dans l'app, chaque valeur passe par `scaleUxToDp()`, la fonction du modèle Amazon vega-video-sample (`src/utils/pixelUtils.ts`). Les valeurs exactes sont dans [tokens.json](tokens.json), que `src/build.py` relit pour produire tous les visuels.

Direction tvOS, validée par Damien le 7 novembre 2026 et appliquée par le ticket 07 (jetons en place depuis 07.2, écrans au fil des tickets suivants) : [direction-tvos.md](direction-tvos.md). Les maquettes `maquette/accueil_*` et la planche des pistes de 2026-10 restent celles d'avant.

Règles Amazon reprises ([Fire TV, design guidelines](https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines.html)) : texte courant d'au moins 28 px en 1080p, focus et texte dans les 90 % centraux de l'écran, couleurs peu saturées, et de préférence froides sur les grandes surfaces.

## Palette

Les grandes surfaces sont froides (bleu nuit). La couleur chaude, la « lueur », reste limitée aux petites zones : barres de progression, onglet actif, marque. Elle est volontairement loin de l'ambre de Plex.

| Jeton | Hex | Rôle |
|---|---|---|
| `bg` | `#0D1017` | fond de tous les écrans |
| `surface` | `#171C26` | cartes sans image, panneaux, chargement |
| `surfaceRaised` | `#212836` | boutons au repos sur fond uni, puces, menus |
| `border` | `#2E3646` | filets décoratifs seulement |
| `text` | `#F4F1EC` | texte principal |
| `textMuted` | `#B4BAC6` | titres de cartes, texte secondaire, onglets inactifs, lignes de détail des cartes et des feuilles ; seul gris permis sur une image ou sur le matériau |
| `textSubtle` | `#8C95A5` | pastilles au repos, rail A à Z, touches éteintes, sur fond uni seulement (24 px minimum) ; jamais sur une image ni sur le matériau |
| `accent` | `#EFAA90` | lueur : progression, onglet actif, marque |
| `accentLight` | `#F8D2BF` | haut du dégradé de la marque |
| `focusRing` | `#FFFFFF` | liseré de tout élément qui a le focus, détaché de la carte en Contraste renforcé |
| `focusFill` / `onFocusFill` | `#F4F1EC` / `#0D1017` | bouton qui a le focus (fond clair, texte nuit) |
| `danger` | `#FF8A8A` | erreurs |
| `scrim` | `#0D1017` à 80 % | voile sous un texte posé sur une image |
| `focusSheen` | `#FFFFFF` à 28 % | reflet du haut de la carte qui a le focus, sur `focus.sheen.height` (0,5) |
| `material` | `#141925` à 80 % | matériau translucide posé sur l'image floutée. Texte : `text` et `textMuted` seulement |
| `materialSolid` | `#171C26` à 96 % | repli du matériau sans image floutée |
| `materialEdge` | `#F4F1EC` à 12 % | filet du haut d'un panneau de matériau, décoratif |
| `control` | `#F4F1EC` à 14 % | bouton au repos ou puce de qualité, sur une image voilée ou sur le matériau. Une pastille à choisir (saison, filtre) garde `surfaceRaised`, opaque : son texte `textSubtle` ne tient que sur un fond uni |

### Contrastes vérifiés (WCAG 2.x, calculés par `src/build.py`)

Seuils : 4,5:1 pour tout texte, quelle que soit sa taille, et 3:1 pour l'anneau de focus. Les 25 paires passent. Les six dernières supposent l'image floutée toute blanche, le pire cas.

| Premier plan | Fond | Rapport |
|---|---|---|
| text | bg / surface / surfaceRaised | 16,89 / 15,15 / 13,11 |
| textMuted | bg / surface / surfaceRaised | 9,77 / 8,76 / 7,58 |
| textSubtle | bg / surface / surfaceRaised | 6,30 / 5,65 / **4,89** (le plus faible) |
| accent | bg / surfaceRaised | 9,81 / 7,61 |
| onAccent | accent | 9,81 |
| onFocusFill | focusFill | 16,89 |
| danger | bg / surfaceRaised | 8,39 / 6,51 |
| focusRing | bg / surface | 19,03 / 17,07 |
| text / textMuted | voile 80 % sur image toute blanche (`#3D4045`) | 9,24 / 5,34 |
| text / textMuted / accent | `material` 80 % sur image floutée blanche (`#434751`) | 8,25 / 4,77 / 4,79 (accent : seuil de 3) |
| text | `materialSolid` sur image blanche (`#20252F`) | 13,63 |
| text | `control` sur `material`, pire cas (`#5C5F67`) | 5,67 |
| text | `control` sur voile 0,8 d'image blanche (`#57595C`) | 6,24 |

## Typographie

**Inter** et **Inter Display** (licence OFL-1.1, [rsms/inter](https://github.com/rsms/inter)), à embarquer dans l'app. Chiffres tabulaires (`tnum`) pour les durées et le code PIN.

| Style | Taille / interligne | Graisse | Usage |
|---|---|---|---|
| `code` | 96 / 104, espacement +0,12 em | 700, Inter Display | code plex.tv/link |
| `hero` | 76 / 84, espacement −0,01 em | 700, Inter Display | titre du hero de l'accueil et des fiches film, épisode et série. L'interligne coupe les jambages : le code ajoute 8 dessous, repris en marge négative (`heroTitleStyle`) |
| `display` | 56 / 64 | 600, Inter Display | pas utilisé aujourd'hui |
| `title` | 48 / 56 | 600, Inter Display | titre d'écran (connexion, erreur, bibliothèque) |
| `rowTitle` | 36 / 44 | 600 | titre de rangée |
| `body` | 30 / 44 | 400 | phrases, résumés (au-dessus du minimum Amazon, 28) |
| `label` | 30 / 38 | 500 | boutons, onglets, titre de la carte qui a le focus |
| `meta` | 24 / 32 | 500 | titres de cartes, durée restante, puce 4K HDR : **minimum absolu** |

Un résumé tient en 3 lignes au plus (2 dans le hero), sur les 7 premières colonnes.

## Focus

Un seul élément a le focus à la fois, et on doit le repérer d'un coup d'œil en revenant à l'écran.

- **Carte** : agrandie à 1,10 dans Reprendre (`focus.scale`), 1,12 dans À suivre (`focus.scaleLandscape`), 1,15 pour les affiches (`focus.scalePoster`), en 200 ms (`motion.focus`), avec un liseré blanc de 4 posé sur son bord (`focus.border`). Ombre noire à 70 %, décalée de 28, flou de 56 (`focus.shadow`) ; repli en PNG pré-calculé (`focus.shadowFallback`, `live` depuis la mesure du ticket 07.1 sur la clé, `image` si l'ombre disparaît). Reflet `focusSheen` sur la moitié haute de la carte (`focus.sheen.height`). Appui sur OK : retour à 0,97 de l'échelle en 100 ms (`focus.pressedScale`). Le titre sous la carte passe de `textMuted` à `text`, et la ligne de métadonnées apparaît.
- **Liseré** (`FocusRing`) : blanc `#FFFFFF`. Posé au bord sur les cartes et les rangées de réglages ; détaché de 4 autour des boutons, des onglets, des pastilles, des touches du clavier et, en Contraste renforcé, autour des cartes. Les coins restent concentriques.
- **Choisi** : un onglet ou une pastille choisis se lisent au fond plus clair et au texte plein, avec une coche pour les filtres. Pas de trait d'accent : l'accent reste à la progression et au curseur.
- **Bouton** : rayon 20 (`radius.lg`), hauteur 68 (`layout.buttonHeight`), échelle 1,05 (`focus.scaleButton`) au focus, 0,97 à l'appui. Fond `focusFill`, texte `onFocusFill` avec le focus. Au repos : `surfaceRaised` sur fond uni (y compris une fiche sans image), `control` sur une image voilée. Les deux boutons ronds de la barre du haut restent en `surfaceRaised`, opaques, et l'heure sur `scrim` : à droite, l'image de l'accueil n'est pas voilée.
- **Transition** : 200 ms à la prise du focus, 150 ms à la perte, `cubic-bezier(0.2, 0, 0, 1)`. Les cartes sans focus passent à 55 % (`focus.dim`) tant qu'une carte de la rangée ou de la grille a le focus. Mouvement réduit (`motion.reduced`) : l'échelle change sans animation, fondus de 120 ms, ni glissement ni parallaxe.
- **Parallaxe** (palier 2) : `focus.parallax.enabled` reste `false` tant que la mesure sur la clé n'est pas faite.
- La carte qui a le focus passe toujours au-dessus de ses voisines, et son ombre reste dans la zone sûre (d'où la réserve de 24, ci-dessous).

## Grille et marges

- **Zone sûre** : 96 px à gauche et à droite, 54 px en haut et en bas (5 % de chaque bord, règle Amazon).
- **Réserve de focus** : 24 px de plus. Tout contenu commence donc à x = 120 : logotype, titres de rangées, première carte.
- **Grille** : 12 colonnes de 118 px avec des gouttières de 24 px, de x = 120 à x = 1800. Elle sert aux écrans fixes (connexion, fiche, erreurs).
- **Rangées défilantes** : les cartes suivent leurs propres tailles. La dernière carte visible déborde à droite et la dernière rangée déborde en bas, pour montrer qu'il y a une suite. Ces débordements ne portent jamais le focus tant qu'ils sont hors de la zone sûre : le défilement les ramène d'abord dedans, dernière carte comprise : chaque rangée finit par une réserve qui l'arrête à x = 1800 (`rowEndPadding`).

| Carte | Taille | Écart | Rangée |
|---|---|---|---|
| `resume` 16:9 | 384 × 216 | 32 | Reprendre, avec une barre de progression de 6 px |
| `landscape` 16:9 | 288 × 162 | 24 | À suivre (hub On Deck) |
| `poster` 2:3 | 180 × 270 | 24 | Ajoutés récemment, bibliothèques |

**Marques sur les affiches** : pastilles de langue en haut à gauche, coche « vu » ou nombre d'épisodes à voir en haut à droite. Pastille de 32 de haut, voile `scrim`, texte `meta`, jamais d'accent : l'accent reste à la progression et au choix.

**Rail A à Z** (`layout.letterRail`) : colonne de 72 à x = 1752, entre la dernière affiche (x = 1728) et la zone sûre, lignes de 32 au plus. Lettre courante en `accent`, lettre en focus sur fond plein, les autres en `textSubtle`. La grande lettre (`layout.letter`) se pose alors à gauche du rail, dans la bande du titre.

Voiles de fond (`gradient.heroSide`, `gradient.heroBottom`), tailles d'image demandées à Plex (`image.backdrop` 1280 × 720, `image.backdropBlur` 320 × 180 flou 12) et ombre des panneaux (`elevation.panel`) : voir `tokens.json`.

Espacements : 8, 16, 24, 32, 48, 64. Entre deux rangées, ou entre un texte et la rangée qui suit : 56. Entre la ligne de base du titre d'une rangée et ses cartes : 24. Rayons : 8, 12 (cartes), 20 (boutons, anneau), 32 (panneaux de matériau). Les images sont demandées par `/photo/:/transcode` à leur taille d'affichage, jamais en taille d'origine (la clé n'a qu'1 Go de RAM).

## Logo

Version 3 (20 octobre 2026), piste B « Coin ». La marque tient en deux formes pleines : une équerre, le coin supérieur droit d'un cadre, et le triangle de lecture logé dessous. Le coin est celui de l'écran et celui du but : au foot, la lucarne est l'angle où finit le tir parfait. L'équerre a 12 d'épaisseur sur un carré de 100, avec des rayons concentriques de 20 dehors et 8 dedans, comme l'anneau de focus (20) autour d'une carte (12). Les deux formes portent le dégradé de la lueur (`accentLight` en haut, `accent` en bas). Le logotype associe la marque au mot « lucarne » en Inter Display SemiBold, vectorisé (aucun SVG ne dépend d'une police). Le haut de l'équerre dépasse le « l » de 20 %, le pied du montant repose sur la ligne de base, et le mot commence à 0,48 hauteur de « l » après le montant, pour que le montant et le « l » ne se lisent pas « ll ».

Les v1 et v2 (une vitre cintrée sur son appui) se lisaient comme une porte, voire une pierre tombale. Les trois pistes de la v3 sont dans `logo/pistes-v3/` (planche : `planche-pistes.png`) : A « Diaphragme », un disque à trois lames dont l'ouverture est le triangle, qui fait penser à la photo plus qu'au film ; B « Coin », retenue ; C « Pixels », la fenêtre de toit en grille 2×2 de pixels arrondis avec un carreau allumé, qui ne garde qu'un point à 24 px et rappelle le logo Windows. Changer de piste : `RECO` dans `src/build.py`, puis régénérer.

Ressemblances vérifiées à l'œil : YouTube (triangle centré dans un rectangle plein), Plex (chevron), Netflix, Prime Video, Apple TV, Kodi, Emby, Jellyfin. Aucune ne reprend une équerre ouverte. La plus proche est le pictogramme « piste suivante » (▶|), dont la barre a la hauteur du triangle et n'a pas de traverse.

- Espace libre autour du logo : la moitié de la hauteur de la marque.
- Taille minimale : 24 px de haut pour la marque seule, 160 px de large pour le logotype.
- Sur un fond clair, on utilise `lucarne-marque-fond-clair.svg` : les deux formes en couleur nuit.
- Le PNG du logotype est recadré au plus juste, sans aucune marge transparente : son bord gauche est le bord gauche de l'équerre. Le code n'a donc aucune marge à compenser.

## Animation de démarrage

Au lancement, l'équerre apparaît éteinte, puis la lumière part du coin et court jusqu'au bout de la traverse et du montant. Le triangle arrive ensuite d'en bas à gauche et se loge sous le coin, comme le ballon dans la lucarne. Enfin, la marque glisse à gauche pour laisser la place au mot. L'animation dure 2,0 s (60 images à 30 i/s), sur fond `bg`, sans son. Sa dernière image est `splash/lucarne-splash-final.png`, que l'appli affiche telle quelle jusqu'à ce que l'accueil soit prêt, puis elle passe à l'accueil par le fondu d'écran de 200 ms (`motion.screen`). La première image est le fond seul : rien ne saute à l'ouverture.

Courbes : **douce** = `cubic-bezier(0.2, 0, 0, 1)` (celle du focus), **montée** = `cubic-bezier(0.4, 0, 0.2, 1)`. Aucun rebond, aucun dépassement.

| Images (ms) | Élément | Mouvement | Courbe |
|---|---|---|---|
| 0 (0) | tout | fond `bg` seul | |
| 0 → 8 (0 → 267) | équerre éteinte, en `surfaceRaised` | opacité 0 → 1 | douce |
| 6 → 28 (200 → 933) | lueur de l'équerre | deux traits de lumière partent du milieu de l'arrondi, l'un vers le bout de la traverse, l'autre vers le pied du montant | montée |
| 8 → 22 → 44 (267 → 733 → 1467) | halo (équerre floutée à 28 px, `accent`) | opacité 0 → 0,45 → 0 : il a disparu avant la tenue | montée |
| 18 → 34 (600 → 1133) | triangle de lecture | opacité 0 → 1, échelle 0,7 → 1, et un glissement de 19 px depuis le bas à gauche jusqu'à sa place | douce |
| 30 → 48 (1000 → 1600) | marque | glisse de 277 px (seule, centrée) à sa place dans le logotype | douce |
| 34 → 48 (1133 → 1600) | mot « lucarne » | opacité 0 → 1, et 40 px de glissement en plus de celui de la marque | douce |
| 48 → 59 (1600 → 2000) | tout | tenue sur l'image finale | |

Images de contrôle : 0 % (fond seul), 33 % (l'équerre allumée, le triangle arrive), 66 % (le mot apparaît), 100 % (logotype centré, cap de 112 px, 689 px de large).

| Fichier | Poids | Usage |
|---|---|---|
| `splash/lucarne-splash.mp4` | 65 Ko | H.264 High, yuv420p, BT.709, 1920×1080, 30 i/s, 2,000 s, sans piste audio. Le fond décodé vaut (12, 16, 22) pour (13, 16, 23) attendu : écart d'un niveau, invisible |
| `splash/lucarne-splash.webp` | 115 Ko | WebP animé, 1920×1080, 1 999 ms, joué une fois. Lecture des WebP animés par l'`Image` de Vega : non vérifiée |
| `splash/lucarne-splash-final.png` / `.svg` | 52 Ko / 6 Ko | image finale, identique à la dernière image de la vidéo |
| `splash/geometrie.json` | 7 Ko | tracés et positions de l'image finale, et axes de la traverse et du montant, pour rejouer l'animation en code (Reanimated) d'après le tableau ci-dessus |
| séquence PNG (non versionnée) | | à produire avec `npx remotion render Splash <dossier> --sequence` si l'intégration en a besoin |

Source : `tools/splash/` (Remotion 4). `python3 src/build.py splash` écrit la géométrie, puis `npm ci && npm run render` dans `tools/splash/` refait la vidéo, le WebP et l'image finale.

## Fichiers

| Fichier | Dimensions | Usage |
|---|---|---|
| `logo/lucarne-logo.svg` / `.png` | 611×122 (PNG ×2 : 1222×244), sans marge | logotype sur fond sombre |
| `logo/lucarne-marque.svg` / `-512.png` | 512×512, transparent | marque seule sur fond sombre |
| `logo/lucarne-marque-fond-clair.svg` / `-512.png` | 512×512, transparent | marque sur fond clair |
| `icones/app_icon_512.svg` / `.png` | 512×512, PNG opaque, 9 Ko | **icône du manifeste Vega** et tuile du lanceur (section ci-dessous) : `build.py icons` la copie dans `apps/vega/assets/image/app_icon.png`, déclarée par `icon = "@image/app_icon.png"` ([doc](https://developer.amazon.com/docs/vega/0.24/manifest-package.html) : 512×512, PNG, 1 Mo maximum) |
| `icones/firetv_app_icon_1280x720.svg` / `.png` | 1280×720, opaque | « App Icon » Fire TV de l'Appstore, même dessin que la tuile, sujet dans la zone sûre de 882×448, sans coins arrondis ([doc](https://developer.amazon.com/docs/app-submission/add-store-listing-information.html)). Ne servira qu'en cas de publication |
| `icones/store_icon.svg`, `store_icon_512.png`, `store_icon_114.png` | 512×512, 114×114 | grande et petite icônes Appstore (onglet tablette), marque seule sur la lueur : le logotype ne se lit plus à 114. Ne serviront qu'en cas de publication |
| `icones/lanceur/` | 1920×1080, et 960×540 (`-3m`) | planche des trois directions de la tuile, rangée de lanceur simulée avant et après (voisines génériques) |
| `maquette/accueil_1920x1080.png` / `accueil.svg` | 1920×1080 | maquette de l'accueil |
| `logo/pistes-v3/` | 512×512 par piste, planche 1920×1080 | les trois pistes de la v3, sur fond `bg` |
| `splash/` | 1920×1080 | animation de démarrage (section ci-dessus) |
| `icones/controle/`, `maquette/controle/` | | mêmes visuels avec la zone sûre et la grille tracées, pour contrôle seulement |

## Tuile du lanceur

Constat du 21 novembre 2026 (photo de Damien, clé en mode développeur) : sans fiche Appstore, le lanceur Fire TV montre l'icône carrée du manifeste dans une tuile 16:9, recadrée. L'ancienne icône (marque lumineuse sur fond nuit, plein carré) y perdait le haut de l'équerre, paraissait décentrée, se fondait dans le lanceur sombre et ne portait pas de nom, à côté de voisines en aplat de couleur avec leur logotype.

Ce que dit Amazon : l'icône du manifeste fait 512×512 en PNG, 1 Mo au plus ([manifeste, `[package]`](https://developer.amazon.com/docs/vega/0.24/manifest-package.html)) ; aucune autre clé d'image n'existe pour le lanceur. L'« App Icon » de la fiche fait 1280×720, PNG sans transparence, « apparaît dans une rangée d'icônes d'applis », sujet et titre dans la zone sûre de 882×448, image à bord perdu, sans bordure ni coins arrondis, des badges peuvent couvrir le reste ([fiche Appstore, onglet Fire TV, valable pour Fire OS et Vega OS](https://developer.amazon.com/docs/app-submission/add-store-listing-information.html)). Le recadrage d'une icône installée hors Appstore n'est pas documenté.

Règle qui en découle : sur le carré de 512, tout ce qui compte tient dans la bande 16:9 centrée (512×288), et dans cette bande, dans une zone sûre aux mêmes proportions que celle d'Amazon (353×179, centrée). L'aplat couvre tout le carré : quel que soit le recadrage, la tuile reste pleine. `tile_art` (`src/build.py`) dessine les trois formats depuis ce même calcul.

Trois directions (`icones/lanceur/planche-directions.png`) : **Lueur**, aplat du dégradé de la lueur et logotype en nuit (retenue) ; **Nuit**, fond nuit avec halo et logotype lumineux ; **Coin**, aplat de la lueur et marque seule en nuit. Lueur est retenue : c'est la seule qui se détache du lanceur sombre (nuit sur lueur 9,8:1 au plus bas du dégradé), qui porte le nom comme les voisines, et dont le logotype tient entier dans la zone sûre, au repos comme au focus (agrandi 1,1 et cerné de blanc, simulé dans `icones/lanceur/apres.png`). Nuit reprend le démarrage mais disparaît dans le lanceur ; Coin se reconnaît mais ne dit pas quelle appli c'est. Changer de direction : `ICONE` dans `src/build.py`, puis `python3 src/build.py icons lanceur`.

Non vérifié : le recadrage exact du lanceur et son effet de focus (simulés : recadrage 16:9 centré, agrandissement 1,1, contour blanc), à regarder sur la clé après installation. Le Vega Virtual Device ne montre pas le lanceur (voir la PR de la tuile).

Régénérer : `python3 src/build.py` (dépend de `fonttools` et `rsvg-convert`, et de la police Inter installée pour le texte de la maquette et de la planche des pistes).
