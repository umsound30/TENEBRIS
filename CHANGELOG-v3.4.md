# TENEBRIS v3.4 — Rigged Watcher & Animation

## Added
- Self-contained `public/assets/models/watcher.glb` with a named 37-node transform rig, 19 grouped meshes and approximately 28K triangles.
- Embedded dedicated 1K mottled creature albedo, normal and roughness maps.
- Six glTF animation clips: Idle, Listen, Stalk, Sprint, Search and Attack.
- Three.js GLTFLoader integration and AnimationMixer cross-fades.
- A close-range attack wind-up that can miss if the player retreats; successful contact ends the run after the animation window.
- Procedural Watcher fallback if the GLB/animation asset is unavailable.
- Node tests for GLB container integrity, embedded textures, animation clip presence and animation targets.

## Preserved
- v3.2 village architecture and PBR environment materials.
- v3.3 Watcher sound-memory AI, pathfinding, door interaction and acoustic attenuation.
- Existing `Watcher` public API and game flow.

## Verification
- `npm test`: 7/7 passing.
- All edited JavaScript files pass `node --check`.
- GLB was opened and inspected with trimesh; expected bounds, nodes, geometry and embedded images are present.
- Vite production build could not be run: npm package installation timed out, and Vite is not installed in the environment. Browser runtime is therefore not verified in this pass.
