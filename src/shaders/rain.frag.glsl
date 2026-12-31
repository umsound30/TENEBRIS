uniform vec3 uRainColor;
uniform float uRainOpacity;
varying float vRainFade;
varying float vRainPulse;

void main() {
  float alpha = uRainOpacity * vRainFade * vRainPulse;
  gl_FragColor = vec4(uRainColor, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}