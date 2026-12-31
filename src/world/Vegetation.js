import * as THREE from 'three';
import { Grass } from './Grass.js';
import { foliageMaterial, leafCards } from './Foliage.js';

export class Vegetation {
  uniforms = { uTime: { value: 0 }, uWind: { value: 1 }, uPush: { value: [new THREE.Vector3(), new THREE.Vector3()] } };
  bushes = [];

  constructor(scene, isClear) {
    this.scene = scene;
    this.grass = new Grass(scene, isClear);
    this.addBushes(isClear);
  }

  scatter(isClear, margin) {
    for (let tries = 0; tries < 20; tries++) {
      // Denser near the road, where the player can actually see it.
      const x = (Math.random() < 0.7 ? (Math.random() - 0.5) * 36 : (Math.random() - 0.5) * 60);
      const z = 40 - Math.random() * 84;
      if (isClear(x, z, margin)) return [x, z];
    }
    return [28, 38];
  }

  addBushes(isClear) {
    const COUNT = 150;
    const center = new THREE.Vector3(0, 0.25, 0);
    const material = foliageMaterial(100, this.uniforms);
    // Three shapes, so neighbouring bushes do not look cloned.
    const shapes = [0, 1, 2].map(() => leafCards(70, () => {
      const point = new THREE.Vector3().randomDirection().multiplyScalar(0.25 + Math.random() * 0.3);
      point.y = Math.abs(point.y) * 1.2 + 0.1;
      return { point, center };
    }, 0.38));
    const o = new THREE.Object3D();
    const color = new THREE.Color();
    shapes.forEach((geo) => {
      const mesh = new THREE.InstancedMesh(geo, material, COUNT / shapes.length);
      for (let i = 0; i < mesh.count; i++) {
        const [x, z] = this.scatter(isClear, 0.8);
        const s = 0.8 + Math.random() * 0.9;
        o.position.set(x, 0, z);
        o.rotation.y = Math.random() * 6;
        o.scale.setScalar(s);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, color.setHSL(0.1 + Math.random() * 0.15, 0.2, 0.6 + Math.random() * 0.3));
        this.bushes.push({ x, z, r: 0.55 * s });
      }
      mesh.castShadow = true;
      this.add(mesh);
    });
  }

  add(mesh) {
    // Leaves never block the interaction ray, and testing them would be slow.
    mesh.raycast = () => {};
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  inBush(x, z) {
    return this.bushes.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < b.r ** 2);
  }

  /** Shake the leaves around whoever is moving: index 0 the player, 1 the creature. */
  push(index, x, z, active) {
    const target = this.uniforms.uPush.value[index];
    const moved = active && Math.hypot(x - target.x, z - target.y) > 0.004;
    target.set(x, z, moved ? 1 : target.z * 0.9);
  }

  update(dt, time, viewer) {
    this.uniforms.uTime.value = time;
    this.grass.update(dt, time, viewer);
  }
}
