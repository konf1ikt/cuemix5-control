'use strict';
// Offline checks: the index math must reproduce the indices recorded by hand
// in docs/MATRIX-NOTES.md.
const test = require('node:test');
const assert = require('node:assert');
const { resolveTarget } = require('../src/cuemix');

const idx = (input, mix) => resolveTarget({ input, mix }).index;

test('Headphones mix indices match MATRIX-NOTES', () => {
  assert.strictEqual(idx('mic1', 'phones'), 320);
  assert.strictEqual(idx('line3', 'phones'), 322);
  assert.strictEqual(idx('adat1', 'phones'), 330);
  assert.strictEqual(idx('usb1-2', 'phones'), 338);
  assert.strictEqual(idx('usb3-4', 'phones'), 340);
  assert.strictEqual(idx('usb5-6', 'phones'), 342);
  assert.strictEqual(idx('usb7-8', 'phones'), 344);
  assert.strictEqual(idx('usb9-10', 'phones'), 346);
  assert.strictEqual(idx('usb-phones', 'phones'), 348);
  assert.strictEqual(idx('reverb', 'phones'), 350);
});

test('Line 5-6 mix indices match MATRIX-NOTES', () => {
  assert.strictEqual(idx('mic1', 'line5-6'), 128);
  assert.strictEqual(idx('usb1-2', 'line5-6'), 146);
  assert.strictEqual(idx('usb9-10', 'line5-6'), 154);
});

test('Mains mix indices match MATRIX-NOTES', () => {
  assert.strictEqual(idx('usb1-2', 'main'), 18);
  assert.strictEqual(idx('usb-phones', 'main'), 28);
  // The note labels Mains index 20 "Line 5-6", but every other recorded index
  // puts channel 20 at USB 3-4 (e.g. Phones 340). Treated as a note typo.
  assert.strictEqual(idx('usb3-4', 'main'), 20);
});

test('bus target uses koBusFader at the bus number', () => {
  const t = resolveTarget({ bus: 'phones' });
  assert.strictEqual(t.fader, 'koBusFader');
  assert.strictEqual(t.index, 10);
});

test('unknown names are rejected', () => {
  assert.throws(() => resolveTarget({ input: 'nope', mix: 'phones' }));
  assert.throws(() => resolveTarget({ input: 'usb3-4', mix: 'nope' }));
});
