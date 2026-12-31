import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import puddleVertexShader from '../shaders/puddles.vert.glsl?raw';
import puddleFragmentShader from '../shaders/puddles.frag.glsl?raw';

/** Low-cost, merged puddle geometry for the exposed village road. */
export class Puddles {
  constructor(scene, camera, count = 62) {
    this.scene = scene;
    this.camera = camera;
    this.seed = 0x71e4b;
    this.time = 0;

    const geometries = [];
    for (let i = 0; i < count; i++) {
      const geometry = new THREE.CircleGeometry(1, 24);
      this.distortOutline(geometry, this.random() * Math.PI * 2);

      // Most pools gather in shallow roadside drainage channels; a smaller
      // share remains scattered through the wheel track and muddy centre.
      const edgePool = this.random() > 0.28;
      const edgeSide = this.random() > 0.5 ? 1 : -1;
      const radiusX = edgePool ? 0.2 + this.random() * 0.42 : 0.22 + this.random() * 0.48;
      const radiusZ = edgePool ? 0.48 + this.random() * 1.18 : 0.32 + this.random() * 0.92;
      geometry.scale(radiusX, radiusZ, 1);
      geometry.rotateX(-Math.PI / 2);

      const x = edgePool ? edgeSide * (2.05 + this.random() * 0.92) : (this.random() - 0.5) * 3.45;
      const z = 36 - this.random() * 112;
      geometry.translate(x, 0.022 + this.random() * 0.002, z);
      geometries.push(geometry);
    }

    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) throw new Error('TENEBRIS could not build puddle geometry');

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.78 },
        uCameraPosition: { value: camera.position.clone() },
      },
      vertexShader: puddleVertexShader,
      fragmentShader: puddleFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      toneMapped: true,
    });

    this.mesh = new THREE.Mesh(merged, this.material);
    this.mesh.name = 'TENEBRIS_Road_Puddles';
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    scene.add(this.mesh);
  }

  random() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  distortOutline(geometry, seed) {
    const position = geometry.attributes.position;
    for (let i = 1; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const angle = Math.atan2(y, x);
      const radius = 1
        + Math.sin(angle * 3 + seed) * 0.075
        + Math.cos(angle * 5 - seed * 0.6) * 0.035;
      position.setXY(i, x * radius, y * radius);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  update(time) {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uCameraPosition.value.copy(this.camera.position);
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
