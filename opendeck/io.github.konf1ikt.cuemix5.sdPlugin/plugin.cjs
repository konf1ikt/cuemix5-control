'use strict';
// OpenDeck / Stream Deck SDK plugin for CueMix 5.
//
// Keeps one Chrome DevTools Protocol connection to CueMix (see src/cuemix.js),
// polls the levels and mutes of every target that has a key on screen, and
// redraws keys (art/keys.js) when something changes, including changes made
// in CueMix itself.
//
// Installed by scripts/install-plugin.sh, which copies src/cuemix.js and
// art/keys.js into ./lib next to this file.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { CueMix, CdpClient, resolveNamed, readSelectedMix, writeSelectedMix, nextMix, switchableMixes, STATE_FILE } = require('./lib/cuemix.js');
const { liveKey, mixKey, SIZE } = require('./lib/keys.js');

const POLL_MS = 250;
const RETRY_MS = 2000;
const REPEAT_DELAY_MS = 400;
const REPEAT_EVERY_MS = 120;
const HOLD_MS = 500; // Mix Select: hold this long to mute/unmute the selected mix's master

// Internal target: the master of whichever mix is selected (drawn on Mix Select keys).
const MIX_MASTER = '\u0000mix-master';

const ACTIONS = {
  'io.github.konf1ikt.cuemix5.volumeup': 'up',
  'io.github.konf1ikt.cuemix5.volumedown': 'down',
  'io.github.konf1ikt.cuemix5.mute': 'mute',
  'io.github.konf1ikt.cuemix5.mixselect': 'mix',
};

const log = (...a) => console.error(new Date().toISOString(), '[cuemix5]', ...a);

// ---- args / config ------------------------------------------------------------
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^-+/, '')] = process.argv[i + 1];

function loadConfig() {
  const candidates = [
    process.env.CUEMIX_CONFIG,
    path.join(os.homedir(), '.config', 'cuemix5-control', 'config.json'),
    path.join(__dirname, 'cuemix.config.json'),
  ].filter(Boolean);
  for (const p of candidates) {
    try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); }
    catch (e) { log('bad config', p, e.message); }
  }
  return { targets: {} };
}
const cfg = loadConfig();
const client = new CdpClient(cfg.port || 9222);
const cm = new CueMix({ ...cfg, client });

// ---- OpenDeck connection ------------------------------------------------------
const sd = new WebSocket(`ws://127.0.0.1:${args.port}`);
const send = (obj) => { if (sd.readyState === 1) sd.send(JSON.stringify(obj)); };

// context -> { kind, target, step, lastDrawn, repeat }
const keys = new Map();
// target name -> { online, db, muted } for the currently selected mix
const state = new Map();
let online = false;

// The mix that channel targets and "master" act on. Shared with the CLI via
// STATE_FILE, so `cuemix mix main` also flips the keys.
let selectedMix = readSelectedMix(cfg);
const targetNames = () => Object.keys(cfg.targets || {});
const DEFAULT_TARGET = targetNames()[0]; // top of the list (main1-2)

function targetDef(name) {
  if (name === MIX_MASTER) return { bus: selectedMix };
  return resolveNamed(cfg, name, selectedMix);
}

function setSelectedMix(mix) {
  if (mix === selectedMix) return;
  selectedMix = mix;
  state.clear();
  log('selected mix:', mix);
  for (const ctx of keys.keys()) draw(ctx, true);
  schedule(0);
}

function applySettings(k, settings = {}) {
  k.target = cfg.targets && cfg.targets[settings.target] ? settings.target : DEFAULT_TARGET;
  const step = Number(settings.step);
  k.step = Number.isFinite(step) && step > 0 ? step : undefined;
}

// ---- drawing --------------------------------------------------------------------
const pngCache = new Map();
function svgToPng(svg) {
  return new Promise((resolve) => {
    const p = spawn('rsvg-convert', ['-w', String(SIZE), '-h', String(SIZE), '-f', 'png']);
    const chunks = [];
    p.stdout.on('data', (c) => chunks.push(c));
    p.on('error', () => resolve(null));
    p.on('close', (code) => resolve(code === 0 ? Buffer.concat(chunks) : null));
    p.stdin.end(svg);
  });
}
async function imageFor(svg) {
  if (pngCache.has(svg)) return pngCache.get(svg);
  const png = await svgToPng(svg);
  const url = png ? `data:image/png;base64,${png.toString('base64')}`
                  : `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  if (pngCache.size > 400) pngCache.clear();
  pngCache.set(svg, url);
  return url;
}

async function draw(ctx, force = false) {
  const k = keys.get(ctx);
  if (!k) return;
  if (k.kind === 'mix') {
    const mm = state.get(MIX_MASTER);
    const svg = mixKey(selectedMix, switchableMixes(cfg), online && !!(mm && mm.muted));
    if (!force && svg === k.lastDrawn) return;
    k.lastDrawn = svg;
    const image = await imageFor(svg);
    if (keys.get(ctx) === k && k.lastDrawn === svg) send({ event: 'setImage', context: ctx, payload: { image, target: 0 } });
    return;
  }
  const st = online ? (state.get(k.target) || { online: false }) : { online: false };
  const live = { online: !!st.online, db: st.db == null ? null : Math.round(st.db * 10) / 10, muted: !!st.muted };
  const svg = liveKey(k.target, k.kind, live, selectedMix);
  if (!force && svg === k.lastDrawn) return;
  k.lastDrawn = svg;
  const image = await imageFor(svg);
  if (keys.get(ctx) === k && k.lastDrawn === svg) send({ event: 'setImage', context: ctx, payload: { image, target: 0 } });
}
const drawAll = () => { for (const ctx of keys.keys()) draw(ctx); };

function setTargetState(name, r) {
  state.set(name, { online: true, db: r.db, muted: r.muted });
}

// ---- polling ----------------------------------------------------------------------
let pollTimer = null;
async function poll() {
  pollTimer = null;
  const fileMix = readSelectedMix(cfg); // picks up `cuemix mix ...` from the CLI
  if (fileMix !== selectedMix) setSelectedMix(fileMix);
  const names = [...new Set([...keys.values()].map((k) => (k.kind === 'mix' ? MIX_MASTER : k.target)))].filter(targetDef);
  if (names.length === 0) { schedule(POLL_MS * 4); return; }
  try {
    const snap = await cm.snapshot(names.map(targetDef));
    if (!snap) throw new Error('CueMix is not connected to the interface');
    if (!online) log('connected to CueMix');
    online = true;
    if (readSelectedMix(cfg) !== selectedMix) { schedule(0); return; } // mix changed mid-poll
    snap.forEach((r, i) => setTargetState(names[i], r));
    drawAll();
    schedule(POLL_MS);
  } catch (e) {
    if (online) log('lost CueMix:', e.message);
    online = false;
    client.close();
    drawAll();
    schedule(RETRY_MS);
  }
}
function schedule(ms) { if (!pollTimer) pollTimer = setTimeout(poll, ms); }

// ---- key handling -----------------------------------------------------------------
async function act(ctx) {
  const k = keys.get(ctx);
  if (!k) return false;
  if (k.kind === 'mix') {
    const next = nextMix(cfg, selectedMix);
    try { writeSelectedMix(next); } catch (e) { log('cannot save selected mix to', STATE_FILE, e.message); }
    setSelectedMix(next);
    return true;
  }
  if (!targetDef(k.target)) return false;
  try {
    const t = targetDef(k.target);
    const r = k.kind === 'up' ? await cm.up(t, k.step)
            : k.kind === 'down' ? await cm.down(t, k.step)
            : await cm.mute(t);
    online = true;
    setTargetState(k.target, r);
    for (const [c, other] of keys) if (other.target === k.target) draw(c);
    return true;
  } catch (e) {
    log('action failed:', e.message);
    send({ event: 'showAlert', context: ctx });
    return false;
  }
}

// Hold on Mix Select: toggle the selected mix's master mute.
async function muteSelectedMaster(ctx) {
  try {
    const r = await cm.mute({ bus: selectedMix });
    online = true;
    setTargetState(MIX_MASTER, r);
    log(`${selectedMix} master ${r.muted ? 'muted' : 'unmuted'}`);
    drawAll();
    schedule(0); // refresh "master" / fixed master keys showing the same bus
  } catch (e) {
    log('master mute failed:', e.message);
    send({ event: 'showAlert', context: ctx });
  }
}

function stopRepeat(k) { if (k && k.repeat) { clearTimeout(k.repeat); k.repeat = null; } }

function sendTargets(ctx, action) {
  send({ event: 'sendToPropertyInspector', context: ctx, action,
    payload: { targets: targetNames(), defaultTarget: DEFAULT_TARGET, defaultStep: cfg.stepDb || 2 } });
}

sd.onopen = () => {
  send({ event: args.registerEvent, uuid: args.pluginUUID });
  log('registered with OpenDeck');
  schedule(0);
};
sd.onclose = () => { log('OpenDeck connection closed; exiting'); process.exit(0); };
sd.onerror = (e) => log('OpenDeck socket error', e && e.message);

sd.onmessage = async (ev) => {
  let msg;
  try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString()); } catch { return; }
  const { event, context: ctx, action, payload = {} } = msg;
  const kind = ACTIONS[action];

  switch (event) {
    case 'willAppear': {
      if (!kind) return;
      const k = { kind, lastDrawn: null, repeat: null };
      applySettings(k, payload.settings);
      keys.set(ctx, k);
      draw(ctx, true);
      schedule(0);
      break;
    }
    case 'willDisappear': {
      const k = keys.get(ctx);
      if (k) { k.pressed = null; if (k.holdTimer) clearTimeout(k.holdTimer); }
      stopRepeat(k);
      keys.delete(ctx);
      break;
    }
    case 'didReceiveSettings': {
      const k = keys.get(ctx);
      if (k) { applySettings(k, payload.settings); draw(ctx, true); schedule(0); }
      break;
    }
    case 'keyDown': {
      const k = keys.get(ctx);
      if (!k) return;
      if (k.kind === 'mix') {
        // Tap (released before HOLD_MS) switches the mix on keyUp; hold mutes the master.
        // Multi-actions have no meaningful hold, so they just switch.
        if (payload.isInMultiAction) { await act(ctx); return; }
        if (k.holdTimer) clearTimeout(k.holdTimer);
        k.holdTimer = setTimeout(() => { k.holdTimer = null; muteSelectedMaster(ctx); }, HOLD_MS);
        return;
      }
      stopRepeat(k);
      // keyUp can arrive while the first step is still in flight, so the
      // repeat is gated on `pressed`, not on whether a timer exists.
      const press = k.pressed = {};
      const ok = await act(ctx);
      if (ok && (k.kind === 'up' || k.kind === 'down') && !payload.isInMultiAction && k.pressed === press) {
        const tick = async () => {
          if (k.pressed !== press) return;
          await act(ctx);
          if (k.pressed === press) k.repeat = setTimeout(tick, REPEAT_EVERY_MS);
        };
        k.repeat = setTimeout(tick, REPEAT_DELAY_MS);
      }
      break;
    }
    case 'keyUp': {
      const k = keys.get(ctx);
      if (k && k.kind === 'mix') {
        if (k.holdTimer) { clearTimeout(k.holdTimer); k.holdTimer = null; await act(ctx); }
        return;
      }
      if (k) k.pressed = null;
      stopRepeat(k);
      break;
    }
    case 'propertyInspectorDidAppear':
      sendTargets(ctx, action);
      break;
    case 'sendToPlugin': {
      if (payload.request === 'targets') sendTargets(ctx, action);
      if (payload.settings) {
        const k = keys.get(ctx);
        if (k) { applySettings(k, payload.settings); draw(ctx, true); schedule(0); }
      }
      break;
    }
  }
};

process.on('unhandledRejection', (e) => log('unhandled', e && e.message));
