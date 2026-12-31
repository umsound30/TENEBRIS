varying float vRainFade;
varying float vRainPulse;
uniform float uTime;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec4 viewPosition = viewMatrix * worldPosition;
  float cameraDepth = max(0.0, -viewPosition.z);

  // Let nearby rain remain readable while distant streaks dissolve into fog.
  float distanceFade = 1.0 - smoothstep(12.0, 36.0, cameraDepth);
  float pulse = 0.88 + 0.12 * sin(
    uTime * 4.7 + worldPosition.x * 2.3 + worldPosition.z * 1.7
  );

  vRainFade = distanceFade;
  vRainPulse = pulse;
  gl_Position = projectionMatrix * viewPosition;
}