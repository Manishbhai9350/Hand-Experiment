uniform sampler2D tDiffuse;
uniform sampler2D uComputed;
uniform vec2 uResolution;   // Add to FinalShader.uniforms in main.js (with resize sync)
uniform float uTime;
uniform float uAberration;
uniform float uGrain;
uniform float uVignette;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// Distance to a 2D line segment (for upward-facing arrow SDF)
float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

// Upward-facing arrow centered at (0, 0), pointing along +Y
float arrowSDF(vec2 p) {
  float shaft = sdSegment(p, vec2(0.0, -0.34), vec2(0.0, 0.18)) - 0.055;
  float leftWing = sdSegment(p, vec2(0.0, 0.38), vec2(-0.24, 0.08)) - 0.055;
  float rightWing = sdSegment(p, vec2(0.0, 0.38), vec2(0.24, 0.08)) - 0.055;
  return min(shaft, min(leftWing, rightWing));
}

// Align cell-local coordinates so +Y points along targetDir
vec2 alignToUp(vec2 p, vec2 targetDir) {
  vec2 right = vec2(targetDir.y, -targetDir.x);
  return vec2(dot(p, right), dot(p, targetDir));
}

void main() {
  vec2 dir = vUv - 0.5;
  float dist = length(dir);

  vec2 offset = dir * dist * uAberration * 10.0;
  float r = texture2D(tDiffuse, vUv + offset).r;
  float g = texture2D(tDiffuse, vUv).g;
  float b = texture2D(tDiffuse, vUv - offset).b;
  vec3 color = vec3(r, g, b);

  float vignette = clamp(1.0 - smoothstep(0.35, 0.8, dist) * uVignette, 0.0, 1.0);

  color *= 1.0 - smoothstep(0.35, 0.95, dist) * uVignette;

  float n = hash(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5;
  color += n * uGrain;

  vec3 base = vec3(.045);
  gl_FragColor = vec4(color * .955 + base * vignette, 1.0);

  // Kept for reference from your original snippet (overridden below by the composite)
  vec4 computedRaw = texture2D(uComputed, vUv);
  gl_FragColor = computedRaw;

  // --- Cell-based vector arrow + .r trail visualization ---
  vec2 res = max(uResolution, vec2(1.0));
  vec2 fragCoord = vUv * res;

  float cellSize = 30.0;
  vec2 cellId = floor(fragCoord / cellSize);
  vec2 cellCenterPx = (cellId + 0.5) * cellSize;
  vec2 cellCenterUv = clamp(cellCenterPx / res, 0.0, 1.0);
  vec2 localUv = (fragCoord - cellCenterPx) / cellSize;

  vec4 cellData = texture2D(uComputed, cellCenterUv);
  float trail = computedRaw.r;

  vec2 vecDir = cellData.gb * 2.0 - 1.0;
  float vecLen = length(vecDir);
  float hasDir = smoothstep(0.05, 0.25, vecLen);
  vecDir = (vecLen > 1e-4) ? (vecDir / vecLen) : vec2(0.0, 1.0);

  vec2 arrowCoord = alignToUp(localUv, vecDir);
  float dArrow = arrowSDF(arrowCoord);

  // Fixed pixel-space AA so it compiles cleanly in WebGL1 and WebGL2
  float aa = 1.5 / cellSize;
  float arrowMask = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, dArrow)) * hasDir;

  // Show .r trail wherever the rotated arrow isn't covering
  float trailMask = trail * (1.0 - arrowMask);

  vec3 finalColor = gl_FragColor.rrr;
  finalColor += vec3(0.25, 0.65, 1.0) * trailMask;
  finalColor += vec3(1.0, 0.92, 0.65) * arrowMask;

  gl_FragColor = vec4(finalColor, 1.0);
  gl_FragColor = vec4(computedRaw.r,computedRaw.gb * 2.0 - 1.0,1.0);
}
