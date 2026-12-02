#!/bin/bash
# Run JavaScript inside the running Ledge dev app and print what it returns.
# Start the app with:  LEDGE_DEV_DIR=/tmp/ledge-dev pnpm tauri dev
# Then:                scripts/dev-eval.sh scripts/selftest/delete-undo.js
# See src-tauri/src/devbridge.rs. Debug builds only.
D="${LEDGE_DEV_DIR:-/tmp/ledge-dev}"
mkdir -p "$D"; rm -f "$D/result.txt"
if [ -z "$1" ] || [ "$1" = "-" ]; then cat > "$D/eval.tmp"; else cp "$1" "$D/eval.tmp"; fi
mv "$D/eval.tmp" "$D/eval.js"
for _ in $(seq 1 300); do
  if [ -f "$D/result.txt" ]; then cat "$D/result.txt"; echo; grep -q "^FAIL\|^ERROR\|\"FAIL" "$D/result.txt" && exit 1; exit 0; fi
  sleep 0.1
done
echo "TIMEOUT: is the dev app running with LEDGE_DEV_DIR=$D?"; exit 1
