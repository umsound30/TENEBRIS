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
  }
}
