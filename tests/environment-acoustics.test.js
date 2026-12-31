import test from 'node:test';
import assert from 'node:assert/strict';
import { indoorMixAt, rainSoundTransmission, spatialSound } from '../src/world/Acoustics.js';

const closedHouse = {
  minX: -3, maxX: 3, minZ: -4, maxZ: 4,
  door: { open: false }, doorway: { x: 3, z: 0 },
};

test('a player beneath a house roof receives the indoor ambience mix', () => {
  assert.equal(indoorMixAt([closedHouse], 0, 0), 1);
});

test('an open doorway blends indoor and outdoor sound near the threshold', () => {
  const house = { ...closedHouse, door: { open: true } };
  assert.equal(indoorMixAt([house], 2.8, 0), 0.58);
  assert.equal(indoorMixAt([house], 0, 0), 1);
});

test('outside positions use the outdoor mix', () => {
  assert.equal(indoorMixAt([closedHouse], 5, 0), 0);
});

test('rain masks outdoor sounds more than sheltered sounds', () => {
  const outside = rainSoundTransmission(0, 1);
  const inside = rainSoundTransmission(1, 1);
  assert.ok(outside < inside);
  assert.ok(Math.abs(outside - 0.76) < 0.001);
  assert.equal(inside, 1);
});

test('spatial sound pans left and right relative to the listener facing forward', () => {
  const left = spatialSound(-8, -10, 0, 0, 0);
  const right = spatialSound(8, -10, 0, 0, 0);
  const front = spatialSound(0, -10, 0, 0, 0);
  assert.ok(left.pan < -0.5);
  assert.ok(right.pan > 0.5);
  assert.ok(Math.abs(front.pan) < 0.001);
});

test('spatial sound attenuation decreases with distance', () => {
  const near = spatialSound(0, -4, 0, 0, 0);
  const far = spatialSound(0, -26, 0, 0, 0);
  assert.ok(near.gain > far.gain);
  assert.equal(spatialSound(0, -50, 0, 0, 0).gain, 0);
});
