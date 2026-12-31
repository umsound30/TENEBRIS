import test from 'node:test';
import assert from 'node:assert/strict';
import { Nav } from '../src/enemy/Nav.js';

const gate = (off = true) => ({
  minX: -2, maxX: 2, minZ: -18.2, maxZ: -17.8, off,
});
const wall = (minZ, maxZ) => ({
  minX: -2, maxX: 2, minZ, maxZ, off: false,
});
const door = (minZ, maxZ, open = false) => ({
  collider: { minX: -2, maxX: 2, minZ, maxZ, door: true, off: open },
  open,
});
const transmission = (colliders, doors, from, to) => new Nav(colliders, doors).soundTransmission(from, to);

const from = { x: 0, z: -10 };
const to = { x: 0, z: -1 };

test('a continuous wall attenuates sound once, regardless of collider thickness', () => {
  const thin = transmission([wall(-5.3, -4.7), gate()], [], from, to);
  const thick = transmission([wall(-6.1, -4.2), gate()], [], from, to);
  assert.ok(Math.abs(thin - 0.62) < 0.02, `expected one wall factor, got ${thin}`);
  assert.ok(Math.abs(thick - 0.62) < 0.02, `expected one wall factor, got ${thick}`);
});

test('two separate walls compound their acoustic loss', () => {
  const value = transmission([wall(-7.2, -6.8), wall(-4.2, -3.8), gate()], [], from, to);
  assert.ok(Math.abs(value - (0.62 * 0.62)) < 0.03, `expected two wall factors, got ${value}`);
});

test('a closed door attenuates sound and an open door does not', () => {
  const closed = door(-5.3, -4.7, false);
  const opened = door(-5.3, -4.7, true);
  const closedValue = transmission([gate()], [closed], from, to);
  const openValue = transmission([gate()], [opened], from, to);
  assert.ok(Math.abs(closedValue - 0.48) < 0.02, `expected closed-door factor, got ${closedValue}`);
  assert.ok(Math.abs(openValue - 1) < 0.02, `expected no open-door loss, got ${openValue}`);
});

test('the closed village gate attenuates sound only while closed', () => {
  const closed = transmission([gate(false)], [], { x: 0, z: -20 }, { x: 0, z: -16 });
  const open = transmission([gate(true)], [], { x: 0, z: -20 }, { x: 0, z: -16 });
  assert.ok(Math.abs(closed - 0.55) < 0.02, `expected gate factor, got ${closed}`);
  assert.ok(Math.abs(open - 1) < 0.02, `expected open gate to pass sound, got ${open}`);
});
