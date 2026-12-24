## But

Se connecter à Plex depuis la TV sans saisir de mot de passe, et trouver une connexion au serveur qui marche.

## À faire

- Client TypeScript dans `packages/plex`, basé sur `fetch`, sans dépendance, testé sous Node, utilisé par `shared-ui`. Porter la logique de sillon (`data/plex/PlexApi.kt`, `ConnectionSelector.kt`) :
  - en-têtes `X-Plex-Product`, `X-Plex-Client-Identifier` (généré une fois et conservé), `X-Plex-Platform`, `X-Plex-Device` ;
  - `POST https://plex.tv/api/v2/pins`, puis interrogation du PIN jusqu'à l'obtention du jeton ou l'expiration ;
  - `GET /api/v2/resources?includeHttps=1&includeRelay=1`, connexions HTTPS seulement, ordre local, distant, relais, test de chacune par `/identity`.
- Écran de connexion : le code à 4 caractères en grand, un QR vers plex.tv/link (`react-native-qrcode-svg` est supporté), puis le choix du serveur s'il y en a plusieurs.
- Le jeton reste dans le stockage privé de l'appli (AsyncStorage : alias `npm:@amazon-devices/react-native-async-storage__async-storage` sur Vega, paquet standard sur Android TV et le web). Ajouter une action "Se déconnecter".
- Vérifier depuis `yarn dev:web` que plex.tv et le serveur acceptent les appels du navigateur (CORS). Si non, le web reste sans connexion Plex et on le note dans `CLAUDE.md`.
- Reprendre les réponses JSON des tests de sillon comme fixtures.

## Délais réseau

Les appels à plex.tv, corps JSON compris, sont limités à 10 s ; chaque sonde `/identity` est limitée à 4 s. Le délai termine l'attente même si `fetch` ne répond pas à l'annulation sur Android TV : la recherche affiche alors l'erreur réseau avec Réessayer, ou passe à la connexion suivante si une sonde locale reste bloquée.

## Preuve attendue

- Tests unitaires du PIN (succès, expiration), du classement et du choix des connexions, avec CI verte.
- Capture du code PIN sur la TV, puis de l'accueil vide après connexion.
- Résultat du test CORS dans le navigateur.
- `git grep -i token` ne renvoie aucune valeur de jeton.

## Bloqué par Damien

Valider le code sur plex.tv/link avec son compte Plex.

Dépend du ticket socle.
