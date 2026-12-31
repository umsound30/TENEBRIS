# TENEBRIS v3.3 — Watcher Intelligence

## Added
- Hierarchical procedural Watcher rig: torso, ribs, dorsal ridges, neck, head, jaw, articulated limbs, hands and feet.
- State-aware procedural movement and listening poses.
- Sound-memory investigation and bounded last-known-location search.
- Acoustic transmission through navigation colliders, doors and the village gate.
- Automated acoustic tests using Node.js built-in test runner.

## Fixed
- A wall no longer attenuates sound repeatedly for each occupied navigation cell. Its acoustic loss is applied once per collider.
- Watcher creature sounds now account for approximate environmental obstruction.

## Limitations
- The creature remains procedural geometry; there is no production sculpted GLB or motion-capture animation in this release.
- Acoustic propagation is a gameplay approximation, not a physical wave simulation.
- A full browser build and in-browser playtest require installing the project dependencies.
