# Lucarne

An unofficial Plex client for the Fire TV Stick 4K Select (Vega OS), written in React Native. The same code also runs on Android TV and, for development, in a browser.

The official Plex app on Vega OS felt slow, with laggy navigation and a sluggish remote. Lucarne is a lightweight replacement built for the stick's hardware and remote. The interface is in French only.

> [!NOTE]
> Lucarne is a personal project. It is not affiliated with, endorsed by or supported by Plex or Amazon. It is not on any app store and there is no prebuilt package: you build it and sideload it yourself. You need your own Plex account and server.

## Features

- Sign-in with a code or QR code at plex.tv/link: Lucarne never asks for your password.
- Home with Continue watching, Up next and Recently added.
- Movie and series libraries with genres, sorting, watched filters and an A to Z rail, plus search.
- Direct play when the device supports the file, then remux or transcoding by the server.
- Audio and subtitle selection, remembered for each series.
- Skip intro and credits, next episode.
- Reduced motion and high contrast settings.

## Screens

Captures of the web preview. Titles and artwork come from the Blender Foundation open movies, standing in for a real Plex library.

|                                                                                                            |                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| ![Welcome](docs/captures/readme/hello.jpg)<br>**Welcome**: link lucarne to Plex with a code                | ![Home](docs/captures/readme/accueil.jpg)<br>**Home**: hero, Continue watching, Up next                                      |
| ![Movies](docs/captures/readme/grille.jpg)<br>**Movies**: library grid                                     | ![Search](docs/captures/readme/recherche-resultats.jpg)<br>**Search**: on-screen keyboard, movies and series, watched filter |
| ![Movie page](docs/captures/readme/fiche.jpg)<br>**Movie page**: resume, file, tracks                      | ![Series page](docs/captures/readme/fiche-serie.jpg)<br>**Series page**: seasons and episodes                                |
| ![Episode page](docs/captures/readme/fiche-episode.jpg)<br>**Episode page**                                | ![Audio and subtitles](docs/captures/readme/pistes.jpg)<br>**Audio and subtitles**                                           |
| ![Player](docs/captures/readme/lecteur-episode.jpg)<br>**Player**: runtime, quality being played, end time | ![Scrubbing](docs/captures/readme/lecteur-defilement.jpg)<br>**Fast forward and rewind** with the remote                     |
| ![Settings](docs/captures/readme/reglages.jpg)<br>**Settings**: reduced motion, high contrast              |                                                                                                                              |

Artwork: _Big Buck Bunny_, _Sintel_ and _Tears of Steel_ © Blender Foundation, [blender.org](https://www.blender.org), licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), via Wikimedia Commons.

## Platform status

| Platform         | Status                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Vega OS          | Main target. Builds, installs and plays on a Fire TV Stick 4K Select, with adaptive quality when the server transcodes.      |
| Android TV       | Works in automated tests. MKV playback and server streams are recent and not yet confirmed on a device. No adaptive quality. |
| Web (local only) | For development. Demo previews work without a server. Browser access to a real Plex server has not been tested.              |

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

For Android TV, install the Android SDK, connect a device or start an emulator, then run `yarn dev:android`.

## Privacy

Lucarne talks to plex.tv and to your Plex server. It has no analytics and no backend of its own. Your Plex token is stored on the device and removed when you sign out.

## Development

`yarn check` runs the whole suite: lint, formatting, type checks, tests and the web export. The project documentation is in French:

- [CLAUDE.md](CLAUDE.md): commands, architecture and repository rules, also read by the AI coding agents that write much of this code.
- [docs/cadrage.md](docs/cadrage.md): scope, technical choices and risks.
- [docs/tickets/](docs/tickets/): planned and completed work.

Commits follow Conventional Commits. Each change goes through a pull request with green CI, and semantic-release publishes a [release](https://github.com/Wifsimster/lucarne/releases) with notes when a `feat`, `fix` or `perf` reaches `main`.

Never put a Plex token, a server address or a device serial number in an issue, a log or a commit.

## Licence

Lucarne's code is released under the [MIT licence](LICENSE). The project is based on Amazon's [react-native-multi-tv-app-sample](https://github.com/AmazonAppDev/react-native-multi-tv-app-sample) (MIT-0) and embeds the Inter typeface (OFL 1.1): see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Plex is a trademark of Plex, Inc. Fire TV and Vega are trademarks of Amazon.com, Inc. or its affiliates.
