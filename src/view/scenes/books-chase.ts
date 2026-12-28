/**
 * The avalanche behind the hero, seen at the edges of the picture: dust wells up from below and from both sides, and
 * books come tumbling past. The middle stays free. Used by `chase.ts`, whose helpers it shares.
 */
export const AVALANCHE = /* glsl */ `
  // One of the books: its colour, and how much it covers. A box that turns shows its cover and, beside it, its back or its leaves.
  vec4 volume(vec2 q, float i, float wash) {
    float beat = uTime * (0.42 + 0.34 * hash11(i * 3.1 + 2.0)) + hash11(i * 7.3 + 1.0);
    float t = fract(beat), turn = floor(beat), kind = hash11(i * 1.7 + turn * 13.7), start = hash11(i * 5.7 + turn * 3.3);
    float side = kind < 0.5 ? -1.0 : 1.0;
    // From beside the picture forward and towards the middle, up a little, and then down.
    vec2 from = vec2(side * (uAspect + 0.5), mix(-1.0, 0.8, start));
    vec2 to = vec2(side * uAspect * mix(0.66, 0.54, uNear) * (1.0 - 0.75 * wash), mix(-1.55, -1.15, start) + 0.9 * wash);
    vec2 at = mix(from, to, t) + vec2(0.0, 1.7 * t * (1.0 - t) * (0.35 + 0.65 * start));
    float size = mix(0.46, 0.2, t) * (0.75 + 0.5 * hash11(i * 9.1 + turn));
    vec2 d = q - at;
    if (dot(d, d) > size * size) return vec4(0.0);
    float a = (start - 0.5) * 5.0 + t * (kind - 0.5) * 9.0, f = t * 6.5 + kind * 9.0;
    d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d / size;
    float cover = 0.72 * abs(cos(f)), edge = 0.3 * abs(sin(f)), wide = cover + edge, x = d.x + wide * 0.5, soft = 0.012 / size;
    float inside = smoothstep(0.0, soft, min(min(x, wide - x), 0.5 - abs(d.y)));
    vec3 tone = kind < 0.2 ? vec3(0.42, 0.05, 0.07) : kind < 0.4 ? vec3(0.06, 0.16, 0.36) : kind < 0.6 ? vec3(0.07, 0.24, 0.12) : kind < 0.8 ? vec3(0.5, 0.25, 0.06) : vec3(0.22, 0.09, 0.32);
    vec2 e = vec2(min(x, cover - x) / max(cover, 0.01) * 0.72, 0.5 - abs(d.y));
    float frame = smoothstep(0.02, 0.0, abs(min(e.x, e.y) - 0.075));
    vec3 front = mix(tone, vec3(0.95, 0.6, 0.2), frame * 0.85) * (0.75 + 0.5 * cos(f + 0.7) * sign(cos(f)));
    float bands = smoothstep(0.03, 0.0, abs(fract(d.y * 4.0 + 0.5) - 0.5));
    vec3 flank = sin(f) > 0.0 ? mix(tone * 0.8, vec3(0.95, 0.6, 0.2), bands) : vec3(0.86, 0.74, 0.5) * (0.72 + 0.28 * sin((x - cover) * 150.0));
    return vec4(mix(front, flank, step(cover, x)), inside);
  }
  void main() {
    vec2 p = vP, q = vec2(p.x * uAspect, p.y);
    float wash = sin(min(uCaught, 1.0) * 3.14159), come = max(uNear, wash);
    vec3 light = uAmbientTop * 1.2 + uMoonColor * 0.45 + 0.3;
    // Thickest below.
    vec2 c0 = p * vec2(0.94, 1.0) + vec2(0.0, 0.2);
    float r = length(c0), a0 = atan(c0.y, c0.x) / 6.2831853;
    float n = tex(vec2(a0 * 3.0, r * 0.42 + uTime * 0.24)), m = fine(vec2(a0 * 7.0 + 0.3, r * 0.9 + uTime * 0.43));
    float edge = mix(1.85, 1.0, uNear) - wash * 0.75 + (n - 0.5) * 0.62 + (m - 0.5) * 0.24;
    float body = smoothstep(edge, edge + 0.55, r);
    float relief = clamp((n - tex(vec2(a0 * 3.0 + 0.015, r * 0.42 + uTime * 0.24 + 0.03))) * 4.0 + 0.5, 0.0, 1.0);
    vec3 c = mix(vec3(0.17, 0.095, 0.06), vec3(0.84, 0.62, 0.4), relief * 0.65 + 0.35 * m) * light;
    float a = body * 0.86;
    float count = uGentle > 0.5 ? 11.0 : 5.0;
    for (int i = 0; i < 11; i++) {
      if (float(i) >= count) break;
      vec4 b = volume(q, float(i), wash);
      b.a *= step(float(i) / 11.0, uNear * 1.25 + wash);
      // Dust lies on all of them.
      c = mix(c, mix(b.rgb * light * 1.15, c, 0.12 + 0.3 * body), b.a);
      a = max(a, b.a);
    }
    // Loose leaves whirl along.
    vec2 cell = vec2(q.x * 6.0, q.y * 6.0 - uTime * (1.4 + hash11(floor(q.x * 6.0))));
    vec2 leaf = fract(cell) - 0.5;
    float spin = uTime * 5.0 + hash12(floor(cell)) * 20.0;
    leaf = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * leaf;
    float sheet = step(0.8, hash12(floor(cell) + 7.0)) * step(abs(leaf.x), 0.16 * abs(cos(spin * 0.7))) * step(abs(leaf.y), 0.22) * smoothstep(edge - 0.5, edge, r) * uNear;
    c = mix(c, vec3(0.95, 0.86, 0.66) * light, sheet); a = max(a, sheet * 0.9);
    a *= smoothstep(0.0, 0.12, come);
    gl_FragColor = vec4(c * a, a);
  }`;
