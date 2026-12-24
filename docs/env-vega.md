# Environnement Vega sur codedev

Installé le 2026-10-20 avec l'accord de Damien (« tu as mon accord pour vega sur codedev », 06:50 UTC). Machine : codedev, Ubuntu 24.04.5, utilisateur `root`, Node 24.21, Yarn 4.5.0 par corepack.

Rien n'a été fait sur la clé Fire TV : pas de mode développeur, pas de VDA, pas de déploiement.

## Versions installées

| Élément | Version | Chemin |
|---|---|---|
| Vega CLI | 1.4.5 | `/root/vega/bin/vega` (liens `kepler` et `vvman` vers `vega`) |
| SDK Vega | 0.24.12112 (la plus récente du canal `main` le 2026-10-20, publiée le 21 septembre 2026) | `/root/vega/sdk/vega-sdk/main/0.24.12112` |
| Vega Virtual Device (VVD) | livré avec le SDK | `/root/vega/sdk/vega-sdk/main/0.24.12112/vvd` |
| Vega Device Adapter (`vda`) | 2.6+3d072013 | dans le SDK, via `vega exec vda` |

Place occupée : 6,7 Go dans `/root/vega` (SDK et VVD compris).

Fichiers de configuration :

- `/root/vega/env` : ajoute `/root/vega/bin` au `PATH` et exporte `KEPLER_SDK_PATH`.
- `/root/vega/config.json` : répertoire des SDK et version par défaut.
- `~/.bashrc` et `~/.profile` : l'installeur a ajouté deux lignes à la fin de chacun :

  ```sh
  #Vega CLI
  source "/root/vega/env"
  ```

Dans un shell non interactif (agent, script), charger l'environnement à la main : `source ~/vega/env`.

## Installeur

Source : la page officielle [Install the Vega Developer Tools (0.24)](https://developer.amazon.com/docs/vega/0.24/install-vega-sdk), qui donne la commande `curl -fsSL https://sdk-installer.vega.labcollab.net/get_vvm.sh | bash`. Le script a été téléchargé puis lu avant exécution. Il porte l'en-tête de copyright Amazon et la licence "Program Materials". SHA-256 du script exécuté :

```
0e5386581e5cf518202687213dd26d1b35e70242d1bd190cdea7096a99476ae0  get_vvm.sh
```

Le script n'appelle pas `sudo` et n'installe aucun paquet système. Il accepte des variables d'environnement pour le mode non interactif : `NONINTERACTIVE=true`, `SKIP_SDK_INSTALL=true`, `VEGA_SDK_VERSION=<version>`, `LOG_FILE=<chemin>`.

Commandes lancées :

```sh
curl -fsSL https://sdk-installer.vega.labcollab.net/get_vvm.sh -o get_vvm.sh
NONINTERACTIVE=true SKIP_SDK_INSTALL=true nice -n 10 bash ./get_vvm.sh   # CLI seule
source ~/vega/env
vega sdk list-remote                                                    # 0.24.12112 [LATEST]
nice -n 10 vega sdk install 0.24.12112                                  # devient la version par défaut
NONINTERACTIVE=true nice -n 10 bash ./get_vvm.sh                        # 2e passage : écrit KEPLER_SDK_PATH dans ~/vega/env
```

Aucune connexion au compte Amazon n'est nécessaire pour l'installation ni pour la compilation. VS Code n'est pas installé, donc l'extension Vega Studio ne l'est pas non plus.

## Paquets système ajoutés

Commande de la doc officielle, avec un écart : `add-apt-repository` échoue sur codedev (`CERTIFICATE_VERIFY_FAILED` en Python vers `api.launchpad.net`, à cause du proxy de sortie). Le PPA a donc été ajouté à la main, avec le même résultat :

```sh
apt-get install -y --no-install-recommends lz4
# PPA deadsnakes (clé F23C5A6CF475977595C89F51BA6932366A755776, lue sur Launchpad puis keyserver.ubuntu.com)
curl -fsS "https://keyserver.ubuntu.com/pks/lookup?op=get&options=mr&search=0xF23C5A6CF475977595C89F51BA6932366A755776" \
  | gpg --dearmor > /etc/apt/keyrings/deadsnakes-ubuntu-ppa.gpg
cat > /etc/apt/sources.list.d/deadsnakes-ubuntu-ppa-noble.sources <<'EOF'
Types: deb
URIs: https://ppa.launchpadcontent.net/deadsnakes/ppa/ubuntu/
Suites: noble
Components: main
Signed-By: /etc/apt/keyrings/deadsnakes-ubuntu-ppa.gpg
EOF
apt-get update
apt-get install -y --no-install-recommends libpython3.8-dev watchman gnome-keyring
```

PPA ajouté : `ppa:deadsnakes/ppa` (fichiers `/etc/apt/sources.list.d/deadsnakes-ubuntu-ppa-noble.sources` et `/etc/apt/keyrings/deadsnakes-ubuntu-ppa.gpg`).

Paquets demandés (5) : `lz4` 1.9.4, `libpython3.8-dev` 3.8.20-1+noble1 (deadsnakes), `watchman` 4.9.0, `gnome-keyring` 46.1. `software-properties-common` était déjà là ; l'appel apt n'a rien changé.

Les 24 paquets nouveaux (diff `dpkg-query` avant et après) :

```
gcr gcr4 gnome-keyring libgck-1-0 libgck-2-2 libgcr-4-4 libgcr-base-3-1
libgcr-ui-3-1 libgraphene-1.0-0 libgtk-4-1 libgtk-4-common libnsl2 libpcre3
libpython3.8 libpython3.8-dev libpython3.8-minimal libpython3.8-stdlib
libsecret-1-0 libsecret-common lz4 p11-kit p11-kit-modules pinentry-gnome3
watchman
```

Rien d'autre au niveau système. KVM était déjà là (`/dev/kvm`).

## Vérification

```sh
source ~/vega/env
vega --version
# Active SDK Version: 0.24.12112
# Vega CLI Version: 1.4.5
kepler --version          # même sortie (lien vers vega)
vega sdk list-installed   # → 0.24.12112 - Active SDK Version
```

### Compilation

Sur lucarne (commit `ecbf155`, branche `feat/socle`, dans une worktree à part) :

```sh
corepack yarn install
CI=true nice -n 10 yarn build:vega </dev/null
```

Résultat le 2026-10-20 : code de sortie 0 en 23 s, `manifest validation found 0 errors`, trois paquets :

```
apps/vega/build/armv7-release/vega_armv7.vpkg       (480 266 octets, pour la clé)
apps/vega/build/aarch64-release/vega_aarch64.vpkg   (480 166 octets)
apps/vega/build/x86_64-release/vega_x86_64.vpkg     (480 118 octets, pour le VVD)
```

Le modèle `AmazonAppDev/react-native-multi-tv-app-sample` (commit `d435082`) compile lui aussi : trois `.vpkg` en 20 s.

**Piège.** Lancé avec une entrée standard ouverte (un pipe qui ne se ferme pas), `react-native build-vega` produit les `.vpkg`, écrit `build-kepler completed`, puis ne rend pas la main. Dans un agent ou un script, toujours rediriger l'entrée : `</dev/null`.

### Vega Virtual Device

La virtualisation imbriquée fonctionne sur codedev, alors qu'Amazon ne la supporte pas. Utiliser `scripts/vvd.sh`, pas `vega virtual-device start` à la main (voir plus bas pourquoi) :

```sh
scripts/vvd.sh start      # unité systemd lucarne-vvd, attend la fin du démarrage du système invité (environ 2 min)
scripts/vvd.sh status
scripts/deploy.sh --vvd --build
scripts/vvd-screenshot.sh /tmp/lucarne.png
scripts/vvd.sh stop
```

Chaque commande `vega` passe par `/root/vega/with-keyring.sh`. Le VVD occupe environ 5 Go de RAM et 1,5 cœur : l'arrêter après usage, la Gateway OpenClaw en occupe déjà 3 à 5 sur les 13 de la machine.

**Pourquoi le VVD s'arrêtait après « Virtual device ready » (constat du 2026-11-08).** L'émulateur est un processus enfant de l'appel qui l'a lancé : quand la commande d'exécution de l'agent se termine, il reçoit le signal d'arrêt (le journal de l'émulateur écrit « Wait for emulator … 20 seconds to shutdown gracefully before kill ») et `virtual-device status` rend `"running":false`. Lancé dans une unité systemd transitoire (`systemd-run --unit=lucarne-vvd`), il survit aux appels suivants. L'unité a besoin de `HOME=/root` : sans lui, `vega` répond « No SDK installed or configured ».

Deuxième piège : « Virtual device ready » arrive environ 15 s après le lancement, mais le système invité n'a alors que quelques secondes d'existence. `vda shell` répond « No running instances of com.amazon.dev.shell.service » ou `vpm install` échoue (`code distant non nul`) pendant la première minute. `scripts/vvd.sh start` attend donc que le shell réponde et que l'invité ait plus de 100 s de fonctionnement avant de rendre la main. Un `vda shell` qui ne répond plus un moment après un déploiement se rétablit seul en une ou deux minutes (le système invité sature la RAM).

**Capture d'écran.** `scripts/vvd-screenshot.sh <sortie.png>` envoie `screenrecord screenshot` à la console de l'émulateur (port 5554, jeton dans `~/.emulator_console_auth_token`) et copie le PNG 1920×1080. Il refuse une image toute noire. Ce qui ne marche pas, mesuré :

| Essai | Résultat |
|---|---|
| `--no-gui --no-gl-accel` (réglage d'origine) | écran invité noir : capture de la console et `screendump` QMP noires |
| `--no-gui --gl-accel` | noire aussi |
| `--gui --no-gl-accel` sur Xvfb | fenêtre de l'écran noire |
| `screenshooter` dans le VVD (`vda shell`, utilisateur `app_user`) | « creating a buffer file … Permission denied » (même erreur que sur la clé, `/run/user/108` n'existe pas) |
| **`--gui --gl-accel` sur Xvfb, capture par la console** | **image correcte** : c'est ce que fait `vvd.sh` |

`vvd.sh` démarre donc un Xvfb `:97` (1920×1080) dans l'unité, lance `vega virtual-device start --gui --gl-accel` dessus, et clique 25 s plus tard sur le bouton OK de la boîte « Emulator is running using nested virtualization » (sans clic, la fenêtre reste bloquée). Pour voir l'écran de l'hôte virtuel en plus : `DISPLAY=:97 import -window root x.png` (montre aussi la télécommande de l'émulateur).

**Différences avec la clé.** Rendu logiciel (Mesa llvmpipe / SwiftShader) : plus lent, animations saccadées, aucune mesure de performance valable ; pas de décodage vidéo matériel (la lecture HLS ne dit rien de la clé) ; CPU x86_64 (`vega_x86_64.vpkg`) contre armv7 sur la clé ; 4 Go de RAM (`hw.ramSize`) ; écran 1920×1080 fixe ; clavier de l'hôte et télécommande de l'émulateur à la place de la télécommande (F1 accueil, F2 menu, Échap retour). Le VVD sert à vérifier la mise en page, le focus et les parcours, pas la fluidité ni la lecture. La clé, elle, ne permet aucune capture (mode développeur, `app_user` : `screenshooter` échoue sur « Permission denied », `gwsi-tool-screenshooter2` sur « mempipe post-processing failed »).

Le noyau note `kvm: SMP vm created on host with unstable TSC` sans conséquence visible.

### Mettre à jour l'appli sans perdre la session Plex

Constat du 2026-11-07 : une nouvelle version installée par-dessus l'ancienne avec `vega run-app <vpkg> ovh.battistella.lucarne.main -d <clé>` avait fait perdre la session Plex et l'identifiant de client (AsyncStorage vide), alors que `version = "0.1.0"` n'avait pas changé.

**Cause : `vega run-app` désinstalle le paquet avant de l'installer, quelle que soit la version.** Les données de l'appli partent avec la désinstallation. Preuve, sur le Vega Virtual Device (VVD) de codedev, avec une sonde jetable (une clé AsyncStorage écrite au premier lancement, relue à chaque lancement) et `vpm monitor-installer` ouvert pendant les commandes :

| Cas | Événements du gestionnaire de paquets | Clé après relance |
|---|---|---|
| installation neuve (`vpm uninstall`, puis `run-app` 0.9.0) | installation | écrite (premier lancement) |
| arrêt puis relance (`vlcm terminate-app`, `vlcm launch-app`) | aucun | **gardée** |
| `run-app` du même paquet 0.9.0 | `UNINSTALL_COMPLETED`, puis `INSTALLATION_COMPLETED` | **perdue** |
| `run-app` de 0.9.1 (version augmentée) | `UNINSTALL_COMPLETED`, puis `INSTALLATION_COMPLETED` | **perdue** |
| `vpm install` de 0.9.1 déjà là, avec `--force` | installation seule | **gardée** |
| `vpm install` de 0.9.1 déjà là, sans `--force` | installation seule | **gardée** |
| `vpm install` de 0.9.2 (version augmentée) | installation seule | **gardée** |
| `vpm install` de 0.9.0 (version plus ancienne) | installation seule | **gardée** |
| `vpm install` de 0.9.2 avec `--force` sur 0.9.0 | installation seule | **gardée** |

Réponses aux questions :

- **`run-app` désinstalle-t-il avant d'installer ?** Oui, à chaque fois (deux événements `Uninstall…` suivis d'un `Install…` dans le moniteur, pour la même version comme pour une version augmentée).
- **Garder `version = "0.1.0"` force-t-il une installation propre ?** Non, ce n'est pas la version qui décide : augmenter la version ne change rien avec `run-app` (données perdues), et ne change rien non plus avec `vpm install` (données gardées).
- **Mode mise à jour qui garde les données ?** Oui : `vpm install <vpkg>` sur la cible, après `vda push` (`vega exec vda -s <cible> push <vpkg> /tmp/x.vpkg`, puis `vega exec vda -s <cible> shell vpm install /tmp/x.vpkg`) met à jour sur place. `--force` n'est pas nécessaire pour y arriver, mais il ne gêne pas ; il ne faut pas de hausse de version. `vpm install` n'arrête ni ne relance l'appli : `vlcm terminate-app --pkg-id`, puis `vlcm launch-app pkg://<id>.main`. `vega device install-app` et `vega run-app` n'ont pas été éprouvés séparément : `run-app` est le cas qui désinstalle ; `install-app` n'a pas été testé.
- **Où vit AsyncStorage sur Vega ?** Pas trouvé : le shell `vda` ne voit pas le répertoire de données de l'appli (`/data` est vide, `grep` de la clé sur `/var/lib`, `/data`, `/scratch` ne trouve rien, aucun répertoire nommé d'après le paquet). Les fichiers du paquet sont dans `/var/lib/pkgmgrd/packages/ovh.battistella.lucarne` ; les données, elles, sont hors de portée du shell (probablement dans le bac à sable de l'appli). Ce qui est établi par l'expérience : elles survivent à un arrêt, à une relance et à `vpm install`, et partent avec `vpm uninstall` (donc avec `run-app`).

**Codes de sortie de `vda shell` (VVD, essai du 2026-11-08).** Ils ne sont pas fiables :

| Commande | Code rendu à l'hôte | Sortie |
|---|---|---|
| `shell false` | 1 | |
| `shell true` | **1** (devrait être 0) | |
| `shell "false; echo rc=\$?"` | 0 | `rc=0` |
| `shell "sh -c 'exit 7'; echo rc=\$?"` | 0 | `rc=0` |
| `shell "ls /nonexistent; echo rc=\$?"` | 0 | message d'erreur puis `rc=0` |
| `shell "vpm install <fichier corrompu> --force"` | 253 | `...error (Package extraction failure)` |
| `shell "vpm install <fichier corrompu> --force; echo rc=\$?"` | 0 | `...error (Package extraction failure)` puis `rc=0` |
| `shell "vlcm launch-app pkg://inexistant.main; echo rc=\$?"` | 0 | `CLI: Failed to launch (-1): …` puis `rc=0` |

Le `$?` distant vaut toujours 0 (même après `exit 7`), et le code hôte de `shell true` est 1 : ni l'un ni l'autre ne dit si la commande a réussi. Ce qui fait foi, c'est le texte : `vpm install` écrit `...success` ou `...error (<raison>)`, `vlcm launch-app` écrit `CLI: Launch URI: pkg://…` ou `CLI: Failed to launch`. `scripts/deploy.sh` ajoute quand même `; echo rc=$?` et exige `rc=0`, mais exige aussi le texte de réussite et refuse tout `error` ou `Failed` dans la réponse.

À retenir : pour changer de build sur la clé en gardant la session, utiliser `scripts/deploy.sh`, jamais `vega run-app`. `scripts/spike-run.sh` (branche `spike/lecture`) désinstalle volontairement, et efface donc la session.

Limites : essais faits sur le VVD (x86_64, Vega 0.24.12112), pas sur la clé. Une mise à jour avec un `manifest.toml` qui change de modules ou de privilèges n'a pas été essayée. Le gestionnaire de paquets de la clé réelle peut se comporter autrement : `scripts/deploy.sh` affiche la version installée à la fin pour le vérifier, et le premier essai sur la clé devra confirmer que la session est gardée.

```sh
scripts/deploy.sh <adresse de la clé> --build     # compile, installe par-dessus, relance
scripts/deploy.sh --vvd --build                   # même chose sur le Vega Virtual Device
```

### Points connus

- `vega sdk install` affiche `Failed to pre-warm dependencies` : `KeplerPerfCLI` (outil de mesure de performance) cherche `libjpeg.so.62`, absent. Sans effet sur la compilation ni sur le VVD. Si l'outil de performance devient nécessaire, il faudra `libjpeg-turbo8` ou équivalent, avec un nouvel accord.
- Le SDK envoie de la télémétrie par défaut (démon `/root/vega/telemetry/telemetry`). Désactivation : [doc Amazon](https://developer.amazon.com/docs/vega/latest/telemetry.html). Rien n'a été changé.
- Le VVD crée `/root/.android/modem-nv-ram-5554` et `/tmp/android-root`.
- `gnome-keyring-daemon --components=secrets` tourne depuis l'installation. Il gardera sans doute les identifiants de `vega devmode login` (non vérifié).

## Mode développeur de la clé (à faire par Damien)

Pas encore fait. Les commandes demandent le compte Amazon Developer et le code affiché sur la TV :

```sh
ssh codedev
source ~/vega/env
vega devmode login                         # affiche une URL et un code : les ouvrir dans le navigateur, se connecter
# Sur la clé : Réglages, 7 appuis pour faire apparaître le menu développeur, puis noter le code de validation
vega devmode enable-device --code <CODE>   # la clé redémarre
```

Ensuite seulement : VDA en TCP/IP dans les réglages développeur de la clé, puis `scripts/deploy.sh <ip-clé> --build` (ticket 01-socle). Pas de `vega run-app` sur la clé : il désinstalle d'abord et efface la session Plex (voir plus haut).

## Désinstallation complète

Dans l'ordre, en `root` sur codedev :

```sh
# 1. Arrêter le VVD et le démon de télémétrie
source ~/vega/env
vega virtual-device stop
vega devmode logout            # seulement si Damien s'est connecté
pkill -f /root/vega/telemetry/telemetry

# 2. CLI, SDK, VVD, configuration
rm -rf /root/vega /root/.android/modem-nv-ram-5554 /tmp/android-root
rmdir /root/.android 2>/dev/null

# 3. Lignes ajoutées dans les fichiers du shell
# (laisse une ligne vide à la fin de chaque fichier)
sed -i '/^#Vega CLI$/d; \|^source "/root/vega/env"$|d' ~/.bashrc ~/.profile

# 4. Paquets système (les 5 demandés), puis leurs dépendances : relire la simulation avant
apt-get purge -y lz4 libpython3.8-dev watchman gnome-keyring
apt-get autoremove --purge -s     # doit lister uniquement des paquets de la liste des 24 ci-dessus
apt-get autoremove --purge -y

# 5. PPA deadsnakes
rm -f /etc/apt/sources.list.d/deadsnakes-ubuntu-ppa-noble.sources /etc/apt/keyrings/deadsnakes-ubuntu-ppa.gpg
apt-get update
```

Les paquets npm `@amazon-devices/*` restent dans le cache Yarn global ; `yarn cache clean --all` les enlève si besoin.

## Mesure des effets tvOS sur la clé (ticket 07.1)

Écran de mesure caché : `apps/vega/src/bench/`. Il n'existe que dans un build compilé avec `LUCARNE_BENCH=1` (Metro y ajoute les extensions `bench.ts` et `bench.tsx` : `src/bench/index.bench.ts` remplace `src/bench/index.ts`, qui ne donne aucun écran). Le build de production n'en contient ni le code ni les images, ce que `apps/vega/test/bench.spec.ts` vérifie sur la résolution des modules et que `scripts/bench-tvos.sh verify <vpkg>` vérifie sur un paquet (ni fichier `src/bench/`, ni `LUCARNE_BENCH`).

Sept scènes (`scripts/bench-assets.py` fabrique les images, aucune affiche réelle) :

| Scène | Contenu |
|---|---|
| `row-plain` | 6 cartes 384 × 216, focus à 1,10 qui avance toutes les 600 ms, sans ombre (témoin) |
| `row-shadow-live` | même rangée, ombre vivante (`shadowColor`, `shadowOpacity`, `shadowRadius`, `shadowOffset`) |
| `row-shadow-png` | même rangée, ombre PNG pré-calculée sous la carte, agrandie avec elle |
| `backdrop` | image 1280 × 720 en plein écran, deux voiles `experimental_backgroundImage`, fondu enchaîné de 400 ms toutes les 3 s |
| `material-blur-radius` | image 320 × 180 agrandie, `blurRadius` 12, teinte |
| `material-plex-blur` | image 320 × 180 demandée à `/photo/:/transcode` avec `blur=12`, teinte. Sautée sans session Plex |
| `accueil` | l'accueil réel (`MainView`, `HomeContentView`, hero du ticket 07.9) avec des données de test et trois images de fond 1280 × 720 en JPEG (`accueilArt.bench.ts`, généré). La scène se pilote seule : elle envoie des touches au `RemoteControlManager` (`ACCUEIL_CYCLE` dans `plan.ts`, 19 s par cycle) : quatre Haut pour repartir de la barre du haut, puis Bas, Droite, Droite, Gauche, Gauche dans Reprendre (le hero change à chaque arrêt de 2 s), Bas, Droite, Gauche dans À suivre (rangées montées, fond voilé), Bas dans Ajoutés récemment. Une touche `KEY_UP` de maintien d'éveil peut décaler un cycle, le suivant repart d'aplomb. Vérifiée sur le VVD le 2026-11-17 (`docs/captures/accueil-hero/vvd-banc-accueil.png`), pas encore mesurée sur la clé |

Scène hors plan, la feuille Audio et sous-titres (`TracksSheet`) avec de fausses pistes (`pistes.bench.tsx`, données synthétiques) : 5 audio et 5 sous-titres pendant 24 s, puis 14 et 14 avec une touche Bas toutes les 900 ms jusqu'à la dernière piste. Elle se choisit par `printf "export const PISTES_ONLY = true;\n" > apps/vega/src/bench/pistesSelection.bench.ts` avant `LUCARNE_BENCH=1 corepack yarn build:vega </dev/null`, puis `scripts/deploy.sh --vvd --vpkg apps/vega/build/x86_64-release/vega_x86_64.vpkg` (le fichier est ignoré par git, à supprimer ensuite). Vérifiée sur le VVD le 2026-11-21 (`docs/captures/pistes-vvd/`) : sans `flexBasis` sur la liste, `onLayout` donne une liste de hauteur 0 et une feuille de 115 px (VVD en 960 × 540, `ux` = 0,5) ; avec, la liste fait 260 px, la feuille 375 px, et le focus sur la dernière piste d'une liste de 14 fait défiler (décalage 268 pour un contenu de 528).

`scripts/bench-tvos.sh build --scene <id>` n'embarque qu'une scène, jouée 2 min (fichier `apps/vega/src/bench/selection.bench.ts` généré puis supprimé, ignoré par git, absent de la production). Sans `--scene`, l'écran déroule les sept scènes de suite (168 s).

### Ce qui ne marche pas sur la clé

- **Cadence d'images mesurée dans l'appli** : `requestAnimationFrame` n'est pas calé sur le vsync sur Vega (environ 3900 i/s relevés sur la clé), le compteur n'a aucun sens et la boucle charge le fil JS. Il est retiré de l'écran de mesure.
- **PSS par `vda shell`** (`/proc` de l'appli) : invisible depuis le bac à sable de `vda shell`, zéro relevé. Retiré du script.
- **`perf memory-monitor`** : colonne PSS à −1 (il ne suit pas l'appli) et il attend une touche dans un terminal.
- **Analyseur de `perf kpi-visualizer ui-fluidity`** : il télécharge bien la trace Perfetto mais échoue ensuite (`Failed to load and parse trace json file ... 'perfetto.protos.TraceSummaryArgs'`), aucun indicateur de fluidité n'est rendu. `bench-tvos-table.mjs` lit donc la trace avec `trace_processor_shell` du SDK (`gwsi_frameTimeline` : `JankyFrame`, `FrameDurationInMsec` ; `gwsi_surfacePresented` : `isFrameDropped`), sur la surface 2D de l'appli.
- **Touches d'Appium** : Appium 2.2.2 sous Node 24 refuse ses propres requêtes (`The property 'Host in options.headers' must match the request authority`), les touches qu'envoie `kpi-visualizer` (`DOWN`) échouent. La session Appium s'ouvre quand même, ce qui suffit à lancer le test.
- **Économiseur d'écran** : sans touche, `com.amazon.screensaver` reprend l'écran une dizaine de secondes après le lancement de l'appli et plus aucune image de l'appli n'est présentée (premier essai invalide). `bench-tvos.sh perf` envoie donc `inputd-cli button_press KEY_UP` toutes les 20 s (l'écran de mesure ignore les touches).
- **PSS de la scène `backdrop`** : `foreground-memory` plante deux fois de suite (`can only concatenate str (not "NoneType") to str`, aucun relevé). Le tableau donne à la place le RSS du processus lu dans la trace (un seul relevé, au démarrage).

### Préparer l'hôte (une fois, sur codedev)

- `apt install libjpeg62` (sinon `vega exec perf` ne démarre pas).
- Appium dans un préfixe isolé, sans toucher au npm global :

```sh
mkdir -p /root/vega/appium-prefix
npm install --prefix /root/vega/appium-prefix appium@2.2.2
APPIUM_HOME=/root/vega/appium-prefix/home PATH=/root/vega/appium-prefix/node_modules/.bin:$PATH \
  appium driver install --source=npm @amazon-devices/appium-kepler-driver@3.30.0
```

L'outil cherche la clé par son numéro de série interne, que `vda` ne connaît pas en Wi-Fi : toujours passer `--device-serial-number <adresse-de-la-cle>:5555` (le script le fait).

### Lancer la mesure

Créneau sur la clé, à lancer par Damien (ou avec son accord), environ 35 min pour les sept scènes (une compilation de 40 s par scène, hors clé, puis 4 min par scène) :

```sh
BENCH_I_HAVE_THE_SLOT=1 /root/vega/with-keyring.sh bash scripts/bench-tvos.sh perf <adresse-de-la-cle> --restore <build-de-production>.vpkg
```

`--scene <id>` (répétable) ne mesure que ces scènes, `--skip-build` réutilise `apps/vega/build/bench/scenes/<id>.vpkg`, `BENCH_PERF_OUT` fixe le dossier des résultats (par défaut `/tmp/lucarne-bench-perf-<date>`). Pour chaque scène : installation par `vpm install --force`, puis `perf kpi-visualizer --kpi foreground-memory` (PSS de l'appli entière, 3 à 5 relevés sur 30 s), puis `--kpi ui-fluidity` avec `scripts/bench-tvos-scenario.py` (attend 50 s sans rien envoyer à l'appli), puis le build de production par-dessus (`--restore` obligatoire, vérifié par `verify`, y compris en `--dry-run`). Le journal `LUCARNE_BENCH` de chaque scène est gardé dans `<scène>/journal.log`.

Installation et restauration passent par `vega exec vda push` puis `vpm install --force` (comme `scripts/deploy.sh`) : le build de mesure a le même identifiant de paquet que la production, `vpm install --force` le remplace sur place et garde les données de l'appli (session Plex, identifiant de client). `vega run-app` désinstalle d'abord, ce qui les efface : le script ne désinstalle jamais rien. `vda shell` ne rend pas le code de sortie de l'appareil : le script reprend la logique de `deploy.sh` (`remote_ok`, `...success` exigé pour `vpm install`, `Launch URI: pkg://` pour `launch-app`). Une restauration ratée affiche `RESTAURATION RATÉE`, sort en code 1 et donne la commande à refaire (`bash scripts/deploy.sh <clé> --vpkg <production>`). Sur SIGTERM ou Ctrl-C, la restauration démarre aussitôt (la mesure en cours est coupée) et peut durer plusieurs minutes (envoi puis `vpm install`, 120 s et 240 s au plus) : ne pas l'interrompre, ni tuer le script de force, sans quoi la clé garde le build de mesure. À la fin normale, la production est restaurée avant la construction du tableau.

Lecture du tableau : « PSS » vient de `foreground-memory` (nombre de relevés entre parenthèses). Les images sont celles que l'appli présente (l'écran ne rend que quand quelque chose bouge, d'où 21 i/s de moyenne pour une animation de 200 ms toutes les 600 ms). Les 8 premières secondes de la dernière session de l'appli sont comptées à part (démarrage, chargement des images), puis le régime établi. « Saccadées » est le drapeau `JankyFrame` de Vega, « perdues » le drapeau `isFrameDropped`, « rendu » la durée `FrameDurationInMsec`.

### Résultats du 8 novembre 2026

Clé Fire TV (carnival, firmware TV Ship/74), build de mesure du commit `5072c6a` plus le réglage de scène, une itération par scène, sauf `backdrop` (deux, la ligne vient de la seconde) et `material-plex-blur` (deux, ligne invalide). « Affiché » : Damien a regardé le premier passage du même jour (07:40, les six scènes à la suite) et a dit « Ombre ok » et que le fond flou semblait correct, sans dire quelle scène il regardait. Ce passage n'envoyait aucune touche et l'économiseur d'écran reprend l'écran une dizaine de secondes après le lancement, alors que les scènes d'ombre commençaient à 33 s et 65 s : ce qu'il a vu ne prouve donc pas qu'une variante précise s'affiche.

| Effet | Affiché | PSS (Mio) | Démarrage (8 premières s) : images / saccadées / rendu max (ms) | Régime établi : images/s | saccadées / total | perdues | rendu p95 / max (ms) |
|---|---|---|---|---|---|---|---|
| `row-plain` (témoin) | non établi | 95 (4 relevés) | 178 / 0 / 32,8 | 21,6 | 2 / 944 | 2 | 17,6 / 33,4 |
| `row-shadow-live` | non établi | 107 (3 relevés) | 176 / 0 / 120,9 | 21,7 | 0 / 953 | 0 | 22,4 / 22,5 |
| `row-shadow-png` | non établi | 95 (4 relevés) | 181 / 1 / 42,3 | 22,1 | 0 / 959 | 0 | 27,1 / 27,3 |
| `backdrop` | non établi | n/d (RSS 99) | 73 / 6 / 63,3 | 8,4 | 28 / 337 | 28 | 64,3 / 64,5 |
| `material-blur-radius` | non établi | 109 (4 relevés) | 181 / 7 / 170,2 | 0 (écran fixe) | 0 / 0 | 0 | n/d |
| `material-plex-blur` | mesure invalide | n/d | 1 / 0 / 28,8 | n/d | n/d | n/d | n/d |

PSS le plus haut : 109 Mio pour l'appli entière, très loin de l'objectif de 400 Mio. Les écarts de PSS entre scènes (de 95 à 109 Mio) viennent d'un seul passage chacune. `backdrop` a été mesuré deux fois pour la fluidité (28 images saccadées sur 336 puis sur 337).

Limites : une seule itération par scène, donc pas d'intervalle de confiance ; les touches `KEY_UP` toutes les 20 s sont des événements d'entrée ignorés par l'écran de mesure ; les images sont synthétiques. `material-plex-blur` : mesure invalide. Dans les deux passages, la surface de l'appli n'a présenté qu'une image pendant toute la trace, démarrage compris, alors qu'une scène normale en présente environ 180 dans ses 8 premières secondes. L'image Plex absente n'est qu'une cause possible : l'appli a pu se figer, ou la capture être fausse. À refaire en regardant l'écran.

### Second passage du 8 novembre 2026 (09:39 à 09:47 UTC)

Même clé et même script corrigé, une scène à la fois pour que Damien la regarde seule à l'écran.

| Effet | Affiché | PSS (Mio) | Démarrage (8 premières s) : images / saccadées / rendu max (ms) | Régime établi : images/s | saccadées / total | perdues | rendu p95 / max (ms) |
|---|---|---|---|---|---|---|---|
| `row-shadow-live` (seule) | oui (vue par Damien, seule à l'écran, 09:46 UTC : « Oui c'est ok ») | 101 (3 relevés) | 176 / 1 / 135,1 | 21,7 | 0 / 952 | 0 | 19,9 / 35,9 |
| `material-plex-blur` (seule) | mesure toujours invalide | 94 | 1 / n/d / n/d | n/d | n/d | n/d | n/d |

`material-plex-blur` : la surface de l'appli n'a de nouveau présenté qu'une image pendant toute la trace. Le journal de la scène montre deux lignes `scene-start` (la seconde environ 91 s après la première, probablement le lancement de `ui-fluidity`) et aucune ligne `scene-end` : la scène ne rend pas ou ne se termine jamais. Cause à chercher au ticket 07.1 (branche `fix/bench-plex-blur`).

### Décisions proposées

Les mesures ne voient pas ce qui est affiché, et ce que Damien a vu ne désigne aucune scène (voir plus haut).

- **Ombre vivante ou PNG (`focus.shadowFallback`)** : **décision : `live`.** `build --scene row-shadow-live` seule sur la clé : l'ombre s'affiche sous la carte qui a le focus (Damien, 8 novembre, 09:46 UTC), 0 image saccadée sur 952 en régime établi, rendu p95 20 ms (18 ms sans ombre), PSS 101 Mio (95 pour le témoin). La seule trace d'un coût est une image de rendu à 135 ms au démarrage de la scène (121 ms au premier passage). Le PNG (`image`) reste codé dans `MediaCard` comme repli : il suffit de remettre le jeton à `image`.
- **Flou de Plex ou `blurRadius`** : `blurRadius` a un coût visible à l'affichage (une image de rendu à 170 ms, 7 saccadées pendant le chargement) et la plus forte mémoire (109 Mio, soit 14 Mio de plus que le témoin). Le flou de Plex n'a pas pu être évalué (voir plus haut). **Recommandation : garder `blurRadius` comme repli sûr, car c'est le seul des deux qui a rendu des images pendant la mesure, et refaire la scène Plex avec un œil sur l'écran avant de la choisir.**
- **Fond avec voiles et fondu enchaîné (`backdrop`)** : seul effet qui perd des images de façon répétée : 28 perdues sur 337, sur environ 14 fondus, soit environ 2 images perdues par fondu de 400 ms. Le fondu reste présenté à environ 60 i/s (environ 24 images par fondu, sur trois tampons) ; les 65 ms sont la durée de rendu de chaque image, pas l'écart entre deux images. **Recommandation : garder les voiles et le fondu enchaîné, dont le coût (environ 2 images perdues par fondu) reste faible ; le remplacer par un changement net seulement si ces à-coups se voient à l'écran.** À reprendre au ticket 07.9 avec une nouvelle mesure.
