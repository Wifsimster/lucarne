# Lucarne

An unofficial Plex client for the Fire TV Stick 4K Select (Vega OS), written in React Native. The same code also runs on Android TV and, for development, in a browser.

The official Plex app on Vega OS felt slow, with laggy navigation and a sluggish remote. Lucarne is a lightweight replacement built for the stick's hardware and remote. The interface is in French only.

> [!NOTE]
> Lucarne is a personal project. It is not affiliated with, endorsed by or supported by Plex or Amazon. It is not on any app store, so you sideload it. Each [release](https://github.com/Wifsimster/lucarne/releases/latest) carries an APK for Android TV; for Vega OS you build the package yourself. You need your own Plex account and server.

## Features

- Sign-in with a code or QR code at plex.tv/link: Lucarne never asks for your password.
- Home with Continue watching, Up next and Recently added.
- One press on OK resumes a movie or plays an episode. Hold OK to open its page instead.
- Movie and series libraries with genres, sorting, watched filters and an A to Z rail, plus search.
- Direct play when the device supports the file, then remux or transcoding by the server.
- Audio and subtitle selection, remembered for each series.
- Resume where you stopped, chapter marks in the progress bar, fast forward and rewind.
- Skip intro and credits, next episode.
- Mark a movie, an episode, a season or a whole series as watched or unwatched.
- Release date of the next episode, for series Plex has a schedule for.
- Settings for credits skipping, autoplay, maximum quality, seek step, reduced motion and high contrast.
- Updates: on Android TV, Lucarne downloads new releases, checks their SHA-256 and installs them itself. On Vega OS it only tells you when one is out.

## Screens

Captures of the web preview. Artwork comes from the Blender Foundation open movies, standing in for a real Plex library; the other titles, episodes and dates are made up.

|                                                                                                             |                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| ![Welcome](docs/captures/readme/hello.jpg)<br>**Welcome**: link lucarne to Plex with a code                 | ![Home](docs/captures/readme/accueil.jpg)<br>**Home**: hero, Continue watching, Up next                                      |
| ![Movies](docs/captures/readme/grille.jpg)<br>**Movies**: watched marks, filters, A to Z rail               | ![Search](docs/captures/readme/recherche-resultats.jpg)<br>**Search**: on-screen keyboard, movies and series, watched filter |
| ![Movie page](docs/captures/readme/fiche.jpg)<br>**Movie page**: resume, file, tracks                       | ![Series page](docs/captures/readme/fiche-serie.jpg)<br>**Series page**: seasons, episodes, next release date                |
| ![Episode page](docs/captures/readme/fiche-episode.jpg)<br>**Episode page**                                 | ![Audio and subtitles](docs/captures/readme/pistes.jpg)<br>**Audio and subtitles**                                           |
| ![Player](docs/captures/readme/lecteur-episode.jpg)<br>**Player**: chapters, quality being played, end time | ![Scrubbing](docs/captures/readme/lecteur-defilement.jpg)<br>**Fast forward and rewind** with the remote                     |
| ![Settings](docs/captures/readme/reglages.jpg)<br>**Settings**: playback, display, updates, app version     |                                                                                                                              |

Artwork: _Big Buck Bunny_ and _Sintel_ © Blender Foundation, [blender.org](https://www.blender.org), licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), via Wikimedia Commons.

## Platform status

| Platform         | Status                                                                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vega OS          | Main target. Builds, installs and plays on a Fire TV Stick 4K Select, with adaptive quality when the server transcodes.                                                            |
| Android TV       | Runs on a real Android 14 projector, signed in to a Plex server. MKV playback, server streams and self-updating are recent and not yet confirmed on a device. No adaptive quality. |
| Web (local only) | For development. Demo previews work without a server. Browser access to a real Plex server has not been tested.                                                                    |

HDR is not supported: HDR files up to 1080p are transcoded to SDR, and 4K HDR files are refused.

## Try it in a browser

You need Node 22.14 or later, Corepack, and a path without spaces.

```sh
git clone https://github.com/Wifsimster/lucarne.git
cd lucarne
corepack enable
yarn install
yarn dev:web
```

Open `http://localhost:8082/?apercu=accueil` for the home screen with demo data. Other previews include `grille`, `fiche-serie`, `lecteur` and `recherche-resultats`.

## Install on a Fire TV Stick (Vega OS)

1. Install the [Vega SDK 0.24](https://developer.amazon.com/docs/vega/0.24/install-vega-sdk) on macOS or Ubuntu. Windows and WSL are not supported by Amazon.
2. Turn on [developer mode](https://developer.amazon.com/docs/vega/0.21/developer-mode) on the stick, which requires an Amazon Developer account. Then allow device connections over TCP/IP in the stick's developer settings.
3. From the repository, after `yarn install`, build and install:

   ```sh
   scripts/deploy.sh <stick-ip-address> --build
   ```

The script expects the SDK environment file at `~/vega/env`. It installs over the existing app and keeps your Plex session. My full setup notes, in French, are in [docs/env-vega.md](docs/env-vega.md).

To update, pull the latest `main` and run the same command.

## Install on Android TV

You need Android 7 or later on an ARM device.

1. Download `lucarne-<version>-androidtv.apk` from the [latest release](https://github.com/Wifsimster/lucarne/releases/latest).
2. Turn on USB or network debugging on the device, then install it:

   ```sh
   adb connect <device-ip-address>
   adb install -r lucarne-<version>-androidtv.apk
   ```

3. For automatic updates, open Réglages (settings) in Lucarne when a new version is offered and choose to install it. Android asks once for permission to install apps from Lucarne. Later versions install when you leave the app.

The APK is signed with Expo's public debug key, so the signature does not prove where a file came from: only install one from this repository's releases.

To build it yourself, install the Android SDK and Java 17, set `ANDROID_HOME`, then run `scripts/build-apk.sh lucarne.apk`. For development, `yarn dev:android` runs on a connected device or emulator.

## Privacy

Lucarne talks to Plex's online services and to your Plex server. On the TV apps it also asks GitHub for the latest release, without sending any identifier; on Android TV, turning off automatic updates in the settings stops the automatic checks. It has no analytics and no backend of its own. Your Plex token is stored on the device and removed when you sign out.

## Development

`yarn check` runs the whole suite: lint, formatting, type checks, tests and the web export. The project documentation is in French:

- [CLAUDE.md](CLAUDE.md): commands, architecture and repository rules, also read by the AI coding agents that write much of this code.
- [docs/cadrage.md](docs/cadrage.md): scope, technical choices and risks.
- [docs/tickets/](docs/tickets/): planned and completed work.

Commits follow Conventional Commits. Each change goes through a pull request with green CI, and semantic-release publishes a [release](https://github.com/Wifsimster/lucarne/releases) with notes and the Android TV APK when a `feat`, `fix` or `perf` reaches `main`.

Never put a Plex token, a server address or a device serial number in an issue, a log or a commit.

## Licence

Lucarne's code is released under the [MIT licence](LICENSE). The project is based on Amazon's [react-native-multi-tv-app-sample](https://github.com/AmazonAppDev/react-native-multi-tv-app-sample) (MIT-0) and embeds the Inter typeface (OFL 1.1): see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Plex is a trademark of Plex, Inc. Fire TV and Vega are trademarks of Amazon.com, Inc. or its affiliates.
