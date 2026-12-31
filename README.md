# TENEBRIS — Environmental Audio & Immersion Pass v3.6

TENEBRIS is a browser-based, first-person psychological survival-horror prototype built with Three.js and Vite. This release builds on the v3.2 village environment and v3.3 sound-memory AI with a self-authored rigged GLB Watcher, embedded creature PBR maps, six animation clips, and a timed close-range attack animation.

## Run locally

Requirements: Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Controls

- **WASD** — move
- **Shift** — run
- **Space** — jump
- **Mouse** — look around
- **E** — interact
- **C** — crouch
- **F** — flashlight
- **J** or **Tab** — journal
- **Esc** — pause

## Environment baseline inherited from v3.2

- Six self-authored, tileable PBR material families: stone, timber, clay roof, earth, bark and aged plaster.
- Each material family includes an albedo map, tangent-space normal map and roughness map.
- House shells now include pitched roof planes, exposed rafters, timber framing, internal plaster surfaces, window frames, sills and shutters.
- The road has a compacted earth surface and shallow wheel ruts; loose stones are kept near the track edges.
- The chapel landmark has a pitched roof, buttresses, a recessed entrance, steps, narrow stained-glass windows and a bell-tower opening.
- Lighting and quality profiles are balanced to reduce excessive brightness and avoid very high pixel-ratio settings on integrated GPUs.
- The v3.3 Watcher used the project bark maps; v3.4 replaces that temporary surface treatment with dedicated creature-skin maps embedded in the GLB.



## Chapter 1 interiors and evidence pass v3.5

- Finished the interior read of all six village houses with floor-board seams, baseboards, exposed beams and restrained soot staining.
- Added distinct room dressing: ceramics, cups, jars, folded cloth, hanging tools and candle fixtures.
- Added low-intensity candle point lights without real-time shadow casting.
- Added four optional, inspectable evidence objects that enter the journal and save with the run: a water-damaged photograph, Elias's resonance ledger, a parish register and a survey map.
- Re-reading a clue does not duplicate its journal entry. Evidence is optional and does not block the main route to the chapel.
- Seeded indoor prop variation and shared house specifications keep the six room layouts consistent between runs.

See [INTERIOR_DESIGN.md](INTERIOR_DESIGN.md) for clue placement and implementation notes.

## Watcher and AI pass v3.3

- Rebuilt the Watcher as a hierarchical procedural character with articulated legs, arms, hands, feet, neck, head and jaw. Procedural pose layers add gait, breathing, head-listening motion and state-dependent posture.
- Added distinct patrol, investigate, hunt and search phases. The Watcher moves toward an uncertain sound estimate, pauses to listen, searches around the last heard location, and eventually abandons stale information.
- The creature remains blind: it does not read the player's live coordinates. A new sound can update its estimate, while distance and obstruction lower confidence.
- Creature vocalisation and footstep audibility now use the same approximate environmental obstruction model.
- Fixed acoustic attenuation so a single wall is counted once no matter how many navigation-grid cells it occupies. Closed doors and the gate also attenuate sound; open doors and gates do not.
- Added Node's built-in tests for wall, door and gate sound transmission. Run them with `npm test`.



## Rigged Watcher and animation pass v3.4

- Added `public/assets/models/watcher.glb`, a self-authored articulated GLB with 37 named nodes, 19 mesh groups and approximately 28K triangles.
- Embedded dedicated mottled-skin albedo, tangent-space normal and roughness maps. The GLB does not need a texture download or external model host.
- Added six animation clips: `Idle`, `Listen`, `Stalk`, `Sprint`, `Search` and `Attack`. Three.js `AnimationMixer` blends between locomotion and listening states.
- The close-range attack has a short readable wind-up. If the player moves out of range, the Watcher can miss and must recover; a successful attack ends the run after the animation window.
- The existing public Watcher interface and sound-memory AI remain in place. If GLB loading fails, the previous procedural character is used as a fallback.
- The model is a procedural authored prototype, not a photogrammetry scan or a studio-sculpted AAA creature. Its geometry, materials and motion are a stronger replaceable foundation, not a claim of final photorealism.

See [WATCHER_MODEL.md](WATCHER_MODEL.md) for the rig and clip details.

## Asset pipeline

All included material textures are generated locally by `scripts/generate_materials.py`. The script requires Python, NumPy and Pillow only when regenerating the maps. The browser game loads the already-generated files from `public/assets/materials`, so Python is not required to play.

See [ASSET_PIPELINE.md](ASSET_PIPELINE.md) for the map layout and [ASSET_BUDGET.md](ASSET_BUDGET.md) for the long-term content target.

## Current scope and limits

This is still a prototype, not a finished AAA game. Village architecture, interior décor, props and foliage are primarily procedural Three.js geometry. The Watcher now uses an imported GLB prototype, but its geometry and animations remain procedurally authored. The project still needs production environment models and scanned/artist-authored interior assets, authored character performances, cinematic sequences and a complete environmental audio library. Chapters beyond the first are still placeholders.

The proposed 2.5 GB target is a planning budget for real game content. The Watcher now loads a self-authored animated GLB with a named transform hierarchy, but it is still not a sculpted studio character or a photorealistic scan. The ZIP is not inflated with duplicate files or dummy data to imitate that size.

## Environmental audio and immersion pass v3.6

- Outdoor wind and rain now cross-fade into a sheltered indoor room tone as the player enters a house. An open doorway leaks more exterior sound into the threshold area.
- A generated impulse response adds restrained indoor reflections to sound effects. The reverb mix fades back outdoors.
- Player footsteps use different synthesized signatures for timber floors, earth and grass. Rain reduces outdoor sound reach before the Watcher evaluates the sound; existing wall, closed-door and gate attenuation remains active.
- Added occasional quiet room drips and distant timber creaks as ambience. They do not create AI noise events and therefore cannot unfairly reveal the player's position.
- Added separate effects and environment volume settings. Older save data safely receives a default environment setting.
- Audio remains procedural through the Web Audio API; no external sound downloads or licensed audio files are bundled.

See [CHANGELOG-v3.6.md](CHANGELOG-v3.6.md) for details.
