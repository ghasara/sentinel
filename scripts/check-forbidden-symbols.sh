#!/usr/bin/env bash
# Product principle #1 enforcement: the helper binary must not link any
# screen-content-reading symbol. Fails if it does.
#
# Usage: ./scripts/check-forbidden-symbols.sh path/to/sentinel-helper
#
# Runs on both macOS (uses `nm`) and Linux (uses `nm` on ELF binaries).
# Windows Authenticode-signed binaries are checked with `dumpbin /imports` in
# a separate Powershell snippet (Phase 8).

set -euo pipefail

BIN="${1:-}"
if [[ -z "$BIN" || ! -f "$BIN" ]]; then
  echo "usage: $0 <path-to-binary>" >&2
  exit 2
fi

# Any match across the union is a fail.
FORBIDDEN=(
  # macOS
  CGWindowListCreateImage
  CGDisplayCreateImage
  AXObserverCreate
  AVCaptureSession
  # Windows (Authenticode-signed builds: see Phase 8 powershell check)
  BitBlt
  PrintWindow
  StretchBlt
  # Keystroke / accessibility
  CGEventTapCreate
)

FOUND=()
for sym in "${FORBIDDEN[@]}"; do
  if nm -u "$BIN" 2>/dev/null | grep -q "\b${sym}\b"; then
    FOUND+=("$sym")
  fi
done

if (( ${#FOUND[@]} > 0 )); then
  echo "FORBIDDEN SYMBOLS LINKED in $BIN:" >&2
  printf '  %s\n' "${FOUND[@]}" >&2
  echo "Product principle #1 violation — see CLAUDE.md." >&2
  exit 1
fi

echo "ok: no forbidden symbols in $(basename "$BIN")"
