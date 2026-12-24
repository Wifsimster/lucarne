## But

Aligner `apps/expo` sur les versions attendues par Expo SDK 54. Le socle a gardé plusieurs paquets du SDK 52 du modèle Amazon. Ils s'installent, mais Expo ne les teste pas avec le SDK 54.

## Constat (revue des écrans, 20 octobre 2026)

Versions relevées dans `apps/expo/node_modules/expo/bundledNativeModules.json` (expo 54.0.33) :

| Paquet | Déclaré | Attendu par le SDK 54 | Nature |
|---|---|---|---|
| `expo-font` | ~13.0.0 | ~14.0.11 | natif (Android) |
| `expo-splash-screen` | ~0.29.0 | ~31.0.13 | natif (Android) |
| `expo-constants` | ~17.0.0 | ~18.0.13 | natif (Android) |
| `expo-status-bar` | ~2.0.0 | ~3.0.9 | natif (Android) |
| `expo-system-ui` | ~4.0.0 | ~6.0.9 | natif (Android) |
| `expo-build-properties` | ~0.13.0 | ~1.0.10 | plugin de build Android |
| `react-native-safe-area-context` | ~5.4.0 | ~5.6.0 | natif (Android) |
| `react-native-screens` | ^4.24.0 | ~4.16.0 | natif, version plus récente que l'attendue |
| `react-native` | `react-native-tvos@~0.81.0-0` (installé : 0.81.0-0rc5) | 0.81.5 | une release candidate est installée |

Déjà alignés par la revue, parce qu'ils ne touchent que le web et que l'export web, les tests et les captures Playwright les vérifient : `react-native-web` ~0.21.0, `@expo/metro-runtime` ~6.1.2.

## Pourquoi un ticket à part

Tous les paquets restants embarquent du code natif Android. Le SDK Android n'est pas installé sur codedev, donc rien ne vérifierait ici que `expo prebuild` et `expo run:android` passent encore après la mise à jour. Ce n'est pas sans risque.

## À faire

- Avec le SDK Android (accord de Damien) : `npx expo install --fix` dans `apps/expo`, en gardant l'exclusion de `react-native` (`expo.install.exclude`). Mettre `react-native-tvos` sur la dernière 0.81 stable, pas une rc.
- `yarn check`, puis `yarn dev:android` sur un émulateur Android TV : écran hello, polices Inter, focus par défaut, flèches, OK et Retour.
- Vérifier que `@react-native-tvos/config-tv` 0.0.10, qui déclare `expo ^51` en pair, produit encore la bannière TV. Sinon, le remplacer.

## Preuve attendue

- `npx expo install --check` sans écart.
- `scripts/check.sh` vert, et une capture de l'écran hello sur l'émulateur Android TV.

Dépend du ticket socle et de l'accord pour le SDK Android.
