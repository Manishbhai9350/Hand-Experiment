uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAberration;
    uniform float uGrain;
    uniform float uVignette;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);

      vec2 offset = dir * dist * uAberration * 10.0;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 color = vec3(r, g, b);

      float vignette = clamp(1.0 - smoothstep(0.35, 0.8, dist) * uVignette,0.0,1.0);

      color *= 1.0 - smoothstep(0.35, 0.95, dist) * uVignette;

      float n = hash(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5;
      color += n * uGrain;

      vec3 base = vec3(.045);
      gl_FragColor = vec4(color * .955 + base * vignette, 1.0);
    }