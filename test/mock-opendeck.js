#!/usr/bin/env node
'use strict';
// Live end-to-end check of the OpenDeck plugin without OpenDeck: a tiny
// WebSocket server plays the OpenDeck side, places keys, presses them, and
// saves every image the plugin sends. Needs CueMix running with the
// debugging port. Uses line9-10 (loopback) and restores it afterwards.
//
//   scripts/install-plugin.sh   (or OPENDECK_PLUGINS=/tmp/x scripts/install-plugin.sh)
//   node test/mock-opendeck.js <path to installed .sdPlugin> [outdir]

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const pluginDir = process.argv[2];
const outDir = process.argv[3] || fs.mkdtempSync('/tmp/cuemix-mock-');
fs.mkdirSync(outDir, { recursive: true });
const CLI = path.join(__dirname, '..', 'bin', 'cuemix');
const TARGET = 'line9-10';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Private selected-mix state so the test never flips the real one.
const STATE = path.join(outDir, 'state.json');
process.env.CUEMIX_STATE = STATE;
fs.writeFileSync(STATE, JSON.stringify({ mix: 'phones' }));
const cli = (...a) => execFileSync(process.execPath, [CLI, ...a]).toString().trim();

// --- minimal WebSocket server (text frames only) ---
function frame(str) {
  const p = Buffer.from(str);
  const h = p.length < 126 ? Buffer.from([0x81, p.length])
    : p.length < 65536 ? Buffer.from([0x81, 126, p.length >> 8, p.length & 255])
    : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(p.length), 2); return b; })();
  return Buffer.concat([h, p]);
}
function parser(onText) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 128;
      const total = off + (masked ? 4 : 0) + len;
      if (buf.length < total) return;
      const op = buf[0] & 15;
      let data = buf.subarray(off + (masked ? 4 : 0), total);
      if (masked) { const m = buf.subarray(off, off + 4); data = Buffer.from(data.map((b, i) => b ^ m[i % 4])); }
      buf = buf.subarray(total);
      if (op === 1) onText(data.toString());
    }
  };
}

const events = [];
let sock;
const server = http.createServer();
server.on('upgrade', (req, s) => {
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock = s;
  s.on('data', parser((t) => events.push(JSON.parse(t))));
});
const toPlugin = (o) => sock.write(frame(JSON.stringify(o)));

let n = 0;
function lastImage(ctx, label) {
  const ev = [...events].reverse().find((e) => e.event === 'setImage' && e.context === ctx);
  if (!ev) throw new Error(`no image for ${ctx}`);
  const b64 = ev.payload.image.split(',')[1];
  const file = path.join(outDir, `${String(n++).padStart(2, '0')}-${label}.png`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  return { file, mime: ev.payload.image.slice(5, ev.payload.image.indexOf(';')) };
}

(async () => {
  console.log('before:', cli('get', TARGET));
  cli('set', TARGET, 'off'); // known starting point
  cli('mute', TARGET, 'off');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const plugin = spawn('node', [path.join(pluginDir, 'plugin.cjs'), '-port', String(port),
    '-pluginUUID', 'io.github.konf1ikt.cuemix5', '-registerEvent', 'registerPlugin', '-info', '{}'],
    { stdio: ['ignore', 'inherit', 'inherit'] });
  let ok = true;
  const check = (cond, what) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${what}`); if (!cond) ok = false; };
  try {
    for (let i = 0; i < 50 && !events.length; i++) await sleep(100);
    check(events[0] && events[0].event === 'registerPlugin', 'plugin registers');

    const set = { target: TARGET, step: 2 };
    toPlugin({ event: 'willAppear', action: 'io.github.konf1ikt.cuemix5.volumeup', context: 'UP', payload: { settings: set } });
    toPlugin({ event: 'willAppear', action: 'io.github.konf1ikt.cuemix5.volumedown', context: 'DN', payload: { settings: set } });
    toPlugin({ event: 'willAppear', action: 'io.github.konf1ikt.cuemix5.mute', context: 'MU', payload: { settings: { target: TARGET } } });
    await sleep(800);
    const img = lastImage('UP', 'up-initial');
    check(img.mime === 'image/png', `keys drawn as PNG (${img.file})`);
    lastImage('MU', 'mute-initial');

    toPlugin({ event: 'keyDown', action: 'io.github.konf1ikt.cuemix5.volumeup', context: 'UP', payload: { settings: set } });
    toPlugin({ event: 'keyUp', action: 'io.github.konf1ikt.cuemix5.volumeup', context: 'UP', payload: { settings: set } });
    await sleep(300);
    const afterUp = cli('get', TARGET);
    check(/-60\.0 dB/.test(afterUp), `up from -inf lands at -60 dB (${afterUp})`);
    lastImage('UP', 'up-after-press');
    await sleep(700);
    const afterTap = cli('get', TARGET);
    check(afterTap === afterUp, `a tap does not keep repeating (${afterTap})`);

    // hold: 400 ms delay then repeats every 120 ms
    toPlugin({ event: 'keyDown', action: 'io.github.konf1ikt.cuemix5.volumedown', context: 'DN', payload: { settings: set } });
    await sleep(1500);
    toPlugin({ event: 'keyUp', action: 'io.github.konf1ikt.cuemix5.volumedown', context: 'DN', payload: { settings: set } });
    await sleep(300);
    const afterHold = cli('get', TARGET);
    check(/-inf dB/.test(afterHold), `holding down repeats to -inf (${afterHold})`);

    toPlugin({ event: 'keyDown', action: 'io.github.konf1ikt.cuemix5.mute', context: 'MU', payload: { settings: {} } });
    await sleep(300);
    check(/muted/.test(cli('get', TARGET)), 'mute key mutes');
    lastImage('MU', 'mute-on');
    lastImage('UP', 'up-while-muted');

    cli('mute', TARGET, 'off'); // change from outside the plugin
    await sleep(700);
    const ext = lastImage('MU', 'mute-off-external');
    check(!/muted/.test(cli('get', TARGET)), `external unmute picked up by polling (${ext.file})`);

    // +6 dB ceiling, tested while muted so nothing is loud
    cli('mute', TARGET, 'on');
    cli('set', TARGET, '10');
    check(/\+?6\.0 dB \(muted\)/.test(cli('get', TARGET)), `set clamps to +6 dB (${cli('get', TARGET)})`);
    toPlugin({ event: 'keyDown', action: 'io.github.konf1ikt.cuemix5.volumeup', context: 'UP', payload: { settings: set } });
    toPlugin({ event: 'keyUp', action: 'io.github.konf1ikt.cuemix5.volumeup', context: 'UP', payload: { settings: set } });
    await sleep(300);
    check(/6\.0 dB/.test(cli('get', TARGET)), 'up key stops at +6 dB');
    cli('set', TARGET, 'off');
    cli('mute', TARGET, 'off');

    // default target for a fresh key is the first configured target
    toPlugin({ event: 'willAppear', action: 'io.github.konf1ikt.cuemix5.volumeup', context: 'NEW', payload: { settings: {} } });
    await sleep(600);
    lastImage('NEW', 'new-key-default');

    // mix select
    toPlugin({ event: 'willAppear', action: 'io.github.konf1ikt.cuemix5.mixselect', context: 'MX', payload: { settings: {} } });
    await sleep(400);
    lastImage('MX', 'mix-initial');
    const drawsBefore = events.filter((e) => e.event === 'setImage' && e.context === 'UP').length;
    toPlugin({ event: 'keyDown', action: 'io.github.konf1ikt.cuemix5.mixselect', context: 'MX', payload: {} });
    toPlugin({ event: 'keyUp', action: 'io.github.konf1ikt.cuemix5.mixselect', context: 'MX', payload: {} });
    await sleep(700);
    check(JSON.parse(fs.readFileSync(STATE)).mix === 'main', 'mix key selects main');
    check(/main mix/.test(cli('get', TARGET)), `CLI follows the selected mix (${cli('get', TARGET)})`);
    lastImage('MX', 'mix-main');
    lastImage('UP', 'up-main-mix');
    check(events.filter((e) => e.event === 'setImage' && e.context === 'UP').length > drawsBefore, 'channel keys redraw for the new mix');
    fs.writeFileSync(STATE, JSON.stringify({ mix: 'phones' })); // as `cuemix mix phones` would
    await sleep(700);
    lastImage('MX', 'mix-back-to-phones-via-cli');
    check(/phones mix/.test(cli('get', TARGET)), 'plugin and CLI back on phones');

    // hold Mix Select: toggles the selected (phones) master mute, then restore
    const isMuted = () => /muted/.test(cli('get', 'phones-master'));
    const was = isMuted();
    const hold = async () => {
      toPlugin({ event: 'keyDown', action: 'io.github.konf1ikt.cuemix5.mixselect', context: 'MX', payload: {} });
      await sleep(800);
      toPlugin({ event: 'keyUp', action: 'io.github.konf1ikt.cuemix5.mixselect', context: 'MX', payload: {} });
      await sleep(400);
    };
    await hold();
    check(isMuted() !== was, `hold toggles the phones master mute (now ${isMuted() ? 'muted' : 'unmuted'})`);
    check(JSON.parse(fs.readFileSync(STATE)).mix === 'phones', 'hold does not switch the mix');
    lastImage('MX', 'mix-after-hold');
    await hold();
    check(isMuted() === was, 'second hold restores the phones master mute');
    lastImage('MX', 'mix-after-second-hold');

    toPlugin({ event: 'propertyInspectorDidAppear', action: 'io.github.konf1ikt.cuemix5.mute', context: 'MU' });
    await sleep(200);
    const pi = events.find((e) => e.event === 'sendToPropertyInspector');
    check(pi && pi.payload.targets.includes('phones-master'), 'property inspector gets target list');
    check(pi && pi.payload.defaultTarget === 'main1-2', 'default target is main1-2');
  } catch (e) {
    console.error(e); ok = false;
  } finally {
    cli('set', TARGET, 'off');
    cli('mute', TARGET, 'off');
    console.log('after:', cli('get', TARGET));
    plugin.kill();
    server.close();
    if (sock) sock.destroy();
    console.log(`images in ${outDir}`);
    process.exitCode = ok ? 0 : 1;
  }
})();
