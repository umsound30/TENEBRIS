import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const modelPath = fileURLToPath(new URL('../public/assets/models/watcher.glb', import.meta.url));

function readGlb(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'GLB magic');
  assert.equal(bytes.readUInt32LE(4), 2, 'GLB version');
  assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB declared length');
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON', 'first chunk is JSON');
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const binHeader = 20 + jsonLength;
  const binLength = bytes.readUInt32LE(binHeader);
  assert.equal(bytes.toString('ascii', binHeader + 4, binHeader + 8), 'BIN\0', 'second chunk is binary');
  assert.ok(binHeader + 8 + binLength <= bytes.length, 'binary chunk fits in GLB');
  return { json, binLength };
}

test('Watcher GLB is a valid v2 container with embedded geometry and textures', async () => {
  const bytes = await readFile(modelPath);
  const { json, binLength } = readGlb(bytes);
  assert.equal(json.asset.version, '2.0');
  assert.equal(json.meshes.length, 19, 'model has grouped articulated mesh objects');
  assert.equal(json.nodes.length, 37, 'model has a named transform hierarchy');
  for (const mesh of json.meshes) for (const primitive of mesh.primitives) {
    assert.ok(Number.isInteger(primitive.attributes.TEXCOORD_0), `${mesh.name} exposes UVs for its PBR maps`);
  }
  assert.equal(json.images.length, 3, 'albedo, normal and roughness maps are embedded');
  assert.ok(json.images.every((image) => Number.isInteger(image.bufferView)), 'textures are embedded as buffer views');
  assert.ok(json.buffers[0].byteLength <= binLength, 'buffer byte length fits binary chunk');
});

test('Watcher GLB exposes all intended animation clips and valid node targets', async () => {
  const bytes = await readFile(modelPath);
  const { json } = readGlb(bytes);
  const names = json.animations.map((clip) => clip.name);
  for (const name of ['Idle', 'Listen', 'Stalk', 'Sprint', 'Search', 'Attack']) assert.ok(names.includes(name), `missing ${name} clip`);
  for (const clip of json.animations) {
    assert.ok(clip.channels.length > 0, `${clip.name} has channels`);
    for (const channel of clip.channels) {
      assert.ok(channel.target.node >= 0 && channel.target.node < json.nodes.length, `${clip.name} targets an existing node`);
      assert.equal(channel.target.path, 'rotation');
      const sampler = clip.samplers[channel.sampler];
      assert.ok(sampler, `${clip.name} sampler exists`);
      assert.equal(json.accessors[sampler.output].type, 'VEC4');
      assert.equal(json.accessors[sampler.input].type, 'SCALAR');
    }
  }
});

test('runtime loads the rigged Watcher with a procedural fallback', async () => {
  const source = await readFile(new URL('../src/enemy/Watcher.js', import.meta.url), 'utf8');
  assert.match(source, /new THREE\.AnimationMixer/);
  assert.match(source, /buildProcedural\(\)/);
  assert.match(source, /crossFadeFrom/);
});
