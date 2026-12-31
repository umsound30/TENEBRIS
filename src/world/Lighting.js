import * as THREE from 'three';

export class Lighting {
  constructor(scene) {
    this.scene = scene;
    this.lanterns = [];

    scene.add(new THREE.HemisphereLight(0x6f86a8, 0x211b16, 0.82));

    const moon = new THREE.DirectionalLight(0x9db6e0, 1.12);
    moon.position.set(22, 35, 10);
    moon.target.position.set(0, 0, -5);
    moon.castShadow = true;
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.04;
    Object.assign(moon.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 90 });
    scene.add(moon, moon.target);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(4, 32),
      new THREE.MeshBasicMaterial({ color: 0xcfd9e8, fog: false }),
    );
    disc.position.set(80, 68, -150);
    disc.lookAt(0, 0, 0);
    scene.add(disc);
  }

  lantern(x, y, z, intensity = 9) {
    const light = new THREE.PointLight(0xffa85c, intensity, 13, 2.0);
    light.position.set(x, y, z);
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffbd73 }),
    );
    glow.position.copy(light.position);
    this.scene.add(light, glow);
    this.lanterns.push({ light, base: intensity, seed: Math.random() * 10 });
  }

  update(time) {
    for (const { light, base, seed } of this.lanterns) {
      const slow = Math.sin(time * 2.1 + seed) * 0.025;
      const flutter = Math.sin(time * 8.7 + seed * 2.3) * 0.035;
      const irregular = Math.sin(time * 19.3 + seed * 4.7) * 0.018;
      light.intensity = base * (0.91 + slow + flutter + irregular);
    }
  }
}
