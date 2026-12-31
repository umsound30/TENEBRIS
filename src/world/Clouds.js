import * as THREE from 'three';

const vertex = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragment = `
uniform float uTime;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
void main() {
  vec2 uv = vDir.xz / (vDir.y + 0.22);
  float n = fbm(uv * 1.6 + vec2(uTime * 0.025, uTime * 0.01));
  float detail = fbm(uv * 4.0 - vec2(uTime * 0.04, 0.0));
  float cover = smoothstep(0.36, 0.72, n + detail * 0.18 - 0.08);
  vec3 color = mix(vec3(0.05, 0.07, 0.11), vec3(0.2, 0.25, 0.34), detail * cover);
  gl_FragColor = vec4(color, cover * smoothstep(0.02, 0.22, vDir.y) * 0.94);
  #include <colorspace_fragment>
}`;

// Storm clouds drawn on a dome that follows the camera and drifts across the moon.
export class Clouds {
  constructor(scene, camera) {
    this.camera = camera;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: vertex,
      fragmentShader: fragment,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), this.material);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    this.dome.raycast = () => {};
    scene.add(this.dome);
  }

  update(time) {
    this.material.uniforms.uTime.value = time;
    this.dome.position.copy(this.camera.position);
  }
}
