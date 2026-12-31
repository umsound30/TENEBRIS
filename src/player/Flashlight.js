import * as THREE from 'three';

export class Flashlight {
  constructor(view) {
    this.on = false;
    this.light = new THREE.SpotLight(0xfff0d0, 0, 32, 0.48, 0.65, 1.4);
    this.light.position.set(0.22, -0.18, 0.05);
    this.light.target.position.set(0, 0, -6);
    this.light.castShadow = true;
    this.light.shadow.bias = -0.002;
    this.light.shadow.camera.near = 0.3;
    view.camera.add(this.light, this.light.target);
    this.flicker = 0;
  }

  set(on) {
    this.on = on;
  }

  toggle() {
    this.on = !this.on;
  }

  update(dt) {
    this.flicker = Math.max(0, this.flicker - dt);
    const dim = this.flicker > 0 && Math.random() > 0.5 ? 0.1 : 1;
    // Intensity rather than visibility, so shaders are not recompiled on toggle.
    this.light.intensity = this.on ? 28 * dim : 0;
  }
}
