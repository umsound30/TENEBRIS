# TENEBRIS v3.5 — Chapter 1 Interior Exploration Pass

## Added
- Interior finishing for all six village houses: floor-board seams, baseboards, exposed ceiling beams and restrained soot staining.
- Room-specific clutter including ceramics, cups, jars, cloth, hanging tools, candles and shelf dressing.
- Six warm, low-intensity candle point lights with the existing irregular lantern flicker update; lights do not cast real-time shadows.
- Four optional, inspectable evidence objects: a water-damaged photograph, Elias's resonance ledger, a parish register and a survey map.
- Evidence entries are stored in the existing journal and saved with the current run. Re-inspecting a read clue does not create duplicate entries.
- Seeded prop variation so indoor furniture and clutter remain consistent between runs.
- Shared house-layout specifications now drive both house construction and interior finishing, reducing coordinate drift.

## Preserved
- Existing Chapter 1 objectives, gate key, recorder, door interactions and chapel endpoint.
- Existing Watcher GLB, animations, sound-memory AI and acoustic attenuation.
- Existing PBR material files and all existing save fields.

## Verification
- `node --check` passes for all JavaScript files in `src/`.
- `npm test`: 9/9 passing.
- ZIP integrity verified.
- Vite production build and browser runtime were not verified because `npm ci` timed out and Vite dependencies were unavailable in the environment.

## Limitations
- Interior décor is additional procedural Three.js geometry using included materials; it is not yet a set of scanned or studio-authored photorealistic interior assets.
- Candle lights are subtle point lights without real-time shadow casting.
- The four evidence items are optional environmental storytelling; they do not gate the main Chapter 1 route.
