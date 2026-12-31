uniform float uTime;

varying vec2 vPuddleUv;
varying vec3 vWorldPosition;

void main() {
  vPuddleUv = uv;

  vec3 displaced = position;
  float rippleLift = sin(position.x * 5.4 + position.z * 3.2 + uTime * 1.4) * 0.0012;
  displaced.y += rippleLift;

  vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
