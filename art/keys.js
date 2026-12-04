'use strict';
// Stream Deck key drawings in CueMix 5's visual style, as SVG strings.
// Used by art/generate.js (static PNGs) and the OpenDeck plugin (live keys).
//
// Colors and shapes are taken from CueMix 5 1.0.0 (globs.js, dev.js busColors,
// fader.js cap, uibase.js drawButton) so keys match the mixer on screen.

const SIZE = 144; // Stream Deck Mk.2 keys are 72x72; 2x for crisp scaling

const C = {
  mixBG: 'rgb(35,38,44)',        // kMixBG
  stripBG: 'rgb(47,52,59)',      // kBusStripBG
  black: '#000',
  tick: 'rgb(108,109,110)',      // kMeterTickColor
  text: 'rgb(220,221,222)',
  dimText: 'rgb(127,127,127)',   // kTabTxt
  toggleOff: 'rgb(158,159,160)', // kToggleDefault
  mute: 'rgb(207,31,37)',        // kToggleRed
  offline: 'rgb(70,74,83)',      // kNavBtnGrey
};

// dev.js busColors, by output pair
const BUS = {
  main: 'rgb(200,200,200)',
  line34: 'rgb(255,122,34)',
  line56: 'rgb(230,200,50)',
  line78: 'rgb(99,210,165)',
  line910: 'rgb(1,146,248)',
  phones: 'rgb(214,23,1)',
};

// Mixes the plugin can switch between (dev.js bus colors for Main 1-2 and Phones)
const MIX_STYLES = {
  phones: { label: 'PHONES', color: BUS.phones },
  main:   { label: 'MAIN',   color: BUS.main },
};
const mixStyle = (m) => MIX_STYLES[m] || { label: String(m).toUpperCase(), color: BUS.main };

const MENU_BLUE = 'rgb(20,122,255)'; // kMenuBlue

const STYLES = {
  'main1-2':       { label: 'MAIN 1-2',   color: BUS.main },
  'line3-4':       { label: 'LINE 3-4',   color: BUS.line34 },
  'line5-6':       { label: 'LINE 5-6',   color: BUS.line56 },
  'line7-8':       { label: 'LINE 7-8',   color: BUS.line78 },
  'line9-10':      { label: 'LINE 9-10',  color: BUS.line910 },
  'phones1-2':     { label: 'PHONES 1-2', color: BUS.phones },
  'phones-master': { label: 'PHONES',     color: BUS.phones, master: true },
  'main-master':   { label: 'MAIN',       color: BUS.main,   master: true },
};
const CHANNELS = new Set(['main1-2', 'line3-4', 'line5-6', 'line7-8', 'line9-10', 'phones1-2', 'mic']);

// Liberation Sans first: it's metric-compatible with Arial (CueMix's font) and
// is what Arial resolves to on Linux anyway.
const FONT = "'Liberation Sans', Arial, Helvetica, sans-serif";

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function styleFor(name) {
  return STYLES[name] || { label: String(name).toUpperCase().slice(0, 10), color: BUS.main };
}

// Channel-name plate: black rounded rect stroked with the bus color (main.js render).
// subtitle: small second line (used for MASTER on live keys)
function plate(label, color, subtitle) {
  const box = `<rect x="10" y="10" width="124" height="36" rx="5" fill="${C.black}" stroke="${color}" stroke-width="3"/>`;
  if (subtitle) {
    return `${box}
  <text x="72" y="31" text-anchor="middle" font-family="${FONT}" font-weight="700"
        font-size="19" fill="${C.text}" letter-spacing="0.5">${esc(label)}</text>
  <text x="72" y="42" text-anchor="middle" font-family="${FONT}" font-weight="700"
        font-size="9" fill="${C.dimText}" letter-spacing="2">${esc(subtitle)}</text>`;
  }
  const fs = label.length > 9 ? 19 : label.length > 8 ? 21 : 23;
  return `${box}
  <text x="72" y="${28 + fs * 0.36}" text-anchor="middle" font-family="${FONT}" font-weight="700"
        font-size="${fs}" fill="${C.text}" letter-spacing="0.5">${esc(label)}</text>`;
}

// Fader track + ticks + cap (fader.js render: black disc, ring in bus color)
function faderCap(color, dir, cy, { trackEnd = 138, nTicks, r = 31, ring = 22, s = 11, h = 7, tickColor = C.tick } = {}) {
  nTicks = nTicks ?? (trackEnd < 138 ? 6 : 7);
  const gap = (trackEnd - 58) / Math.max(1, nTicks - 1);
  const ticks = [...Array(nTicks).keys()].map((i) => {
    const y = 58 + i * Math.min(13, gap);
    const w = i % 3 === 0 ? 14 : 8;
    return `<line x1="${36 - w}" y1="${y}" x2="36" y2="${y}" stroke="${tickColor}" stroke-width="2"/>
            <line x1="108" y1="${y}" x2="${108 + w}" y2="${y}" stroke="${tickColor}" stroke-width="2"/>`;
  }).join('');
  const pts = dir === 'up'
    ? `${72 - s},${cy + h / 2 + 2} 72,${cy - h - 1} ${72 + s},${cy + h / 2 + 2}`
    : `${72 - s},${cy - h / 2 - 2} 72,${cy + h + 1} ${72 + s},${cy - h / 2 - 2}`;
  return `
  ${ticks}
  <rect x="70.5" y="54" width="3" height="${trackEnd - 54}" fill="${C.black}"/>
  <circle cx="72" cy="${cy}" r="${r}" fill="${C.black}"/>
  <circle cx="72" cy="${cy}" r="${ring}" fill="none" stroke="${color}" stroke-width="4"/>
  <polyline points="${pts}" fill="none" stroke="${C.text}" stroke-width="5"
            stroke-linecap="round" stroke-linejoin="round"/>`;
}

// MUTE toggle (uibase.js drawButton: on = filled kToggleRed with black text,
// off = 1px kToggleDefault outline with grey text)
function muteBtn(on, y = 68, h = 44, color = C.toggleOff) {
  const body = on
    ? `<rect x="18" y="${y}" width="108" height="${h}" rx="8" fill="${C.mute}"/>`
    : `<rect x="18" y="${y}" width="108" height="${h}" rx="8" fill="none" stroke="${color}" stroke-width="2"/>`;
  return `${body}
  <text x="72" y="${y + h / 2 + 8}" text-anchor="middle" font-family="${FONT}" font-size="22"
        font-weight="${on ? 700 : 400}" fill="${on ? C.black : color}" letter-spacing="1">MUTE</text>`;
}

function caption(text) {
  return `<text x="72" y="138" text-anchor="middle" font-family="${FONT}" font-size="13"
        font-weight="700" fill="${C.dimText}" letter-spacing="2">${esc(text)}</text>`;
}

// Value readout box under the cap: dB / MUTED / OFFLINE
function readout(live) {
  let text, fill;
  if (!live.online) { text = 'OFFLINE'; fill = C.dimText; }
  else if (live.muted) { text = 'MUTED'; fill = C.mute; }
  else if (live.db === null || live.db === undefined) { text = '-inf dB'; fill = C.text; }
  else { text = `${live.db > -0.05 && live.db < 0.05 ? '0.0' : live.db.toFixed(1)} dB`; fill = C.text; }
  return `<rect x="20" y="114" width="104" height="25" rx="4" fill="${C.black}"/>
  <text x="72" y="132.5" text-anchor="middle" font-family="${FONT}" font-size="18"
        font-weight="700" fill="${fill}">${esc(text)}</text>`;
}

function svg(body, bg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <rect width="${SIZE}" height="${SIZE}" fill="${bg}"/>${body}
</svg>
`;
}

// Static key art (used with OpenDeck "Run Command"). kind: up | down | mute | mute-off
function staticKey(name, kind) {
  const t = styleFor(name);
  const bg = t.master ? C.stripBG : C.mixBG; // bus strips are lighter in CueMix
  const cap = t.master ? caption('MASTER') : '';
  if (kind === 'up' || kind === 'down') {
    const cy = t.master ? 90 : 96;
    return svg(plate(t.label, t.color) + faderCap(t.color, kind, cy, { trackEnd: t.master ? 122 : 138 }) + cap, bg);
  }
  return svg(plate(t.label, t.color) + muteBtn(kind === 'mute') + cap, bg);
}

// Live key for the plugin. kind: up | down | mute
// live: { online, db (number|null), muted }
// mix: the selected mix; shown under channel labels, and used as the label
// for the "master" target (which follows the selected mix).
function liveKey(name, kind, live, mix) {
  let t = styleFor(name);
  let subtitle = t.master ? 'MASTER' : undefined;
  if (name === 'master') {
    const ms = mixStyle(mix);
    t = { label: ms.label, color: ms.color, master: true };
    subtitle = 'MASTER';
  } else if (mix && CHANNELS.has(name)) {
    subtitle = `${mixStyle(mix).label} MIX`;
  }
  const bg = t.master ? C.stripBG : C.mixBG;
  const head = plate(t.label, t.color, subtitle);
  const ringColor = !live.online ? C.offline : live.muted ? C.toggleOff : t.color;
  if (kind === 'up' || kind === 'down') {
    // Ticks take the selected mix's color so the mix is visible at key size.
    const tickColor = mix && (CHANNELS.has(name) || name === 'master') ? mixStyle(mix).color : C.tick;
    return svg(head + faderCap(ringColor, kind, 82,
      { trackEnd: 110, nTicks: 5, r: 26, ring: 18, s: 9, h: 6, tickColor }) + readout(live), bg);
  }
  const on = live.online && live.muted;
  return svg(head + muteBtn(on, 58, 46, live.online ? C.toggleOff : C.offline) + readout(live), bg);
}

// Mix-select key: CueMix-style toggle buttons, the selected mix filled in its bus color.
// masterMuted: the selected mix's master is muted -> the plate becomes a lit MUTED button
// (CueMix's kToggleRed), so a silent output is obvious at a glance.
function mixKey(selected, mixes = ['phones', 'main'], masterMuted = false) {
  const n = mixes.length;
  const top = 56, bottom = 138, gap = 6;
  const h = Math.min(38, (bottom - top - gap * (n - 1)) / n);
  const btns = mixes.map((m, i) => {
    const y = top + i * (h + gap);
    const st = mixStyle(m);
    const on = m === selected;
    const rect = on
      ? `<rect x="14" y="${y}" width="116" height="${h}" rx="7" fill="${st.color}"/>`
      : `<rect x="14" y="${y}" width="116" height="${h}" rx="7" fill="none" stroke="${C.toggleOff}" stroke-width="2"/>`;
    return `${rect}
  <text x="72" y="${y + h / 2 + 7}" text-anchor="middle" font-family="${FONT}" font-size="19"
        font-weight="${on ? 700 : 400}" fill="${on ? C.black : C.toggleOff}" letter-spacing="1">${esc(st.label)}</text>`;
  }).join('');
  const head = masterMuted
    ? `<rect x="10" y="10" width="124" height="36" rx="5" fill="${C.mute}"/>
  <text x="72" y="36.3" text-anchor="middle" font-family="${FONT}" font-weight="700"
        font-size="23" fill="${C.black}" letter-spacing="1">MUTED</text>`
    : plate('MIX', mixStyle(selected).color);
  return svg(head + btns, C.mixBG);
}

// Navigation keys (page < / page > / home) as fader caps with a blue ring.
function navKey(kind) {
  const label = kind === 'home' ? 'HOME' : 'PAGE';
  const cy = 94;
  let glyph;
  if (kind === 'prev' || kind === 'next') {
    const d = kind === 'prev' ? -1 : 1;
    glyph = `<polyline points="${72 - 6 * d},${cy - 13} ${72 + 8 * d},${cy} ${72 - 6 * d},${cy + 13}" fill="none"
      stroke="${C.text}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else {
    glyph = `<path d="M 56 ${cy - 1} L 72 ${cy - 16} L 88 ${cy - 1} M 60 ${cy - 4} L 60 ${cy + 13} L 84 ${cy + 13} L 84 ${cy - 4}"
      fill="none" stroke="${C.text}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="68.5" y="${cy + 3}" width="7" height="10" fill="${C.text}"/>`;
  }
  return svg(plate(label, C.toggleOff) + `
  <circle cx="72" cy="${cy}" r="38" fill="${C.black}"/>
  <circle cx="72" cy="${cy}" r="29" fill="none" stroke="${MENU_BLUE}" stroke-width="4"/>
  ${glyph}`, C.mixBG);
}

module.exports = { SIZE, STYLES, staticKey, liveKey, mixKey, navKey };
