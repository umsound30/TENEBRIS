import * as THREE from 'three';

export class Lighting {
  constructor(scene) {
    this.scene = scene;
    this.lanterns = [];

    // Cool, low-intensity sky fill keeps silhouettes readable without flattening shadows.
    this.skyFill = new THREE.HemisphereLight(0x788da9, 0x17130f, 0.38);
    this.skyBaseIntensity = this.skyFill.intensity;
    scene.add(this.skyFill);

    const moon = new THREE.DirectionalLight(0x9eb8df, 0.92);
    this.moonLight = moon;
    this.moonBaseIntensity = moon.intensity;
    this.baseFogDensity = scene.fog?.isFogExp2 ? scene.fog.density : null;
    moon.position.set(22, 35, 10);
    moon.target.position.set(0, 0, -5);
    moon.castShadow = true;
    moon.shadow.bias = -0.00035;
    moon.shadow.normalBias = 0.035;
    moon.shadow.radius = 4;
    moon.shadow.autoUpdate = true;
    Object.assign(moon.shadow.camera, {
      left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 100,
    });
    scene.add(moon, moon.target);

    // A restrained moon disc gives the sky a visible source of direction.
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 48),
      new THREE.MeshBasicMaterial({ color: 0xd7e0ec, fog: false, toneMapped: false }),
    );
    disc.position.set(80, 68, -150);
    disc.lookAt(0, 0, 0);
    scene.add(disc);
  }

  lantern(x, y, z, intensity = 9) {
    const light = new THREE.PointLight(0xffa85c, intensity, 15, 2.0);
    light.position.set(x, y, z);
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffbd73, toneMapped: false }),
    );
    glow.position.copy(light.position);
    this.scene.add(light, glow);
    this.lanterns.push({ light, glow, base: intensity, seed: Math.random() * 10 });
  }

  update(time) {
    // Slow cloud cover subtly softens moonlight and thickens the distant haze.
    const cloudVeil = 0.94
      + Math.sin(time * 0.021 + 1.3) * 0.026
      + Math.sin(time * 0.008 - 0.6) * 0.018;
    // Distant lightning briefly lifts the storm lighting. The staggered,
    // narrow pulses repeat on a long cycle so flashes feel irregular, not rhythmic.
    const stormPhase = time % 43;
    const flash = Math.min(1,
      Math.exp(-Math.pow((stormPhase - 12.7) / 0.075, 2))
      + 0.62 * Math.exp(-Math.pow((stormPhase - 13.04) / 0.12, 2))
      + 0.34 * Math.exp(-Math.pow((stormPhase - 32.6) / 0.1, 2)),
    );
    this.moonLight.intensity = this.moonBaseIntensity * cloudVeil + flash * 2.35;
    this.skyFill.intensity = this.skyBaseIntensity * (1.04 - cloudVeil * 0.08) + flash * 0.72;
    if (this.baseFogDensity !== null) {
      this.scene.fog.density = this.baseFogDensity * (1.08 - cloudVeil * 0.08);
    }

    for (const { light, glow, base, seed } of this.lanterns) {
      // Layered, slightly irregular flicker instead of a uniform sine-wave pulse.
      const slow = Math.sin(time * 1.7 + seed) * 0.035;
      const flutter = Math.sin(time * 7.9 + seed * 2.3) * 0.055;
      const irregular = Math.sin(time * 17.1 + seed * 4.7) * 0.022;
      const flicker = Math.max(0.72, 0.91 + slow + flutter + irregular);
      if (light?.isLight) {
        light.intensity = base * flicker;
      }
      // A glow is decorative; never let a missing/disposed glow stop the game loop.
      if (glow?.scale && typeof glow.scale.setScalar === 'function') {
        glow.scale.setScalar(0.92 + (flicker - 0.72) * 0.22);
      }
    }
  }
}
