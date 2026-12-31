# TENEBRIS — Watcher model and animation (v3.4)

## Included model

`public/assets/models/watcher.glb` is a self-contained glTF 2.0 binary asset. It contains:

- 37 named transform nodes for pelvis, spine, shoulders, elbows, wrists, hands, hips, knees, ankles, neck, head and jaw;
- 19 grouped mesh objects (approximately 28,000 triangles in the generated build);
- embedded albedo, normal and roughness images, so no remote texture URLs are needed;
- six named animation clips.

The GLB is created by `scripts/generate_watcher_model.py`. It is original procedural geometry generated for TENEBRIS, not a purchased model, scan, or studio sculpt. The runtime retains the earlier Three.js Watcher as a fallback if the GLB cannot be parsed.

## Animation clips

| Clip | Use | Looping |
|---|---|---|
| `Idle` | Subtle breathing and head movement while patrolling | Yes |
| `Listen` | Head/neck turns while locating a sound | Yes |
| `Stalk` | Slow, crouched locomotion | Yes |
| `Sprint` | Faster pursuit gait | Yes |
| `Search` | Slow scanning while checking a remembered sound area | Yes |
| `Attack` | Short close-range wind-up | No |

`src/enemy/Watcher.js` maps AI states to clips and blends them using `THREE.AnimationMixer`. During the attack wind-up, the creature pauses its navigation. If the player escapes the immediate range, the attack can miss and the Watcher returns to its normal behaviour after a short recovery. A successful close-range attack ends the run after the animation window.

## Regeneration

```bash
python -m pip install -r requirements-assets.txt
python scripts/generate_watcher_model.py
```

This writes the skin source maps to `public/assets/materials/` and rebuilds `public/assets/models/watcher.glb`. Python and trimesh are only needed to regenerate assets; they are not required to run the browser game.

## Current limitations

This milestone gives the prototype a real imported-model and animation pipeline, but it is not yet AAA character art. The mesh is assembled from procedural anatomical forms rather than a sculpted continuous surface. It still needs professional sculpting/retopology, UV refinement, facial performance, more natural gait polish, authored LODs, and in-browser lighting/material review.
