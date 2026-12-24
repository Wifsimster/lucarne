#!/usr/bin/env bash
# Vérification complète du dépôt. Tient lieu de CI tant que lucarne n'a pas de dépôt distant :
# à lancer avant chaque merge dans main (le hook pre-push la lance aussi).
# Aucune étape n'a besoin du SDK Vega ni du SDK Android.
set -euo pipefail
cd "$(dirname "$0")/.."

export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
yarn() { corepack yarn "$@"; }
step() { printf '\n==> %s\n' "$*"; }

step "Dépendances (yarn install --immutable)"
yarn install --immutable

step "Thème à jour avec docs/identite/"
yarn workspace @lucarne/shared-ui theme:check

step "Lint (oxlint) et format (Prettier)"
yarn lint
yarn prettier --check "**/*.{ts,tsx,js,mjs}"

step "Typecheck : apps/expo, apps/vega, shared-ui (chaînes Expo et Vega), plex"
yarn workspace @lucarne/expo typecheck
yarn workspace @lucarne/vega typecheck
yarn workspace @lucarne/shared-ui typecheck
yarn workspace @lucarne/plex typecheck

step "Tests : plex"
yarn workspace @lucarne/plex test

step "Tests : shared-ui"
yarn workspace @lucarne/shared-ui test

step "Tests : apps/expo"
yarn workspace @lucarne/expo test --ci

step "Tests : apps/vega"
yarn workspace @lucarne/vega test --ci

step "Scripts : tableau de mesure (choix de la surface) et numéro de version"
node --test 'scripts/__tests__/*.test.mjs'

step "Script de mesure : restauration sur SIGTERM (clé simulée)"
bash scripts/test-bench-tvos.sh

step "Export web (expo export --platform web)"
yarn workspace @lucarne/expo export:web

printf '\ncheck.sh : tout est vert.\n'
