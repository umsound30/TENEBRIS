import * as THREE from 'three';

/** A sprig of individual leaves on a transparent background. */
function leafTexture(hue, needles = false) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  for (let i = 0; i < (needles ? 520 : 75); i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 100;
    g.save();
    g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    g.rotate(a + (Math.random() - 0.5) * 1.6);
    const light = 17 + Math.random() * 24;
    g.fillStyle = `hsl(${hue + Math.random() * 30 - 15}, ${18 + Math.random() * 20}%, ${light}%)`;
    const len = needles ? 14 + Math.random() * 16 : 17 + Math.random() * 14;
    const wide = needles ? 1.6 : len * 0.42;
    g.beginPath();
    g.moveTo(-len, 0);
    g.quadraticCurveTo(0, -wide, len, 0);
    g.quadraticCurveTo(0, wide, -len, 0);
    g.fill();
    if (!needles) {
      // Fine midrib and secondary veins catch small highlights at close range.
      g.strokeStyle = `hsla(${hue + 8}, 34%, ${light + 17}%, 0.72)`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-len * 0.88, 0);
      g.lineTo(len * 0.88, 0);
      g.moveTo(-len * 0.12, 0);
      g.lineTo(len * 0.18, -wide * 0.58);
      g.moveTo(len * 0.08, 0);
      g.lineTo(len * 0.36, wide * 0.52);
      g.stroke();
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Wind sway, plus shaking around the two places passed in `uniforms.uPush`. */
export function foliageMaterial(hue, uniforms, { needles = false, sway = 0.04 } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map: leafTexture(hue, needles),
    color: 0xd7dfc4,
    roughness: needles ? 0.88 : 0.94,
    metalness: 0,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform float uTime;\\nuniform float uWind;\\nuniform vec3 uPush[2];\\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
       vec2 rootXZ = instanceMatrix[3].xz;
       float phase = dot(mvPosition.xyz, vec3(2.1, 1.7, 2.6));
       float gust = clamp(uWind, 0.55, 1.55);
       float amount = ${sway.toFixed(3)} * gust * clamp(position.y, 0.0, 2.0);
       mvPosition.x += (sin(uTime * 1.4 + rootXZ.x) + sin(uTime * 4.3 + phase) * 0.3) * amount;
       mvPosition.z += cos(uTime * 1.1 + rootXZ.y) * amount;
       for (int i = 0; i < 2; i++) {
         float near = uPush[i].z * (1.0 - smoothstep(0.4, 1.2, distance(rootXZ, uPush[i].xy)));
         mvPosition.xz += vec2(sin(uTime * 19.0 + phase), cos(uTime * 17.0 + phase)) * near * 0.07;
       }
       mvPosition = modelViewMatrix * mvPosition;
       gl_Position = projectionMatrix * mvPosition;`,
    );
    // Both faces of a leaf card are lit consistently by the physically based shader.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\\n normal *= faceDirection;',
    );
  };
  mat.customProgramCacheKey = () => `foliage-pbr-${sway}`;
  return mat;
}

/** Scatter textured cards around points; normals point outwards for soft, round shading. */
export function leafCards(count, sample, size) {
  const position = [];
  const normal = [];
  const uv = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const { point, center } = sample(i);
    const out = point.clone().sub(center).normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize();
    q.setFromEuler(e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    const s = size * (0.7 + Math.random() * 0.6);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((x - 0.5) * s, (y - 0.5) * s, 0).applyQuaternion(q).add(point);
      position.push(v.x, v.y, v.z);
      normal.push(out.x, out.y, out.z);
      uv.push(x, y);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}
