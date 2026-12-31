# TENEBRIS v3.6 — Environmental Audio & Immersion

## Environmental acoustics
- Added a lightweight shelter/doorway mix model: outdoor rain and wind are reduced beneath a roof, with more outside sound leaking through an open doorway.
- Added outdoor rain masking to the Watcher's received sound radius. Sounds are not simply omniscient: the existing distance and wall/door/gate attenuation model still applies.
- Added listener-relative stereo positioning and distance attenuation helpers for world sound sources.

## Audio system
- Replaced the constant two-loop ambience setup with separate procedural wind, rain and indoor room-tone layers.
- Added smooth cross-fades for interior/exterior ambience, plus generated convolution reverb whose send and return increase while indoors.
- Added independent effects and environment volume sliders. Existing save files receive a default environment volume automatically.
- Added surface-aware footstep synthesis for timber floors, earth and grass.
- Added restrained, infrequent indoor drips and distant outdoor timber creaks. These are ambience-only events and do not alert the Watcher.
- Kept the project self-contained: the environmental audio is synthesized by Web Audio and uses no third-party audio assets.

## Verification
- Added pure Node tests for shelter mix, open doorway leakage, rain masking, stereo direction and distance attenuation.
- Browser playback, device-specific audio output and the Vite production build still require runtime verification on a user's machine.
