#!/usr/bin/env bash
# Rend l'animation de démarrage dans docs/identite/splash/ : MP4 H.264, WebP animé, image finale PNG.
# Prérequis : npm ci dans tools/splash, ffmpeg (libwebp) ; la géométrie vient de `python3 docs/identite/src/build.py splash`.
set -euo pipefail
cd "$(dirname "$0")"
OUT=../../docs/identite/splash
TMP=out
npx remotion render Splash "$OUT/lucarne-splash.mp4" --codec=h264 --crf=12 --pixel-format=yuv420p
npx remotion still Splash "$OUT/lucarne-splash-final.png" --frame=59 --image-format=png
npx remotion render Splash "$TMP/frames" --sequence --image-format=png
# WebP animé joué une fois (-loop 1), images avec perte q 90 : à rejouer côté Vega si le lecteur le supporte.
ffmpeg -y -loglevel error -framerate 30 -i "$TMP/frames/element-%02d.png" -c:v libwebp_anim -lossless 0 -q:v 90 \
  -compression_level 6 -loop 1 "$OUT/lucarne-splash.webp"
if command -v trash >/dev/null; then trash "$TMP"; else gio trash "$TMP"; fi
ls -l "$OUT"
