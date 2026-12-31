# Watcher perception and behaviour (v3.3)

## Design rule

The Watcher is blind. It does not query the player's position for navigation or receive a live target from the game loop. It learns from discrete sound events passed to `hear(x, z, radius)`.

## Perception model

1. A sound has a gameplay radius supplied by its source (footstep, running, jump, door, gate, or landing).
2. `Nav.soundTransmission` samples the direct segment and applies an attenuation factor once for each intersected static wall, closed door, and closed gate.
3. The Watcher ignores sounds outside the attenuated radius.
4. Remaining distance and transmission determine confidence. A repeated sound near the previous estimate increases confidence.
5. The destination is blurred according to uncertainty. The enemy therefore moves to an estimated location, not the player's exact location.

The current propagation model is intentionally inexpensive and approximate. It is not a physical acoustic solver and does not model reflections, vertical floors, material-specific absorption, wind, or full diffraction.

## Behaviour phases

- **Patrol:** move between authored patrol areas; low activity and low threat contribution.
- **Investigate:** move toward a recent sound estimate. A sufficiently loud or repeated sound may escalate the state to hunt.
- **Hunt:** move more quickly toward the latest estimated location for a limited time. New sounds can refresh the lead.
- **Search:** pause and listen, then inspect up to three nearby positions around the last heard location. If no new sound arrives, abandon the lead and resume patrol.

Closed doors delay the enemy and create a clear audio cue. They are not permanent safe rooms. The door interaction remains a gameplay approximation: it does not model hinges, latches, door strength, or a physical hand animation.

## Test coverage

Run `npm test` to verify that:
- one wall attenuates once even when its collider spans multiple navigation cells;
- distinct walls compound attenuation;
- closed and open doors have different acoustic transmission;
- the village gate only attenuates sound while closed.

## Animation and close-range attack (v3.4)

The GLB character uses semantic animation states through `AnimationMixer`: Idle, Listen, Stalk, Sprint and Search. The non-looping Attack clip is used for a short wind-up when the creature closes to approximately 1.5 metres. During that wind-up, navigation pauses. If the player creates enough distance, the attack is cancelled and the Watcher resumes after a brief cooldown. If the player remains within the existing catch radius when the wind-up ends, the run ends. This makes the close-range outcome readable rather than an instantaneous distance check for the imported-model path.

The current attack is still a simple game mechanic, not a full cinematic takedown or physics-based grab. The procedural fallback retains the older immediate catch behaviour.


## Weather and environmental masking (v3.6)

`Game.noise` applies the local rain masking factor before notifying the Watcher. Outdoor rain can reduce the effective radius of footsteps and object sounds; under a roof most of that masking is removed. Doorway thresholds use a blended indoor/outdoor mix. The Watcher still evaluates distance and the existing wall, closed-door and closed-gate transmission model. Ambient drips and distant timber creaks are cosmetic audio only and never call `Game.noise`.
