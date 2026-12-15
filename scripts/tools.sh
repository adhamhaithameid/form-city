#!/bin/sh
# One entry point for the agent tools. See docs/WORKFLOW.md.
set -eu
cd "$(dirname "$0")/.."

case "${1:-}" in
  index)  # Rebuild the code index. AST only, no API cost.
    graphify update . 2>&1 | grep -v 'warning: skill' ;;
  tasks)  # Show open work that has no blocker.
    bd ready ;;
  doctor) # Check that each tool is present and working.
    ok=0
    for c in node pnpm bd graphify claude; do
      if command -v "$c" >/dev/null 2>&1; then echo "ok    $c"; else echo "MISSING $c"; ok=1; fi
    done
    bd list --limit 1 >/dev/null 2>&1 && echo "ok    beads database" || { echo "FAIL  beads database (run: bd init --prefix fc --skip-hooks --skip-agents)"; ok=1; }
    [ -f graphify-out/graph.json ] && echo "ok    code index" || { echo "FAIL  code index (run: scripts/tools.sh index)"; ok=1; }
    claude plugin list 2>/dev/null | grep -q 'floorplan@floorplan' && echo "ok    floorplan plugin" || { echo "FAIL  floorplan plugin (run: claude plugin marketplace add haydenschmitty/floorplan && claude plugin install floorplan@floorplan)"; ok=1; }
    exit $ok ;;
  *) echo "usage: scripts/tools.sh index|tasks|doctor" >&2; exit 2 ;;
esac
