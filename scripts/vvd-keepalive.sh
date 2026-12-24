#!/usr/bin/env bash
set -u

KEYRING=${1:?with-keyring.sh}
MAX_FAILS=${2:-3}

fails=0
while [[ $fails -lt $MAX_FAILS ]]; do
  if "$KEYRING" vega virtual-device status </dev/null | grep -q '"running":true'; then
    fails=0
  else
    fails=$((fails + 1))
  fi
  sleep 10
done
