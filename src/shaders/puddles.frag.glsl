uniform float uTime;
uniform float uOpacity;
uniform vec3 uCameraPosition;

varying vec2 vPuddleUv;
varying vec3 vWorldPosition;
varying vec3 vWorldNormal;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 centered = vPuddleUv * 2.0 - 1.0;
  float radius = length(centered);
  float angle = atan(centered.y, centered.x);

  // Uneven, softly feathered edges keep the water embedded in the muddy road.
  float edgeNoise = sin(angle * 3.0 + 0.7) * 0.035
                  + cos(angle * 7.0 - 1.4) * 0.018
                  + sin(angle * 11.0 + 2.1) * 0.009;
  float edge = 1.0 - smoothstep(0.79, 1.015, radius + edgeNoise);
  if (edge < 0.012) discard;

  vec2 p = vWorldPosition.xz;
  float waveA = sin(dot(p, vec2(2.8, 1.9)) + uTime * 1.1);
  float waveB = sin(dot(p, vec2(-1.7, 4.6)) - uTime * 1.45);
  float waveC = sin(dot(p, vec2(6.1, -3.2)) + uTime * 0.72);
  float fineWave = sin(p.x * 18.0 + p.y * 13.0 + uTime * 2.4)
                 * sin(p.y * 16.0 - p.x * 9.0 - uTime * 1.8);
  float ripple = waveA * 0.34 + waveB * 0.27 + waveC * 0.22 + fineWave * 0.17;

  // Small expanding rain rings are distributed procedurally over the water.
  vec2 cell = floor(p * 2.4);
  float impact = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      vec2 id = cell + vec2(float(x), float(y));
      float seed = hash21(id);
      vec2 center = (id + vec2(hash21(id + 7.1), hash21(id + 19.7))) / 2.4;
      float age = mod(uTime * (0.42 + seed * 0.22) + seed * 6.28318, 1.0);
      float distanceToImpact = length(p - center);
      float ring = 1.0 - smoothstep(0.018, 0.055, abs(distanceToImpact - age * 0.22));
      impact += ring * (1.0 - age) * 0.22;
    }
  }
  ripple += impact;

  vec3 normal = normalize(vWorldNormal + vec3(
    (waveA - waveB) * 0.075 + fineWave * 0.045,
    0.0,
    (waveC - waveA) * 0.075 - fineWave * 0.045
  ));
  vec3 viewDirection = normalize(uCameraPosition - vWorldPosition);
  float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 4.0);

  // Cool storm-sky reflection tint, dark water body and restrained moving glints.
  vec3 deepWater = vec3(0.012, 0.022, 0.031);
  vec3 skyReflection = vec3(0.17, 0.225, 0.27);
  vec3 reflectedColor = mix(vec3(0.045, 0.068, 0.083), skyReflection, 0.38 + ripple * 0.13);
  float glint = pow(max(0.0, 0.5 + ripple * 0.5), 8.0);
  vec3 color = mix(deepWater, reflectedColor, 0.22 + fresnel * 0.7);
  color += vec3(0.19, 0.24, 0.29) * glint * (0.12 + fresnel * 0.2);
  color += vec3(0.11, 0.15, 0.18) * impact * 0.35;

  float alpha = edge * uOpacity * (0.9 + fresnel * 0.1);
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
