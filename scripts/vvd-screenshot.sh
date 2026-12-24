#!/usr/bin/env bash
set -euo pipefail

CONSOLE_PORT=${VVD_CONSOLE_PORT:-5554}
TOKEN_FILE=${VVD_TOKEN_FILE:-$HOME/.emulator_console_auth_token}

[[ $# -eq 1 && $1 == *.png ]] || { echo "usage: scripts/vvd-screenshot.sh <sortie.png>" >&2; exit 2; }
OUT=$1
[[ -r $TOKEN_FILE ]] || { echo "jeton de la console introuvable : $TOKEN_FILE (VVD jamais démarré ?)" >&2; exit 1; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

{
  printf 'auth %s\r\n' "$(cat "$TOKEN_FILE")"
  sleep 1
  printf 'screenrecord screenshot %s\r\n' "$TMP"
  sleep 4
  printf 'quit\r\n'
} | timeout 20 nc localhost "$CONSOLE_PORT" >/dev/null || true

SHOT=$(find "$TMP" -name '*.png' | head -1)
[[ -n $SHOT ]] || { echo "aucune capture produite (VVD démarré avec scripts/vvd.sh start ?)" >&2; exit 1; }

BLACK=$(python3 -I - "$SHOT" <<'PY'
import sys
from PIL import Image
lo, hi = zip(*Image.open(sys.argv[1]).convert("RGB").getextrema())
print(1 if max(hi) == 0 else 0)
PY
)
[[ $BLACK -eq 0 ]] || { echo "capture noire : le VVD doit tourner avec scripts/vvd.sh start (affichage GL), pas en --no-gui" >&2; exit 1; }

mkdir -p "$(dirname "$OUT")"
cp "$SHOT" "$OUT"
echo "$OUT"
