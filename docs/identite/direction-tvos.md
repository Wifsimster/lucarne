# lucarne : direction tvOS

Rédigé le 7 novembre 2026, à la demande de Damien : « Sur le style UI UX vise apple tv design ». La référence est le guide d'interface de tvOS (Apple Human Interface Guidelines, partie tvOS). On en reprend les principes. On ne reprend rien d'Apple : ni logo, ni icône, ni police SF, ni écran recopié. lucarne garde Inter, sa palette et sa marque.

Ce document propose une direction. Il ne change pas encore l'appli : les jetons proposés sont dans [propositions/tokens-tvos.json](propositions/tokens-tvos.json), avec leur diff dans [propositions/tokens-tvos.diff](propositions/tokens-tvos.diff), et `tokens.json` reste tel quel tant que le ticket 07 n'a pas commencé. Le découpage en tickets est dans [../tickets/07-design-tvos.md](../tickets/07-design-tvos.md).

## Maquettes

Toutes en 1920 × 1080, avec des titres inventés et des images génériques (dégradés et formes), sans aucune vraie affiche. Elles sont dans `maquette/tvos/`, et les mêmes avec la zone sûre et la grille tracées sont dans `maquette/tvos/controle/`.

| Fichier | Écran |
|---|---|
| `accueil_1920x1080.png` / `.svg` | accueil : hero qui suit la carte qui a le focus, puis les rangées |
| `fiche_film_1920x1080.png` / `.svg` | fiche film : image de fond, titre, boutons, panneau « Fichier · Audio · Sous-titres » en matériau |
| `fiche_serie_1920x1080.png` / `.svg` | fiche série : saisons et épisodes sur un panneau de matériau |
| `etats_focus_1920x1080.png` / `.svg` | états d'une carte et d'un bouton, et un panneau de matériau |
| `grille_focus_avant_1920x1080.png`, `grille_focus_apres_1920x1080.png` | grille Films avant et après le renforcement du focus (affiche à 1,15, voisines atténuées, filet clair) ; `python3 src/tvos.py focus_visible` |
| `lecteur_1920x1080.png` / `lecteur.svg` | lecteur : les deux variantes du bouton de générique, côte à côte avec leurs règles |
| `lecteur_intro_1920x1080.png`, `lecteur_suivant_1920x1080.png` / `.svg` | lecteur en taille réelle : Passer le générique, puis Épisode suivant avec son compte à rebours |

Les quatre écrans de la recherche (`recherche_*`) sont décrits au [principe 10](#10-la-recherche).

Régénérer : `python3 src/tvos.py` (même chaîne que `src/mockup.py` : `fontTools`, `rsvg-convert` et la police Inter). Le script écrit aussi la proposition de jetons et son diff, et vérifie les nouveaux contrastes.

## Les principes, et ce qui change

### 1. Le moteur de focus

**tvOS.** Un seul élément a le focus. Le système le déplace d'un élément à son voisin le plus proche dans la direction de l'appui, et le contenu défile pour le garder en vue.

**Aujourd'hui.** `react-tv-space-navigation` fait déjà ce travail, avec un focus par défaut sur chaque écran et aucun piège. On garde tout.

**Ce qui change.**
- Le focus garde sa position dans l'écran pendant le défilement d'une rangée : la carte qui a le focus reste à la **deuxième** place de la rangée (x = 120 + un pas, `LEADING_CARDS` = 1 : une carte reste en tête), et la rangée glisse sous elle ; en butée, ni rebond ni vide. C'est le comportement de `MediaRow`, à garder quand les tailles de texte changent.
- En montant d'une rangée, le focus revient sur la carte qu'on avait quittée dans cette rangée, et non sur la plus proche à l'écran. tvOS fait ça par défaut, et c'est ce qu'on attend en revenant sur Reprendre. À vérifier dans `react-tv-space-navigation` (mémoire du dernier élément focalisé par nœud).
- Le focus par défaut de l'accueil ne bouge pas : la première carte de Reprendre (principe « Le film d'abord » d'[identite.md](identite.md)).

### 2. La carte qui se soulève, sans anneau

**tvOS.** La carte qui a le focus s'agrandit, passe au-dessus de ses voisines avec une ombre douce et prend un léger reflet. Elle bouge un peu sous le doigt sur la surface tactile (parallaxe). Il n'y a pas d'anneau.

**Aujourd'hui.** Échelle 1,06, anneau blanc de 4 décalé de 4, ombre noire à 50 %.

**Ce qui change.**
- Échelle 1,10 pour Reprendre (`focus.scale`), 1,12 pour À suivre (`focus.scaleLandscape`) et 1,15 pour les affiches (`focus.scalePoster`), en 200 ms avec la courbe douce. L'anneau disparaît par défaut. Retour de Damien sur la clé, le 8 novembre 2026 : « je ne vois quasiment pas sur quel film je me trouve » dans les grilles. Une affiche de 180 × 270 à 1,15 déborde de 13,5 de chaque côté (écart de 24) et de 20 en hauteur (réserve de 24) : aucune carte voisine n'est recouverte.
- Ombre plus haute et plus large : 70 %, décalée de 28, flou de 56 (`focus.shadow`).
- Les cartes qui n'ont pas le focus passent à 55 % d'opacité tant qu'une carte de la grille ou de la rangée l'a (`focus.dim`). Opacité seulement : la mise en page ne bouge pas, la navigation non plus. Pas de désaturation : React Native sur Vega n'a pas de filtre, l'opacité sur le fond nuit donne le même effet.
- Un filet clair de 3 au bord haut (`color.focusEdge`, `focus.edge`), comme la lumière rasante de tvOS.
- Un reflet blanc à 28 % qui s'efface sur la moitié haute de la carte (`color.focusSheen`, `focus.sheen.height` = 0,5). C'est lui qui fait lire le focus sur un fond sombre, où l'ombre se voit peu.
- Le titre sous la carte passe en `text`, en `label` graisse 600, et la ligne de métadonnées apparaît (déjà le cas).
- Appui sur OK : la carte redescend à 0,97 de son échelle pendant 100 ms (`focus.pressedScale`, `motion.press`). On sent que l'appui est pris.
- Les boutons s'agrandissent aussi, à 1,05 (`focus.scaleButton`), et gardent le fond clair `focusFill` et le texte `onFocusFill`.
- **Parallaxe, palier 2, coupée par défaut.** La télécommande Fire TV n'a pas de surface tactile : rien ne peut suivre le doigt. La seule parallaxe possible fait glisser l'image de 8 dans le sens du dernier appui, dans une image agrandie à 1,04. L'effet est faible et il coûte une image plus grande par carte. On ne l'active qu'après la mesure du palier 1 sur la clé (contraintes ci-dessous).

**Pourquoi.** L'anneau dit « ceci est sélectionné », alors que l'échelle et l'ombre disent « ceci est sous ta main ». C'est le cœur du style demandé. La réserve de focus de 24 à gauche couvre déjà le débordement : une carte de 384 agrandie à 1,10 déborde de 19 de chaque côté.

### 3. Le hero de l'accueil

**tvOS.** Le haut de l'écran d'accueil montre en grand le contenu mis en avant, image en plein écran, et les rangées commencent en dessous.

**Aujourd'hui.** Trois rangées sous la barre du haut, sans image de fond.

**Ce qui change.**
- Le hero montre **la carte qui a le focus** dans Reprendre ou À suivre : image de fond en plein écran, voilée à gauche et en bas, avec un sur-titre (« Reprendre · Série »), le titre en `hero` (76), une ligne de métadonnées avec la puce de qualité et la pastille de langue, et deux lignes de résumé.
- Il change 400 ms après l'arrêt du focus sur une carte, en fondu enchaîné de 400 ms (`motion.hero`). Tant que tu fais défiler, il ne change pas : on ne charge pas une image par carte traversée.
- Le hero n'a pas de bouton : le focus reste sur les cartes, et OK lance la reprise comme aujourd'hui. Pas de carrousel qui tourne tout seul, pas de bande-annonce (identite.md : « rien ne bouge sans qu'on appuie sur une touche »).
- En descendant vers À suivre et Ajoutés récemment, les rangées montent par-dessus le hero, qui reste derrière, voilé.

**Pourquoi.** Le principe tvOS du contenu en grand rejoint « Le film d'abord ». Il ne faut juste pas le transformer en vitrine, d'où le hero qui suit le focus plutôt qu'une mise en avant choisie par l'appli.

### 4. Un texte grand, lisible à 3 m

**tvOS.** Des tailles nettement plus grandes que sur un ordinateur, peu de graisses, des titres très gras.

**Aujourd'hui.** Minimum Amazon respecté (28 pour les phrases, 24 pour les libellés). Titre de fiche en 56.

**Ce qui change** (`type`) :

| Style | Aujourd'hui | Proposé |
|---|---|---|
| `hero` (nouveau) | | 76 / 84, 700, Inter Display, −0,01 em |
| `display` | 56 / 64 | inchangé, réservé aux fiches épisode et aux titres de saison |
| `title` | 40 / 48 | 48 / 56 |
| `rowTitle` | 32 / 40 | 36 / 44 |
| `body` | 28 / 40 | 30 / 44 |
| `label` | 28 / 36 | 30 / 38 |
| `meta` | 24 / 32 | inchangé, toujours le minimum absolu |

Un résumé tient toujours en 3 lignes au plus (2 dans le hero) sur 7 colonnes.

### 5. Des marges généreuses

**tvOS.** Une zone sûre large, des écrans aérés, et l'image qui va jusqu'aux bords derrière le contenu.

**Aujourd'hui.** Zone sûre Amazon (96 × 54) et réserve de focus de 24. Elle est déjà plus large que celle de tvOS.

**Ce qui change.** La zone sûre ne bouge pas. Ce qui change, c'est que les images de fond (hero, fiches) et les panneaux de matériau vont jusqu'aux bords de l'écran, alors que le texte et tout ce qui prend le focus restent dans la zone sûre, à partir de x = 120. Sur les fiches, le texte ne dépasse pas les 7 premières colonnes (`layout.detail.textColumns`), là où le voile de gauche vaut au moins 0,8.

### 6. Le matériau translucide

**tvOS.** Les panneaux posés par-dessus le contenu (menus, réglages pendant la lecture, onglets) sont en verre dépoli : on devine l'image floutée derrière.

**Aujourd'hui.** Panneaux opaques en `surface`, voile `scrim` à 80 % sous le texte posé sur une image.

**Ce qui change.**
- Un matériau : l'image de fond **déjà floutée par le serveur Plex**, puis une teinte `material` (`#141925` à 80 %) et un filet clair en haut (`materialEdge`). Il sert au panneau des saisons et des épisodes, au panneau « Fichier · Audio · Sous-titres » de la fiche film, au panneau Audio et sous-titres et aux commandes du lecteur.
- Pas de flou en direct (contraintes ci-dessous). Le flou vient de `/photo/:/transcode` avec `blur`, sur une image minuscule (320 × 180) agrandie à l'écran : une image floutée n'a pas besoin de détail.
- Sans image floutée (chargement, erreur, élément sans image), le panneau prend `materialSolid` (`#171C26` à 96 %).
- Le texte posé sur le matériau est en `text` ou `textMuted`, jamais en `textSubtle` : 3,08:1 dans le pire cas, sous le seuil.

### 7. Un mouvement retenu

**tvOS.** Les mouvements sont courts et suivent le geste, avec un léger rebond physique.

**Aujourd'hui.** 150 ms au focus, 200 ms entre les écrans, aucun rebond.

**Ce qui change.** Focus en 200 ms à la prise et 150 ms à la perte, appui en 100 ms, fondu du hero en 400 ms, panneau en 250 ms avec un glissement de 24 (`motion`). On garde les courbes d'identite.md (douce et montée) et on ne reprend pas le rebond de tvOS : sur la clé, un ressort demande plus d'images par seconde qu'un fondu, et le rebond sur un écran de 1,5 m lasse vite. Rien ne s'anime pendant la lecture.

**Cadence (N1).** Les durées suivent la cadence des appuis (`motion.pace`) : deux changements de focus à moins de 280 ms l'un de l'autre (valeur provisoire, à fixer après mesure de la cadence des `repeat` sur la clé, champ `gap` de `LUCARNE_NAV`) passent en mode rapide (prise 110 ms, perte 90 ms, échelle et opacité seulement) ; 320 ms sans changement (toujours au-dessus du seuil rapide), le reflet, le filet, la ligne de détail et l'ombre arrivent en 160 ms sur la carte qui s'arrête (`motion.settle`). Les trois défilements prennent la courbe douce (rangée 240 / 120 ms, pile de rangées 280 / 160 ms, grille 220 / 110 ms). Le texte du hero sort en 120 ms et entre en 200 ms au moment où l'image du fond est chargée. Avec le mouvement réduit : tout à 0 ms, aucun mode rapide, aucun préchargement.

### 8. Des fiches centrées sur le contenu

**tvOS.** La fiche d'un film est son image : plein écran, titre en grand, les boutons tout de suite sous le résumé, les détails plus bas.

**Aujourd'hui.** Affiche 2:3 à gauche sur fond uni, texte à droite, épisodes en liste verticale.

**Ce qui change.**
- **Fiche film.** L'affiche disparaît. L'image de fond (art 16:9 de Plex) prend tout l'écran, voilée à gauche et en bas. À gauche, il y a un sur-titre (« Films ») collé au titre, comme sur la fiche série et le hero de l'accueil (revue du 23 décembre 2026 ; la maquette le posait en haut de l'écran), puis le titre en `hero`, une ligne avec l'année, la durée, le genre, la classification, la puce de qualité et les pastilles de langue, 3 lignes de résumé, la progression (« encore 1 h 05 ») et les trois boutons : **Reprendre à 41:12** (focus par défaut) · Depuis le début · Audio et sous-titres. En bas, un panneau de matériau dit en clair ce qui sera lu : fichier, audio et sous-titres (principe « Dire ce qui se passe vraiment »).
- **Fiche série.** Même haut de page, avec les boutons Reprendre S2 · É4 · Depuis le début (une série n'a pas de pistes à elle). En dessous, un panneau de matériau qui va d'un bord à l'autre porte le choix de la saison (pastilles Saison 1, Saison 2, Saison 3) et les épisodes en rangée horizontale de cartes 16:9 (384 × 216). Sous l'épisode qui a le focus, on voit son titre, sa durée, le temps restant et une ligne de résumé. La rangée s'ouvre sur l'épisode à reprendre.
- Les fiches n'ont pas de barre du haut. Retour ramène à l'écran d'avant, avec le focus sur la carte d'origine.

### 9. Le lecteur

**tvOS.** Pendant la lecture, rien ne couvre l'image. Les commandes et les propositions (passer l'introduction, épisode suivant) arrivent sur un petit panneau de matériau dans un coin, avec le focus déjà dessus, puis disparaissent d'elles-mêmes.

**Aujourd'hui.** Le lecteur montre ses commandes sur une bande opaque. Il n'y a pas de bouton pour le générique (demande de Damien du 7 novembre 2026 : « Ajoute un bouton passer le générique »).

**Ce qui change** (maquettes `lecteur_*`, règles détaillées dans [le ticket 05](../tickets/05-lecture.md#passer-le-générique)) :
- Pendant un générique de début marqué par Plex, un panneau de matériau en bas à droite, au-dessus de la barre de progression fine, porte **Passer le générique** avec le focus. OK saute à la fin du générique.
- Pendant le générique de fin, le panneau montre l'épisode suivant (image, numéro, titre) et **Épisode suivant**, avec un compte à rebours de 10 s écrit (« dans 8 s ») et montré par une barre fine en bas du panneau. Toute autre touche que OK l'annule.
- Le panneau s'efface après 5 s sans appui, et revient sur une touche tant qu'on est dans le générique. Pas de marqueur Plex, pas de bouton : lucarne ne devine pas où finit un générique.
- Le bouton est un bouton ordinaire de la direction (focus `focusFill`, échelle 1,05) et le panneau est le matériau du principe 6. Le seul ajout aux jetons est `motion.skip` (fondu de 250 ms, 5 s d'inactivité, compte à rebours de 10 s).
- Coût sur la clé : une image floutée de 320 × 180 sous le panneau et une vignette de 288 × 162, rien d'autre. Le panneau ne bouge qu'en opacité, et n'apparaît qu'à l'entrée dans le générique.

### 10. La recherche

Ajoutée le 8 novembre 2026, à la demande de Damien : « Ajoute un moteur de recherche pour les films et les séries, prends exemple encore une fois sur Apple TV ». La spec produit, la référence Apple (HIG), le choix du clavier sur Vega et l'API Plex sont dans [../recherche.md](../recherche.md), les étapes dans [le ticket 08](../tickets/08-recherche.md).

**tvOS.** La recherche est un onglet dédié de la barre. Elle ouvre un écran de saisie avec les résultats dessous, qui se mettent à jour à chaque lettre, classés par catégories. Champ vide, l'écran propose des recherches récentes et des suggestions. Avec la Siri Remote le clavier est une seule ligne de lettres ; avec une autre télécommande, une grille ([HIG, Virtual keyboards](https://developer.apple.com/design/human-interface-guidelines/virtual-keyboards)).

**Ce qui change.**
- Un quatrième onglet, **Recherche** (loupe et libellé), après Séries, avec le même soulignement `accent` que les autres.
- Un **clavier en grille** de 6 colonnes, à gauche : les lettres de A à Z, les chiffres de 0 à 9, puis Espace · Supprimer · Tout effacer. Touches de 104 × 76, écart de 10, rayon `lg`, libellé en `label` majuscule ; au repos `surfaceRaised`, au focus `focusFill` et `onFocusFill` comme un bouton, à l'échelle `focus.scaleButton`. Pas de `TextInput` : sur Vega le clavier système est un écran plein qui cacherait les résultats.
- Un **champ** au-dessus du clavier (`surface`, filet `border`, rayon `lg`) : loupe, texte tapé en minuscule, curseur `accent`, texte d'aide « Films et séries » en `textMuted`. Il ne prend jamais le focus : seules les touches saisissent.
- Les **résultats** à droite, sur toute la hauteur de la zone sûre : une rangée **Films** puis une rangée **Séries**, cartes poster de 180 × 270 avec le soulignement habituel du focus (échelle 1,10, ombre, reflet), le nombre à côté du titre de la rangée (« 7 résultats »), légende d'une ligne coupée par une ellipse. Une rangée sans résultat disparaît ; la rangée peut déborder à droite comme ailleurs.
- **Champ vide** : « Recherches récentes » (3 lignes `surfaceRaised` et « Effacer l'historique ») puis la rangée Ajoutés récemment. **Aucun résultat** : le titre « Aucun résultat pour « zqxw » », deux lignes d'aide, la rangée Ajoutés récemment. **Chargement** : squelettes à la place des cartes, après 400 ms. **Erreur** : « Le serveur Plex ne répond pas », comme partout ailleurs, et Réessayer, à la place des rangées.
- Le focus va du clavier aux résultats par la flèche droite, et revient à la touche quittée par la flèche gauche. Retour : résultats → clavier → onglet.

**Pourquoi.** Apple place le clavier au-dessus des résultats parce que la Siri Remote se glisse le long d'une ligne. Une télécommande à flèches doit parcourir cette ligne touche par touche (25 appuis de A à Z) : la grille d'Apple pour les autres télécommandes coûte 5 appuis en largeur et 6 en hauteur. À gauche, elle laisse les deux rangées de résultats visibles sans défilement vertical. Le reste suit Apple : onglet dédié, résultats pendant la frappe, catégories, suggestions et historique effaçable.

**Maquettes** (titres inventés, images génériques, même chaîne). Les trois écrans montrent la recherche de « ete » qui trouve « Été indien » : c'est l'hypothèse des accents, à tester sur le serveur (`recherche.md` § 4).

| Fichier | Écran |
|---|---|
| `recherche_vide_1920x1080.png` / `.svg` | champ vide : focus sur A, Supprimer et Tout effacer éteints, recherches récentes et Ajoutés récemment |
| `recherche_resultats_1920x1080.png` / `.svg` | « ete » tapé : Films (7, la 5ᵉ carte déborde) et Séries (3), focus sur la touche E |
| `recherche_aucun_1920x1080.png` / `.svg` | « zqxw » : aucun résultat et Ajoutés récemment |
| `recherche_touches_1920x1080.png` / `.svg` | gros plan sur les touches : repos, focus, appui, éteinte, et les règles |

Les mêmes avec la zone sûre et la grille sont dans `maquette/tvos/controle/`. Régénérer : `python3 src/tvos.py recherche` (sans argument, le script refait toutes les maquettes tvOS et réécrit la proposition de jetons ; `fontTools` est nécessaire). Le script vérifie quatre contrastes de plus : `onFocusFill` sur `focusFill` 16,89, `text` sur `surfaceRaised` 13,11, `textMuted` sur `surface` 8,76 (texte d'aide), `text` sur `surface` 15,15.

**Ce qui reste incertain.** Le repli des accents par Plex. La lisibilité des touches à 3 m (30 en majuscule, 104 × 76). Le placement du clavier à gauche est validé par Damien le 8 novembre 2026 (décision 1 de `recherche.md`).

## Ce qu'on garde, ce qui bouge

**On garde :**
- la palette : nuit froide sur les grandes surfaces, lueur `accent` sur les petites (progression, onglet actif, marque, pastille VF). Le matériau est une teinte de la nuit, pas une nouvelle couleur ;
- le logo et le logotype v3 « Coin », et l'animation de démarrage ;
- Inter et Inter Display, avec les chiffres tabulaires ;
- le tutoiement et la micro-copie d'identite.md, sans point d'exclamation ni mot anglais. Les nouveaux textes des maquettes (« Reprendre · Série », « encore 1 h 05 », « 8 épisodes », « lu tel quel, sans conversion ») suivent les mêmes règles ;
- la zone sûre, la réserve de focus, la grille de 12 colonnes et les tailles de cartes ;
- les boutons au fond clair quand ils ont le focus : c'est déjà le geste de tvOS ;
- les images demandées à leur taille d'affichage.

**Ce qui bouge :**
- l'anneau de focus devient un repli d'accessibilité ;
- l'échelle passe de 1,06 à 1,10, avec une ombre plus marquée et un reflet ;
- l'affiche de la fiche cède la place à l'image de fond ;
- l'accueil gagne un hero ;
- les panneaux posés sur une image passent au matériau ;
- les tailles de texte montent d'un cran, sauf `meta` ;
- les boutons passent au rayon `lg` (20, presque une pilule à 68 de haut), et les panneaux au nouveau rayon `xl` (32) ;
- sur une image voilée, les boutons au repos prennent `control` (blanc cassé à 14 %) au lieu de `surfaceRaised` ; les pastilles à choisir restent opaques.

## Contraintes de la clé

Le Fire TV Stick 4K Select a 1 Go de RAM. Vega arrête une appli au premier plan qui dépasse 420 Mo, et l'objectif d'Amazon est de rester sous 400 Mio ([FAQ Vega 0.24](https://developer.amazon.com/docs/vega/0.24/faq), [mesurer les KPI](https://developer.amazon.com/docs/vega/0.24/measure-app-kpis)). Le tas JavaScript Hermes est limité à 200 Mo ([mémoire JavaScript](https://developer.amazon.com/docs/vega/0.24/javascript-crash-memory)). Une image décodée prend 4 octets par pixel.

| Effet | Sur Vega (doc 0.24, RN 0.83) | Ce qu'on fait |
|---|---|---|
| Flou en direct (vue floutée, `filter: blur`) | `filter` est marqué « Vega Not Available » ([style des vues](https://developer.amazon.com/docs/react-native-vega/0.83/view-style-props)), et aucun portage de vue floutée n'est dans la [liste des bibliothèques](https://developer.amazon.com/docs/vega-api/0.24/supported-libraries) | **flou fait par Plex** : `/photo/:/transcode?…&blur=12`, image de 320 × 180 (0,23 Mo décodée), agrandie. `blur`, `saturation`, `opacity` et `background` sont envoyés par python-plexapi (`plexapi/server.py`, `transcodeImage`). Plex ne les documente pas : à essayer sur le serveur de la maison |
| `Image` `blurRadius` | pas de marque de plateforme sur la page [Image](https://developer.amazon.com/docs/react-native-vega/0.83/image), donc en principe disponible, sans confirmation | repli si Plex refuse `blur` : petite image avec `blurRadius`, à mesurer |
| Dégradés (voiles du hero et des fiches) | `experimental_backgroundImage` avec `linear-gradient()` est marqué Vega. `@amazon-devices/react-linear-gradient` peut faire planter l'appli au lancement en RN 0.83 ([migration](https://developer.amazon.com/docs/vega/0.24/rn-migration-code), § 4.10) | `experimental_backgroundImage`. En repli, un PNG de 16 × 256 étiré par voile |
| Ombre vivante | `boxShadow` et `elevation` : « Vega Not Available ». `shadowOffset`, `shadowOpacity` et `shadowRadius` : la page [shadow props](https://developer.amazon.com/docs/react-native-vega/0.83/shadow-props) se contredit (le texte dit iOS et Vega, les badges disent iOS seulement). Amazon conseille d'éviter les couches semi-transparentes empilées, ombres comprises ([éviter le surdessin](https://developer.amazon.com/docs/vega/0.24/avoid-overdraw)) | une seule ombre à l'écran, celle de la carte qui a le focus. Si elle ne s'affiche pas ou fait chuter la fluidité : **ombre pré-calculée** (`focus.shadowFallback`), un PNG par variante de carte (3 fichiers, moins de 0,5 Mo décodés en tout), posé sous la carte et agrandi avec elle. Dernier repli : l'échelle et le reflet seuls (maquette « Repli : échelle seule ») |
| Échelle, fondus, glissements | Reanimated 4 est porté (`@amazon-devices/react-native-reanimated`) et tourne sur le fil d'interface. Amazon demande d'animer les transformations et l'opacité, jamais la taille ni les marges, et une seule mise à jour React par changement de focus ([bonnes pratiques](https://developer.amazon.com/docs/vega/0.24/best_practices)) | échelle, ombre et reflet animés par `transform` et `opacity` seulement, en Reanimated ou `Animated` avec `useNativeDriver` |
| Hero en plein écran | | image nette demandée en 1280 × 720 et agrandie à 1920 × 1080 : 3,7 Mo, et 7,4 Mo pendant le fondu enchaîné. La 1080p complète coûterait 8,3 Mo par image. L'image ne se charge qu'après 400 ms d'arrêt, et on n'en garde jamais plus de deux à la fois |
| Parallaxe | rien de propre à Vega : c'est une translation | coupée par défaut (palier 2). Elle agrandirait de 8 % les pixels de chaque carte |
| Reflet du focus | un dégradé par `experimental_backgroundImage`, sur une seule carte à la fois | aucun repli nécessaire, sinon un PNG |

Rien de ce tableau n'a été mesuré sur la clé. Le ticket 07 commence par une mesure (mémoire et fluidité) des trois effets principaux, et chaque repli est prévu pour s'activer par un jeton, sans toucher aux écrans.

## Accessibilité

**Contrastes.** Toutes les paires actuelles restent valides. Le script `src/tvos.py` ajoute six paires, calculées dans le pire cas (l'image floutée sous le matériau est toute blanche), et les écrit dans la proposition :

| Premier plan | Fond | Rapport | Seuil |
|---|---|---|---|
| `text` | matériau sur image blanche (`#434751`) | 8,25 | 4,5 |
| `textMuted` | matériau sur image blanche | 4,77 | 4,5 |
| `accent` (progression) | matériau sur image blanche | 4,79 | 3 |
| `text` | `materialSolid` sur image blanche (`#20252F`) | 13,63 | 4,5 |
| `text` | bouton `control` sur matériau, pire cas (`#5C5F67`) | 5,67 | 4,5 |
| `text` | bouton `control` sur voile 0,8 d'image blanche (`#57595C`) | 6,24 | 4,5 |

`textSubtle` reste interdit sur le matériau et sur les images (3,08:1). Le texte des fiches et du hero reste dans la zone où le voile vaut au moins 0,8, la valeur des paires `scrim` déjà vérifiées.

**Un focus visible sans anneau.** Il tient à quatre signaux à la fois, pour qu'aucun ne repose sur la couleur seule : la taille (1,10, soit 38 px de plus sur une carte de 384), l'ombre, le reflet, et le titre qui passe en `text` gras avec sa ligne de métadonnées. On le vérifie à 3 m sur la télé du salon, sur un fond clair et sur un fond sombre. Si on ne trouve pas le focus d'un coup d'œil, l'anneau revient par défaut : c'est un jeton à changer.

**Contraste renforcé.** Un réglage de lucarne, activé aussi quand `AccessibilityInfo.isHighTextContrastEnabled()` répond vrai (implémenté sur Vega d'après la [doc AccessibilityInfo](https://developer.amazon.com/docs/react-native-vega/0.83/accessibilityinfo), privilège `com.amazon.devconf.privilege.accessibility` dans `manifest.toml`). Il remet l'anneau blanc de 4 et passe le matériau en `materialSolid`.

**Mouvement réduit.** Un réglage de lucarne, « Réduire les animations ». `AccessibilityInfo.isReduceMotionEnabled` n'est pas dans la liste des fonctions implémentées sur Vega, et `useReducedMotion` de Reanimated n'y est pas pris en charge ([Reanimated sur Vega](https://developer.amazon.com/docs/vega-api/0.24/react-native-reanimated)) : on l'appelle dans un `try`, et le réglage de l'appli reste la source fiable. Avec le mouvement réduit, l'échelle change d'un coup, les fondus durent 120 ms, et il n'y a ni glissement ni parallaxe (`motion.reduced`). Le focus reste aussi visible, puisqu'il ne dépend pas du mouvement.

**Lecteur d'écran (VoiceView).** Rien ne change : les noms accessibles des cartes restent ceux du ticket 04. Le hero est décoratif pour le lecteur d'écran : il répète la carte qui a le focus, qui est lue.

## Ce qui reste incertain

- Les paramètres de flou de `/photo/:/transcode` : ils viennent d'une bibliothèque tierce, pas d'une doc Plex.
- Les ombres `shadow*` sur la clé : la doc d'Amazon se contredit.
- Le coût réel du hero (deux images de 3,7 Mo et un fondu) sur la clé de 1 Go, en même temps que les rangées.
- La lisibilité du focus sans anneau à 3 m, sur une vraie télé.
- `isReduceMotionEnabled` et `isHighTextContrastEnabled` sur Vega 0.24.
- La mémoire du dernier élément focalisé par rangée dans `react-tv-space-navigation`.
