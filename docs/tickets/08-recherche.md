## But

Chercher un film ou une série du serveur Plex choisi, à la télécommande, avec les résultats qui suivent la frappe. Spec : [docs/recherche.md](../recherche.md). Maquettes : `docs/identite/maquette/tvos/recherche_*_1920x1080.png` (section « La recherche » de [direction-tvos.md](../identite/direction-tvos.md#10-la-recherche)).

Les étapes sont dans l'ordre : chacune s'appuie sur la précédente et laisse `bash scripts/check.sh </dev/null` vert. Marqueurs : **serveur** = demande une requête en lecture seule sur le serveur Plex de la maison ; **clé** = demande la clé Fire TV. Damien a validé les maquettes et les décisions de la spec (§5) le 8 novembre 2026, et autorisé les essais de 08.1 (serveur) et 08.7 (clé) pour ce périmètre. Hors de ce périmètre, aucun agent ne touche la clé (`vega run-app`, `vega exec vda`, `vega devmode`) ni le serveur sans l'accord de Damien.

Règles apprises sur la clé, valables dans toutes les étapes : ne jamais lire `event.nativeEvent` après le retour du gestionnaire (lire la valeur avant) ; le libellé d'un élément qui a le focus prend `onFocusFill` ; Retour passe par `BackHandler` sur Vega (PR #9) ; pas de taille fixe en pixels sur les images distantes sur Vega (PR #10) ; pas de commentaires dans le code.

## 08.1 Essai du serveur et fixtures (risque : élevé, serveur)

Accord de Damien donné le 8 novembre 2026 pour ces requêtes et rien d'autre. Avant d'écrire du code d'appli : trois requêtes en lecture seule sur le serveur de la maison, avec le jeton de la session de Damien (jamais écrit dans le dépôt ni dans les journaux) :

- `GET /hubs/search?query=ete&limit=24`, avec `Accept: application/json` ;
- la même avec `query=été`, puis `query=oeuvre` et `query=œuvre` ;
- `GET /hubs/search?query=zqxw&limit=24` (aucun résultat) et `query=` vide (réponse 400 attendue).

Relever : la forme JSON réelle (`Hub`, `Metadata`, valeurs de `type` et `hubIdentifier` pour films et séries, `more`, `reason`), les temps de réponse, et surtout **si `ete` trouve `Été …`**. Si non : requête double (spec § 4, décision du 8 novembre 2026).

Preuve : 3 ou 4 réponses anonymisées (jeton, adresse et titres personnels remplacés) dans `packages/plex/test/fixtures/` (`search-films-series.json`, `search-empty.json`, `search-reasons.json`), et un tableau dans `docs/recherche.md` (requête, temps, résultat, accents oui ou non) qui remplace les points « déduits ».

## 08.2 Client Plex : `search` et `parseSearchHubs` (risque : faible)

- `packages/plex/src/media.ts` : `parseSearchHubs(raw)` qui rend `{ movies, shows, moreMovies, moreShows }` (voir spec § 4 : types gardés, éléments avec `reason` filtrés, doublons titre + année + type retirés).
- `packages/plex/src/server.ts` : `search(query, signal?)` dans `PlexServerApi` : `/hubs/search?query=<encodeURIComponent>&limit=24`. Un 404 rend un résultat vide ; les autres statuts lèvent `PlexHttpError`. Un `AbortError` n'est pas transformé.
- Constantes nommées exportées : `SEARCH_LIMIT` (24), `SEARCH_MIN_CHARS` (2), `SEARCH_DEBOUNCE_MS` (300), `SEARCH_TIMEOUT_MS` (8000), `SEARCH_SKELETON_MS` (400).
- `normalizeQuery(text)` (espaces de bord retirées, espaces multiples réduites, NFC, 60 caractères au plus) et `foldText(text)` (NFD sans diacritiques, minuscules, `œ` → `oe`, `’` → `'`) dans `packages/plex/src/search.ts`.

Tests (`packages/plex/test/search.test.ts`, `node --test`) :
- *Cas essentiels :* un `Hub` de films et un de séries, rendus dans le bon ordre ; hub `episode`, `actor`, `genre` ignorés ; hub sans `Metadata` ; `Metadata` sans `ratingKey` ; `reason: "actor"` filtré, `reason: "originalTitle"` gardé ; `more: true` ;
- l'URL pour `été`, `l'été`, `a&b`, `50%`, `#1`, `+`, une espace en début de saisie et un emoji : chaque cas encodé une fois, jamais deux ;
- 404 → résultat vide, 500 et 401 → `PlexHttpError`, `AbortError` conservé, JSON invalide → erreur ;
- `normalizeQuery("  Été   Indien ")`, 61 caractères, chaîne vide ; `foldText("Œuvre Étés ïç")` ;
- 200 éléments reçus (serveur qui ignore `limit`) → coupés à 24 par type.

Preuve : `yarn workspace @lucarne/plex test` et `scripts/check.sh` verts.

## 08.3 Jetons et copie (risque : faible)

- `docs/identite/tokens.json` : `layout.search` avec `key` (104 × 76, écart 10), `columns` (6), `fieldHeight` (76), `gap` entre clavier et résultats (80), `recentMax` (3) ; puis `yarn theme`. `docs/identite/src/tvos.py` lit alors ces valeurs au lieu de ses constantes `SK_*`.
- `docs/identite/src/build.py` : reporter les quatre paires de contraste de la maquette des touches (16,89 ; 13,11 ; 8,76 ; 15,15), calculées par `contrast_keys()` dans `src/tvos.py`.
- `shared-ui/src/copy.ts` : `tabs.search` (« Recherche »), `search.placeholder` (« Films et séries »), `search.keys` (Espace, Supprimer, Tout effacer et leurs noms lus), `search.recent` (« Recherches récentes »), `search.clearHistory` (« Effacer l'historique »), `search.movies` (« Films »), `search.shows` (« Séries »), `search.count(n, more)` (« 1 résultat », « 7 résultats », « plus de 24 résultats »), `search.loading` (« Recherche… »), `search.none(query)`, `search.noneHint`, `search.error`, `search.retry`, `search.announce(films, series)`, `home.recentlyAdded` repris tel quel. Tutoiement, pas d'anglais, pas de point d'exclamation.

Preuve : test du thème, `source-rules.test.mjs` (aucune taille en dur dans les écrans), micro-copie de `Ecrans-test.tsx` étendue aux nouvelles chaînes.

## 08.4 Le clavier (risque : élevé)

`SearchKeyboard` dans `packages/shared-ui/src/components/` : grille de 6 colonnes (A–Z puis 0–9), puis la ligne Espace · Supprimer · Tout effacer, d'après `recherche_vide_1920x1080.png` et `recherche_touches_1920x1080.png`.

- Chaque touche est un `FocusablePressable` dans un `SpatialNavigationView` vertical de lignes horizontales (comme `MediaRow`), libellé en majuscules, fond `surfaceRaised`, focus `focusFill` / `onFocusFill`, échelle `focus.scaleButton`, appui 0,97. La touche garde son rôle de bouton pour VoiceView, avec son nom lu (A, Espace, Supprimer la dernière lettre, Tout effacer).
- Le composant ne connaît que `value`, `onChange(value)`, `onFocusLeaveRight` et un `focusKey` : aucun appel réseau. Chaque OK calcule la nouvelle valeur dans le gestionnaire, sans lire `event.nativeEvent`.
- Supprimer et Tout effacer éteints (et sortis de la navigation) quand `value` est vide ; Espace éteint en début de saisie et après une espace ; lettres sans effet à 60 caractères. Si la touche qui a le focus s'éteint, le focus passe à A.
- Mémoire de la dernière touche quittée par le haut ou par la droite, pour y revenir (point à vérifier dans `react-tv-space-navigation`, comme à la section 1 de direction-tvos).
- Les 42 touches sont des composants mémoïsés : un changement de `value` ne les redessine pas.
- Web : `keydown` pour les lettres, chiffres, Espace et Retour arrière, relié au même `onChange`.

Tests (`apps/expo/__tests__/Clavier-test.tsx`) :
- *Cas essentiels :* le focus par défaut est A ; 5 appuis à droite depuis A atteignent F, un de plus ne bouge pas et appelle `onFocusLeaveRight` ; de A, 6 appuis vers le bas atteignent Espace, un de plus ne bouge pas ; aucun piège de focus ;
- OK sur E, T, E donne `ete` ; Espace est sans effet en début de saisie et après une espace ; Supprimer, Tout effacer ; limite de 60 caractères ; Supprimer éteint quand le champ est vide, focus renvoyé sur A s'il l'était ;
- une frappe très rapide (20 OK en une boucle) donne la bonne chaîne ;
- un seul bouton nommé par action ; noms lus ; micro-copie.

Preuve : `Ecrans-test.tsx` et `Clavier-test.tsx` verts, capture web de l'état focus à comparer à `recherche_touches_1920x1080.png`.

## 08.5 Le hook et l'écran de recherche (risque : élevé)

`useSearch(api, value)` et `SearchScreen`, d'après les trois maquettes d'écran.

- `useSearch` : valeur normalisée, minimum 2 caractères, anti-rebond de 300 ms, `AbortController` par requête, compteur de requêtes (seule la dernière répond), délai de 8 s, état `idle | loading | results | none | error`, drapeau `slow` à 400 ms, cache de 10 recherches pendant 60 s, `retry()`. Il rend aussi `announce`, le texte lu à chaque mise à jour.
- Les recherches récentes : `useRecentSearches()`, AsyncStorage, clé `lucarne.search.recent`, 3 entrées, dédoublonnées par `foldText`, ajoutées à l'ouverture d'un résultat, effacées par « Effacer l'historique » et par Se déconnecter.
- `SearchScreen` : champ (non focalisable, affiche le texte, le curseur `accent` et l'aide), `SearchKeyboard`, colonne de droite selon l'état : récentes et Ajoutés récemment (vide), rangées Films et Séries (résultats, `MediaRow` de cartes poster 180 × 270, virtualisées), squelettes (`Skeletons`), « Aucun résultat pour « … » » et Ajoutés récemment (aucun), `StateMessage` et Réessayer (erreur).
- Navigation : onglet `search` dans `TopBar` (`Tab` = `'home' | 'movies' | 'shows' | 'search'`), icône par `react-native-svg` (déjà porté sur Vega) ; OK sur une carte ouvre la fiche existante ; l'état de la recherche (valeur, résultats, carte focalisée) survit à l'aller-retour vers la fiche ; Retour par `BackHandler` : résultats → clavier (même touche) → onglet Recherche de la barre du haut.
- Les images des cartes passent par `PlexImage` et `MediaCard` existants, sans taille fixe sur Vega ; la colonne de résultats ne rend jamais plus de 48 cartes.

Tests (`apps/expo/__tests__/Recherche-test.tsx`, `fetch` simulé, temps simulé) :
- *Cas les plus tordus :*
  - **frappe rapide** : trois lettres en moins de 300 ms donnent une seule requête ; une seule lettre n'en donne aucune ;
  - **réponse périmée** : « et » (lente, 2 s) puis « ete » (rapide) : seule « ete » s'affiche, même si « et » répond après ; la requête « et » a reçu un `abort` ;
  - **accents** : « ete » et « été » affichent les mêmes résultats (fixture de 08.1), la recherche récente n'est inscrite qu'une fois ;
  - **zéro résultat** : message avec la saisie entre guillemets, rangée Ajoutés récemment, le focus reste sur le clavier ; 404 de Plex idem ;
  - **200 résultats** (hub qui ignore `limit`) : 24 cartes par rangée, « plus de 24 résultats », une seule fenêtre de rendu ;
  - **serveur lent** : à 400 ms les squelettes, à 8 s le message d'erreur et Réessayer ; avec des résultats déjà affichés, ils restent à l'écran à 400 ms et seul le compteur change ;
  - **erreur** : 500, réseau coupé, 401 (renvoi vers la connexion), puis Réessayer qui réussit ;
- **titres longs** (80 caractères) : légende coupée en une ligne par une ellipse, la carte garde sa taille, VoiceView lit le titre entier ;
- **pire cas** de `dev/donnees.ts` (skill break-ui) : titre sans année, sans vignette, titre en caractères non latins, titre d'un seul caractère, deux résultats de même titre dans Films et Séries ;
- **retour** : ouvrir une fiche puis Retour : même saisie, mêmes résultats, focus sur la même carte, `fetch` non rappelé ; après 61 s, une seule requête ;
- **Retour** : de la première carte puis du clavier, avec un `BackHandler` simulé ;
- **récentes** : 4 recherches, 3 affichées dans l'ordre ; OK sur une ligne remplit le champ et lance la requête ; Effacer l'historique ; Se déconnecter l'efface ;
- parcours à la seule télécommande de l'accueil à une fiche film et retour, sans piège de focus ; micro-copie.

Preuve : `scripts/check.sh` vert ; captures web des quatre états (vide, résultats, aucun, erreur) à comparer aux maquettes.

## 08.6 Essai sur le serveur et lecture des accents (risque : moyen, serveur)

Après 08.5, l'appli en dev web (`yarn dev:web`) contre le serveur de la maison : taper ete, vent, minuit, un titre de 60 caractères, des titres avec apostrophe, trait d'union et accent. Relever le comportement des accents, la durée d'une frappe complète, et le nombre de requêtes réellement envoyées (journal du serveur Plex : une par pause, pas une par lettre). Appliquer le repli décidé en 08.1 s'il y en a un.

Preuve : un court tableau dans `docs/recherche.md` (saisie, résultats attendus, obtenus).

## 08.7 Mesures sur la clé (risque : élevé, clé)

Accord de Damien donné le 8 novembre 2026 pour ces mesures et rien d'autre sur la clé : mémoire PSS (objectif : moins de 400 Mio, appli entière) et fluidité en tapant 20 lettres de suite, en tenant la flèche droite sur toute la ligne du clavier, en parcourant une rangée de 24 cartes, puis en revenant d'une fiche. Vérifier aussi : la réponse de `fetch` annulé sur Vega (le compteur de requêtes reste le filet), la lecture VoiceView des touches et du nombre de résultats (`accessibilityLiveRegion`), et le focus quand une touche s'éteint.

Preuve : un tableau dans `docs/env-vega.md` (scénario, PSS, images perdues, ressenti), et le passage de captures de la clé par Damien. Si le clavier maison pose un problème de focus ou de mémoire : repli `TextInput` de la spec § 3, décision avec Damien.

## 08.8 Voix (palier 2, risque : inconnu, clé, facultatif)

Spike seulement : chercher si Vega expose une saisie vocale à une appli (documentation à relire, exemples d'Amazon, bouton micro de la télécommande Alexa). Si oui, `/hubs/search/voice` (spec § 4) est le point d'entrée côté Plex. Sinon, on le consigne dans la spec et on s'arrête.

## Hors ticket

- Épisodes et personnes (spec § 1, v2).
- Contrôle à 3 m par Damien sur la télé du salon : lecture des touches (taille 30, majuscules), focus sans anneau sur les touches, rangées Films et Séries.
