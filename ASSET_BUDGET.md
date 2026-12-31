# TENEBRIS asset and quality target

The 2.5 GB figure is a proposed **full-content budget**, not a requirement to pad the ZIP. The environment pass includes six original 1024 × 1024 PBR material families (18 maps, approximately 9 MB on disk). v3.4 adds a separate embedded creature-skin PBR set and a compact animated GLB. v3.5 adds procedural interior detailing and four inspectable evidence props while reusing existing textures. Most architectural and prop geometry remains procedural, and there is no production cinematic asset library yet.

## Proposed full game content budget (approximate)

| Content | Target budget |
| --- | ---: |
| Village, chapel, interiors, underground environment meshes | 650 MB |
| PBR textures, decals, trim sheets and material variants | 900 MB |
| Character, creature and environmental animations | 250 MB |
| Ambient sound, foley, creature sounds and music | 300 MB |
| Props, foliage, clutter and secondary assets | 250 MB |
| UI, fonts, cinematics and miscellaneous content | 150 MB |
| **Total** | **2.5 GB** |

These are planning allocations, not included content. Final distribution size should be reduced with KTX2/Basis textures, mesh compression, audio encoding, duplicate removal, per-quality asset selection and chapter-based streaming.

## Asset acceptance rules

- Use original, public-domain, or explicitly licensed assets with redistribution rights.
- Keep source files and license/attribution records in `assets-licenses/`.
- Prefer 2K textures for ordinary props and reserve 4K/8K for large hero surfaces where they visibly help.
- Include collision meshes and sensible LODs for every large environment asset.
- Do not ship unused source exports, duplicate textures, or dummy files just to reach a size target.
- Maintain a lower-memory asset profile for integrated graphics.


## Character/creature milestone status

| Item | Current state | Production requirement |
|---|---|---|
| Watcher geometry | Self-authored GLB prototype (19 mesh groups, about 28K triangles) | Studio-sculpted high/low-poly GLB with authored UVs and LODs |
| Watcher motion | Six GLB transform-animation clips blended with AnimationMixer | Authored skeletal performance clips, facial motion and door interaction |
| Creature materials | Dedicated embedded 1K albedo/normal/roughness set | 2K/4K sculpt-baked PBR, height detail and authored decals |
| Perception | Sound estimate with approximate wall/door/gate occlusion | Tunable acoustic zones and authored test scenarios |
| AI tests | Navigation acoustics have automated tests | Behaviour-state tests and playtest telemetry |


## v3.4 reality check

The included Watcher GLB is a real local model asset with embedded materials and animation clips, but it is still procedural geometry. It does not replace the future need for studio-quality sculpting, retopology, UV authoring, high/low-poly baking, facial performance, or motion-captured animation. The full 2.5 GB content target remains unfilled.


## Chapter 1 interior milestone v3.5

| Item | Current state | Production requirement |
|---|---|---|
| Six village house interiors | Procedural floor seams, baseboards, exposed beams, soot, room clutter and candle points | Modular authored interior kits, unique room meshes, baked detail and optimized light probes |
| Environmental evidence | Four inspectable, journal-backed clue objects | Authored prop meshes, scanned paper/photograph textures, readable close-up presentation and localization |
| Interior lighting | Low-intensity point lights without shadow maps | Baked lighting / probes, authored practical-light fixtures and platform-specific shadow budget |
| Room consistency | Seeded prop variation and shared house specifications | Data-driven room prefabs with collision validation and automated navigation checks |
