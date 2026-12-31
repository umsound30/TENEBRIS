uniform vec3 uRainColor;
uniform float uRainOpacity;
varying float vRainFade;
varying float vRainPulse;
varying float vRainSeed;

void main() {
  float variation = mix(0.68, 1.0, vRainSeed);
  float alpha = uRainOpacity * vRainFade * vRainPulse * variation;
  vec3 color = mix(uRainColor * 0.72, uRainColor * 1.18, vRainSeed);
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}