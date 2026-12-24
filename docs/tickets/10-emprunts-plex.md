## But

Reprendre de l'appli TV officielle de Plex ce qui aide à choisir un film ou une série, sans perdre l'identité de lucarne. Demande de Damien du 23 décembre 2026, avec six photos de l'appli Plex (accueil, menu latéral, recherche, bibliothèque « Recommandé », « Parcourir » et « Catégories »).

## Ce qui est repris

| Étape | Dans Plex | Dans lucarne |
|---|---|---|
| 10.1 Marques | Coche sur les éléments vus, nombre d'épisodes restants sur les séries | Même information en haut à droite de chaque affiche, sur le voile `scrim`. Le nom lu par le lecteur d'écran la dit aussi (« vu », « 12 épisodes à voir ») |
| 10.2 Heure | Heure en haut à droite | Au bout de la barre du haut, écrite comme l'heure de fin du lecteur (« 21 h 08 »), sans focus |
| 10.3 Rail A à Z | Index de lettres à droite de « Parcourir » | Étape N4.1 (c) du [ticket 09](09-navigation-covers.md) : une ligne par lettre présente, entrée par Droite depuis la dernière colonne |
| 10.4 Genre et tri | Onglet « Catégories » et menu « par Titre » | Deux pastilles après les filtres, « Genre » et « Tri : titre », qui ouvrent une seule feuille à deux colonnes |

Captures (aperçus web, données fictives) : `docs/captures/emprunts-plex/`.

## Comportement

- **Rail.** Il n'existe que pour une liste triée par titre, plus longue qu'une page (60 éléments) et découpée en au moins deux lettres. On y entre sur la lettre de la carte quittée. Haut et Bas changent de lettre et montrent la grande lettre ; la grille suit après `motion.letter.followMs` (250 ms) d'arrêt. Gauche ou OK donne le focus au premier titre de la lettre, même avant les 250 ms. Sortir par le haut ou par Retour oublie la lettre visée.
- **Chargement.** Un saut étend la liste au total et ne demande que les pages voisines de l'arrivée (24 éléments avant, 40 après). Les cartes manquantes sont des cases vides nommées « Chargement en cours », sans action ; elles se remplissent quand le focus s'en approche.
- **Droite en bout de rangée.** Avec le rail, Droite depuis la dernière colonne entre dans le rail au lieu de passer à la rangée suivante. Sans rail, le retour à la ligne reste.
- **Genre.** Les genres écrits en anglais et en français par les agents Plex sont réunis (« Comedy » et « Comédie »), nommés en français et demandés ensemble au serveur. Un genre inconnu garde son nom.
- **Tri.** Titre, date d'ajout, date de sortie, note du public. Hors tri par titre, ni rail ni grande lettre.
- **Retour de la fiche.** L'élément ouvert est relu, donc la coche ou le nombre d'épisodes changent sans recharger la grille.

## Ce qui n'est pas repris

- **Menu latéral** : les onglets en haut sont le choix de la [direction tvOS](../identite/direction-tvos.md).
- **Tuiles de genre colorées** : contraires à la palette « nuit froide ». Le genre passe par une feuille.
- **Onglet « Recommandé »** : l'accueil joue déjà ce rôle.
- **Recherches populaires, liste d'envies, TV en direct, musique** : hors de ce que lucarne est (`docs/identite/identite.md`).

Suites possibles, non commencées : changement de profil Plex Home, rangées de collections mises en avant sur l'accueil.

## À vérifier

- **Rien n'a été essayé sur le serveur de Damien ni sur la clé.** Les points d'API viennent de sources secondaires (python-plexapi) : `GET /library/sections/:id/firstCharacter`, `GET /library/sections/:id/genre`, `genre=<clé>,<clé>`, `sort=addedAt:desc`, `originallyAvailableAt:desc`, `audienceRating:desc`.
- `firstCharacter` respecte-t-il les filtres (`unwatched`, `audioLanguage`, `genre`) ? S'il ne le fait pas, la somme des lettres ne vaut pas le total de la liste et le rail ne s'affiche pas. La grille marche alors comme avant.
- Ordre du serveur : `#` avant A, autres alphabets après Z. À confirmer sur une vraie réponse.
- Fluidité du rail et d'un saut lointain sur la clé, comme la scène `grille-hold` du ticket 09.
- Critère du ticket 09 « lettre T en 6 appuis au plus » : non tenu en appuis simples, puisque le rail avance d'une lettre par appui. À juger touche tenue, sur la clé.

## Tests

`packages/plex/test/browse.test.ts`, `apps/expo/__tests__/Parcourir-test.tsx`, `apps/expo/__tests__/Marques-test.tsx`.
