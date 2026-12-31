varying float vRainFade;
varying float vRainPulse;
varying float vRainSeed;
attribute float aRainSeed;
uniform float uTime;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec4 viewPosition = viewMatrix * worldPosition;
  float cameraDepth = max(0.0, -viewPosition.z);

  // Nearby drops remain crisp; distant rainfall fades naturally into storm haze.
  float distanceFade = 1.0 - smoothstep(10.0, 39.0, cameraDepth);
  float pulse = 0.82 + 0.18 * sin(
    uTime * (3.8 + aRainSeed * 2.1)
    + worldPosition.x * 2.3 + worldPosition.z * 1.7
  );

  vRainFade = distanceFade;
  vRainPulse = pulse;
  vRainSeed = aRainSeed;
  gl_Position = projectionMatrix * viewPosition;
}