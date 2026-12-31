import * as THREE from 'three';

const MAX = 26000;
const TILE = 12;
// Area covered by the trample map (the walkable village).
const AREA = { x: -30, z: -44, w: 60, d: 84 };
const RES = 3; // trample cells per metre

/** A clump of curved, tapered blades with a dark root and a pale tip. */
function clump(blades) {
  const position = [];
  const normal = [];
  const color = [];
  const index = [];
  const root = new THREE.Color(0x253318);
  const mid = new THREE.Color(0x647d32);
  const tip = new THREE.Color(0xb4b468);
  const c = new THREE.Color();
  const SEG = 4;

  for (let b = 0; b < blades; b++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.32;
    const face = Math.random() * Math.PI * 2;
    const h = 0.2 + Math.random() * 0.28;
    const lean = 0.05 + Math.random() * 0.2;
    const width = 0.014 + Math.random() * 0.012;
    const dry = Math.random() < 0.18;
    const fx = Math.cos(face);
    const fz = Math.sin(face);
    const base = position.length / 3;

    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      // Blades rise, then droop forward under their own weight.
      const x = Math.cos(a) * r + fx * lean * t * t;
      const z = Math.sin(a) * r + fz * lean * t * t;
      const y = h * (t - 0.18 * t * t);
      const w = width * (1 - t * t * 0.95);
      c.copy(root).lerp(mid, Math.min(1, t * 1.6)).lerp(tip, Math.max(0, t - 0.55) * (dry ? 2.2 : 1));
      for (const side of [-1, 1]) {
        position.push(x - fz * w * side, y, z + fx * w * side);
        // Mostly-upward normals give a soft, even field instead of flickering facets.
        normal.push(fx * 0.3, 0.95, fz * 0.3);
        color.push(c.r, c.g, c.b);
      }
      if (s < SEG) {
        const i = base + s * 2;
        index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  return geo;
}

export class Grass {
  tiles = [];
  patches = [];
  distance = 30;

  constructor(scene, isClear) {
    this.cols = AREA.w * RES;
    this.rows = AREA.d * RES;
    this.data = new Uint8Array(this.cols * this.rows * 4);
    this.map = new THREE.DataTexture(this.data, this.cols, this.rows);
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
    this.pressed = new Set();
    this.uniforms = { uTime: { value: 0 }, uTrample: { value: this.map } };
    this.material = this.createMaterial();
    this.plantPatches(isClear);
    this.plant(scene, isClear);
    this.clear();
  }

  createMaterial() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = `uniform float uTime;\nuniform sampler2D uTrample;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
         vec2 rootXZ = instanceMatrix[3].xz;
         float bend = clamp(position.y * 2.4, 0.0, 1.0);
         bend *= bend;
         float tall = length(instanceMatrix[1].xyz);

         // Gusts roll across the field, with a fast flutter on top.
         float gust = sin(dot(rootXZ, vec2(0.21, 0.13)) - uTime * 1.6) * 0.5 + 0.5;
         gust *= gust;
         float flutter = sin(uTime * 5.0 + rootXZ.x * 3.1 + rootXZ.y * 2.3 + position.x * 20.0);
         vec2 wind = vec2(0.8, 0.5) * (0.03 + gust * 0.13 + flutter * 0.012);
         mvPosition.xz += wind * bend * tall;

         // Trampled blades lie flat, pushed away from whatever stepped there.
         vec4 step = texture2D(uTrample, (rootXZ - vec2(${AREA.x}.0, ${AREA.z}.0)) / vec2(${AREA.w}.0, ${AREA.d}.0));
         vec2 away = step.gb * 2.0 - 1.0;
         mvPosition.xz += away * step.r * bend * 0.34 * tall;
         mvPosition.y *= 1.0 - step.r * 0.72;

         mvPosition = modelViewMatrix * mvPosition;
         gl_Position = projectionMatrix * mvPosition;`,
      );
      // Light both faces of a blade from above.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n normal *= faceDirection;',
      );
    };
    mat.customProgramCacheKey = () => 'grass-pbr-trample-wind-v1';
    return mat;
  }

  /** Tall stands of grass: cover to look at, but noisy to push through. */
  plantPatches(isClear) {
    for (let tries = 0; tries < 400 && this.patches.length < 16; tries++) {
      const x = (Math.random() - 0.5) * 32;
      const z = 36 - Math.random() * 76;
      const r = 1.2 + Math.random() * 1.3;
      if (isClear(x, z, r * 0.6)) this.patches.push({ x, z, r });
    }
  }

  isTall(x, z) {
    return this.patches.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.r ** 2);
  }

  plant(scene, isClear) {
    const spots = [];
    for (let i = 0; i < MAX; i++) {
      const tall = this.patches.length && i % 6 === 0;
      for (let tries = 0; tries < 20; tries++) {
        let x;
        let z;
        if (tall) {
          const p = this.patches[Math.floor(Math.random() * this.patches.length)];
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * p.r;
          x = p.x + Math.cos(a) * r;
          z = p.z + Math.sin(a) * r;
        } else {
          x = (Math.random() - 0.5) * (Math.random() < 0.82 ? 30 : 58);
          z = 39 - Math.random() * 82;
        }
        if (!isClear(x, z, 0.15)) continue;
        // Thin, short growth along the trodden edge of the road.
        const edge = Math.min(1, (Math.abs(x) - 2.3) / 2);
        const height = tall ? 1.7 + Math.random() * 0.7 : (0.45 + 0.55 * edge) * (0.7 + Math.random() * 0.7);
        spots.push({ x, z, height, width: tall ? 1.1 : 0.9 + Math.random() * 0.5 });
        break;
      }
    }

    // Split into tiles so anything off screen or lost in fog is never drawn.
    const groups = new Map();
    for (const s of spots) {
      const key = `${Math.floor(s.x / TILE)},${Math.floor(s.z / TILE)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    const geo = clump(8);
    const o = new THREE.Object3D();
    const tint = new THREE.Color();
    for (const list of groups.values()) {
      const mesh = new THREE.InstancedMesh(geo, this.material, list.length);
      list.forEach((s, i) => {
        o.position.set(s.x, 0, s.z);
        o.rotation.y = Math.random() * Math.PI * 2;
        o.scale.set(s.width, s.height, s.width);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, tint.setHSL(0.12 + Math.random() * 0.14, 0.25, 0.6 + Math.random() * 0.25));
      });
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 1;
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      scene.add(mesh);
      this.tiles.push({ mesh, total: list.length, center: mesh.boundingSphere.center });
    }
  }

  setQuality(count, distance) {
    const fraction = Math.min(1, count / MAX);
    for (const t of this.tiles) t.mesh.count = Math.floor(t.total * fraction);
    this.distance = distance;
  }

  /** Flatten grass around a point. */
  press(x, z, radius) {
    const cx = (x - AREA.x) * RES;
    const cz = (z - AREA.z) * RES;
    const R = radius * RES;
    for (let r = Math.max(0, Math.floor(cz - R)); r <= Math.min(this.rows - 1, cz + R); r++) {
      for (let k = Math.max(0, Math.floor(cx - R)); k <= Math.min(this.cols - 1, cx + R); k++) {
        const dx = k + 0.5 - cx;
        const dz = r + 0.5 - cz;
        const d = Math.hypot(dx, dz);
        if (d > R) continue;
        const force = Math.min(255, 340 * (1 - d / R));
        const i = (r * this.cols + k) * 4;
        if (force < this.data[i]) continue;
        this.data[i] = force;
        this.data[i + 1] = 128 + (dx / (d || 1)) * 127;
        this.data[i + 2] = 128 + (dz / (d || 1)) * 127;
        this.pressed.add(i);
        this.dirty = true;
      }
    }
  }

  clear() {
    for (let i = 0; i < this.data.length; i += 4) this.data.set([0, 128, 128, 255], i);
    this.pressed.clear();
    this.map.needsUpdate = true;
  }

  update(dt, time, viewer) {
    this.uniforms.uTime.value = time;
    for (const t of this.tiles) {
      t.mesh.visible = Math.hypot(t.center.x - viewer.x, t.center.z - viewer.z) < this.distance + TILE;
    }
    // Grass springs back over about twelve seconds.
    this.recover = (this.recover ?? 0) + dt * 22;
    const amount = Math.floor(this.recover);
    if (amount > 0) {
      this.recover -= amount;
      for (const i of this.pressed) {
        this.data[i] = Math.max(0, this.data[i] - amount);
        if (!this.data[i]) this.pressed.delete(i);
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.map.needsUpdate = true;
      this.dirty = false;
    }
  }
}
