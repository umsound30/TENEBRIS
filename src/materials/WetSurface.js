/**
 * Adds a restrained rain-darkened finish to standard PBR materials.
 * The original texture maps remain intact; wetness only adjusts albedo and
 * micro-surface roughness in the material shader.
 */
export function applyWetSurface(material, initialWetness = 0.5) {
  const wetness = {
    value: Math.max(0, Math.min(1, initialWetness)),
  };
  const previousCompile = material.onBeforeCompile;
  const previousCacheKey = material.customProgramCacheKey;

  material.onBeforeCompile = (shader, renderer) => {
    previousCompile?.call(material, shader, renderer);
    shader.uniforms.uSurfaceWetness = wetness;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uSurfaceWetness;',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      diffuseColor.rgb *= mix(1.0, 0.78, clamp(uSurfaceWetness, 0.0, 1.0));`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = mix(
        roughnessFactor,
        max(0.075, roughnessFactor * 0.28),
        clamp(uSurfaceWetness, 0.0, 1.0)
      );`,
    );
  };

  material.customProgramCacheKey = () =>
    `${previousCacheKey?.call(material) ?? ''}|tenebris-wet-surface-v1`;

  material.userData.wetSurface = {
    uniform: wetness,
    set(value) {
      wetness.value = Math.max(0, Math.min(1, value));
    },
  };
  material.needsUpdate = true;
  return material;
}

/** Set a material's wetness safely without needing to know its shader uniforms. */
export function setWetSurface(material, value) {
  material?.userData?.wetSurface?.set(value);
}
