#!/usr/bin/env bash
set -euo pipefail

UNIT=lucarne-vvd
XDISPLAY=${VVD_XDISPLAY:-:97}
BOOT_TIMEOUT_S=${VVD_BOOT_TIMEOUT_S:-150}
SETTLE_TIMEOUT_S=${VVD_SETTLE_TIMEOUT_S:-240}
GUEST_MIN_UPTIME_S=${VVD_GUEST_MIN_UPTIME_S:-100}
KEYRING=/root/vega/with-keyring.sh
DIALOG_X=770
DIALOG_Y=274
DIALOG_NAME=${VVD_DIALOG_NAME:-Nested Virtualization}
DIALOG_WAIT_S=${VVD_DIALOG_WAIT_S:-90}
STATUS_MAX_FAILS=${VVD_STATUS_MAX_FAILS:-3}

usage() {
  echo "usage: scripts/vvd.sh start|status|stop" >&2
  exit 2
}

is_running() {
  local out
  out=$("$KEYRING" vega virtual-device status 2>/dev/null </dev/null || true)
  grep -q '"running":true' <<<"$out"
}

guest_ready() {
  local out
  out=$(timeout 40 "$KEYRING" vega exec vda -s emulator-5554 shell "cut -d. -f1 /proc/uptime; vpm info ovh.battistella.lucarne --package 2>&1; echo guest-ok" 2>/dev/null </dev/null || true)
  grep -q 'guest-ok' <<<"$out" || return 1
  local uptime_s
  uptime_s=$(tr -d '\r' <<<"$out" | grep -m1 -E '^[0-9]+$' || echo 0)
  [[ $uptime_s -ge $GUEST_MIN_UPTIME_S ]]
}

start() {
  if is_running; then
    echo "VVD déjà démarré"
    return 0
  fi
  systemctl stop "$UNIT" 2>/dev/null || true
  systemctl reset-failed "$UNIT" 2>/dev/null || true
  local here inner
  here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
  inner="Xvfb $XDISPLAY -screen 0 1920x1080x24 +extension GLX & export DISPLAY=$XDISPLAY; sleep 2; \"$here/vvd-dismiss.sh\" \"$DIALOG_NAME\" $DIALOG_X $DIALOG_Y $DIALOG_WAIT_S & \"$KEYRING\" vega virtual-device start --gui --gl-accel -t $BOOT_TIMEOUT_S </dev/null; sleep 5; \"$here/vvd-keepalive.sh\" \"$KEYRING\" $STATUS_MAX_FAILS"
  systemd-run --quiet --unit="$UNIT" --collect \
    --setenv=HOME=/root --setenv=USER=root --property=WorkingDirectory=/root/vega \
    bash -c "$inner"
  local waited=0
  until is_running; do
    sleep 5
    waited=$((waited + 5))
    if [[ $waited -ge $((BOOT_TIMEOUT_S + 30)) ]]; then
      echo "VVD pas démarré après ${waited}s, voir : journalctl -u $UNIT" >&2
      return 1
    fi
  done
  echo "VVD démarré, attente de la fin du démarrage du système invité"
  waited=0
  until guest_ready; do
    sleep 10
    waited=$((waited + 10))
    if [[ $waited -ge $SETTLE_TIMEOUT_S ]]; then
      echo "système invité pas prêt après ${waited}s, arrêt du VVD" >&2
      stop
      return 1
    fi
  done
  echo "VVD prêt (unité systemd $UNIT, affichage $XDISPLAY)"
}

stop() {
  "$KEYRING" vega virtual-device stop </dev/null 2>&1 | tail -1 || true
  systemctl stop "$UNIT" 2>/dev/null || true
  echo "VVD arrêté"
}

status() {
  if is_running; then
    echo "running"
    "$KEYRING" vega exec vda devices </dev/null 2>&1 | grep emulator || true
  else
    echo "stopped"
    return 1
  fi
}

[[ $# -eq 1 ]] || usage
case "$1" in
  start) start ;;
  status) status ;;
  stop) stop ;;
  *) usage ;;
esac
