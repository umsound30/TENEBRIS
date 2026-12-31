uniform float uTime;
uniform float uOpacity;

varying vec2 vPuddleUv;
varying vec3 vWorldPosition;

void main() {
  vec2 centered = vPuddleUv * 2.0 - 1.0;
  float radius = length(centered);
  float angle = atan(centered.y, centered.x);

  // A broken shoreline keeps the puddles from reading as perfect discs.
  float edgeNoise = sin(angle * 3.0 + 0.7) * 0.035
                  + cos(angle * 7.0 - 1.4) * 0.018;
  float edge = 1.0 - smoothstep(0.78, 1.0, radius + edgeNoise);

  float longWave = sin(
    vWorldPosition.x * 3.2 + vWorldPosition.z * 2.1 + uTime * 0.9
  );
  float crossWave = sin(
    vWorldPosition.z * 7.4 - vWorldPosition.x * 1.8 - uTime * 1.35
  );
  float ripple = longWave * 0.5 + crossWave * 0.5;
  float glint = pow(max(0.0, 0.5 + 0.5 * ripple), 7.0);

  vec3 deepWater = vec3(0.018, 0.029, 0.041);
  vec3 reflectedSky = vec3(0.105, 0.145, 0.18);
  vec3 color = mix(deepWater, reflectedSky, 0.18 + ripple * 0.08);
  color += vec3(0.19, 0.23, 0.27) * glint * 0.24;

  float alpha = edge * uOpacity * (0.86 + glint * 0.14);
  gl_FragColor = vec4(color, alpha);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
