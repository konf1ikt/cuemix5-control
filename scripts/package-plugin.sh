#!/usr/bin/env bash
# Package the plugin for a GitHub release / the OpenDeck plugin catalog:
#   dist/io.github.konf1ikt.cuemix5.streamDeckPlugin   (zip with the .sdPlugin folder at its root)
#   dist/io.github.konf1ikt.cuemix5.png                (512x512 catalog icon)
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
BUNDLE="io.github.konf1ikt.cuemix5"

"$REPO/scripts/build-plugin.sh" >/dev/null

cd "$REPO/dist"
rm -f "$BUNDLE.streamDeckPlugin"
python3 -m zipfile -c "$BUNDLE.streamDeckPlugin" "$BUNDLE.sdPlugin"

node -e 'process.stdout.write(require(process.argv[1]).staticKey("phones-master", "up"))' "$REPO/art/keys.js" \
  | rsvg-convert -w 512 -h 512 -f png -o "$BUNDLE.png"

echo "Packaged $REPO/dist/$BUNDLE.streamDeckPlugin"
echo "Catalog icon $REPO/dist/$BUNDLE.png"
