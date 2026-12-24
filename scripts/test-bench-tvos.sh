#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

LIMIT_S=${RESTORE_LIMIT_S:-8}
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" "$WORK/home/vega/sdk/KeplerPerfCLI" "$WORK/appium/node_modules/.bin" "$WORK/bench/scenes" "$WORK/pkg/bundle"

touch "$WORK/home/vega/env" "$WORK/pkg/bundle/index.bundle" "$WORK/pkg/bundle/index.hermes.bundle"
printf '#!/bin/sh\nexit 0\n' > "$WORK/home/vega/sdk/KeplerPerfCLI/trace_processor_shell"
printf '#!/bin/sh\nexit 0\n' > "$WORK/appium/node_modules/.bin/appium"
chmod +x "$WORK/home/vega/sdk/KeplerPerfCLI/trace_processor_shell" "$WORK/appium/node_modules/.bin/appium"
tar cf "$WORK/prod.vpkg" -C "$WORK/pkg" bundle
cp "$WORK/prod.vpkg" "$WORK/bench/scenes/row-plain.vpkg"

cat > "$WORK/bin/vega" <<'STUB'
#!/usr/bin/env bash
echo "$(date +%s.%N) $*" >> "$STUB_LOG"
case "$*" in
  *kpi-visualizer*) exec sleep 300 ;;
  *"vpm install"*) echo "vpm install ...success; rc=0"; echo "rc=0"; exit 0 ;;
  *"vlcm launch-app"*) echo "Launch URI: pkg://ovh.battistella.lucarne.main"; echo "rc=0"; exit 0 ;;
  *shell*) echo "rc=0"; exit 0 ;;
  *) exit 0 ;;
esac
STUB
chmod +x "$WORK/bin/vega"

export STUB_LOG="$WORK/vega.log"
: > "$STUB_LOG"
PATH="$WORK/bin:$PATH" HOME="$WORK/home" BENCH_DIR="$WORK/bench" BENCH_PERF_OUT="$WORK/out" BENCH_APPIUM_PREFIX="$WORK/appium" \
  BENCH_I_HAVE_THE_SLOT=1 bash scripts/bench-tvos.sh perf 192.0.2.1 --restore "$WORK/prod.vpkg" --scene row-plain --skip-build \
  >"$WORK/run.log" 2>&1 &
RUN=$!

for _ in $(seq 1 100); do
  grep -q 'kpi-visualizer' "$STUB_LOG" && break
  sleep 0.2
done
grep -q 'kpi-visualizer' "$STUB_LOG" || { echo "la mesure n'a pas démarré" >&2; cat "$WORK/run.log" >&2; kill "$RUN" 2>/dev/null; exit 1; }

sent=$(date +%s.%N)
kill -TERM "$RUN"
status=0
wait "$RUN" || status=$?
ended=$(date +%s.%N)
elapsed=$(awk -v a="$sent" -v b="$ended" 'BEGIN { printf "%.1f", b - a }')

fail=0
[[ $status -eq 143 ]] || { echo "code de sortie $status au lieu de 143" >&2; fail=1; }
awk -v e="$elapsed" -v l="$LIMIT_S" 'BEGIN { exit !(e <= l) }' || { echo "restauration en $elapsed s, limite $LIMIT_S s" >&2; fail=1; }
restores=$(awk -v s="$sent" '$1 > s && /vpm install/' "$STUB_LOG" | wc -l)
[[ $restores -eq 1 ]] || { echo "$restores restaurations après SIGTERM au lieu d'une" >&2; fail=1; }
! pgrep -f -- "$WORK/out" >/dev/null || { echo "processus de mesure encore vivant" >&2; fail=1; }
grep -q 'Restauration du build de production' "$WORK/run.log" || { echo "message de restauration absent" >&2; fail=1; }
[[ $fail -eq 0 ]] || { cat "$WORK/run.log" >&2; exit 1; }
echo "bench-tvos.sh : SIGTERM pendant la mesure, production restaurée et sortie en $elapsed s (limite $LIMIT_S s)."
