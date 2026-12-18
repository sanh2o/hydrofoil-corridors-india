#!/usr/bin/env bash
# Copy the public parts of the study into the GitHub staging repo (Meta/github_staging/hydrofoil-corridors-india).
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST="${1:-$HOME/projects/Meta/github_staging/hydrofoil-corridors-india}"
mkdir -p "$DST/raw"
rsync -a --delete --exclude '.git' --exclude '.venv' --exclude '__pycache__' --exclude 'raw' --exclude '*.log' \
  "$SRC/" "$DST/"
cp "$SRC/raw/roads.json" "$SRC/raw/waves.json" "$DST/raw/"
echo "staged to $DST"; du -sh "$DST"
