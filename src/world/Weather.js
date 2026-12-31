import * as THREE from 'three';
import { indoorMixAt, rainSoundTransmission } from './Acoustics.js';
import rainVertexShader from '../shaders/rain.vert.glsl?raw';
import rainFragmentShader from '../shaders/rain.frag.glsl?raw';

const MAX = 3000;

export class Weather {
  constructor(scene, camera) {
    this.camera = camera;
    // Set simulation values before creating particles; drop() uses wind.
    this.wind = 2.1;
    this.fallSpeed = 16;
    this.positions = new Float32Array(MAX * 6);
    this.lengths = new Float32Array(MAX);
    this.seeds = new Float32Array(MAX * 2);
    for (let i = 0; i < MAX; i++) this.drop(i, Math.random() * 16);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aRainSeed', new THREE.BufferAttribute(this.seeds, 1));
    this.rainMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRainColor: { value: new THREE.Color(0x9eb4d0) },
        uRainOpacity: { value: 0.3 },
      },
      vertexShader: rainVertexShader,
      fragmentShader: rainFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      toneMapped: false,
    });
    this.rain = new THREE.LineSegments(geo, this.rainMaterial);
    this.rain.frustumCulled = false;
    this.rain.raycast = () => {};
    scene.add(this.rain);
    this.shelters = [];
    this.runoffDrops = null;
    this.runoffPositions = null;
    this.runoffSpeeds = null;
    this.rain.position.set(camera.position.x, 0, camera.position.z);
  }

  drop(i, y) {
    // Particle coordinates are camera-local so the rain field follows the player.
    const x = (Math.random() - 0.5) * 34;
    const z = (Math.random() - 0.5) * 34;
    const length = 0.28 + Math.random() * 0.42;
    const o = i * 6;
    this.lengths[i] = length;
    const seed = Math.random();
    this.seeds[i * 2] = seed;
    this.seeds[i * 2 + 1] = seed;
    this.positions.set([x, y, z, x - this.wind * 0.045, y + length, z + 0.012], o);
  }

  setCount(n) {
    this.count = Math.max(0, Math.min(n, MAX));
    this.rain.geometry.setDrawRange(0, this.count * 2);
  }

  setShelters(shelters) {
    this.shelters = shelters;
    // A lightweight particle layer simulates runoff dripping from eaves and
    // water tracking down exposed window glass. It is one draw call per level.
    const count = Math.max(1, shelters.length) * 28;
    this.runoffPositions = new Float32Array(count * 3);
    this.runoffSpeeds = new Float32Array(count);
    this.runoffSources = new Array(count);
    for (let i = 0; i < count; i++) {
      const shelter = shelters[i % shelters.length];
      const windowDrop = i % 7 === 0;
      this.runoffSources[i] = { shelter, windowDrop, seed: Math.random() };
      this.respawnRunoff(i, true);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.runoffPositions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xb9cfe0,
      size: 0.035,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.runoffDrops = new THREE.Points(geometry, material);
    this.runoffDrops.name = 'TENEBRIS_Roof_Runoff';
    this.runoffDrops.frustumCulled = false;
    this.runoffDrops.raycast = () => {};
    this.rain.parent.add(this.runoffDrops);
  }

  respawnRunoff(index, initial = false) {
    const source = this.runoffSources[index];
    const shelter = source.shelter;
    const o = index * 3;
    if (source.windowDrop) {
      const side = source.seed < 0.5 ? -1 : 1;
      this.runoffPositions[o] = shelter.front + shelter.face * 0.215;
      this.runoffPositions[o + 1] = initial ? 1.05 + source.seed * 1.05 : 2.05;
      this.runoffPositions[o + 2] = shelter.cz + side * (shelter.windowOffset ?? 2.05) + (source.seed - 0.5) * 0.52;
      this.runoffSpeeds[index] = 0.22 + source.seed * 0.22;
    } else {
      const side = source.seed < 0.5 ? -1 : 1;
      this.runoffPositions[o] = side < 0 ? shelter.minX + 0.12 : shelter.maxX - 0.12;
      this.runoffPositions[o + 1] = initial ? source.seed * shelter.eaveY : shelter.eaveY;
      this.runoffPositions[o + 2] = shelter.minZ + 0.2 + source.seed * (shelter.maxZ - shelter.minZ - 0.4);
      this.runoffSpeeds[index] = 1.2 + source.seed * 1.8;
    }
  }

  getIndoorMix(x, z) {
    return indoorMixAt(this.shelters, x, z);
  }

  soundTransmissionAt(x, z) {
    return rainSoundTransmission(this.getIndoorMix(x, z), 1);
  }

  update(dt) {
    this.rainMaterial.uniforms.uTime.value += dt;
    // Wind moves in slow, uneven gusts; rain streaks lean with each change.
    const t = this.rainMaterial.uniforms.uTime.value;
    this.wind = 2.1
      + Math.sin(t * 0.31 + 0.8) * 0.85
      + Math.sin(t * 0.73 - 1.4) * 0.42;
    const p = this.positions;
    const count = this.count ?? MAX;
    this.rain.position.set(this.camera.position.x, 0, this.camera.position.z);

    for (let i = 0; i < count; i++) {
      const o = i * 6;
      p[o] -= this.wind * dt;
      p[o + 1] -= this.fallSpeed * dt;
      p[o + 3] = p[o] - this.wind * (0.028 + this.seeds[i * 2] * 0.025);
      p[o + 4] = p[o + 1] + this.lengths[i];
      p[o + 5] = p[o + 2] + 0.012 + this.wind * 0.002;

      const worldX = p[o] + this.rain.position.x;
      const worldZ = p[o + 2] + this.rain.position.z;
      const worldY = p[o + 1];
      const inside = worldY < 4.5 && this.shelters.some(
        (s) => worldX > s.minX && worldX < s.maxX && worldZ > s.minZ && worldZ < s.maxZ,
      );
      if (worldY < 0 || inside || Math.abs(p[o]) > 19 || Math.abs(p[o + 2]) > 19) {
        this.drop(i, 12 + Math.random() * 5);
      }
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
    this.rain.geometry.attributes.aRainSeed.needsUpdate = true;

    if (this.runoffDrops) {
      const positions = this.runoffPositions;
      for (let i = 0; i < this.runoffSpeeds.length; i++) {
        const o = i * 3;
        positions[o + 1] -= this.runoffSpeeds[i] * dt;
        if (positions[o + 1] < 0.04) this.respawnRunoff(i);
      }
      this.runoffDrops.geometry.attributes.position.needsUpdate = true;
    }
  }
}
