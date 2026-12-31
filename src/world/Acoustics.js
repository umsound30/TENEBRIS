/**
 * Lightweight environment acoustics for the browser prototype.
 * These are gameplay approximations, not physical wave simulations.
 */
export function indoorMixAt(shelters, x, z) {
  for (const shelter of shelters ?? []) {
    if (x < shelter.minX || x > shelter.maxX || z < shelter.minZ || z > shelter.maxZ) continue;

    // An open doorway lets more exterior rain and wind leak into the room.
    const doorway = shelter.doorway;
    if (shelter.door?.open && doorway) {
      const nearDoor = Math.hypot(x - doorway.x, z - doorway.z) < 1.9;
      if (nearDoor) return 0.58;
    }
    return 1;
  }
  return 0;
}

/** Rain masks outdoor details, while a roof removes most of that masking. */
export function rainSoundTransmission(indoorMix = 0, rainIntensity = 1) {
  const inside = Math.max(0, Math.min(1, indoorMix));
  const rain = Math.max(0, Math.min(1, rainIntensity));
  return 1 - rain * (1 - inside) * 0.24;
}

export function spatialSound(sourceX, sourceZ, listenerX, listenerZ, yaw = 0, maxDistance = 34) {
  const dx = sourceX - listenerX;
  const dz = sourceZ - listenerZ;
  const distance = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, -dz) - yaw;
  const pan = Math.max(-1, Math.min(1, Math.sin(angle)));
  const distanceGain = Math.max(0, 1 - distance / maxDistance);
  return { pan, gain: distanceGain * distanceGain, distance };
}
