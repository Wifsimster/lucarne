# lucarne : la recherche

Rédigé le 8 novembre 2026, à la demande de Damien : « Ajoute un moteur de recherche pour les films et les séries, prends exemple encore une fois sur Apple TV ». Ce document est la spec produit, la référence Apple, le choix de saisie sur Vega et le choix de l'API Plex. Les maquettes sont dans [identite/direction-tvos.md](identite/direction-tvos.md#10-la-recherche), le découpage en étapes dans [tickets/08-recherche.md](tickets/08-recherche.md). Damien a validé les maquettes et les choix ouverts le 8 novembre 2026 (§5). Les étapes 08.2 à 08.5 du ticket sont implémentées sur `feat/recherche` ; 08.1, 08.6 et 08.7 attendent le serveur et la clé.

## 1. Périmètre

### Dans la v1

- Un quatrième onglet **Recherche** dans la barre du haut, après Séries.
- Une recherche par titre dans les films et les séries du serveur Plex choisi, pendant la frappe.
- Des résultats en deux rangées, **Films** puis **Séries**, une rangée vide n'étant pas affichée.
- Un clavier dessiné par lucarne, à la télécommande (flèches, OK, Retour), sans clavier système.
- Les trois dernières recherches, et « Effacer l'historique ».
- Quand le champ est vide : les recherches récentes et la rangée Ajoutés récemment (déjà chargée par l'accueil).
- Les états : vide, chargement, aucun résultat, serveur injoignable ou trop lent.
- Un résultat s'ouvre sur la fiche film ou la fiche série existante ; Retour ramène à la recherche, au même endroit.

### Hors v1

| Sujet | Pourquoi pas maintenant | Quand |
|---|---|---|
| Épisodes | une fiche épisode n'existe pas comme destination ; la fiche série porte les épisodes | v2, avec une rangée Épisodes |
| Personnes (acteurs, réalisateurs) | pas de page personne à ouvrir | v2, après décision de produit |
| Résultats « liés » (les films d'un acteur trouvé par son nom) | sans page personne, ils sont inexplicables ; on les filtre | v2 |
| Voix (télécommande Alexa) | pas d'API vocale trouvée côté Vega (§3) | spike après la v1 |
| Suggestions pendant la frappe (complétions) | Plex n'en donne pas | non prévu |
| Filtres, tri, « Voir tout » au-delà de 24 par rangée | pas demandé | v2, avec la grille des bibliothèques |
| Recherche dans plusieurs serveurs | le serveur choisi à la connexion est le seul | non prévu |
| Accents et ponctuation au clavier | e doit déjà trouver é (§4) | non prévu |

### Histoires d'utilisateur et critères d'acceptation

**R1. Je cherche un titre sans quitter mon canapé.** Je choisis Recherche dans la barre du haut, je tape quelques lettres à la télécommande, je vois les films et les séries qui correspondent.
- OK sur l'onglet Recherche ouvre l'écran avec le focus sur la touche A. Le champ est vide, son texte d'aide dit « Films et séries ».
- Chaque OK sur une touche ajoute une lettre au champ, en minuscule. Espace ajoute une espace, sauf en début de saisie ou après une espace. Supprimer retire la dernière lettre, Tout effacer vide le champ. Ces deux touches sont éteintes (grisées, non focalisables) tant que le champ est vide.
- Le champ accepte 60 caractères au plus ; au-delà, les touches de lettres sont sans effet.
- Le focus ne quitte jamais le clavier pendant la frappe : les résultats se mettent à jour sans lui voler le focus.

**R2. Les résultats suivent ma frappe.**
- La requête part 300 ms après la dernière touche, à partir de 2 caractères (espaces de bord retirées). En dessous, l'écran reste dans l'état « champ vide ».
- Une nouvelle frappe annule la requête en cours ; une réponse arrivée trop tard n'est jamais affichée.
- Les films sont dans la rangée Films, les séries dans la rangée Séries, chacune avec son nombre (« 7 résultats »). Chaque rangée affiche 24 résultats au plus ; au-delà, le nombre devient « plus de 24 ».
- L'ordre dans une rangée est celui de Plex (pertinence). L'ordre des rangées est fixe : Films, Séries.
- Deux résultats de même type, même titre et même année, venus de deux bibliothèques, n'apparaissent qu'une fois.

**R3. J'atteins un résultat et je l'ouvre.**
- Flèche droite depuis la colonne de droite du clavier va à la première carte de la rangée la plus proche ; flèche gauche depuis la première carte revient au clavier, à la touche qu'on avait quittée.
- OK sur une carte ouvre la fiche. Retour depuis la fiche ramène à la recherche : même saisie, mêmes résultats, focus sur la même carte, sans nouvelle requête si moins d'une minute s'est écoulée.
- La recherche est ajoutée aux récentes quand on ouvre un résultat, pas à chaque lettre.

**R4. Je retrouve mes dernières recherches.**
- Champ vide : « Recherches récentes » liste les 3 dernières, la plus récente en haut. OK sur l'une remplit le champ et lance la recherche, le focus reste sur la ligne ; aller sur le clavier se fait par la flèche gauche.
- Deux recherches qui ne diffèrent que par la casse ou les accents ne font qu'une entrée.
- « Effacer l'historique » vide la liste sur-le-champ, sans confirmation (la liste ne contient que des mots tapés par la personne). Se déconnecter l'efface aussi.
- Sans historique, la liste et son titre ne sont pas affichés.

**R5. Je comprends ce qui se passe quand ça ne marche pas.**
- *Chargement.* Si la réponse tarde plus de 400 ms, les rangées affichent des cartes de chargement (squelettes) ; avec des résultats déjà à l'écran, ils restent affichés, et seul le compteur dit « Recherche… ».
- *Aucun résultat* (réponse vide, ou 404 de Plex quand aucune bibliothèque n'est interrogeable) : « Aucun résultat pour « zqxw » », une phrase d'aide, et la rangée Ajoutés récemment en dessous.
- *Serveur injoignable ou trop lent* (aucune réponse en 8 s, erreur réseau, 5xx, 401) : message « Le serveur Plex ne répond pas », le même qu'à l'accueil, avec le bouton **Réessayer** (focusable, flèche droite depuis le clavier). 401 renvoie vers la connexion, comme ailleurs dans l'appli. Le clavier reste utilisable.
- Aucun état ne montre un code technique.

**R6. Je n'ai que la télécommande.** Tout se fait aux flèches, à OK et à Retour. Retour depuis les résultats ramène au clavier (même touche) ; depuis le clavier, il ramène à l'onglet Recherche de la barre du haut. La saisie reste en mémoire tant que l'appli tourne.

**R7. Accessibilité.** Chaque touche est lue avec son nom (« A », « Espace », « Supprimer la dernière lettre », « Tout effacer »). Le nombre de résultats est annoncé à chaque mise à jour (« 7 films, 3 séries »). Le texte du champ est lu comme valeur. Les contrastes des touches sont dans la direction tvOS (16,89 : 1 au focus, 13,11 : 1 au repos).

## 2. La référence : la recherche sur Apple TV

Sources : [Searching](https://developer.apple.com/design/human-interface-guidelines/searching), [Search fields](https://developer.apple.com/design/human-interface-guidelines/search-fields), [Virtual keyboards](https://developer.apple.com/design/human-interface-guidelines/virtual-keyboards), [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars) (guide d'interface d'Apple, texte lu le 8 novembre 2026 ; les pages sont rendues en JavaScript, le texte vient du flux JSON de la documentation).

Ce qu'Apple prescrit et fait sur tvOS :

| Principe | Texte d'Apple | Ce que fait lucarne |
|---|---|---|
| Un onglet dédié | « In apps that use tab bars, like Photos and Apple TV, search is a dedicated tab » (Searching) | 4ᵉ onglet, après Séries |
| Un seul endroit pour chercher | « Aim to make your app's content searchable through a single location » (Searching) | pas de recherche dans les bibliothèques |
| Un écran de recherche | « A search screen is a specialized keyboard screen that helps people enter search text, displaying search results beneath the keyboard in a fully customizable view » (Search fields) | clavier et résultats sur le même écran |
| Peu de saisie | « People typically don't want to do a lot of typing in tvOS. To improve the search experience, provide popular and context-specific search suggestions, including recent searches when available » (Search fields) | récentes et Ajoutés récemment quand le champ est vide |
| Chercher pendant la frappe | « If possible, start search immediately when a person types » (Search fields) | requête 300 ms après la dernière touche |
| Un texte d'aide | « Use placeholder text to help people know what they can search for » (Search fields) | « Films et séries » |
| Des résultats classés par catégories | « Provide the most relevant search results first… consider categorizing them » (Search fields) | rangées Films et Séries |
| Un historique effaçable | « If you do show search history, provide a way for people to clear it » (Searching) | « Effacer l'historique » |
| Deux claviers | « tvOS displays a linear virtual keyboard when people select a text field using the Siri Remote. A grid keyboard screen appears when people use devices other than the Siri Remote, and the layout of content automatically adapts to the keyboard » (Virtual keyboards) | clavier en grille |

**Ce qu'on adapte, et pourquoi.** Sur Apple TV avec la Siri Remote, le clavier est une seule ligne de lettres en haut de l'écran, que le pouce fait glisser sur la surface tactile, et les résultats se lisent dessous. La télécommande Fire TV n'a que des flèches : une ligne de 26 lettres coûterait jusqu'à 25 appuis pour aller de A à Z. Apple prévoit pour ce cas le clavier en grille (dernière ligne du tableau). lucarne prend donc la grille, et la place **à gauche** plutôt qu'au-dessus :
- les résultats restent visibles en entier à droite, sans que la page défile quand le focus quitte le clavier (avec un clavier en haut, deux rangées de posters ne tiennent pas dessous dans la zone sûre) ;
- le passage du clavier aux résultats est une flèche droite, geste naturel qui ne demande aucun défilement ;
- le clavier fait 674 de large sur 592 de haut (6 colonnes, 7 lignes), soit un déplacement de 5 appuis au plus d'un bord à l'autre et de 6 de haut en bas.

Ce choix s'écarte de l'image « clavier au-dessus » d'Apple TV ; il suit le texte d'Apple pour une télécommande sans surface tactile. Damien l'a validé le 8 novembre 2026 (§5).

## 3. La saisie sur Vega : clavier système ou clavier maison

Source : [TextInput](https://developer.amazon.com/docs/react-native-vega/0.83/textinput) et [Keyboard](https://developer.amazon.com/docs/react-native-vega/0.83/keyboard) (React Native pour Vega 0.83, lus le 8 novembre 2026).

Ce que la doc dit du clavier système sur Vega :
- Sur un appareil TV Vega, le clavier système est **toujours un écran plein** par-dessus l'appli. `keyboardUiMode` accepte `'half-screen'` mais l'ignore sur TV (« every value shows the full-screen keyboard »).
- `auxOptions` (« Vega + TV Only ») ajoute un titre au clavier : `auxOptions="title:Search for Videos"`.
- `onSubmitEditing` ne marche que si `returnKeyType` est aussi défini ; avec `autoFocus` à `true`, il ne part parfois pas au premier affichage et `showSoftInputOnFocus` n'empêche plus le clavier de s'ouvrir.
- `onKeyPress` reçoit chaque caractère du clavier souple, mais pas Entrée ni Retour arrière.

Conséquence : avec le clavier système, l'écran de résultats est **caché** pendant la frappe, et la recherche en direct n'a plus de sens. C'est le contraire du modèle d'Apple, où les résultats se lisent sous le clavier. On dessine donc le clavier.

| | Clavier système (`TextInput`) | Clavier maison (grille) |
|---|---|---|
| Résultats pendant la frappe | non, écran plein | oui |
| Disposition | celle d'Amazon, hors de notre contrôle | la nôtre, dans le système visuel |
| Langue, accents | clavier de la clé, probablement avec accents | pas d'accents (le serveur doit les replier) |
| Voix | probable (touche micro du clavier système, non documentée pour Vega) | pas dans la v1 |
| Risques connus | quatre comportements Vega à contourner (ci-dessus) | focus et mémoire d'une quarantaine de touches |
| Web, Android TV | autre comportement selon la plateforme | le même composant partout |

Choix : **clavier maison**, un seul composant dans `packages/shared-ui`, sur les trois plateformes. Sur le web, la saisie au clavier physique est ajoutée en plus (touches de lettres, Retour arrière) ; elle n'est pas testée sur la clé. Si les mesures sur la clé montrent un souci de focus ou de mémoire, le repli est un `TextInput` ouvert par un bouton « Écrire », avec résultats affichés à la fermeture du clavier système : moins bon, jamais bloquant.

**Voix.** La télécommande Alexa de la clé a un bouton micro, qui lance la recherche vocale de Fire TV (le catalogue des services, pas celui de notre serveur Plex). Une recherche vocale **dans** l'appli demanderait une API vocale côté Vega : la page [bibliothèques et services pris en charge](https://developer.amazon.com/docs/vega-api/0.24/supported-libraries) et l'[index de la documentation](https://developer.amazon.com/llms.txt) n'en montrent aucune. Hors v1. Côté Plex, `/hubs/search/voice` existe pour ce cas (§4).

## 4. L'API Plex

Sources : [documentation du serveur Plex](https://developer.plex.tv/pms/) (Search Hub, Voice Search Hub) et [python-plexapi](https://github.com/pkkid/python-plexapi/blob/master/plexapi/server.py) (`PlexServer.search`, classe `Hub` de `library.py`). Les points **déduits** sont marqués ; rien n'a été testé contre un serveur (aucun serveur Plex n'est joignable depuis ce poste).

### Le point d'entrée : `GET /hubs/search`

Documentation Plex : « performs a search across all library sections, or a single section, and returns matches as hubs, split up by type. It performs spell checking, looks for partial matches, and orders the hubs based on quality of results… This request is intended to be very fast, and called as the user types. »

Paramètres documentés : `query` (obligatoire), `sectionId` (facultatif, « donne du contexte » et peut réordonner les hubs), `limit` (nombre d'éléments **par hub**, **3 si absent**). python-plexapi envoie en plus `includeCollections=1` et `includeExternalMedia=1` ; lucarne ne les envoie pas (collections et contenu externe hors v1). Réponses documentées : 200, 400 (paramètre manquant ou invalide), 404 (« search restrictions result in no possible items found », par exemple aucune bibliothèque interrogeable).

La requête de lucarne : `GET {serveur}/hubs/search?query=<texte>&limit=24`, avec les en-têtes déjà posés par `plexHeaders` (`Accept: application/json`, jeton du serveur). Sans `sectionId` : on cherche dans tout le serveur, et le tri par type se fait côté client.

### Forme de la réponse (déduite)

Docs et python-plexapi décrivent des `Hub` sous `MediaContainer`. Avec `Accept: application/json` on attend :

```
{ "MediaContainer": { "size": 3, "Hub": [
  { "title": "Movies", "type": "movie", "hubIdentifier": "movie", "context": "hub.search.movie",
    "size": 7, "more": false,
    "Metadata": [ { "ratingKey": "123", "type": "movie", "title": "…", "year": 2024, "thumb": "/library/metadata/123/thumb/…",
                    "reason": "originalTitle", "reasonTitle": "…" } ] },
  { "title": "Shows", "type": "show", "hubIdentifier": "show", … } ] } }
```

Champs de `Hub` d'après python-plexapi : `context`, `hubKey`, `hubIdentifier`, `key`, `more`, `random`, `size`, `style`, `title`, `type`. Types vus dans la doc de `search()` : actor, album, artist, autotag, collection, director, episode, game, genre, movie, photo, photoalbum, place, playlist, shared, show, tag, track. La v1 ne garde que `movie` et `show`. Éléments : `reason` (`section`, `originalTitle`, ou l'identifiant du hub à l'origine du résultat), `reasonTitle`, `reasonID` (doc Plex).

À confirmer sur le serveur de la maison (étape 08.1) : la présence de `Hub` et de `Metadata` dans le JSON, le contenu de `type` et de `hubIdentifier` pour les films et les séries (la doc ne les liste pas), et `more`.

### Ce que l'on fait de la réponse

- Garder les hubs dont `type` vaut `movie` ou `show` ; ignorer tous les autres (déduit : ils sont rendus par `type`, pas par `title`, traduit selon la langue du serveur).
- Dans ces hubs, ne garder que les éléments sans `reason`, ou dont `reason` vaut `originalTitle` (titre original, utile pour un film étranger) ou `section` (doublon entre bibliothèques, voir R2). Un élément avec un autre `reason` est apparu parce qu'un acteur ou un genre correspond : hors v1.
- `parseItems` existant aplatit déjà `Hub[].Metadata` et ne garde que `movie`, `show`, `season` et `episode`. Pour la recherche il faut conserver le hub d'origine : une fonction nouvelle, `parseSearchHubs`, rend `{ movies: PlexItem[]; shows: PlexItem[]; moreMovies: boolean; moreShows: boolean }`, en réutilisant `parseItem`.
- `more` à `true` : le compteur affiche « plus de 24 » (déduit : `more` signale que `limit` a coupé le hub).

### Autres points d'entrée, écartés

| Endpoint | Pourquoi pas |
|---|---|
| `/library/sections/:id/all?title=…` (filtre par bibliothèque) | une requête par bibliothèque, pas de correction orthographique, pas de classement entre types ; reste le repli si `/hubs/search` ne replie pas les accents (à tester) |
| `/search?query=…` (ancien point d'entrée) | non documenté dans l'API actuelle, mélange les types dans une liste plate |
| `/hubs/search/voice` | recherche à distance de Levenshtein, « much slower », réservée à la saisie imprécise (voix) : à garder pour le spike vocal |

### Accents : la question qui peut tout changer

Plex dit corriger l'orthographe et accepter les correspondances partielles. Il ne dit pas qu'il replie les accents (e trouve é). La maquette montre « ete » qui trouve « Été indien » : **c'est une hypothèse**, pas un fait. L'étape 08.1 la teste sur le serveur de la maison avec des titres accentués (Été, Œuvre, ï, ç). Si le serveur ne replie pas, le repli est la requête double, décidée avec Damien le 8 novembre 2026 : une deuxième requête avec les variantes accentuées les plus courantes de la saisie (e → é è ê), plafonnée à 4 requêtes. Le filtre `/library/sections/:id/all?title=` n'est pas retenu.

### Frappe, annulation, délai

| Paramètre | Valeur | Raison |
|---|---|---|
| Début de la recherche | 2 caractères | un caractère renvoie des milliers de résultats sans intérêt |
| Délai avant requête (anti-rebond) | 300 ms | une touche de télécommande se répète à peu près à ce rythme ; Plex dit « called as the user types », donc pas de plus long |
| Éléments par hub (`limit`) | 24 | 4 écrans de rangée ; reste léger en mémoire (24 × 2 vignettes de 180 × 270 sur la clé) |
| Délai maximum | 8 s | au-delà, l'erreur « Le serveur Plex ne répond pas » |
| Squelettes | après 400 ms | pas de clignotement sur un serveur rapide |
| Annulation | `AbortController` à chaque nouvelle requête | `PlexServerApi.get` accepte déjà un `signal` (voir `metadata`) |
| Réponses périmées | un compteur de requêtes : seule la dernière répond | l'annulation ne suffit pas, `fetch` de Vega n'est pas garanti sur ce point (à vérifier sur la clé) |
| Cache | 10 recherches en mémoire, 60 s | Retour depuis une fiche ne redemande rien |

Le client existant est `packages/plex` (`createPlexServerApi` dans `server.ts`, `PlexHttpError`, `plexHeaders`) : on y ajoute `search(query, signal?)` à côté de `metadata`, sans nouvelle dépendance. Le `get` privé prend déjà un `signal`.

### Mesures réelles (08.1, 2026-11-08)

Plex plie les accents (`ete` donne les mêmes titres que `été`, requête double inutile), ne plie pas la ligature œ (`œuvre` ≠ `oeuvre`, à normaliser côté client), renvoie des éléments liés à une requête absurde (`reason` actor ou director, score plus bas : filtrés), répond 400 à une requête vide et en 60 à 260 ms sur le réseau local. Les films du hub portent `viewCount` quand ils ont été lus, les séries `leafCount` et `viewedLeafCount` ; `Media` n'a pas de `Stream`, donc pas de langue audio : le filtre VF n'existe pas dans la recherche.

### Fixtures de la recherche (réponses réelles à déposer)

Les fixtures sont construites d'après la forme documentée ci-dessus, et marquées `inferred` dans leur nom. Remplacer par des réponses réelles anonymisées = changer la table `FILES` de `packages/plex/test/search-fixtures.ts`, seul fichier qui connaît ces noms.

| Fixture | Contenu | Source |
|---|---|---|
| `search-films-series.inferred.json` | un hub Films (3), un hub Séries (2), titres accentués | inferred |
| `search-empty.inferred.json` | conteneur sans `Hub` | inferred |
| `search-reasons.inferred.json` | `reason` director, actor, originalTitle, section ; hubs episode et actor ; `more: true` | inferred |

## 5. Décisions (8 nov 2026)

Validées par Damien le 8 novembre 2026, avec les maquettes :

1. **Clavier à gauche** (§2), en grille de 6 colonnes et 7 lignes.
2. **En v1, seuls les titres qui correspondent** : pas de résultats « liés » (acteur, genre). Chercher « comédie » ne donne rien.
3. **Épisodes et personnes en v2.**
4. **Trois recherches récentes**, à côté de la rangée Ajoutés récemment.
5. **Requête double** si Plex ne replie pas les accents (§4).
6. **Essais sur le matériel autorisés pour ce périmètre** : une requête `/hubs/search` en lecture seule sur le serveur de la maison (08.1) et les mesures sur la clé (08.7). Rien d'autre sur le serveur ni sur la clé.
7. **Onglet avec loupe et libellé**, l'icône passe par `react-native-svg`, déjà porté sur Vega.

## 6. Ce qui reste incertain

- Si Plex replie les accents (§4) : mesure en 08.1, la requête double s'applique sinon.
- Les noms exacts de `type` et `hubIdentifier` dans le JSON, et `more`.
- L'effet d'une annulation de `fetch` sur Vega.
- Le coût, sur la clé, d'une quarantaine de touches et du changement de focus rapide (clavier maintenu à la flèche).
- Si les touches de lecture (avance, retour rapides) existent dans les événements de la télécommande Fire TV pour servir de raccourcis (Supprimer, Espace) : non fait, non prévu en v1.
