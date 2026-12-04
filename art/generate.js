#!/usr/bin/env node
'use strict';
// Generates static Stream Deck key images in CueMix 5's style.
//
//   node art/generate.js          -> art/svg/*.svg and (if rsvg-convert exists) art/png/*.png
//
// Drawing code lives in art/keys.js (shared with the OpenDeck plugin).

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { SIZE, STYLES, staticKey, mixKey, navKey } = require('./keys');

function build() {
  const out = {};
  for (const name of Object.keys(STYLES)) {
    out[`${name}-up`] = staticKey(name, 'up');
    out[`${name}-down`] = staticKey(name, 'down');
    out[`${name}-mute`] = staticKey(name, 'mute');
    out[`${name}-mute-off`] = staticKey(name, 'mute-off');
  }
  out['mix-phones'] = mixKey('phones');
  out['mix-main'] = mixKey('main');
  out['nav-prev'] = navKey('prev');
  out['nav-next'] = navKey('next');
  out['nav-home'] = navKey('home');
  return out;
}

function main() {
  const root = __dirname;
  const svgDir = path.join(root, 'svg');
  const pngDir = path.join(root, 'png');
  fs.mkdirSync(svgDir, { recursive: true });
  const files = build();
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(svgDir, `${name}.svg`), content);
  console.log(`wrote ${Object.keys(files).length} SVGs to ${svgDir}`);

  let haveRsvg = true;
  try { execFileSync('rsvg-convert', ['--version'], { stdio: 'ignore' }); } catch { haveRsvg = false; }
  if (!haveRsvg) { console.log('rsvg-convert not found; skipping PNGs'); return; }
  fs.mkdirSync(pngDir, { recursive: true });
  for (const name of Object.keys(files)) {
    execFileSync('rsvg-convert', ['-w', String(SIZE), '-h', String(SIZE),
      '-o', path.join(pngDir, `${name}.png`), path.join(svgDir, `${name}.svg`)]);
  }
  console.log(`wrote ${Object.keys(files).length} PNGs to ${pngDir}`);
}

main();
