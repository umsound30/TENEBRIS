import * as THREE from 'three';

const QUALITY = {
  low: { ratio: 0.7, shadows: false, mapSize: 512, rain: 450, grass: 4500, grassDistance: 17 },
  medium: { ratio: 1, shadows: true, mapSize: 1536, rain: 1100, grass: 12500, grassDistance: 27 },
  high: { ratio: 1.3, shadows: true, mapSize: 2048, rain: 2100, grass: 20500, grassDistance: 37 },
};

export class SceneManager {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, powerPreference: 'high-performance',
      alpha: false, stencil: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.useLegacyLights = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080d14);
    this.scene.fog = new THREE.FogExp2(0x080d14, 0.027);

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.08, 220);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.quality = QUALITY.medium;

    window.addEventListener('resize', () => this.resize());
  }

  setQuality(name) {
    this.quality = QUALITY[name] ?? QUALITY.medium;
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.scene.traverse((o) => {
      if (o.isLight && o.shadow) {
        o.shadow.mapSize.setScalar(this.quality.mapSize);
        o.shadow.map?.dispose();
        o.shadow.map = null;
      }
      if (o.material) o.material.needsUpdate = true;
    });
    this.resize();
  }

  resize() {
    const { innerWidth: w, innerHeight: h, devicePixelRatio: dpr } = window;
    this.renderer.setPixelRatio(Math.min(dpr, this.quality.ratio));
    this.renderer.setSize(Math.max(1, w), Math.max(1, h));
    this.camera.aspect = Math.max(1, w) / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
