# TENEBRIS material pipeline

## Included maps

All maps are tileable 1024 × 1024 textures. They are original procedural assets generated for this project and do not require third-party attribution.

| Material | Albedo | Normal | Roughness | Use |
|---|---|---|---|---|
| Stone | `stone-albedo.webp` | `stone-normal.png` | `stone-roughness.webp` | Village walls, foundations and chapel |
| Timber | `wood-albedo.webp` | `wood-normal.png` | `wood-roughness.webp` | Doors, floors, beams and furniture |
| Clay roof | `roof-albedo.webp` | `roof-normal.png` | `roof-roughness.webp` | Pitched roof planes and spire |
| Earth | `ground-albedo.webp` | `ground-normal.png` | `ground-roughness.webp` | Soil and compacted road |
| Bark | `bark-albedo.webp` | `bark-normal.png` | `bark-roughness.webp` | Tree trunks |
| Watcher skin | `watcher-albedo.jpg` | `watcher-normal.png` | `watcher-roughness.jpg` | Embedded into `watcher.glb` |
| Plaster | `plaster-albedo.webp` | `plaster-normal.png` | `plaster-roughness.webp` | House interiors |

Albedo textures use sRGB. Normal and roughness maps use linear color space. Texture wrapping is repeat with mipmaps and anisotropic filtering. Materials are assembled in `src/core/AssetLoader.js`.

## Regenerate

```bash
python -m pip install numpy pillow
python scripts/generate_materials.py
```

The separate Watcher model generator also requires `trimesh`: `python -m pip install -r requirements-assets.txt`, then run `python scripts/generate_watcher_model.py`. This regenerates the local creature-skin maps and its self-contained GLB. The browser does not need Python or trimesh; it loads the already-generated GLB.

The generator uses seeded periodic noise and repeatable surface patterns. Re-running it with the same script produces the same material families. Do not use the generated normal or roughness maps as color textures.

## Production asset requirements

The current material set is a visual foundation. The next production pass still needs authored or explicitly redistributable GLB/GLTF assets for hero buildings, furniture, clutter, character rigs, the Watcher, and set-piece props. Each model should have collision geometry, at least one lower-detail LOD where appropriate, texture-size limits, and a matching license record. Large assets should be loaded only for the active chapter.


## Character and animation pipeline (v3.4)

The Watcher now loads `public/assets/models/watcher.glb` through Three.js `GLTFLoader`. The GLB contains geometry, named transform pivots, embedded PBR textures, and six animation clips. `Watcher.js` uses an `AnimationMixer` and cross-fades between `Idle`, `Listen`, `Stalk`, `Sprint` and `Search`; `Attack` is a non-looping clip used by the close-range wind-up.

The existing Watcher API (`wake`, `reset`, `hear`, `update`, plus `x`, `z`, `active`, `threat`, `body`) is preserved. If the model or its animations cannot load, the original procedural character remains available as a fallback. The current GLB is a procedural authored prototype, not a studio-sculpted production creature. For a future external replacement, retain the public Watcher API and map imported clip names to the same semantic states.
