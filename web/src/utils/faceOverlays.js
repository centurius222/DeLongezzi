// Face overlays (#220; the owner, 2026-11-19, picked from the preview Images/effects/claude_face_overlays.html):
// light laid over a V2 theme's whole face (components/panel/FaceOverlay.jsx). Each one draws light only and is
// shown with mix-blend-mode screen, so black is see-through and the face stays as it is under it; taps go
// through. A theme picks one in its editor (meta overlay: a key below, '' = none).
// overlay(p, t): p is the face in height units (x 0..width/height, y 0..1 from the bottom), t in seconds.
const HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res;
uniform float u_time;
`;
const HELP = `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.31)); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
`;
const MAIN = `
void main() { gl_FragColor = vec4(clamp(overlay(gl_FragCoord.xy / u_res.y, u_time), 0.0, 1.0), 1.0); }`;

export const OVERLAYS = {
  matrix: {
    name: "Matrix rain",
    glsl: `vec3 overlay(vec2 p, float t) {
  float cols = 70.0, rows = 49.0;
  vec2 g = p * vec2(cols, rows);
  vec2 cell = floor(g); vec2 f = fract(g);
  float cr = hash(vec2(cell.x, 3.7));
  float head = fract(cr * 7.13 + t * (4.0 + 8.0 * cr) / (rows + 20.0)) * (rows + 20.0);
  float behind = head - (rows - cell.y);
  float glyph = step(0.45, hash(floor(f * vec2(3.0, 5.0)) + cell * 7.0 + floor(t * (3.0 + 5.0 * cr)) * 13.0)) * step(0.12, f.x) * step(f.x, 0.88) * step(0.08, f.y) * step(f.y, 0.92);
  float on = step(0.35, hash(vec2(cell.x, 9.1))) * step(0.0, behind);
  return (vec3(0.1, 1.0, 0.35) * exp(-behind * 0.18) * 0.8 + vec3(0.75, 1.0, 0.8) * (1.0 - smoothstep(0.0, 1.5, behind))) * glyph * on;
}`,
  },
  snow: {
    name: "Snow",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float sc = 6.0 + 5.0 * fk;
    vec2 q = p * sc;
    q.y += t * (0.12 - 0.02 * fk) * sc;
    q.x += 0.35 * sin(t * 0.9 + q.y * 0.6 + fk * 2.0);
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id + fk * 13.0);
    float rad = 0.06 + 0.06 * rnd.y;
    float flake = (1.0 - smoothstep(rad * 0.4, rad, length(f - (rnd - 0.5) * 0.6))) * step(0.35, rnd.x);
    col += vec3(0.85, 0.9, 1.0) * flake * (0.75 - 0.15 * fk);
  }
  return col;
}`,
  },
  embers: {
    name: "Embers",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float sc = 7.0 + 6.0 * fk;
    vec2 q = p * sc;
    q.y -= t * (0.10 + 0.04 * fk) * sc;
    q.x += 0.4 * sin(t * 1.3 + q.y * 0.9 + fk);
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id + fk * 7.7);
    float d = length(f - (rnd - 0.5) * 0.6);
    float flick = 0.6 + 0.4 * sin(t * (6.0 + 6.0 * rnd.y) + rnd.x * 20.0);
    float spark = (1.0 - smoothstep(0.0, 0.05, d)) + 0.35 * (1.0 - smoothstep(0.0, 0.16, d));
    col += mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.8, 0.4), rnd.y) * spark * step(0.45, rnd.x) * flick * (0.4 + 0.6 * (1.0 - smoothstep(0.0, 1.0, p.y + 0.3 * rnd.x))) * (1.4 - 0.3 * fk);
  }
  return col;
}`,
  },
  bluesteam: {
    name: "Blue steam",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec2 q = p * vec2(2.2, 1.6);
  float n = fbm(q + vec2(0.0, -t * 0.12) + 0.6 * vec2(fbm(q * 1.7 + t * 0.05), fbm(q * 1.7 - t * 0.04 + 3.1)));
  return vec3(0.4, 0.62, 1.0) * smoothstep(0.45, 0.8, n) * (0.45 + 0.55 * (1.0 - smoothstep(0.3, 1.0, p.y)));
}`,
  },
  fireflies: {
    name: "Fireflies",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 q = p * (4.0 + 3.0 * fk) + fk * 7.3;
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id);
    vec2 c = 0.3 * vec2(sin(t * (0.3 + 0.4 * rnd.x) + rnd.y * 6.3), cos(t * (0.25 + 0.35 * rnd.y) + rnd.x * 6.3));
    float d = length(f - c);
    float blink = smoothstep(0.55, 0.95, sin(t * (0.6 + 0.8 * rnd.y) + rnd.x * 40.0));
    col += vec3(0.75, 1.0, 0.35) * ((1.0 - smoothstep(0.0, 0.025, d)) + 0.6 * exp(-d * 14.0)) * blink * step(0.4, rnd.x);
  }
  return col;
}`,
  },
  bubbles: {
    name: "Soap bubbles",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float sc = 3.0 + 2.5 * fk;
    vec2 q = p * sc;
    q.y -= t * (0.035 + 0.02 * fk) * sc;
    q.x += 0.25 * sin(t * 0.5 + q.y * 0.7 + fk * 1.7) - t * 0.02 * sc;
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id + fk * 5.1);
    float r = 0.16 + 0.16 * rnd.y;
    vec2 d = f - (rnd - 0.5) * (0.9 - 2.0 * r);
    float a = atan(d.y, d.x + 1e-5);
    float rr = r * (1.0 + 0.03 * sin(a * 2.0 + t * 2.0 + rnd.x * 6.0) + 0.02 * sin(a * 3.0 - t * 1.6));
    float x = length(d) / rr;
    float life = fract(t * (0.05 + 0.04 * rnd.y) + rnd.x * 3.0);
    float inside = 1.0 - smoothstep(0.98, 1.0, x);
    float rim = smoothstep(0.75, 0.99, x) * inside;
    float film = d.y / rr * 0.8 + noise(d / rr * 3.0 + vec2(t * 0.3, rnd.x * 9.0)) * 0.9;
    vec3 c = (0.5 + 0.5 * cos(6.2831 * (film + vec3(0.0, 0.33, 0.67)))) * (0.12 + 0.55 * rim);
    c += vec3(1.0) * ((1.0 - smoothstep(0.0, 0.18, length((d / rr - vec2(-0.38, 0.42)) * vec2(1.0, 1.6)))) * 0.9 + (1.0 - smoothstep(0.0, 0.1, length(d / rr - vec2(0.42, -0.45)))) * 0.35);
    col += c * inside * step(0.45, rnd.x) * smoothstep(0.0, 0.08, life) * step(life, 0.92);
  }
  return col;
}`,
  },
  stars: {
    name: "Stars and shooting stars",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec2 g = p * 40.0;
  vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  vec2 rnd = hash2(id);
  float d = length(f - (rnd - 0.5) * 0.6);
  vec3 col = vec3(0.9, 0.93, 1.0) * ((1.0 - smoothstep(0.0, 0.06, d)) + 0.3 * (1.0 - smoothstep(0.0, 0.18, d))) * step(0.86, rnd.x) * (0.5 + 0.5 * sin(t * (1.0 + 3.0 * rnd.y) + rnd.x * 30.0)) * 0.8;
  for (int s = 0; s < 3; s++) {
    float fs = float(s);
    float cyc = t / (3.0 + 1.7 * fs) + fs * 0.37;
    float n = floor(cyc), u = fract(cyc) / 0.22;
    vec2 dir = normalize(vec2(-0.8 + 0.5 * hash(vec2(n, fs + 2.0)), -0.45));
    vec2 rel = p - (vec2(0.3 + 1.3 * hash(vec2(n, 1.3 + fs)), 0.6 + 0.35 * hash(vec2(n, 2.7 + fs))) + dir * u * 0.8);
    float along = dot(rel, -dir);
    float tail = step(0.0, along) * (1.0 - smoothstep(0.0, 0.25, along)) * (1.0 - smoothstep(0.0, 0.003, abs(rel.x * dir.y - rel.y * dir.x)));
    col += vec3(1.0) * (tail * (1.0 - along * 3.5) + exp(-length(rel) * 90.0)) * step(u, 1.0) * sin(3.14159 * min(u, 1.0)) * step(0.35, hash(vec2(n, fs * 7.1)));
  }
  return col;
}`,
  },
  sparkles: {
    name: "Sparkle glints",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 g = p * (9.0 + 5.0 * fk) + fk * 3.7;
    vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    float rnd = hash(id + fk * 11.0);
    float per = 2.5 + 3.0 * rnd;
    float ph = fract(t / per + rnd * 7.0);
    vec2 c = (hash2(id + floor(t / per + rnd * 7.0)) - 0.5) * 0.3;
    vec2 d = abs(f - c);
    float cross = (1.0 - smoothstep(0.0, 0.012, d.y)) * (1.0 - smoothstep(0.0, 0.3, d.x)) + (1.0 - smoothstep(0.0, 0.012, d.x)) * (1.0 - smoothstep(0.0, 0.3, d.y));
    col += vec3(1.0, 0.95, 0.8) * (cross * 0.6 + exp(-length(f - c) * 30.0)) * smoothstep(0.0, 0.05, ph) * (1.0 - smoothstep(0.05, 0.2, ph)) * step(0.5, rnd);
  }
  return col;
}`,
  },
  lightning: {
    name: "Lightning",
    glsl: `float zig(float y, float k, float s) { float i = floor(y * k); return mix(hash(vec2(i, s)), hash(vec2(i + 1.0, s)), fract(y * k)) - 0.5; }
float boltX(float y, float x0, float n) { return x0 + 0.12 * zig(y, 7.0, n) + 0.04 * zig(y, 23.0, n + 4.0) + (1.0 - y) * 0.2 * (hash(vec2(n, 5.5)) - 0.5); }
vec3 overlay(vec2 p, float t) {
  float n = floor(t / 6.0), ph = fract(t / 6.0) * 6.0;
  float fl = step(ph, 0.7) * (exp(-ph * 6.0) + 0.7 * exp(-abs(ph - 0.25) * 20.0) + 0.4 * exp(-abs(ph - 0.45) * 25.0));
  float x0 = (0.2 + 0.6 * hash(vec2(n, 3.1))) * u_res.x / u_res.y;
  float yEnd = 0.05 + 0.3 * hash(vec2(n, 8.8));
  float dx = abs(p.x - boltX(p.y, x0, n));
  float main = step(yEnd, p.y) * ((1.0 - smoothstep(0.0, 0.0035, dx)) + 0.5 * exp(-dx * 70.0));
  float br = 0.0;
  for (int j = 0; j < 2; j++) {
    float fj = float(j);
    float y0 = yEnd + (0.3 + 0.4 * hash(vec2(n, 11.0 + fj))) * (1.0 - yEnd);
    float side = hash(vec2(n, 13.0 + fj)) < 0.5 ? -1.0 : 1.0;
    float len = 0.12 + 0.15 * hash(vec2(n, 17.0 + fj));
    float dy = y0 - p.y;
    float ddx = abs(p.x - (boltX(y0, x0, n) + side * dy * 0.8 + 0.03 * zig(p.y, 30.0, n + 20.0 + fj)));
    br += step(0.0, dy) * step(dy, len) * (1.0 - dy / len) * ((1.0 - smoothstep(0.0, 0.0025, ddx)) + 0.35 * exp(-ddx * 90.0));
  }
  return vec3(0.75, 0.82, 1.0) * fl * (0.22 + 1.3 * (main + br * 0.8)) + vec3(0.9, 0.95, 1.0) * fl * main * 0.4;
}`,
  },
  fireworks: {
    name: "Fireworks",
    glsl: `float fwSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0); return length(pa - ba * h); }
vec2 fwPos(vec2 c, vec2 v, float s) { return c + v * (1.0 - exp(-2.5 * s)) / 2.5 + vec2(0.0, -0.06) * s * s / (1.0 + s); }
vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int b = 0; b < 2; b++) {
    float fb = float(b);
    float cyc = t / 3.3 + fb * 0.5;
    float n = floor(cyc), tt = fract(cyc) * 3.3;
    vec2 c = vec2((0.15 + 0.7 * hash(vec2(n, fb * 3.7))) * u_res.x / u_res.y, 0.6 + 0.25 * hash(vec2(n * 1.7, fb)));
    vec3 tint = 0.55 + 0.45 * cos(6.2831 * (hash(vec2(n, fb + 9.0)) + vec3(0.0, 0.33, 0.67)));
    vec3 tint2 = 0.55 + 0.45 * cos(6.2831 * (hash(vec2(n, fb + 19.0)) + vec3(0.0, 0.33, 0.67)));
    float s = tt;
    if (length(p - c) > 0.5) continue;
    float life = 1.0 - smoothstep(1.6, 2.8, s);
    col += mix(tint, vec3(1.0), 0.5) * exp(-length(p - c) * 9.0) * exp(-s * 6.0) * 1.2;
    for (int k = 0; k < 40; k++) {
      float fk = float(k);
      vec2 rnd = hash2(vec2(fk, n * 7.0 + fb));
      float a0 = (fk + rnd.x * 0.8) / 40.0 * 6.2831;
      vec2 v = vec2(cos(a0), sin(a0)) * (0.55 + 0.25 * rnd.y);
      vec2 p1 = fwPos(c, v, s), p0 = fwPos(c, v, max(s - 0.35, 0.0));
      float d = fwSeg(p, p0, p1);
      float along = clamp(dot(p - p0, p1 - p0) / max(dot(p1 - p0, p1 - p0), 1e-5), 0.0, 1.0);
      vec3 sc = mix(vec3(1.0, 0.97, 0.9), mix(tint, tint2, step(0.5, rnd.y)), smoothstep(0.1, 0.6, s));
      sc = mix(sc, vec3(1.0, 0.45, 0.15), smoothstep(1.2, 2.4, s) * 0.6);
      float glit = mix(1.0, step(0.5, hash(vec2(fk + n * 3.0, floor(t * 25.0)))), smoothstep(1.3, 1.8, s));
      col += sc * ((1.0 - smoothstep(0.0, 0.0025, d)) * (0.25 + 0.75 * along) + 0.25 * (1.0 - smoothstep(0.0, 0.01, d)) * along) * life * glit;
    }
  }
  return col;
}`,
  },
  hearts: {
    name: "Hearts",
    glsl: `float hrt(vec2 p) { p.x = abs(p.x); if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355339; vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0); return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y); }
vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float sc = 4.0 + 3.0 * fk;
    vec2 q = p * sc;
    q.y -= t * (0.06 + 0.03 * fk) * sc;
    q.x += 0.2 * sin(t * 0.9 + q.y * 1.1 + fk * 2.0);
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id + fk * 3.3);
    float s = 0.18 + 0.12 * rnd.y;
    float d = hrt((f - (rnd - 0.5) * 0.3) / s + vec2(0.0, 0.5)) * s;
    col += mix(vec3(1.0, 0.25, 0.45), vec3(1.0, 0.55, 0.7), rnd.y) * step(0.55, rnd.x) * ((1.0 - smoothstep(0.0, 0.012, abs(d))) * 0.9 + (1.0 - smoothstep(-0.05, 0.0, d)) * 0.25 + exp(-max(d, 0.0) * 25.0) * 0.25);
  }
  return col;
}`,
  },
  confetti: {
    name: "Confetti",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float sc = 8.0 + 6.0 * fk;
    vec2 q = p * sc;
    q.y += t * (0.12 + 0.03 * fk) * sc;
    q.x += 0.3 * sin(t * 1.5 + q.y * 0.8 + fk);
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id + fk * 9.1);
    vec2 r = f - (rnd - 0.5) * 0.5;
    float ang = t * (2.0 + 4.0 * rnd.y) + rnd.x * 6.28;
    r = vec2(cos(ang) * r.x - sin(ang) * r.y, sin(ang) * r.x + cos(ang) * r.y);
    float flip = abs(sin(t * (3.0 + 3.0 * rnd.x) + rnd.y * 10.0));
    vec2 bx = abs(r) - vec2(0.12 * flip + 0.01, 0.05);
    col += (0.55 + 0.45 * cos(6.2831 * (rnd.x * 3.0 + vec3(0.0, 0.33, 0.67)))) * (1.0 - smoothstep(0.0, 0.02, max(bx.x, bx.y))) * step(0.45, rnd.x) * (0.9 - 0.15 * fk) * (0.5 + 0.5 * flip);
  }
  return col;
}`,
  },
  lanterns: {
    name: "Sky lanterns",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float sc = 3.5 + 3.0 * fk;
    vec2 q = p * sc;
    q.y -= t * (0.03 + 0.012 * fk) * sc;
    q.x += 0.2 * sin(t * 0.4 + q.y * 0.6 + fk * 2.3);
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id + fk * 4.4);
    vec2 d = (f - (rnd - 0.5) * 0.4) / (0.17 + 0.06 * rnd.y);
    vec2 bx = vec2(abs(d.x) - (0.55 + 0.15 * clamp(d.y, -1.0, 1.0)), abs(d.y) - 0.9);
    float body = 1.0 - smoothstep(-0.05, 0.05, max(bx.x, bx.y));
    float on = step(0.5, rnd.x) * (0.85 + 0.15 * sin(t * 9.0 + rnd.x * 40.0) * sin(t * 5.3 + rnd.y * 17.0)) * (1.0 - 0.25 * fk);
    col += vec3(1.0, 0.55, 0.18) * (body * (0.55 + 0.45 * (1.0 - smoothstep(-0.9, 0.9, d.y))) * 1.1 + exp(-length(d * vec2(1.0, 0.8)) * 1.6) * 0.35) * on;
    col += vec3(1.0, 0.85, 0.5) * exp(-length(d - vec2(0.0, -0.75)) * 6.0) * on;
  }
  return col;
}`,
  },
  blossom: {
    name: "Cherry blossom",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float sc = 6.0 + 4.0 * fk;
    vec2 q = p * sc;
    q.y += t * (0.05 + 0.015 * fk) * sc;
    q.x += 0.4 * sin(t * 0.8 + q.y * 0.5 + fk) + t * 0.03 * sc;
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    vec2 rnd = hash2(id + fk * 2.9);
    vec2 d = f - (rnd - 0.5) * 0.4;
    float ang = t * (1.0 + 1.5 * rnd.y) + rnd.x * 6.28;
    d = vec2(cos(ang) * d.x - sin(ang) * d.y, sin(ang) * d.x + cos(ang) * d.y);
    float flip = 0.35 + 0.65 * abs(sin(t * (1.5 + rnd.x) + rnd.y * 9.0));
    vec2 e = vec2(d.x / flip, d.y) / vec2(0.09, 0.14);
    float m = (1.0 - smoothstep(0.85, 1.0, length(vec2(e.x * (1.0 + 0.35 * e.y), e.y)))) * (1.0 - (1.0 - smoothstep(0.0, 0.25, abs(e.x))) * smoothstep(0.55, 0.9, e.y));
    col += mix(vec3(1.0, 0.6, 0.75), vec3(1.0, 0.85, 0.9), 0.5 + 0.5 * clamp(e.y, -1.0, 1.0)) * m * step(0.88, rnd.x) * (0.75 - 0.12 * fk) * (0.6 + 0.4 * flip);
  }
  return col;
}`,
  },
  sparks: {
    name: "Electric sparks",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec2 g = p * 3.0;
  vec2 id = floor(g); vec2 f = fract(g);
  float rnd = hash(id);
  float per = 1.2 + 2.0 * rnd;
  float n = floor(t / per + rnd * 5.0), ph = fract(t / per + rnd * 5.0);
  float on = step(0.4, hash(id + n * 3.1)) * (1.0 - smoothstep(0.3, 0.55, ph)) * (0.6 + 0.4 * step(0.5, hash(vec2(floor(t * 12.0), rnd))));
  vec2 a = 0.2 + 0.6 * hash2(id + n), b = 0.2 + 0.6 * hash2(id + n + 7.7);
  float L = max(length(b - a), 1e-3);
  vec2 dir = (b - a) / L, rel = f - a;
  float s = clamp(dot(rel, dir) / L, 0.0, 1.0), fr = floor(t * 10.0);
  float off = (noise(vec2(s * 8.0, n + fr)) - 0.5) * 0.12 * sin(3.14159 * s) + (noise(vec2(s * 25.0, n + 3.0 + fr)) - 0.5) * 0.04;
  float dd = abs(dot(rel, vec2(-dir.y, dir.x)) - off) + max(dot(rel, dir) - L, 0.0) + max(-dot(rel, dir), 0.0);
  return vec3(0.6, 0.8, 1.0) * ((1.0 - smoothstep(0.0, 0.006, dd)) + 0.4 * exp(-dd * 50.0)) * on;
}`,
  },
  party: {
    name: "Party lights",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  float aspect = u_res.x / u_res.y;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 c = vec2(aspect * (0.5 + 0.45 * sin(t * (0.31 + 0.07 * fi) + fi * 1.7)), 0.5 + 0.42 * sin(t * (0.23 + 0.05 * fi) + fi * 2.9));
    vec3 cc = 0.5 + 0.5 * cos(6.2831 * (fi / 6.0 + vec3(0.0, 0.33, 0.67)));
    float d = length(p - c);
    col += cc * ((1.0 - smoothstep(0.08, 0.14, d)) * 0.35 + exp(-d * 6.0) * 0.1);
  }
  return col;
}`,
  },
  ghosts: {
    name: "Ghosts",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec3 col = vec3(0.0);
  for (int g = 0; g < 2; g++) {
    float fg = float(g);
    float cyc = t / (9.0 + 3.0 * fg) + fg * 0.45;
    float n = floor(cyc), ph = fract(cyc);
    float vis = smoothstep(0.0, 0.25, ph) * (1.0 - smoothstep(0.6, 0.9, ph)) * step(0.3, hash(vec2(n, fg + 1.0)));
    vec2 c = vec2((0.15 + 0.7 * hash(vec2(n, fg * 2.3))) * u_res.x / u_res.y, 0.3 + 0.45 * hash(vec2(n * 1.3, fg + 4.0))) + vec2(0.06 * sin(ph * 6.2831), 0.04 * ph);
    float sz = 0.16 + 0.06 * hash(vec2(n, fg + 7.0));
    if (vis <= 0.0 || length(p - c) > sz * 1.8) continue;
    vec2 d = (p - c) / sz;
    d.x -= 0.15 * sin(d.y * 2.5 - t * 1.8) * clamp(0.3 - d.y, 0.0, 1.5);
    float head = 1.0 - smoothstep(0.25, 0.48, length(d - vec2(0.0, 0.35)));
    float w = 0.4 + 0.12 * clamp(-d.y, 0.0, 1.0);
    float body = exp(-(d.x * d.x) / (w * w)) * smoothstep(-1.15, -0.1, d.y) * step(d.y, 0.4);
    float smoke = fbm(d * 2.6 + vec2(0.0, t * 0.5) + 0.5 * vec2(fbm(d * 3.0 - t * 0.3), 0.0));
    float dens = max(head, body) * (0.55 + 0.75 * smoke) * smoothstep(-1.2, -0.5, d.y + 0.35 * (smoke - 0.5));
    float holes = (1.0 - smoothstep(0.06, 0.1, length(vec2(abs(d.x) - 0.15, d.y - 0.42)))) + (1.0 - smoothstep(0.07, 0.12, length((d - vec2(0.0, 0.18)) * vec2(1.3, 0.8)))) * 0.8;
    col += vec3(0.78, 0.85, 0.95) * smoothstep(0.25, 0.9, dens * (1.0 - 0.9 * clamp(holes, 0.0, 1.0))) * 0.55 * vis;
  }
  return col;
}`,
  },
  balloons: {
    name: "Balloons",
    glsl: `vec3 overlay(vec2 p, float t) {
  vec2 q = p * 2.2;
  q.y -= t * 0.045 * 2.2;
  q.x += 0.12 * sin(t * 0.5 + q.y * 0.7);
  vec2 id = floor(q); vec2 f = fract(q) - 0.5;
  vec2 rnd = hash2(id + 3.7);
  if (rnd.x < 0.78) return vec3(0.0);
  float tilt = 0.15 * sin(t * 0.8 + rnd.y * 6.28);
  vec2 d = f - vec2((rnd.y - 0.5) * 0.3, 0.12);
  d = vec2(cos(tilt) * d.x - sin(tilt) * d.y, sin(tilt) * d.x + cos(tilt) * d.y) / 0.15;
  float b = length(vec2(d.x * (1.0 + 0.2 * clamp(-d.y, 0.0, 1.0)), d.y * 0.92)) - 1.0;
  float inside = 1.0 - smoothstep(-0.03, 0.03, b);
  vec3 cc = 0.5 + 0.5 * cos(6.2831 * (rnd.y * 3.0 + vec3(0.0, 0.33, 0.67)));
  float r = clamp(length(d), 0.0, 1.2);
  vec3 body = cc * (0.35 + 0.35 * (1.0 - r * r)) + cc * cc * 0.25;
  float spec = (1.0 - smoothstep(0.0, 0.22, length((d - vec2(-0.35, 0.45)) * vec2(1.0, 1.5)))) * 0.85 + (1.0 - smoothstep(0.0, 0.1, length(d - vec2(0.38, -0.3)))) * 0.3;
  float knot = 1.0 - smoothstep(0.0, 0.06, length((d - vec2(0.0, -1.1)) * vec2(1.0, 1.6)) - 0.1);
  float sy = -1.18 - d.y;
  float str = (1.0 - smoothstep(0.0, 0.035, abs(d.x - 0.12 * sin(d.y * 3.0 + t * 1.5) * clamp(sy * 0.6, 0.0, 1.0)))) * step(0.0, sy) * (1.0 - smoothstep(1.0, 1.6, sy));
  return (body + vec3(spec)) * inside + cc * (1.0 - smoothstep(0.0, 0.12, abs(b))) * 0.25 + cc * knot * 0.5 + vec3(0.75) * str * 0.3;
}`,
  },
};

export const isOverlayId = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(OVERLAYS, id);
export const overlaySource = id => `${HEAD}${HELP}${OVERLAYS[id].glsl}${MAIN}`;
