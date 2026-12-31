import * as THREE from 'three';
import { indoorMixAt, rainSoundTransmission } from './Acoustics.js';

const MAX = 3000;

export class Weather {
  constructor(scene, camera) {
    this.camera = camera;
    this.positions = new Float32Array(MAX * 6);
    for (let i = 0; i < MAX; i++) this.drop(i, Math.random() * 14);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.rain = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x8ba3c4, transparent: true, opacity: 0.22 }),
    );
    this.rain.frustumCulled = false;
    this.rain.raycast = () => {};
    scene.add(this.rain);
    this.shelters = [];
  }

  drop(i, y) {
    const cx = this.camera.position.x + (Math.random() - 0.5) * 30;
    const cz = this.camera.position.z + (Math.random() - 0.5) * 30;
    this.positions.set([cx, y, cz, cx, y + 0.35, cz], i * 6);
  }

  setCount(n) {
    this.count = Math.min(n, MAX);
    this.rain.geometry.setDrawRange(0, this.count * 2);
  }

  getIndoorMix(x, z) {
    return indoorMixAt(this.shelters, x, z);
  }

  soundTransmissionAt(x, z) {
    return rainSoundTransmission(this.getIndoorMix(x, z), 1);
  }

  update(dt) {
    const p = this.positions;
    for (let i = 0; i < (this.count ?? MAX); i++) {
      const o = i * 6;
      p[o + 1] -= 13 * dt;
      p[o + 4] -= 13 * dt;
      // Keep the rain outside the houses.
      const inside = p[o + 1] < 4.5 && this.shelters.some(
        (s) => p[o] > s.minX && p[o] < s.maxX && p[o + 2] > s.minZ && p[o + 2] < s.maxZ,
      );
      if (p[o + 1] < 0 || inside) this.drop(i, 10 + Math.random() * 4);
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
  }
}
