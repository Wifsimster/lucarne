#!/usr/bin/env bash
set -u

NAME=${1:?nom de la fenêtre}
X=${2:?x}
Y=${3:?y}
WAIT_S=${4:-90}

dialog_visible() {
  local id
  for id in $(xdotool search --onlyvisible --class vega-virtual-device 2>/dev/null); do
    if xdotool getwindowname "$id" 2>/dev/null | grep -q -- "$NAME"; then
      return 0
    fi
  done
  return 1
}

clicked=0
for _ in $(seq $((WAIT_S / 2))); do
  if dialog_visible; then
    sleep 1
    xdotool mousemove "$X" "$Y" click 1
    clicked=1
    echo "dialog '$NAME' detected, clicked at $X,$Y"
  elif [[ $clicked -eq 1 ]]; then
    echo "dialog '$NAME' closed"
    exit 0
  fi
  sleep 2
done
echo "dialog '$NAME' not closed after ${WAIT_S}s (clicked=$clicked)"
