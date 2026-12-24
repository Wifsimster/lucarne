# Cadrage : client Plex pour Fire TV Stick 4K Select (Vega OS)

Rédigé le 18 octobre 2026, révisé le 20 octobre 2026 (base multi-TV, sections 3 à 6). Usage personnel, sans publication sur l'Appstore. La musique est hors périmètre, Plexamp la couvre déjà.

La cible reste la clé sous Vega OS. En bonus, le même client tourne sur Android TV et dans un navigateur, ce qui permet de développer l'interface sans la TV.

## 1. Existant vérifié

L'appli Plex officielle tourne sur Vega OS mais, d'après [l'annonce de Plex](https://forums.plex.tv/t/plex-on-vega-os-devices-amazon-fire-tv-stick-4k-select/932354) du 11 octobre 2025, elle ne lit en direct que du H.264 + AAC jusqu'à 7 Mbit/s et transcode tout le reste. Le forum Plex signale encore en 2026 des écrans noirs et un transcodage forcé en réseau local ([exemple](https://forums.plex.tv/t/persistent-indirect-connection-forced-transcoding-on-vega-os-kepler/942770)). Le matériel fait plus : la [fiche Amazon](https://developer.amazon.com/docs/device-specs/device-specifications-fire-tv-streaming-media-player.html) de l'AFTCA002 annonce H.265 Main 10 en 4K60 (35 Mbit/s), AV1, VP9 et H.264 (30 Mbit/s) en matériel, HDR10, HDR10+ et HLG, sans Dolby Vision. La clé a 1 Go de RAM et un processeur 32 bits.

Aucun client Plex tiers pour Vega OS trouvé le 18 octobre 2026 (GitHub dépôts et code, forum Plex, forum Amazon Developer ; l'Appstore n'a pas pu être fouillé appareil par appareil). Côté Jellyfin, l'appli officielle Vega est "encore au début" ([jellyfin-androidtv#5751](https://github.com/jellyfin/jellyfin-androidtv/issues/5751)) et trois clients communautaires sont en cours : [finloop/react-native-jellyfin-client](https://github.com/finloop/react-native-jellyfin-client) (MIT-0), [looizao/jellyfin-vega-tailnet](https://github.com/looizao/jellyfin-vega-tailnet) (MIT), [JonathanLemes/Jellyfin-Vega-OS](https://github.com/JonathanLemes/Jellyfin-Vega-OS) (GPL-3).

**Verdict.** Rien ne suffit : les clients Jellyfin demanderaient un serveur Jellyfin en plus de Plex. Ils servent de référence de code (pas de copie du dépôt GPL).

## 2. MVP

1. **Connexion par code.** L'appli affiche un code à 4 caractères et un QR vers plex.tv/link (`POST /api/v2/pins`, puis interrogation du PIN). Elle garde le jeton dans son stockage privé. Aucun jeton n'est écrit dans le code ni dans le dépôt.
2. **Choix du serveur.** L'appli lit `/api/v2/resources?includeHttps=1` et garde les connexions HTTPS `*.plex.direct`. Elle préfère la connexion locale, puis distante, puis relais, et teste chacune avec `/identity`, comme sillon.
3. **Accueil.** Trois rangées : Reprendre (`/hubs/continueWatching`), On Deck (`/hubs/home/onDeck`) et Ajoutés récemment.
4. **Bibliothèques et fiche.** Films et séries, avec saisons, épisodes, résumé et choix des pistes audio et sous-titres.
5. **Lecture.** Selon la [doc du lecteur Vega](https://developer.amazon.com/docs/vega/0.21/media-player), le mode URL lit MP4 et MKV ; vidéo H.264, H.265, VP8, VP9, AV1, MPEG-2 ; audio AAC, MP3, AC3, EAC3, AC4, DTS, Opus, FLAC (Dolby et DTS selon la TV ou l'ampli). En direct play, l'appli passe l'URL du fichier quand `decodingInfo()` accepte conteneur et codecs. Sinon (TrueHD, codec refusé, débit trop haut) elle demande à Plex un transcodage HLS (`/video/:/transcode/universal/start.m3u8`), lu en mode MSE. Sur Android TV, ExoPlayer décide avec son propre profil de codecs ; le web ne sert pas aux essais de lecture.
6. **Sous-titres.** Le lecteur accepte SRT, WebVTT, TTML et CEA-608/708, intégrés ou externes ([FAQ média](https://developer.amazon.com/docs/vega/0.21/media-player-faq)). PGS et VobSub n'y figurent pas : Plex les incruste en transcodant.
7. **Reprise.** La lecture reprend à `viewOffset`. L'appli envoie `/:/timeline` toutes les 10 s, à la pause et à l'arrêt, ce qui met à jour la position sur les autres appareils Plex.
8. **Télécommande.** Navigation à la croix directionnelle avec `react-tv-space-navigation` (celle du modèle, sur les trois plateformes), focus visible, touche Retour gérée sur chaque écran, lecture/pause et avance/recul sur le lecteur.

## 3. Architecture

- **Modèle.** Monorepo Yarn 4 parti de [AmazonAppDev/react-native-multi-tv-app-sample](https://github.com/AmazonAppDev/react-native-multi-tv-app-sample) (MIT-0, lu le 20 octobre 2026). Sa branche `main` (commit `d435082`, 4 octobre) fait tourner l'appli Vega sous React Native 0.72 et React 18.2, l'ancien runtime. La PR [#132](https://github.com/AmazonAppDev/react-native-multi-tv-app-sample/pull/132), ouverte et non fusionnée, la passe au SDK 0.24 avec React Native 0.83 et React 19.2, comme `vega-video-sample`. On part de cette PR, figée sur son commit `b0c17ca` (19 octobre), et on revient sur `main` quand elle sera fusionnée.
- **Trois paquets.**

| Paquet | Rôle | Pile |
|---|---|---|
| `apps/vega` | Appli de la clé : point d'entrée, navigateurs, tiroir, `manifest.toml` | SDK Vega 0.24, React Native 0.83, React 19.2, TypeScript 5.8 |
| `apps/expo` (`expo-multi-tv` dans le modèle) | Android TV et web | Expo SDK 54, react-native-tvos 0.81, React 19.1, react-native-video 6.8 (ExoPlayer) |
| `packages/shared-ui` | Écrans, composants, thème, télécommande, lecteur | Code source TypeScript, compilé par le Metro de chaque appli |

- **Ce qui se partage vraiment.** Les écrans (accueil, fiche, réglages), la navigation (React Navigation 7 ; le Metro Vega redirige `@react-navigation/*` vers les portages `@amazon-devices/react-navigation__*`), le thème, `FocusablePressable` et la gestion de la télécommande. Celle-ci a une implémentation par plateforme : `RemoteControlManager.kepler.ts` (`TVEventHandler`), `.android.ts` (react-native-keyevent), `.ios.ts`. Le lecteur est le seul vrai point de divergence : `PlayerScreen.tsx` et `PlayerScreen.vega.tsx`, `VideoPlayer.tsx` et `VideoPlayer.vega.tsx`, `VideoOverlay` en deux versions. `Controls`, `SeekBar` et `ExitButton` restent communs. Les apps ne contiennent presque que leur point d'entrée.
- **Lecteur Vega.** Vérifié dans le modèle : `packages/shared-ui/src/components/player/VideoPlayer.vega.tsx` affiche `KeplerVideoSurfaceView` et `KeplerCaptionsView` de `@amazon-devices/react-native-w3cmedia` (`~2.3.2` dans la PR #132, `~2.1.0` sur `main`). `packages/shared-ui/src/utils/VideoHandler.kepler.ts` pilote le `VideoPlayer` W3C. Il n'utilise que le mode URL (`loadStaticMediaPlayer` : `video.src = uri`, puis `load()`). Il reconnaît `.m3u8`, mais le commentaire dit « Future enhancement: add Shaka player for HLS/DASH ». Le modèle couvre donc le direct play, pas le HLS transcodé. Le mode MSE vient de `vega-video-sample` : `shaka-setup/` (le portage d'Amazon, construit au `postinstall`, en version 4.8.5-r1.2 dans ce modèle ; la doc cite un portage 4.16.13) et `src/w3cmedia/shakaplayer/ShakaPlayer.ts`. Le portage hls.js reste la solution de repli. Ce choix sera fait dans le ticket de spike.
- **Lecteur Android TV et web.** `VideoPlayer.tsx` passe par react-native-video. Sur Android TV, c'est ExoPlayer, qui lit MKV et HEVC lui-même. Le HLS y est coupé dans `app.json` (`useExoplayerHls: false`) : il faut l'activer, comme le propose la PR [#136](https://github.com/AmazonAppDev/react-native-multi-tv-app-sample/pull/136). Dans le navigateur, c'est une balise `<video>` : MP4 H.264, sans HLS hors Safari. Le web sert à l'interface, pas aux essais de lecture.
- **Bibliothèques.** Le modèle n'a ni FlashList ni stockage. `vega-video-sample`, déjà sous React Native 0.83, utilise `@shopify/flash-list` 2.1 tel quel, et AsyncStorage par l'alias `npm:@amazon-devices/react-native-async-storage__async-storage`. On prend AsyncStorage plutôt que react-native-mmkv : le même appel marche sur la clé, sur Android TV et sur le web. Toute bibliothèque native ajoutée à `shared-ui` doit avoir un portage `@amazon-devices/*`, déclaré dans le `metro.config.js` de Vega comme les paquets de navigation.
- **Identité.** `packages/shared-ui/src/theme/` est généré à partir de `docs/identite/tokens.json` et remplace les couleurs du modèle. Les valeurs en ux passent par `scaledPixels` (`src/hooks/useScale.ts`, référence 1920×1080), l'équivalent de `scaleUxToDp()` cité dans les jetons.
- **Couche Plex.** Un paquet `packages/plex`, en TypeScript et basé sur `fetch`, sans dépendance, testé sous Node et utilisé par `shared-ui`. On ne reprend pas pavie : sa dernière version date d'avril 2020, il dépend d'axios 0.19 et se connecte par identifiant et mot de passe. Il n'a ni PIN, ni transcodage, ni timeline.
- **Partage avec sillon.** Sillon est en Kotlin, on ne partage donc pas de code. On porte sa logique, déjà testée : PIN, en-têtes `X-Plex-*`, classement des connexions HTTPS, timeline. On reprend aussi ses réponses JSON de test comme fixtures.
- **Images.** Avec 1 Go de RAM, l'appli demande des affiches déjà redimensionnées par `/photo/:/transcode` et ne charge jamais l'image d'origine.

## 4. Environnement de développement

La base retenue demande le SDK Vega 0.24 (la PR #132 a été vérifiée avec la 0.24.12112), Node.js 22.14 ou plus récent et Yarn 4.5 par corepack. codedev a Node 24.21 et corepack 0.36. Le SDK ne supporte que macOS 10.15+ et Ubuntu 20.04+, avec 20 Go libres d'après la doc 0.21 ([installation 0.24](https://developer.amazon.com/docs/vega/0.24/install-vega-sdk)). Le constructeur de manifeste du SDK échoue si le chemin du dépôt contient une espace ; `/root/jarvis-repos/lucarne` n'en a pas. **WSL n'est pas supporté.** La doc ne le cite pas. Un membre de l'équipe Amazon l'a confirmé sur le forum le 13 mars 2026 ("Windows and WSL are not supported or tested", [fil](https://community.amazondeveloper.com/t/is-it-possible-to-test-a-vega-app-inside-a-virtualbox-machine-running-ubuntu-24/27880)), et le Vega Virtual Device (VVD) n'y tourne pas. Un développeur dit l'utiliser malgré tout, sans support ([fil](https://community.amazondeveloper.com/t/enable-tcpip-mode-through-developer-menu/24802)).

**Mode développeur.** Les 7 appuis dans Réglages font seulement apparaître le menu ; l'activation se termine depuis la CLI (`vega devmode login`, puis `vega devmode enable-device --code <6 chiffres>`) et redémarre la clé ([doc](https://developer.amazon.com/docs/vega/0.21/developer-mode)). Elle reste donc à faire une fois le SDK installé.

**Choix : codedev.** Ubuntu 24.04, 202 Go libres (47 % utilisés, mesuré le 18 octobre : le chiffre de 88 % est périmé), 6 vCPU, 13 Go de RAM, `/dev/kvm`, même réseau local que la clé (à confirmer côté clé). Les agents y compilent et déploient sans toucher au PC de Damien, qui ne sert qu'au navigateur.

- **Installation.** L'installeur `get_vvm.sh` se télécharge sans connexion et a un mode non interactif (repéré dans `looizao/jellyfin-vega-tailnet`, vérifié : script public, en-tête de copyright Amazon, licence "Program Materials"). À confirmer que c'est celui que donne la page officielle après connexion. Paquets en plus : `lz4`, `libpython3.8-dev` (PPA deadsnakes), `watchman`, `gnome-keyring`.
- **VVD.** Il utilise QEMU/KVM. codedev étant une VM, ce serait de la virtualisation imbriquée, qu'Amazon ne supporte pas. On l'essaie en `--no-gui` ; la cible de test reste la vraie clé.
- **Compilation.** `yarn build:vega` lance `react-native build-vega` (`build-kepler` sur `main`).
- **Déploiement.** Le mode VDA passe en TCP/IP depuis les réglages de la Fire TV, sans USB ([annonce du 13 mars 2026](https://community.amazondeveloper.com/t/vda-connection-mode-control/27806)). Puis `vega exec vda connect <ip>:5555`, `kepler device install-app` et `launch-app` avec le `.vpkg` armv7 (la doc mélange les noms `kepler` et `vega` de la CLI).
- **Sans la TV.** `yarn dev:web` sert l'appli web sur codedev (port 8082) ; Damien l'ouvre dans son navigateur. Aucun SDK n'est nécessaire, et la CI tourne de la même façon. Android TV demande en plus le SDK Android et un émulateur ou un boîtier : c'est un bonus, avec son propre accord d'installation.
- **Repli.** Si codedev bloque, un Ubuntu natif (dual boot) sur le PC fixe.

## 5. Risques et inconnues

| Risque | Effet | Parade |
|---|---|---|
| Le lecteur Vega a refusé le HTTP en clair jusqu'à une mise à jour de septembre 2026 ([fil](https://community.amazondeveloper.com/t/shaka-player-fails-with-unknown-error-on-http-video/27667)) | Direct play impossible en `http://192.168.x.x:32400` | HTTPS `*.plex.direct` seulement. Il faut que Pi-hole résolve `*.plex.direct` (protection anti-rebinding) et que les connexions sécurisées de Plex restent sur "Préférées" |
| On ne sait pas si le direct play va plus loin que l'appli Plex (H.264 à 7 Mbit/s) | Pas de gain si la limite vient de Vega et non de l'appli | Spike sur la clé avec un MKV HEVC 4K HDR, un MP4 H.264 et de l'audio EAC3 |
| HDR via MSE/Shaka : pas d'image (bug ouvert, [fil](https://community.amazondeveloper.com/t/shaka-4k-hdr-playback-failing-to-start/28622)) | 4K HDR transcodé illisible | 4K HDR en direct play (mode URL) seulement |
| Le portage hls.js n'a pas d'API CUE | Pas de sous-titres texte en HLS avec hls.js | Shaka et `KeplerCaptionsView` d'abord, sinon incrustation par Plex |
| `vega devmode login` range son jeton dans le trousseau du système ([fil](https://community.amazondeveloper.com/t/failed-to-store-token-in-os-password-management-system/29201)) | Échec en session SSH sans D-Bus | Lancer `dbus-run-session` avec `gnome-keyring` sur codedev, sinon faire l'activation depuis un Ubuntu natif |
| 1 Go de RAM et un seul décodeur sécurisé | Plantages sur les longues listes et à l'enchaînement des épisodes | FlashList, images redimensionnées, `deinitialize()` du lecteur à chaque sortie et en arrière-plan |
| On ignore si une appli installée en mode développeur survit aux mises à jour du système | Réinstallation après une mise à jour | Garder un script de déploiement en une commande |
| La base Vega 0.24 / React Native 0.83 n'existe que dans la PR #132, pas encore fusionnée ; `main` est encore sur React Native 0.72 | Base qui bouge, ou qui reste sur l'ancien runtime | Partir du commit `b0c17ca`, noter son origine dans `CLAUDE.md`, revenir sur `main` après la fusion |
| La PR #132 tient grâce à des contournements : un patch Yarn sur Worklets 1.0.1, W3C Media figé en `2.3.4-rn-83`, découpage du bundle JS désactivé (« at the cost of a larger application bundle ») | Bundle plus gros sur une clé à 1 Go de RAM, casse à la mise à jour d'un paquet Amazon | Mesurer la RAM dès le socle (`vlcm list`), garder le patch, ne monter les paquets `@amazon-devices/*` que dans une PR dédiée |
| Le lecteur Vega du modèle ne lit qu'en mode URL ; le HLS n'y est pas branché | Le transcodage ne marche pas tel quel | Reprendre Shaka de `vega-video-sample` (`shaka-setup/`, `ShakaPlayer.ts`) dans le spike lecture |
| `shared-ui` compile sous deux chaînes : React Native 0.83 et React 19.2 côté Vega, react-native-tvos 0.81 et React 19.1 côté Expo | Une bibliothèque ou une API qui marche d'un côté et casse de l'autre | Pas de bibliothèque native sans portage Vega, typecheck et tests des deux apps en CI |
| Le modèle n'a pas de CI, et la PR #132 indique que son typecheck et ses tests ne passent pas en entier (instantané Jest périmé, erreurs TypeScript dans `shared-ui` déjà présentes sur `main`) | CI rouge dès le départ | Remettre typecheck et tests au vert dans le socle, avant toute fonctionnalité |
| Navigation sur `react-tv-space-navigation` 6.0.0-beta1, une version bêta, à la place de `TVFocusGuideView` | Bugs de focus propres à la bêta | Celle de la PR #132, testée sur Vega ; repli sur `TVFocusGuideView` côté Vega si elle bloque |
| Le manifeste exige Vega OS 1.2 (`IVega_1_2`) | Installation refusée si la clé est restée sur une version antérieure | Lire la version de Vega OS sur la clé avant le socle |
| Sur le web, Plex doit accepter les appels d'une autre origine (CORS), pour plex.tv comme pour le serveur | Connexion impossible depuis le navigateur | À vérifier dans le ticket connexion ; le web reste un outil de dev |

**Bloqué sans Damien.** La création du dépôt (le compte GitHub de codedev ne peut pas créer de dépôt sous `Wifsimster`), le compte Amazon Developer, l'enregistrement du numéro de série de la clé et la lecture de sa version de Vega OS, l'activation du mode développeur avec son code à 6 chiffres, l'accord pour installer environ 20 Go sur codedev et accepter la licence du SDK, le contrôle des réglages Plex et Pi-hole sans rien modifier, et les essais sur la TV. En bonus seulement : l'accord pour installer le SDK Android sur codedev.

## 6. Découpage

Cinq tickets, dans l'ordre. On traite les risques d'abord.

1. Socle : monorepo repris du modèle multi-TV (PR #132), thème tiré de `tokens.json`, CI (typecheck et tests des deux apps, export web), compilation du `.vpkg` sur codedev, "hello" affiché sur la TV et dans le navigateur.
2. Spike lecture sur la clé : direct play HTTPS `plex.direct` (H.264, HEVC 4K HDR, MKV, EAC3, SRT), puis HLS transcodé avec Shaka et hls.js. Il en sort une décision sur le lecteur et un profil de codecs.
3. Connexion Plex par PIN, client API TypeScript et choix de la connexion.
4. Accueil, bibliothèques, fiche et navigation à la télécommande.
5. Lecture complète : décision entre direct play et transcodage, choix des pistes audio et sous-titres, reprise et timeline.
