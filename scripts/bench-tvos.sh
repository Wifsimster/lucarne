#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

PACKAGE=ovh.battistella.lucarne
COMPONENT=ovh.battistella.lucarne.main
BENCH_DIR=${BENCH_DIR:-apps/vega/build/bench}
BUILT_ARMV7=apps/vega/build/armv7-release/vega_armv7.vpkg
BUILT_X86=apps/vega/build/x86_64-release/vega_x86_64.vpkg
BENCH_VPKG=${BENCH_VPKG:-$BENCH_DIR/vega_armv7_bench.vpkg}
BENCH_X86=$BENCH_DIR/vega_x86_64_bench.vpkg
SCENES_DIR=$BENCH_DIR/scenes
PERF_OUT=${BENCH_PERF_OUT:-/tmp/lucarne-bench-perf-$(date +%Y%m%d-%H%M%S)}
APPIUM_PREFIX=${BENCH_APPIUM_PREFIX:-$HOME/vega/appium-prefix}
ALL_SCENES=(row-plain row-shadow-live row-shadow-png backdrop material-blur-radius material-plex-blur accueil)
HOLD_SCENES=(accueil-hold grille-hold)
KPI_TIMEOUT_S=420
CONNECT_TIMEOUT_S=30
INSTALL_TIMEOUT_S=240
PUSH_TIMEOUT_S=120
LAUNCH_TIMEOUT_S=30
SHELL_TIMEOUT_S=15

SELECTION_FILE=apps/vega/src/bench/selection.bench.ts
BENCH_SCENE=
BENCH_FICHE=0
FICHE_FILE=apps/vega/src/bench/ficheSelection.bench.ts
BENCH_LECTEUR=0
LECTEUR_FILE=apps/vega/src/bench/lecteurSelection.bench.ts

usage() {
  cat >&2 <<USAGE
usage:
  scripts/bench-tvos.sh verify <vpkg>
      vérifie qu'un .vpkg de production ne contient ni le code ni les images de l'écran de mesure
  scripts/bench-tvos.sh build [--fiche | --lecteur | --scene <id>]
      --lecteur remplace l'écran de mesure par les commandes du lecteur posées sur une image fixe (quatre variantes)
      --fiche remplace l'écran de mesure par l'aperçu de la fiche film (images locales, quatre variantes de couches)
      compile le build de mesure (LUCARNE_BENCH=1) vers $BENCH_VPKG, sans toucher la clé.
      --scene n'embarque qu'une scène, jouée 2 min
  scripts/bench-tvos.sh perf <adresse-de-la-cle> --restore <vpkg-de-production> [--scene <id>]... [--skip-build] [--dry-run]
      une compilation par scène, puis pour chaque scène : installation (vpm install --force), mesure officielle
      de la mémoire (perf kpi-visualizer foreground-memory) et de la fluidité (ui-fluidity, trace Perfetto),
      puis remise du build de production par-dessus. Résultats et tableau dans $PERF_OUT
Cette commande touche la clé : à lancer seulement dans le créneau choisi par Damien, sous /root/vega/with-keyring.sh.
USAGE
  exit 2
}

step() { printf '\n==> %s\n' "$*"; }
CHILD=
await() {
  local status=0
  "$@" &
  CHILD=$!
  wait "$CHILD" || status=$?
  CHILD=
  return "$status"
}
kill_tree() {
  local pid=$1 children child
  children=$(pgrep -P "$pid" 2>/dev/null || true)
  kill "$pid" 2>/dev/null || true
  for child in $children; do kill_tree "$child"; done
}
limited() {
  local seconds=$1
  shift
  await timeout --kill-after=5 "$seconds" "$@"
}

assert_production_vpkg() {
  local vpkg=$1
  [[ -f $vpkg ]] || { echo "$vpkg introuvable" >&2; return 2; }
  local listing files bundle total=0 name
  listing=$(tar tf "$vpkg") || { echo "$vpkg : archive illisible" >&2; return 2; }
  for name in bundle/index.bundle bundle/index.hermes.bundle; do
    grep -qx "$name" <<<"$listing" || { echo "$vpkg : $name absent, ce n'est pas un .vpkg Vega" >&2; return 2; }
    bundle=$(tar xOf "$vpkg" "$name" | grep -ac 'LUCARNE_BENCH') || [[ $? -eq 1 ]] || { echo "$vpkg : $name illisible" >&2; return 2; }
    total=$((total + bundle))
  done
  files=$(grep -c 'src/bench/' <<<"$listing") || [[ $? -eq 1 ]] || return 2
  if [[ $files -gt 0 || $total -gt 0 ]]; then
    echo "$vpkg contient l'écran de mesure ($files fichiers, $total occurrences dans les bundles) : ce n'est pas un build de production." >&2
    return 1
  fi
  echo "$vpkg : aucun élément de l'écran de mesure."
}

build_bench() {
  source ~/vega/env
  step "Build de mesure (LUCARNE_BENCH=1${BENCH_SCENE:+, scène $BENCH_SCENE})"
  rm -f "$SELECTION_FILE" "$FICHE_FILE" "$LECTEUR_FILE"
  if [[ $BENCH_LECTEUR == 1 ]]; then
    printf "export const LECTEUR_ONLY = true;\n" > "$LECTEUR_FILE"
  fi
  if [[ $BENCH_FICHE == 1 ]]; then
    printf "export const FICHE_ONLY = true;\n" > "$FICHE_FILE"
  fi
  if [[ -n $BENCH_SCENE ]]; then
    grep -q "id: '$BENCH_SCENE'" apps/vega/src/bench/plan.ts || { echo "scène inconnue : $BENCH_SCENE" >&2; exit 2; }
    printf "export const SELECTED_SCENE: string | null = '%s';\n" "$BENCH_SCENE" > "$SELECTION_FILE"
  fi
  await env LUCARNE_BENCH=1 corepack yarn build:vega </dev/null || { rm -f "$SELECTION_FILE" "$FICHE_FILE" "$LECTEUR_FILE"; return 1; }
  rm -f "$SELECTION_FILE" "$FICHE_FILE" "$LECTEUR_FILE"
  [[ -f $BUILT_ARMV7 && -f $BUILT_X86 ]] || { echo "$BUILT_ARMV7 ou $BUILT_X86 introuvable" >&2; exit 1; }
  mkdir -p "$BENCH_DIR"
  cp "$BUILT_ARMV7" "$BENCH_VPKG"
  cp "$BUILT_X86" "$BENCH_X86"
  find apps/vega/build -path '*/assets/src/bench*' -delete
  echo "build de mesure : $BENCH_VPKG et $BENCH_X86 (images du bench retirées de apps/vega/build)"
}


[[ $# -ge 1 ]] || usage
MODE=$1
shift
case $MODE in
  verify)
    [[ $# -eq 1 ]] || usage
    assert_production_vpkg "$1"
    exit $?
    ;;
  build)
    if [[ ${1:-} == --fiche ]]; then
      BENCH_FICHE=1
      shift
    fi
    if [[ ${1:-} == --lecteur ]]; then
      BENCH_LECTEUR=1
      shift
    fi
    if [[ ${1:-} == --scene ]]; then
      [[ $# -eq 2 ]] || usage
      BENCH_SCENE=$2
      shift 2
    fi
    [[ $# -eq 0 ]] || usage
    build_bench
    exit 0
    ;;
  perf) ;;
  *) usage ;;
esac

[[ $# -ge 1 ]] || usage
ADDR=$1
shift
RESTORE=
SKIP_BUILD=0
DRY=0
SCENES=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --restore)
      [[ $# -ge 2 ]] || usage
      RESTORE=$2
      shift
      ;;
    --scene)
      [[ $# -ge 2 ]] || usage
      SCENES+=("$2")
      shift
      ;;
    --skip-build) SKIP_BUILD=1 ;;
    --dry-run) DRY=1 ;;
    *) usage ;;
  esac
  shift
done
[[ -n $RESTORE ]] || { echo "--restore <vpkg-de-production> est obligatoire : le build de mesure ne doit pas rester sur la clé" >&2; usage; }
[[ -f $RESTORE ]] || { echo "$RESTORE introuvable" >&2; exit 2; }
assert_production_vpkg "$RESTORE" || exit 2
[[ ${#SCENES[@]} -gt 0 ]] || SCENES=("${ALL_SCENES[@]}")
for scene in "${SCENES[@]}"; do
  [[ " ${ALL_SCENES[*]} ${HOLD_SCENES[*]} " == *" $scene "* ]] || { echo "scène inconnue : $scene" >&2; exit 2; }
done
[[ $DRY -eq 1 || ${BENCH_I_HAVE_THE_SLOT:-} == 1 ]] || {
  echo "BENCH_I_HAVE_THE_SLOT=1 est requis pour viser la clé : Damien choisit le créneau" >&2
  exit 2
}

TARGET=$ADDR:5555

if [[ $DRY -eq 1 ]]; then
  cat <<PLAN
dry-run, rien n'est lancé.
  scènes           : ${SCENES[*]} ($([[ $SKIP_BUILD -eq 1 ]] && echo paquets réutilisés || echo une compilation par scène))
  clé              : $TARGET
  production       : $RESTORE
  résultats        : $PERF_OUT
  Appium           : $APPIUM_PREFIX
PLAN
  exit 0
fi

source ~/vega/env
export PATH=$APPIUM_PREFIX/node_modules/.bin:$PATH APPIUM_HOME=$APPIUM_PREFIX/home
command -v appium >/dev/null || {
  echo "appium est absent : npm install --prefix $APPIUM_PREFIX appium@2.2.2, puis APPIUM_HOME=$APPIUM_HOME appium driver install --source=npm @amazon-devices/appium-kepler-driver@3.30.0 (voir docs/env-vega.md)" >&2
  exit 1
}
TRACE_PROCESSOR=$(find ~/vega/sdk -path '*KeplerPerfCLI*' -name trace_processor_shell 2>/dev/null | head -1 || true)
[[ -n $TRACE_PROCESSOR ]] || { echo "trace_processor_shell du SDK Vega introuvable" >&2; exit 1; }
export TRACE_PROCESSOR

vda() {
  local seconds=$1
  shift
  limited "$seconds" vega exec vda -s "$TARGET" "$@"
}

REMOTE_VPKG=/tmp/lucarne-bench.vpkg
remote_ok() {
  local seconds=$1 command=$2 success=$3 output file
  file=$(mktemp)
  vda "$seconds" shell "$command; echo rc=\$?" >"$file" || { rm -f "$file"; echo "échec : $command" >&2; return 1; }
  output=$(tr -d '\r' <"$file")
  rm -f "$file"
  printf '%s\n' "$output"
  grep -qx 'rc=0' <<<"$output" || { echo "échec (code distant non nul) : $command" >&2; return 1; }
  grep -qE "$success" <<<"$output" || { echo "échec (réponse attendue absente) : $command" >&2; return 1; }
  ! grep -qE 'error|Failed' <<<"$output" || { echo "échec (erreur dans la réponse) : $command" >&2; return 1; }
}

install_over() {
  local vpkg=$1
  vda "$PUSH_TIMEOUT_S" push "$vpkg" "$REMOTE_VPKG" || return 1
  remote_ok "$INSTALL_TIMEOUT_S" "vpm install $REMOTE_VPKG --force" '\.\.\.success' || return 1
  vda "$LAUNCH_TIMEOUT_S" shell vlcm terminate-app --pkg-id "$PACKAGE" || true
  await sleep 3
  remote_ok "$LAUNCH_TIMEOUT_S" "vlcm launch-app pkg://$COMPONENT" "Launch URI: pkg://$COMPONENT"
}

kpi_capture() {
  local command=$1 log=$2
  timeout --kill-after=10 "$KPI_TIMEOUT_S" script -qec "$command" /dev/null </dev/null 2>&1 | grep -v fork_posix > "$log" || true
}

kpi() {
  local dir=$1 kind=$2 command
  shift 2
  command=$(printf '%q ' vega exec perf kpi-visualizer --app-name "$PACKAGE" --device-serial-number "$TARGET" --kpi "$kind" --iterations 1 --output-dir "$dir" "$@")
  mkdir -p "$dir"
  await kpi_capture "$command" "$dir.log"
  tail -n 4 "$dir.log"
}

KEEP_AWAKE_S=20
keep_awake() {
  while :; do
    vda "$SHELL_TIMEOUT_S" shell inputd-cli button_press KEY_UP >/dev/null 2>&1 || true
    sleep "$KEEP_AWAKE_S" &
    wait $!
  done
}

INSTALLED=0
CLEANED=0
AWAKE_PID=
STREAM_PID=
restore_production() {
  [[ $INSTALLED -eq 1 ]] || return 0
  INSTALLED=0
  step "Restauration du build de production par-dessus : $RESTORE (vpm install --force, données gardées)"
  if ! install_over "$RESTORE"; then
    printf '\n!!! RESTAURATION RATÉE : la clé porte encore un build de mesure !!!\n!!! à refaire à la main : bash scripts/deploy.sh %s --vpkg %s\n\n' "$ADDR" "$RESTORE" >&2
    return 1
  fi
}

stop_background() {
  [[ -z $CHILD ]] || kill_tree "$CHILD"
  CHILD=
  [[ -z $AWAKE_PID ]] || kill_tree "$AWAKE_PID"
  AWAKE_PID=
  [[ -z $STREAM_PID ]] || kill_tree "$STREAM_PID"
  STREAM_PID=
}

cleanup() {
  local status=$?
  trap - EXIT INT TERM
  if [[ $CLEANED -eq 1 ]]; then exit "$status"; fi
  CLEANED=1
  stop_background
  restore_production || status=1
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir -p "$SCENES_DIR"
for scene in "${SCENES[@]}"; do
  if [[ $SKIP_BUILD -eq 1 && -f $SCENES_DIR/$scene.vpkg ]]; then continue; fi
  BENCH_SCENE=$scene
  build_bench
  cp "$BENCH_VPKG" "$SCENES_DIR/$scene.vpkg"
done

step "Connexion à la clé"
limited "$CONNECT_TIMEOUT_S" vega exec vda connect "$TARGET"

mkdir -p "$PERF_OUT"
step "Touche KEY_UP toutes les ${KEEP_AWAKE_S} s (inputd-cli) pour que l'économiseur d'écran ne reprenne pas l'écran"
keep_awake &
AWAKE_PID=$!
for scene in "${SCENES[@]}"; do
  step "Scène $scene : installation"
  INSTALLED=1
  install_over "$SCENES_DIR/$scene.vpkg"
  mkdir -p "$PERF_OUT/$scene"
  timeout --kill-after=5 "$((KPI_TIMEOUT_S * 2))" vega exec vda -s "$TARGET" shell loggingctl log -v "$PACKAGE" -f > "$PERF_OUT/$scene/journal.stream" 2>/dev/null &
  STREAM_PID=$!
  step "Scène $scene : mémoire (foreground-memory)"
  kpi "$PERF_OUT/$scene/mem" foreground-memory
  step "Scène $scene : fluidité (ui-fluidity)"
  kpi "$PERF_OUT/$scene/fluid" ui-fluidity --test-scenario "$PWD/scripts/bench-tvos-scenario.py"
  kill_tree "$STREAM_PID"
  grep -o 'LUCARNE_BENCH {.*}' "$PERF_OUT/$scene/journal.stream" | sed 's/^LUCARNE_BENCH //' | awk '!seen[$0]++' > "$PERF_OUT/$scene/journal.log" || true
done

stop_background
restore_production || exit 1

step "Tableau pour docs/env-vega.md"
node scripts/bench-tvos-table.mjs "$PERF_OUT" "${SCENES[@]}"
printf '\nbench-tvos.sh terminé.\n'
