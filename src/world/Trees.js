import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { foliageMaterial, leafCards } from './Foliage.js';

const UP = new THREE.Vector3(0, 1, 0);

/** One tapering, crooked limb made of rings, with child branches along it. */
function limb(parts, tips, start, dir, length, radius, depth) {
  // More rings and a fuller cross-section remove the low-poly trunk silhouette.
  const SEG = depth > 1 ? 10 : depth === 1 ? 7 : 5;
  const SIDES = depth > 2 ? 14 : depth === 2 ? 9 : 6;
  const position = [];
  const uv = [];
  const index = [];
  const spine = [start.clone()];
  const heading = dir.clone().normalize();
  const point = start.clone();

  for (let s = 0; s <= SEG; s++) {
    const t = s / SEG;
    const r = radius * (1 - t * 0.65);
    const side = new THREE.Vector3().crossVectors(heading, Math.abs(heading.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
    const other = new THREE.Vector3().crossVectors(heading, side);
    // The trunk flares into roots at the ground.
    const flare = depth === 3 && s === 0 ? 1.8 : 1;
    for (let k = 0; k <= SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      const rough = k === SIDES
        ? 1
        : 0.86
          + Math.sin(k * 7.13 + s * 2.71 + depth * 1.9) * 0.075
          + Math.cos(k * 3.7 - s * 1.3) * 0.035;
      const p = point.clone()
        .addScaledVector(side, Math.cos(a) * r * flare * rough)
        .addScaledVector(other, Math.sin(a) * r * flare * rough);
      position.push(p.x, p.y, p.z);
      uv.push((k / SIDES) * 2, t * length * 0.8);
    }
    if (s < SEG) {
      heading.x += (Math.random() - 0.5) * 0.35;
      heading.z += (Math.random() - 0.5) * 0.35;
      heading.y += 0.06;
      heading.normalize();
      point.addScaledVector(heading, length / SEG);
      spine.push(point.clone());
    }
  }
  for (let s = 0; s < SEG; s++) {
    for (let k = 0; k < SIDES; k++) {
      const a = s * (SIDES + 1) + k;
      const b = a + SIDES + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  parts.push(geo);

  if (depth === 0) {
    tips.push(point.clone());
    return;
  }
  const children = depth === 3 ? 6 : 3;
  for (let i = 0; i < children; i++) {
    const at = spine[Math.max(2, Math.round(SEG * (0.4 + (i / children) * 0.6)))];
    const a = i * 2.4 + Math.random();
    const out = new THREE.Vector3(Math.cos(a), 0.25 + Math.random() * 0.8, Math.sin(a));
    limb(parts, tips, at, out, length * (0.45 + Math.random() * 0.2), radius * 0.4, depth - 1);
  }
}

// A few unique trees, instanced many times at different sizes and angles.
export class Trees {
  buildBlenderTrees(scene, spots, treeAsset) {
    const root = treeAsset.scene;
    root.updateMatrixWorld(true);
    const dummy = new THREE.Object3D();
    const instance = new THREE.Matrix4();
    const world = new THREE.Matrix4();
    root.traverse((source) => {
      if (!source.isMesh || !source.geometry || !source.material) return;
      const mesh = new THREE.InstancedMesh(source.geometry, source.material, spots.length);
      mesh.name = 'TENEBRIS_Blender_Forest_Instance';
      spots.forEach(({ x, z, scale }, index) => {
        dummy.position.set(x, -0.05, z);
        dummy.rotation.set(0, index * 2.4, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        world.multiplyMatrices(dummy.matrix, source.matrixWorld);
        mesh.setMatrixAt(index, world);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = spots.some((spot) => Math.abs(spot.x) < 18);
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      scene.add(mesh);
    });
  }

  constructor(scene, spots, bark, uniforms, treeAsset = null) {
    if (treeAsset?.scene) {
      this.buildBlenderTrees(scene, spots, treeAsset);
      return;
    }
    const broadLeaves = foliageMaterial(104, uniforms, { needles: false, sway: 0.045 });
    const needles = foliageMaterial(88, uniforms, { needles: true, sway: 0.025 });
    const variants = [0, 1, 2, 3].map((n) => {
      const parts = [];
      const tips = [];
      limb(parts, tips, new THREE.Vector3(), UP, 3.8 + Math.random() * 0.8, 0.27, 3);

      // Buttress roots broaden into the ground, breaking up the cone-like trunk base.
      for (let root = 0; root < 7; root++) {
        const angle = (root / 7) * Math.PI * 2 + Math.random() * 0.2;
        const direction = new THREE.Vector3(
          Math.cos(angle),
          -0.18 - Math.random() * 0.08,
          Math.sin(angle),
        );
        // Keep roots out of the foliage sampling points.
        limb(parts, [], new THREE.Vector3(0, 0.16, 0), direction, 0.72 + Math.random() * 0.32, 0.13, 0);
      }

      // Release the source branches once their shared trunk mesh has been built.
      const wood = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();

      // Two variants are dead; two still carry layered, denser foliage.
      const leaves = n < 2 ? null : leafCards(n === 2 ? 520 : 420, (i) => {
        const center = tips[i % tips.length];
        const point = new THREE.Vector3().randomDirection().multiplyScalar(Math.random() * 0.55).add(center);
        return { point, center };
      }, n === 2 ? 0.82 : 0.75);
      return { wood, leaves, leafMaterial: n === 2 ? broadLeaves : needles };
    });

    const o = new THREE.Object3D();
    variants.forEach(({ wood, leaves, leafMaterial }, n) => {
      const mine = spots.filter((_, i) => i % variants.length === n);
      // Only trees beside the village cast shadows; the distant forest is just silhouette.
      for (const near of [true, false]) {
        const list = mine.filter((t) => (Math.abs(t.x) < 18) === near);
        for (const [geo, material] of [[wood, bark], [leaves, leafMaterial]]) {
          if (!geo || !list.length) continue;
          const mesh = new THREE.InstancedMesh(geo, material, list.length);
          list.forEach(({ x, z, scale }, i) => {
            o.position.set(x, -0.05, z);
            o.rotation.y = i * 2.4 + n;
            o.scale.setScalar(scale);
            o.updateMatrix();
            mesh.setMatrixAt(i, o.matrix);
          });
          mesh.castShadow = near;
          mesh.receiveShadow = true;
          mesh.raycast = () => {};
          scene.add(mesh);
        }
      }
    });
  }
}
