#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

PACKAGE=ovh.battistella.lucarne
COMPONENT=$PACKAGE.main
VPKG_ARMV7=apps/vega/build/armv7-release/vega_armv7.vpkg
VPKG_X86=apps/vega/build/x86_64-release/vega_x86_64.vpkg
REMOTE_VPKG=/tmp/lucarne-deploy.vpkg
CONNECT_TIMEOUT_S=30
PUSH_TIMEOUT_S=120
INSTALL_TIMEOUT_S=180
LAUNCH_TIMEOUT_S=30

usage() {
  cat >&2 <<USAGE
usage: scripts/deploy.sh <adresse-de-la-cle>|--vvd [--build] [--vpkg <fichier>] [--no-launch]
  --vvd           vise le Vega Virtual Device déjà démarré (vpkg x86_64)
  --build         compile avant d'installer (yarn build:vega)
  --vpkg <fichier> installe ce paquet au lieu de celui de apps/vega/build
  --no-launch     n'arrête ni ne relance l'appli
Met à jour l'appli en gardant ses données (session Plex, identifiant de client) :
jamais de désinstallation, jamais de vega run-app (qui désinstalle d'abord).
USAGE
  exit 2
}

[[ $# -ge 1 ]] || usage
TARGET_ARG=$1
shift
[[ $TARGET_ARG == --vvd || $TARGET_ARG != -* ]] || usage
BUILD=0
LAUNCH=1
VPKG_OVERRIDE=
while [[ $# -gt 0 ]]; do
  case "$1" in
    --build) BUILD=1 ;;
    --no-launch) LAUNCH=0 ;;
    --vpkg)
      [[ $# -ge 2 ]] || usage
      VPKG_OVERRIDE=$2
      shift
      ;;
    *) usage ;;
  esac
  shift
done

if [[ $TARGET_ARG == --vvd ]]; then
  SERIAL=emulator-5554
  VPKG=$VPKG_X86
  CONNECT=0
else
  SERIAL=$TARGET_ARG:5555
  VPKG=$VPKG_ARMV7
  CONNECT=1
fi
[[ -z $VPKG_OVERRIDE ]] || VPKG=$VPKG_OVERRIDE

step() { printf '\n==> %s\n' "$*"; }
limited() {
  local seconds=$1
  shift
  timeout --kill-after=5 "$seconds" "$@"
}

source ~/vega/env
vda() {
  local seconds=$1
  shift
  limited "$seconds" vega exec vda -s "$SERIAL" "$@"
}

remote_ok() {
  local seconds=$1 command=$2 success=$3 output
  output=$(vda "$seconds" shell "$command; echo rc=\$?") || { echo "échec : $command" >&2; return 1; }
  output=$(tr -d '\r' <<<"$output")
  printf '%s\n' "$output"
  grep -qx 'rc=0' <<<"$output" || { echo "échec (code distant non nul) : $command" >&2; return 1; }
  grep -qE "$success" <<<"$output" || { echo "échec (réponse attendue absente) : $command" >&2; return 1; }
  ! grep -qE 'error|Failed' <<<"$output" || { echo "échec (erreur dans la réponse) : $command" >&2; return 1; }
}

if [[ $BUILD -eq 1 ]]; then
  step "Compilation"
  corepack yarn build:vega </dev/null
fi
[[ -f $VPKG ]] || { echo "$VPKG introuvable (lancer avec --build)" >&2; exit 1; }

if [[ $CONNECT -eq 1 ]]; then
  step "Connexion à la clé"
  limited "$CONNECT_TIMEOUT_S" vega exec vda connect "$SERIAL"
fi

step "Envoi du paquet"
vda "$PUSH_TIMEOUT_S" push "$VPKG" "$REMOTE_VPKG"

step "Installation par-dessus l'existante (vpm install --force, données gardées)"
remote_ok "$INSTALL_TIMEOUT_S" "vpm install $REMOTE_VPKG --force" '\.\.\.success'

if [[ $LAUNCH -eq 1 ]]; then
  step "Relance de l'appli"
  vda "$LAUNCH_TIMEOUT_S" shell vlcm terminate-app --pkg-id "$PACKAGE" || true
  sleep 3
  remote_ok "$LAUNCH_TIMEOUT_S" "vlcm launch-app pkg://$COMPONENT" "Launch URI: pkg://$COMPONENT"
fi

vda "$LAUNCH_TIMEOUT_S" shell vpm info "$PACKAGE" --package | grep -E '^(version|update time)' || true
printf '\ndeploy.sh terminé.\n'
