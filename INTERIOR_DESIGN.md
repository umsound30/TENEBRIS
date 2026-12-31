# Chapter 1 interior design — v3.5

All six existing houses receive a shared architectural finish pass and room-specific dressing. Their positions and door-facing directions are defined once in `Arrival.js` and passed to `InteriorDetails`.

## Shared finish pass
- Narrow raised floor-board seams over the existing timber floor.
- Low baseboards on the three continuous interior walls.
- Exposed ceiling cross-beams.
- Restrained soot marking near the hearth wall.

## Room dressing
Each room has a different combination of cups, bowls, jars, folded cloth, candle fixtures and hanging tools. Static pieces are placed into `Environment.statics` and merged by the environment bake step. Small candle lights are added separately so they remain live scene lights; they do not create shadow maps.

## Optional evidence

| Evidence id | Location | Narrative purpose |
|---|---|---|
| `water-damaged-photo` | Open house, on the bed | Connects Veyr's disappearance to the same year Elias vanished |
| `resonance-ledger` | Key house, on the shelf | Shows Elias investigating a vibration beneath the village |
| `parish-register` | Third house, on the chest | Establishes that the bell anomaly predates Elias |
| `survey-map` | House nearest the chapel, on the shelf | Suggests a passage beneath the village square |

The player can inspect each object from the normal interaction range. Evidence is added to the journal once and saved using the existing run-save path. None of these optional clues is required to reach the Chapter 1 chapel endpoint.

## Performance and implementation notes
- Static décor is merged by material with the existing `Environment.bake()` routine.
- The clue objects remain separate scene objects because they need raycast interaction.
- The candle point lights have no shadow maps and use low intensity / short range.
- Existing PBR textures are reused; this milestone adds no external asset dependency.
