import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyWetSurface } from '../materials/WetSurface.js';

/**
 * Loads the game's authored, tileable PBR materials. The texture files are
 * generated locally by scripts/generate_materials.py; the running game needs
 * no network connection and no third-party asset service.
 */
export class AssetLoader {
  materials = {};
  models = {};

  async load(onProgress) {
    const definitions = [
      { key: 'ground', label: 'Preparing wet earth', repeat: [34, 34], roughness: 0.97, normal: 0.65 },
      { key: 'stone', label: 'Weathering village masonry', repeat: [3, 2], roughness: 0.94, normal: 0.82 },
      { key: 'wood', label: 'Ageing timber and floorboards', repeat: [2, 2], roughness: 0.88, normal: 0.72 },
      { key: 'roof', label: 'Laying old clay tiles', repeat: [4, 3], roughness: 0.91, normal: 0.76 },
      { key: 'bark', label: 'Texturing old trees', repeat: [1, 2], roughness: 0.98, normal: 0.8 },
      { key: 'plaster', label: 'Dampening interior plaster', repeat: [2, 1.5], roughness: 0.96, normal: 0.62 },
    ];
    const loader = new THREE.TextureLoader();
    const base = `${import.meta.env.BASE_URL}assets/materials/`;

    for (let i = 0; i < definitions.length; i++) {
      const def = definitions[i];
      onProgress(i / (definitions.length + 1), def.label);
      const [map, normalMap, roughnessMap] = await Promise.all([
        loader.loadAsync(`${base}${def.key}-albedo.webp`),
        loader.loadAsync(`${base}${def.key}-normal.png`),
        loader.loadAsync(`${base}${def.key}-roughness.webp`),
      ]);

      for (const texture of [map, normalMap, roughnessMap]) {
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(...def.repeat);
        texture.anisotropy = 8;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
      }
      map.colorSpace = THREE.SRGBColorSpace;
      normalMap.colorSpace = THREE.NoColorSpace;
      roughnessMap.colorSpace = THREE.NoColorSpace;

      const material = new THREE.MeshStandardMaterial({
        map,
        normalMap,
        roughnessMap,
        roughness: def.roughness,
        metalness: 0,
      });
      material.normalScale.set(def.normal, def.normal);
      if (def.key === 'ground') applyWetSurface(material, 0.62);
      if (def.key === 'stone') applyWetSurface(material, 0.16);
      this.materials[def.key] = material;
    }

    // Kept separate so future chapters can use different surface treatments.
    this.materials.iron = new THREE.MeshStandardMaterial({ color: 0x292b2d, metalness: 0.72, roughness: 0.68 });
    this.materials.glass = new THREE.MeshStandardMaterial({ color: 0x172229, metalness: 0.22, roughness: 0.22 });

    // Blender-authored GLB models are loaded locally. Missing exports are
    // non-fatal: each system retains its procedural fallback until the asset
    // pack has been generated with blender/build_tenebris_assets.py.
    onProgress(0.9, 'Loading Blender-authored world assets');
    const modelLoader = new GLTFLoader();
    const modelNames = ['watcher', 'house', 'tree', 'table', 'chair', 'bed', 'wardrobe', 'chest', 'shelf', 'crate', 'barrel', 'cart', 'well', 'scarecrow', 'rock', 'radio', 'fence_panel', 'gravestone', 'woodpile', 'hay_bale', 'lamp_post', 'chapel'];
    await Promise.all(modelNames.map(async (name) => {
      try {
        this.models[name] = await modelLoader.loadAsync(
          `${import.meta.env.BASE_URL}assets/models/${name}.glb`,
        );
      } catch (error) {
        this.models[name] = null;
        console.info(`TENEBRIS: Blender asset ${name}.glb unavailable; using the built-in fallback.`);
      }
    }));

    onProgress(0.96, 'Preparing the last details');
    await document.fonts.ready;
    onProgress(1, 'The village is waiting');
  }
}
