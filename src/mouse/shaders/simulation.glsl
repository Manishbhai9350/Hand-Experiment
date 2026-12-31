uniform vec2 uMouse;
uniform vec2 uPrevMouse;
// uniform float uRadius;      // e.g. 0.08 in UV units
// uniform float uSoftness;    // e.g. 0.02 for feathering (0.0 = hard edge)
uniform sampler2D uComputed;

varying vec2 vUv;

vec2 Rotate2DVector(vec2 rv, float theta) {
    return vec2(
        rv.x * cos(theta) - rv.y * sin(theta),
        rv.x * sin(theta) + rv.y * cos(theta)
    );
}

float CapsuleSDF(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float denom = max(dot(ba, ba), 1e-6);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    return length(pa - ba * h);
}

float cross2D(vec2 a, vec2 b) {
    return a.x * b.y - a.y * b.x;
}

void main() {
    float uRadius = .01;      // e.g. 0.08 in UV units
    float uSoftness = .1; 
    float dist = CapsuleSDF(vUv, uMouse, uPrevMouse);

    // 1.0 inside uRadius, 0.0 outside (uRadius + uSoftness)
    float brush = 1.0 - smoothstep(uRadius, uRadius + max(uSoftness, 1e-5), dist);

    // Optional: keep previous frame accumulation without overwriting smaller strokes
    vec4 prev = texture2D(uComputed, vUv);
    float outVal = max(brush, prev.r * .98); // or mix(prev, 1.0, brush) for buildup

    vec2 delta = uMouse - uPrevMouse;
    float speed = length(delta);

    vec2 perp = vec2(0.0);
    if (speed > 1e-5) {
        vec2 dir = delta / speed;          // normalized mouse direction
        vec2 toUv = vUv - uMouse;          // vector from mouse position to pixel

        // 2D cross product: > 0 means left/above, < 0 means right/below
        float side = cross2D(dir, toUv);   // dir.x * toUv.y - dir.y * toUv.x
        float signSide = (side >= 0.0) ? 1.0 : -1.0;

        // // Perpendicular to dir, flipped by side
        vec2 basePerp = vec2(-dir.y, dir.x);
        perp = basePerp * signSide;
    }

    vec2 encodedPerp = perp * 0.5 + 0.5;
    vec2 outDir = mix(prev.gb, encodedPerp.rg, brush);
    gl_FragColor = vec4(outVal, outDir * step(.1,outVal), 1.0);
}
