#!/usr/bin/env bash
# Build the OpenDeck plugin folder into dist/<ID>.sdPlugin (lib copies, config, icons).
# Used by install-plugin.sh and package-plugin.sh.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
ID="io.github.konf1ikt.cuemix5.sdPlugin"
SRC="$REPO/opendeck/$ID"
OUT="$REPO/dist/$ID"

command -v rsvg-convert >/dev/null || { echo "rsvg-convert is required (librsvg)" >&2; exit 1; }

rm -rf "$OUT"
mkdir -p "$OUT/lib" "$OUT/icons"
cp -r "$SRC/." "$OUT/"
cp "$REPO/src/cuemix.js" "$OUT/lib/cuemix.js"
cp "$REPO/art/keys.js" "$OUT/lib/keys.js"
cp "$REPO/cuemix.config.json" "$OUT/cuemix.config.json"

# Icons: key defaults (72 + @2x 144) and small action-list icons (20 + @2x 40)
node - "$OUT/icons" <<'EOF'
const fs = require('fs'); const path = require('path');
const out = process.argv[2];
const { staticKey, mixKey } = require(path.join(out, '..', 'lib', 'keys.js'));
const files = {
  'key-up': staticKey('main1-2', 'up'),
  'key-down': staticKey('main1-2', 'down'),
  'key-mute': staticKey('main1-2', 'mute-off'),
  'key-mix': mixKey('phones'),
  'action-mix': mixKey('phones'),
  'action-up': staticKey('line3-4', 'up'),
  'action-down': staticKey('line3-4', 'down'),
  'action-mute': staticKey('line3-4', 'mute'),
  'plugin': staticKey('phones-master', 'up'),
  'category': staticKey('phones-master', 'up'),
};
for (const [n, svg] of Object.entries(files)) fs.writeFileSync(path.join(out, n + '.svg'), svg);
EOF
for n in key-up key-down key-mute key-mix plugin; do
  rsvg-convert -w 72 -h 72 -o "$OUT/icons/$n.png" "$OUT/icons/$n.svg"
  rsvg-convert -w 144 -h 144 -o "$OUT/icons/$n@2x.png" "$OUT/icons/$n.svg"
done
for n in action-up action-down action-mute action-mix category; do
  rsvg-convert -w 20 -h 20 -o "$OUT/icons/$n.png" "$OUT/icons/$n.svg"
  rsvg-convert -w 40 -h 40 -o "$OUT/icons/$n@2x.png" "$OUT/icons/$n.svg"
done
rm -f "$OUT"/icons/*.svg
echo "Built $OUT"
