import * as THREE from 'three';
import { QUALITY_PRESETS, resolveQualityPreset } from '../engine/RenderQuality.ts';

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
    this.quality = QUALITY_PRESETS.medium;

    window.addEventListener('resize', () => this.resize());
  }

  setQuality(name) {
    this.quality = resolveQualityPreset(name);
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.scene.traverse((o) => {
      if (o.isLight && o.shadow) {
        o.shadow.mapSize.setScalar(this.quality.mapSize);
        o.shadow.map?.dispose();
        o.shadow.map = null;
      }
      const materials = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const material of materials) {
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap']) {
          const texture = material[key];
          if (texture?.isTexture) {
            texture.anisotropy = this.quality.anisotropy;
            texture.needsUpdate = true;
          }
        }
        material.needsUpdate = true;
      }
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
