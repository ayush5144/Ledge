#!/bin/bash
# Run one or all self-tests in the running dev app (see scripts/dev-eval.sh).
cd "$(dirname "$0")"
tests=("$@"); [ ${#tests[@]} -eq 0 ] && tests=(delete-undo panes tree-drag graph editing lists bullets rules)
status=0
for t in "${tests[@]}"; do
  echo "== $t"
  cat _lib.js "$t.js" | ../dev-eval.sh - || status=1
done
exit $status
