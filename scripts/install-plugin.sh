#!/usr/bin/env bash
# Build the OpenDeck plugin and install it into OpenDeck's plugin folder.
# Re-run after changing src/, art/keys.js, the plugin, or cuemix.config.json,
# then restart OpenDeck (or reload the plugin from OpenDeck's Plugins page).
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
ID="io.github.konf1ikt.cuemix5.sdPlugin"
OUT="$REPO/dist/$ID"
DEST="${OPENDECK_PLUGINS:-$HOME/.config/opendeck/plugins}/$ID"

"$REPO/scripts/build-plugin.sh" >/dev/null

mkdir -p "$(dirname "$DEST")"
rm -rf "$DEST"
cp -r "$OUT" "$DEST"
echo "Installed $ID -> $DEST"
echo "Restart OpenDeck to load it."
