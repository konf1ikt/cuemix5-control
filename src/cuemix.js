'use strict';
// Control a running CueMix 5 through the Chrome DevTools Protocol (CDP).
//
// CueMix must be started with --remote-debugging-port=<port> (see
// scripts/launch-cuemix.sh). We evaluate small snippets in its renderer that
// call the same gApp.appdata.datastore.setV() the on-screen faders use, so the
// CueMix UI and the interface stay in sync. No CueMix files are modified.
//
// Requires Node.js >= 22 (global fetch + WebSocket). No npm dependencies.

// ---- Mixer topology (UltraLite-mk5, from CueMix 5 1.0.0 dev.js) -------------
// kiMixFader / kiMixMute index = bus * 32 + inputChannel.
// koBusFader / koBusMute index = bus.
// Values: kiMixFader and koBusFader are linear gain (1.0 = 0 dB, 4.0 ~ +12 dB).

const CH_PER_BUS = 32;

// Mix buses. Stereo mixes are addressed by their left (even) bus.
const MIXES = {
  main: 0,          // Main 1-2
  'line3-4': 2,
  'line5-6': 4,
  'line7-8': 6,
  'line9-10': 8,
  phones: 10,       // Phones 1-2
  reverb: 12,
};

// Mixer input channels. Stereo pairs are addressed by their left channel.
const INPUTS = {
  mic1: 0, guitar: 1,
  line3: 2, line4: 3, line5: 4, line6: 5, line7: 6, line8: 7,
  spdif: 8, spdif1: 8, spdif2: 9,
  adat1: 10, adat2: 11, adat3: 12, adat4: 13, adat5: 14, adat6: 15, adat7: 16, adat8: 17,
  // Computer playback ("USB out" from the PC's point of view)
  'usb1-2': 18, 'usb3-4': 20, 'usb5-6': 22, 'usb7-8': 24, 'usb9-10': 26, 'usb-phones': 28,
  reverb: 30,
};

const MIN_DB = -60;        // below this a step down goes to -inf (gain 0)
const MAX_DB = 12;         // CueMix's own fader ceiling (gain 4.0)

const dbToGain = (db) => Math.pow(10, db / 20);
const gainToDb = (g) => (g <= 0 ? -Infinity : 20 * Math.log10(g));

function lookup(table, name, what) {
  if (typeof name === 'number') return name;
  if (/^\d+$/.test(String(name))) return Number(name);
  const key = String(name).toLowerCase();
  if (!(key in table)) {
    throw new Error(`Unknown ${what} "${name}". Known: ${Object.keys(table).join(', ')}`);
  }
  return table[key];
}

// Resolve a target description to { key, index, isBus, label }.
// target: { input, mix } for a channel's send into a mix (kiMixFader)
//      or { bus } for a mix's output/master fader (koBusFader)
//      or { index } for a raw kiMixFader index (as in docs/MATRIX-NOTES.md)
function resolveTarget(t, defaultMix) {
  if (t.bus !== undefined) {
    const bus = lookup(MIXES, t.bus, 'mix');
    return { fader: 'koBusFader', mute: 'koBusMute', index: bus, isBus: true,
             label: t.name ? (t.name === 'master' ? `master (${t.bus} mix)` : t.name) : `${t.bus} master` };
  }
  if (t.index !== undefined) {
    return { fader: 'kiMixFader', mute: 'kiMixMute', index: Number(t.index), isBus: false,
             label: `kiMixFader[${t.index}]` };
  }
  const mixName = t.mix || defaultMix;
  const bus = lookup(MIXES, mixName, 'mix');
  const ch = lookup(INPUTS, t.input, 'input');
  if (ch < 0 || ch >= CH_PER_BUS) throw new Error(`Input channel out of range: ${ch}`);
  return { fader: 'kiMixFader', mute: 'kiMixMute', index: bus * CH_PER_BUS + ch, isBus: false,
           label: t.name ? `${t.name} (${mixName} mix)` : `${t.input} -> ${mixName}` };
}

// ---- CDP transport -----------------------------------------------------------

async function findCueMixPage(port) {
  let list;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`);
    list = await res.json();
  } catch (e) {
    throw new Error(
      `Cannot reach CueMix's debugging port ${port}. Is CueMix running, and was it started ` +
      `with --remote-debugging-port=${port}? (scripts/launch-cuemix.sh does this.)`);
  }
  const page = list.find((t) => t.type === 'page' && /index\.html/.test(t.url)) ||
               list.find((t) => t.type === 'page');
  if (!page || !page.webSocketDebuggerUrl) throw new Error('CueMix window not found on the debugging port.');
  return page.webSocketDebuggerUrl;
}

// A persistent CDP connection to the CueMix page. Reused by the OpenDeck
// plugin; the CLI opens one, evaluates once, and closes it.
class CdpClient {
  constructor(port) {
    this.port = port;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.onclose = null;
  }
  get connected() { return !!this.ws && this.ws.readyState === 1; }
  async connect(timeoutMs = 3000) {
    if (this.connected) return;
    const wsUrl = await findCueMixPage(this.port);
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => { try { ws.close(); } catch {} reject(new Error('CueMix did not answer in time.')); }, timeoutMs);
      ws.onopen = () => { clearTimeout(timer); this.ws = ws; resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('WebSocket error talking to CueMix.')); };
      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
        for (const { reject: rj, timer: t } of this.pending.values()) { clearTimeout(t); rj(new Error('Connection to CueMix closed.')); }
        this.pending.clear();
        if (this.onclose) this.onclose();
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.error) return p.reject(new Error(msg.error.message));
        const r = msg.result;
        if (r.exceptionDetails) {
          const d = r.exceptionDetails;
          return p.reject(new Error((d.exception && d.exception.description) || d.text));
        }
        p.resolve(r.result.value);
      };
    });
  }
  async evaluate(expression, timeoutMs = 3000) {
    await this.connect();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CueMix did not answer in time.')); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method: 'Runtime.evaluate',
        params: { expression, returnByValue: true, awaitPromise: true } }));
    });
  }
  close() { if (this.ws) { try { this.ws.close(); } catch {} this.ws = null; } }
}

async function evaluate(port, expression, timeoutMs = 3000) {
  const c = new CdpClient(port);
  try { return await c.evaluate(expression, timeoutMs); } finally { c.close(); }
}

// ---- Renderer-side snippet ----------------------------------------------------
// Runs inside CueMix. All parameters are JSON-encoded numbers/strings, never
// raw user text, so nothing from the command line is interpolated as code.
function rendererOp(op) {
  return `(() => {
    const op = ${JSON.stringify(op)};
    if (typeof gApp === 'undefined' || !gApp.appdata || !gApp.appdata.datastore)
      throw new Error('CueMix is still starting up');
    const dev = gApp.appdata.device;
    if (dev && dev.isConnected && !dev.isConnected())
      throw new Error('CueMix is not connected to the interface');
    const ds = gApp.appdata.datastore;
    const fader = ds.ds[op.fader], mute = ds.ds[op.mute];
    if (!fader || !Array.isArray(fader.v) || op.index < 0 || op.index >= fader.v.length)
      throw new Error('Bad index ' + op.index + ' for ' + op.fader);
    const db = (g) => g <= 0 ? null : 20 * Math.log10(g);
    let g = fader.v[op.index];
    if (op.kind === 'step') {
      const cur = g <= 0 ? op.minDb - op.stepDb : db(g);
      let next = cur + op.stepDb;
      if (next > op.maxDb) next = op.maxDb;
      g = next < op.minDb ? 0 : Math.pow(10, next / 20);
      ds.setV(op.fader, op.index, g);
    } else if (op.kind === 'set') {
      g = op.db === null ? 0 : Math.pow(10, Math.min(op.db, op.maxDb) / 20);
      ds.setV(op.fader, op.index, g);
    } else if (op.kind === 'mute') {
      const m = mute.v[op.index];
      const next = op.value === 'toggle' ? (m == 1 ? 0 : 1) : op.value;
      ds.setV(op.mute, op.index, next);
    }
    return { gain: fader.v[op.index], db: db(fader.v[op.index]), muted: mute.v[op.index] == 1 };
  })()`;
}

// Read many faders/mutes in one round trip: [{fader, mute, index}] -> [{gain, db, muted}]
function rendererSnapshot(list) {
  return `(() => {
    const list = ${JSON.stringify(list)};
    if (typeof gApp === 'undefined' || !gApp.appdata || !gApp.appdata.datastore) return { ready: false };
    const dev = gApp.appdata.device;
    if (dev && dev.isConnected && !dev.isConnected()) return { ready: false };
    const ds = gApp.appdata.datastore.ds;
    return { ready: true, values: list.map((t) => {
      const g = ds[t.fader].v[t.index];
      return { gain: g, db: g <= 0 ? null : 20 * Math.log10(g), muted: ds[t.mute].v[t.index] == 1 };
    }) };
  })()`;
}

class CueMix {
  // client: optional persistent CdpClient; otherwise each call opens its own connection.
  constructor({ port = 9222, defaultMix = 'phones', stepDb = 2, maxDb = 0, minDb = MIN_DB, client } = {}) {
    Object.assign(this, { port, defaultMix, stepDb, maxDb: Math.min(maxDb, MAX_DB), minDb, client });
  }
  _eval(expr) { return this.client ? this.client.evaluate(expr) : evaluate(this.port, expr); }
  async snapshot(targets) {
    const resolved = targets.map((t) => resolveTarget(t, this.defaultMix));
    const r = await this._eval(rendererSnapshot(resolved.map(({ fader, mute, index }) => ({ fader, mute, index }))));
    if (!r.ready) return null;
    return r.values.map((v, i) => ({ target: resolved[i], ...v }));
  }
  _run(target, op) {
    const t = resolveTarget(target, this.defaultMix);
    return this._eval(rendererOp({
      fader: t.fader, mute: t.mute, index: t.index,
      minDb: this.minDb, maxDb: this.maxDb, ...op,
    })).then((state) => ({ target: t, ...state }));
  }
  get(target)            { return this._run(target, { kind: 'get' }); }
  up(target, stepDb)     { return this._run(target, { kind: 'step', stepDb: Math.abs(stepDb ?? this.stepDb) }); }
  down(target, stepDb)   { return this._run(target, { kind: 'step', stepDb: -Math.abs(stepDb ?? this.stepDb) }); }
  setDb(target, db)      { return this._run(target, { kind: 'set', db: Number.isFinite(db) ? db : null }); }
  mute(target, value = 'toggle') { return this._run(target, { kind: 'mute', value }); }
}

// ---- Named targets and the selected mix ----------------------------------------
// The "selected mix" is the mix that channel targets and the "master" target act
// on. It is shared by the CLI and the OpenDeck plugin through a small state file.
const fs = require('fs');
const os = require('os');
const path = require('path');

const STATE_FILE = process.env.CUEMIX_STATE ||
  path.join(os.homedir(), '.config', 'cuemix5-control', 'state.json');

function switchableMixes(cfg) {
  const list = (cfg && cfg.switchMixes) || ['phones', 'main'];
  return list.filter((m) => m in MIXES);
}

function readSelectedMix(cfg) {
  const list = switchableMixes(cfg);
  try {
    const m = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')).mix;
    if (list.includes(m)) return m;
  } catch {}
  return (cfg && cfg.defaultMix) || list[0] || 'phones';
}

function writeSelectedMix(mix) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ mix }) + '\n');
  fs.renameSync(tmp, STATE_FILE);
}

function nextMix(cfg, current) {
  const list = switchableMixes(cfg);
  const i = list.indexOf(current);
  return list[(i + 1) % list.length];
}

// Turn a config target name into a concrete target for the given mix.
//   { input }               -> that input's send into `mix`
//   { input, mix: "main" }  -> pinned to that mix
//   { bus: "selected" }     -> the master of `mix`
function resolveNamed(cfg, name, mix) {
  const t = cfg.targets && cfg.targets[name];
  if (!t) return undefined;
  if (t.bus === 'selected') return { ...t, bus: mix };
  if (t.input !== undefined && t.mix === undefined) return { ...t, mix };
  return { ...t };
}

module.exports = { readSelectedMix, writeSelectedMix, nextMix, switchableMixes, resolveNamed, STATE_FILE,
  CueMix, CdpClient, MIXES, INPUTS, CH_PER_BUS, resolveTarget, dbToGain, gainToDb, evaluate };
