## But

Avoir une chaîne complète, du code jusqu'à la TV et au navigateur, avant toute fonctionnalité.

## À faire

- Installer le SDK Vega 0.24 sur codedev (`get_vvm.sh`, puis `vega sdk install 0.24.12112` et `vega sdk use 0.24.12112` ; paquets `lz4`, `libpython3.8-dev`, `watchman`, `gnome-keyring`). Environ 20 Go : uniquement après l'accord de Damien.
- Reprendre le monorepo Yarn 4 de `AmazonAppDev/react-native-multi-tv-app-sample` (MIT-0) au commit `b0c17ca` de la PR #132 (SDK 0.24, React Native 0.83). Noter le commit d'origine dans `CLAUDE.md`. Renommer `apps/expo-multi-tv` en `apps/expo` et les paquets `@multi-tv/*` en `@lucarne/*`. Enlever le catalogue de démonstration (`data/moviesData.ts`), Apple TV et les écrans inutiles (Explore, TV).
- `CLAUDE.md` : commandes de build, de test et de déploiement pour les deux apps, Node 22.14+, Yarn par corepack, chemin sans espace, règle « pas de bibliothèque native dans `shared-ui` sans portage `@amazon-devices/*` déclaré dans le Metro de Vega ».
- `packages/shared-ui` consomme `docs/identite/tokens.json` : `src/theme/` est généré à partir des jetons (couleurs, typo, espacements, focus), et les valeurs en ux passent par `scaledPixels`.
- Activer le HLS d'ExoPlayer dans `apps/expo/app.json` (`useExoplayerHls: true`, comme la PR #136 du modèle).
- CI GitHub Actions : `yarn install --immutable`, lint, typecheck et tests des deux apps et de `shared-ui`, plus `npx expo export --platform web`. Les paquets `@amazon-devices/*` sont publics sur npm, cette CI n'a donc pas besoin du SDK. Le modèle n'a pas de CI et la PR #132 signale un typecheck et des tests incomplets : les remettre au vert ici.
- Compiler le `.vpkg` armv7 sur codedev (`yarn build:vega`).
- Script `scripts/deploy.sh` : `vega exec vda connect <ip>:5555`, `install-app`, `launch-app`.
- Relever la RAM de l'appli « hello » sur la clé (`vlcm list`) : la PR #132 désactive le découpage du bundle JS.
- Essayer le Vega Virtual Device en `--no-gui` sur codedev (virtualisation imbriquée, non supportée par Amazon). Noter le résultat sans bloquer dessus.

## Preuve attendue

- CI verte sur la PR.
- Journal de `install-app` et `launch-app` qui se terminent par `success`.
- Photo ou capture de l'écran "hello" sur la TV, prise par Damien, aux couleurs de `tokens.json`.
- Capture du même écran dans le navigateur (`yarn dev:web`).
- Chiffre de RAM relevé sur la clé.

## Bloqué par Damien

- Accord pour installer le SDK sur codedev et accepter la licence "Program Materials" d'Amazon.
- Mode développeur activé avec son compte Amazon Developer : `vega devmode login` puis `vega devmode enable-device --code <6 chiffres>`.
- Numéro de série de la clé enregistré sur le portail développeur, et version de Vega OS de la clé (1.2 minimum).
- Connexion VDA passée en TCP/IP dans les réglages de la clé, et adresse IP de la clé.

Android TV n'est pas dans ce ticket : le SDK Android sur codedev demande un accord à part.

Voir `docs/cadrage.md`, sections 3 et 4.
