// BREW effects (#209): the shaders and their drawing, loaded only when an effect is drawn (the BREW button
// running one, a still, the editors). Split out of brewEffects.js on 2026-11-23: in the startup file they cost
// every page load about 27 KB before the splash. After changing a family: node scripts/make_effect_families.mjs
import { paramsOf } from './brewEffects.js';

// The GLSL around an effect (review B23): the helpers are separate, so a pasted effect's own hash, noise, PI...
// take their place (AI-written effects nearly always bring their own, and two of one name don't compile).
const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res;
uniform float u_time;
uniform float u_seed;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform float u_sym;
uniform float u_zoom;
uniform float u_glow;
uniform float u_speed;
`;
// [name, source, the helpers it needs] in order (each after what it needs)
const HELPERS = [
  ['PI', 'const float PI = 3.14159265359;', []],
  ['TAU', 'const float TAU = 6.28318530718;', []],
  ['hash', 'float hash(vec2 p) { p += u_seed; return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }', []],
  ['hash2', 'vec2 hash2(vec2 p) { p += u_seed; return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }', []],
  ['noise', `float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}`, ['hash']],
  ['fbm', `float fbm(vec2 p) {
  float v = 0.0, a = 0.55; mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = m * p * 2.04 + vec2(11.3, 5.7); a *= 0.5; }
  return v;
}`, ['noise']],
  ['rot2', 'mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }', []],
  // noise around a circle: no seam where the angle jumps (left side of the button)
  ['ang', 'vec2 ang(float a, float k) { return vec2(cos(a), sin(a)) * k; }', []],
];
// soft limit: colours up to 0.8 unchanged, brighter ones bend toward 1 (no blown-out white); dlz_ so no paste clashes
const TONE = 'vec3 dlz_tone(vec3 c) { const float k = 0.8; vec3 o = max(c - k, 0.0); return min(c, vec3(k)) + (1.0 - k) * (1.0 - exp(-o / (1.0 - k))); }';
const MAIN = `
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y) / u_zoom;
  gl_FragColor = vec4(dlz_tone(effect(uv, u_time * u_speed) * u_glow), 1.0);
}
`;
const ALL_HELPERS = HELPERS.map(([, src]) => src).join('\n');
// for effects that finish their own picture (the owner's pages: aces): no second softening, exactly their look
const MAIN_RAW = `
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y) / u_zoom;
  gl_FragColor = vec4(clamp(effect(uv, u_time * u_speed) * u_glow, 0.0, 1.0), 1.0);
}
`;
// A pasted effect: its own helpers, PI/TAU, precision and uniforms win over ours; one of ours that needs a helper it
// replaced goes too (its own hash: our noise and fbm as well).
function codeSource(code) {
  const own = name =>
    new RegExp(`\\b(?:float|vec2|vec3|vec4|mat2|mat3)\\s+${name}\\s*\\(`).test(code) ||
    new RegExp(`#define\\s+${name}\\b|\\bconst\\s+float\\s+${name}\\b`).test(code);
  const out = new Set();
  for (const [name, , needs] of HELPERS) if (own(name) || needs.some(n => out.has(n))) out.add(name);
  const body = String(code)
    .split('\n')
    .filter(
      l =>
        !/^\s*precision\s+\w+\s+float\s*;/.test(l) &&
        !/^\s*uniform\s+\w+\s+u_(res|time|seed|c1|c2|c3|sym|zoom|glow|speed)\s*;/.test(l),
    )
    .join('\n');
  const helpers = HELPERS.filter(([n]) => !out.has(n)).map(([, src]) => src).join('\n');
  return `${HEAD}${helpers}\n${TONE}\n${body}${MAIN}`;
}

// The generator's families (from the owner's 10 Gemini designs, 2026-11-19; the digit knot left out).
// c: default colours (the Gemini look); light: lightness per colour for Randomize; sym: [min, max,
// default] when the family has a symmetry/count setting.
// The fire family (the owner's 10 photorealistic fire effects, 2026-11-19): shared helpers, the blackbody ramp's
// three colours are the generator's u_c1..u_c3 (defaults: the original fire colours).
const FIRE = `float fireHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float fireNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fireHash(i), fireHash(i + vec2(1.0, 0.0)), u.x), mix(fireHash(i + vec2(0.0, 1.0)), fireHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm5(vec2 p) {
  float v = 0.0, a = 0.55; mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * fireNoise(p); p = m * p * 2.05 + vec2(11.3, 5.7); a *= 0.5; }
  return v;
}
float fireWarp(vec2 p, float t) {
  vec2 q = vec2(fbm5(p + vec2(0.0, -t * 1.4)), fbm5(p + vec2(5.2, 1.3 - t * 1.1)));
  return fbm5(p + 2.4 * q - vec2(0.0, t * 0.9));
}
vec3 fireAces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 fireBody(float temp) {
  return u_c1 * smoothstep(0.05, 0.55, temp) + u_c2 * smoothstep(0.38, 0.85, temp) + u_c3 * smoothstep(0.75, 1.35, temp);
}
`;
const FIRE_C = ['#d91403', '#ff7308', '#ffeb9e'];
const FIRE_L = [0.45, 0.52, 0.85];

// The owner's page 10_hyper_realistic_radial_plasma_effects.html (2026-11-19): its own helpers (pr_), made safe for every GPU.
const PLASMA_R = `float pr_sq(float x) { return x * x; }
vec2 pr_sq(vec2 x) { return x * x; }
vec3 pr_sq(vec3 x) { return x * x; }



  // High-precision 2D pr_hash
  float pr_hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 pr_hash2(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  // Smooth value pr_noise
  float pr_noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(pr_hash(i), pr_hash(i + vec2(1.0, 0.0)), u.x),
      mix(pr_hash(i + vec2(0.0, 1.0)), pr_hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // 5-octave rotated FBM for realistic plasma turbulence
  float pr_fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * pr_noise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  // Domain-warped FBM for magnetohydrodynamic (MHD) fluid folds
  float pr_warpedFbm(vec2 p, float t) {
    vec2 q = vec2(
      pr_fbm(p + vec2(0.0, t * 0.45)),
      pr_fbm(p + vec2(5.2, -t * 0.38))
    );
    vec2 r = vec2(
      pr_fbm(p + 2.4 * q + vec2(1.7, 9.2) - t * 0.6),
      pr_fbm(p + 2.4 * q + vec2(8.3, 2.8) + t * 0.5)
    );
    return pr_fbm(p + 2.2 * r);
  }

  // Cellular Voronoi distance for plasma granules and cathode spots
  float pr_voronoi(vec2 x, float t) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = pr_hash2(n + g);
        o = 0.5 + 0.45 * sin(t * 2.4 + TAU * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        md = min(md, d);
      }
    }
    return sqrt(md);
  }

  // Shortest angular distance in [-PI, PI]
  float pr_angDiff(float a, float b) {
    return abs(atan(sin(a - b), cos(a - b)));
  }

  // Inverse-square optical falloff for realistic lens bloom
  float pr_invSq(float d, float scale) {
    float x = d * scale;
    return 1.0 / (1.0 + x * x);
  }

  // ACES filmic tone mapping with natural highlight desaturation
  vec3 pr_aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  // Radial vignette keeping outer frame pure dark
  float pr_radialMask(float r) {
    return (1.0 - smoothstep(0.06, 0.50, r));
  }

  // 1. Arc Welder Plasma Plume
  // Blinding white-blue cathode core at center, turbulent UV-cyan ionized gas halo, radial molten micro-sparks
  vec3 pr_fxArcWelder(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // High-frequency cathode flicker
    float flicker = 0.90 + 0.10 * sin(t * 47.0 + sin(t * 19.0) * 3.0);

    // Domain-warped shielding gas envelope expanding radially
    float gasWarp = pr_warpedFbm(uv * 7.5 - normalize(uv) * t * 2.4, t * 1.4);
    float plume = pr_invSq(r, 6.2) * (0.65 + 0.75 * gasWarp);
    float uvHalo = pr_invSq(r, 4.0) * smoothstep(0.25, 0.85, gasWarp);

    // Intense cathode core
    float core = pr_invSq(r, 24.0) * flicker;

    // Ejecting incandescent molten micro-sparks along ballistic radial tracks
    float sparks = 0.0;
    for (int i = 0; i < 14; i++) {
      float fi = float(i);
      float life = fract(t * (0.65 + 0.35 * pr_hash(vec2(fi, 1.3))) + pr_hash(vec2(fi, 7.1)));
      float sparkR = 0.03 + life * 0.44;
      float sparkA = pr_hash(vec2(fi, 3.7)) * TAU + sin(life * 4.0 + fi) * 0.08;
      vec2 sparkPos = vec2(cos(sparkA), sin(sparkA)) * sparkR;
      // Motion blur streak along radial direction
      vec2 radialDir = vec2(cos(sparkA), sin(sparkA));
      vec2 rel = uv - sparkPos;
      float along = dot(rel, radialDir);
      float perp = length(rel - radialDir * clamp(along, -0.022, 0.005));
      float fade = (1.0 - life) * smoothstep(0.0, 0.08, life);
      sparks += pr_invSq(perp, 260.0) * fade * 1.6;
    }

    vec3 col = vec3(0.008, 0.012, 0.024);
    // Deep UV-indigo outer ionization
    col += vec3(0.18, 0.28, 1.0) * uvHalo * 1.35 * mask;
    // Electric argon-cyan inner plasma envelope
    col += vec3(0.10, 0.74, 1.0) * plume * 1.65 * mask;
    // Molten orange-gold sparks cooling as they travel outward
    col += mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 0.32, 0.05), smoothstep(0.08, 0.42, r)) * sparks * mask;
    // Blinding white-hot cathode arc center
    col += vec3(0.96, 0.99, 1.0) * (core * 3.8 + pow(max(plume, 0.0), 2.2) * 1.2) * mask;
    return col;
  }

  // 2. Magnetar Alfven Starquake
  // Ultra-dense magnetic star core erupting twisted relativistic X-ray violet & cyan flux loops radially
  vec3 pr_fxMagnetarStarquake(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // Relativistic crust torsion & Alfven wave propagation
    float quake = 0.88 + 0.12 * sin(t * 23.0);
    float turb = pr_warpedFbm(vec2(a * 2.5 + r * 5.0 - t * 1.1, r * 9.0 - t * 2.8), t);

    // Twisted bipolar & multipolar magnetic flux loops rooted at center
    float fluxLoops = 0.0;
    float fluxInner = 0.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float loopPhase = fi * TAU / 8.0 + t * 0.35 + sin(fi * 2.1) * 0.25;
      // Dipolar magnetic field line equation r = R_max * sin^2(theta)
      float dTheta = pr_angDiff(a, loopPhase + r * 1.35 * sin(t * 0.7 + fi));
      float rMax = 0.24 + 0.16 * pr_hash(vec2(fi, 4.2)) + 0.04 * sin(t * 3.0 + fi);
      float fieldR = rMax * pr_sq(max(0.0, cos(dTheta * 1.4)));
      float distToLoop = abs(r - fieldR) + (turb - 0.5) * 0.018;
      float loopMask = (1.0 - smoothstep(0.0, 0.75, dTheta)) * smoothstep(0.02, 0.08, r);
      fluxLoops += pr_invSq(distToLoop, 145.0) * loopMask;
      fluxInner += pr_invSq(distToLoop, 320.0) * loopMask;
    }

    // Relativistic X-ray polar jets
    float jetA = pr_angDiff(a, t * 0.35 + (turb - 0.5) * 0.22);
    float jetB = pr_angDiff(a, t * 0.35 + PI + (turb - 0.5) * 0.22);
    float polarJets = (pr_invSq(jetA * r, 95.0) + pr_invSq(jetB * r, 95.0)) * smoothstep(0.03, 0.10, r);

    float core = pr_invSq(r, 22.0) * quake;
    float corona = pr_invSq(r, 5.5) * (0.55 + 0.65 * turb);

    vec3 col = vec3(0.008, 0.006, 0.022);
    // Hard X-ray violet-magenta magnetosphere
    col += vec3(0.55, 0.16, 1.0) * (corona * 1.4 + fluxLoops * 1.15) * mask;
    // Synchrotron cyan-blue relativistic particle streams
    col += vec3(0.14, 0.78, 1.0) * (fluxInner * 1.4 + polarJets * 1.35) * mask;
    // White-hot neutron star core
    col += vec3(0.96, 0.96, 1.0) * (core * 3.6 + pow(max(fluxInner, 0.0), 1.8) * 1.2 + pr_sq(polarJets) * 1.4) * mask;
    return col;
  }

  // 3. Z-Pinch Electromagnetic Implosion
  // Axial pinched fusion core at center with radial magnetic shock rings & crimson-violet sausage instabilities
  vec3 pr_fxZPinchImplosion(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // Repeating electromagnetic compression cycle
    float cycle = fract(t * 0.55);
    float pinchBoost = exp(-pr_sq((cycle - 0.15) * 7.0)) * 0.8 + 0.7;

    // Expanding radial magnetosonic shockwaves
    float s1R = cycle * 0.45;
    float s2R = fract(cycle + 0.5) * 0.45;
    float turb = pr_fbm(vec2(a * 6.0, r * 14.0 - t * 4.0));
    float shock1 = pr_invSq(abs(r - s1R + (turb - 0.5) * 0.015), 130.0) * (1.0 - cycle);
    float shock2 = pr_invSq(abs(r - s2R + (turb - 0.5) * 0.015), 130.0) * (1.0 - fract(cycle + 0.5));

    // Radial MHD Rayleigh-Taylor plasma fingers bursting outward from the pinch
    float fingers = 0.0;
    for (int i = 0; i < 10; i++) {
      float fi = float(i);
      float warp = (pr_fbm(vec2(r * 13.0 - t * 6.5, fi * 5.3)) - 0.5) * 0.36;
      float dir = fi * TAU / 10.0 + warp;
      float da = pr_angDiff(a, dir);
      float fMask = (1.0 - smoothstep(0.02, 0.46, r));
      fingers += pr_invSq(da * r, 115.0) * fMask;
    }

    // Compressed fusion hotspot
    float core = pr_invSq(r, 23.0) * pinchBoost;
    float halo = pr_invSq(r, 5.2) * (0.6 + 0.5 * turb);

    vec3 col = vec3(0.014, 0.008, 0.018);
    // Crimson-magenta deuterium-tritium plasma emission
    col += vec3(1.0, 0.16, 0.42) * (halo * 1.3 + fingers * 1.15) * mask;
    // High-energy violet-blue magnetic shock front
    col += vec3(0.32, 0.42, 1.0) * ((shock1 + shock2) * 1.85 + halo * 0.6) * mask;
    // Incandescent fusion core
    col += vec3(1.0, 0.96, 0.92) * (core * 3.8 + pow(max(fingers, 0.0), 2.2) * 1.4) * mask;
    return col;
  }

  // 4. Dielectric Breakdown Spark Gap
  // High-voltage air breakdown exploding radially from center with jagged multi-octave leaders & ozone glow
  vec3 pr_fxDielectricBreakdown(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // High-voltage discharge strobing with persistent ionized channel memory
    float stepT = floor(t * 16.0);
    float subT = fract(t * 16.0);
    float flash = exp(-subT * 3.2) * 0.65 + 0.55;

    float mainLeaders = 0.0;
    float subBranches = 0.0;

    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float seed = stepT + fi * 13.0;
      float baseAngle = fi * TAU / 7.0 + (pr_hash(vec2(fi, stepT * 0.5)) - 0.5) * 0.65;

      // Multi-octave jagged tortuosity (sharp kinks, never smooth sine waves)
      float k1 = (pr_noise(vec2(r * 14.0, seed)) - 0.5) * 0.55;
      float k2 = (pr_noise(vec2(r * 38.0, seed + 7.1)) - 0.5) * 0.24;
      float k3 = (pr_noise(vec2(r * 85.0, seed + 19.3)) - 0.5) * 0.10;
      float leaderAngle = baseAngle + (k1 + k2 + k3) * smoothstep(0.01, 0.12, r);

      float da = pr_angDiff(a, leaderAngle);
      float reach = 0.34 + 0.13 * pr_hash(vec2(fi, stepT));
      float leaderEnv = (1.0 - smoothstep(reach - 0.06, reach, r));
      mainLeaders += pr_invSq(da * r, 210.0) * leaderEnv;

      // Forked secondary streamer splitting off mid-channel
      float forkStart = 0.11 + 0.08 * pr_hash(vec2(fi, 2.9));
      float forkDir = sign(pr_hash(vec2(fi, stepT + 3.0)) - 0.5) * (0.35 + 0.35 * r);
      float forkAngle = leaderAngle + forkDir * smoothstep(forkStart, forkStart + 0.15, r) + k3 * 1.4;
      float daFork = pr_angDiff(a, forkAngle);
      float forkEnv = smoothstep(forkStart - 0.01, forkStart + 0.03, r) * (1.0 - smoothstep(reach * 0.72, reach * 0.92, r));
      subBranches += pr_invSq(daFork * r, 290.0) * forkEnv;
    }

    // Ionized nitrogen-oxygen ozone corona
    float ozoneNoise = pr_fbm(uv * 11.0 - t * 2.0);
    float ozoneGlow = pr_invSq(r, 5.6) * (0.65 + 0.5 * ozoneNoise);
    float core = pr_invSq(r, 25.0) * flash;

    vec3 col = vec3(0.006, 0.010, 0.024);
    // Deep ionized nitrogen-violet outer glow
    col += vec3(0.24, 0.34, 1.0) * (ozoneGlow * 1.35 + mainLeaders * 0.7) * mask;
    // Electric cyan-blue streamer sheath
    col += vec3(0.18, 0.76, 1.0) * (mainLeaders * 1.35 + subBranches * 1.1) * flash * mask;
    // Razor-sharp white-hot plasma channel core
    col += vec3(0.96, 0.99, 1.0) * (core * 3.8 + pow(max(mainLeaders, 0.0), 1.85) * 2.1 + pow(max(subBranches, 0.0), 1.9) * 1.5) * flash * mask;
    return col;
  }

  // 5. Hall Effect Thruster Ring
  // Annular ionized xenon plasma channel centered at origin emitting laminar azure-cyan ion beams & cathode glow
  vec3 pr_fxHallThruster(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // Annular acceleration channel at r = 0.185
    float channelR = 0.185;
    // Azimuthal E x B electron drift spokes rotating rapidly around the ring
    float driftWave = pr_fbm(vec2(cos(a) * 3.5 + cos(t * 4.5), sin(a) * 3.5 + sin(t * 4.5)));
    float breathing = 0.90 + 0.10 * sin(t * 28.0); // 20-50 kHz breathing mode oscillation

    float ringDist = abs(r - channelR);
    float channelGlow = pr_invSq(ringDist, 42.0) * (0.85 + 0.35 * driftWave) * breathing;
    float channelCore = pr_invSq(ringDist, 115.0) * breathing;

    // Laminar high-velocity xenon ion beamlets streaming radially outward from the ring
    float beamFine = pr_noise(vec2(a * 24.0 + t * 2.5, r * 6.0 - t * 8.0));
    float beamCoarse = pr_fbm(vec2(a * 8.0 - t * 1.8, r * 4.0 - t * 5.0));
    float plumeOut = smoothstep(channelR - 0.03, channelR + 0.04, r) * pr_invSq(r - channelR, 5.5);
    float ionStreams = plumeOut * (0.45 + 0.75 * beamCoarse * beamFine);

    // Central hollow cathode neutralizer plasma core
    float cathodeCore = pr_invSq(r, 22.0) * (0.92 + 0.08 * sin(t * 34.0));
    float cathodeHalo = pr_invSq(r, 9.5);

    vec3 col = vec3(0.006, 0.012, 0.026);
    // Deep xenon-blue ionization envelope
    col += vec3(0.06, 0.44, 1.0) * (channelGlow * 1.45 + ionStreams * 1.55 + cathodeHalo * 1.1) * mask;
    // Brilliant cyan-azure accelerated ion beam
    col += vec3(0.24, 0.90, 1.0) * (channelCore * 1.5 + ionStreams * 1.2 + cathodeHalo * 0.8) * mask;
    // White-hot discharge channel & central cathode plasma
    col += vec3(0.95, 0.99, 1.0) * (channelCore * 1.85 + cathodeCore * 3.2) * mask;
    return col;
  }

  // 6. Solar Coronal Mass Ejection
  // Blinding photospheric core ejecting braided turbulent magnetic plasma loops & gold-amber-crimson filaments
  vec3 pr_fxSolarCME(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // Boiling cellular photospheric convection granules at center
    float cell = pr_voronoi(uv * 26.0 + vec2(t * 0.4, -t * 0.3), t * 0.8);
    float turb = pr_warpedFbm(uv * 8.0 - normalize(uv) * t * 1.3, t * 0.9);
    float photoCore = pr_invSq(r, 15.5) * (0.85 + 0.3 * (1.0 - cell));

    // Braided erupting magnetic prominence arches & coronal streamers
    float filaments = 0.0;
    float hotStrands = 0.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float baseA = fi * TAU / 9.0 + t * 0.14 + sin(fi * 1.9) * 0.25;
      float braid = sin(r * 22.0 - t * 3.5 + fi * 2.1) * 0.08 * smoothstep(0.05, 0.25, r);
      float warp = (turb - 0.5) * 0.35;
      float da = pr_angDiff(a, baseA + braid + warp);
      float reach = (1.0 - smoothstep(0.04, 0.48, r));
      filaments += pr_invSq(da * r, 90.0) * reach;
      hotStrands += pr_invSq(da * r, 210.0) * reach;
    }

    // Expanding coronal shock bubble
    float cmeR = fract(t * 0.28) * 0.46;
    float cmeFront = pr_invSq(abs(r - cmeR + (turb - 0.5) * 0.03), 75.0) * (1.0 - cmeR * 1.9) * 0.85;

    vec3 col = vec3(0.016, 0.007, 0.005);
    // Deep H-alpha crimson outer prominence glow
    col += vec3(1.0, 0.16, 0.03) * (pr_invSq(r, 4.4) * (0.65 + 0.6 * turb) + filaments * 1.25 + cmeFront) * mask;
    // Incandescent solar gold-amber plasma loops
    col += vec3(1.0, 0.62, 0.12) * (photoCore * 1.45 + hotStrands * 1.55) * mask;
    // Blinding photospheric white-yellow core
    col += vec3(1.0, 0.98, 0.90) * (pr_invSq(r, 21.0) * 3.4 + pr_sq(hotStrands) * 1.3) * mask;
    return col;
  }

  // 7. Polywell Inertial Confinement
  // Cusped polyhedral magnetic field lines converging at center forming sapphire-magenta electron-well wiffleball
  vec3 pr_fxPolywellConfinement(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // 6-fold octahedral/cubic magnetic cusp symmetry rotating slowly
    float rotA = a + t * 0.32;
    float cuspPattern = cos(rotA * 6.0);

    // Wiffleball magnetic boundary inflated by internal electron pressure
    float wiffleR = 0.15 + 0.025 * cuspPattern + 0.008 * sin(t * 9.0);
    float wiffleWall = pr_invSq(abs(r - wiffleR), 95.0);

    // Hyperbolic magnetic field lines curving into the 6 point cusps
    float fieldLines = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float cuspA = fi * TAU / 6.0 - t * 0.32;
      float da = pr_angDiff(a, cuspA);
      // Narrow plasma jet escaping through each magnetic point cusp
      float cuspJet = pr_invSq(da * r, 145.0) * smoothstep(0.04, 0.14, r) * (1.0 - smoothstep(0.18, 0.48, r));
      // Hyperbolic flanking coil field lines
      float flank = pr_invSq(abs(da - 0.24 / (1.0 + r * 6.0)) * r, 160.0) * (1.0 - smoothstep(0.08, 0.42, r));
      fieldLines += cuspJet * 1.35 + flank * 0.65;
    }

    // Deep virtual cathode electron well at center
    float electronWell = pr_invSq(r, 17.5) * (0.92 + 0.08 * sin(t * 17.0));
    float turb = pr_fbm(vec2(a * 4.0, r * 12.0 - t * 3.0));

    vec3 col = vec3(0.010, 0.008, 0.024);
    // Sapphire-cobalt magnetic confinement field
    col += vec3(0.10, 0.48, 1.0) * (wiffleWall * 1.45 + fieldLines * 1.2 + pr_invSq(r, 5.2) * 0.85) * mask;
    // Magenta-violet relativistic electron cloud & cusp recombination
    col += vec3(0.92, 0.20, 0.85) * (electronWell * 1.35 + wiffleWall * 0.75 * turb + fieldLines * 0.55) * mask;
    // Dense fusion core & cusp pinch nodes
    col += vec3(0.96, 0.98, 1.0) * (pr_invSq(r, 24.0) * 3.4 + pr_sq(wiffleWall) * 1.1 + pow(max(fieldLines, 0.0), 2.2) * 1.2) * mask;
    return col;
  }

  // 8. Sprites & Blue Jet Discharge
  // Upper-atmospheric TLE radiating from center: deep cobalt relativistic core -> crimson-magenta dendritic tendrils
  vec3 pr_fxSpritesBlueJet(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    float pulse = 0.82 + 0.18 * sin(t * 13.0 + sin(t * 5.0) * 2.0);
    float turb = pr_warpedFbm(uv * 9.5 - normalize(uv) * t * 1.6, t * 0.8);

    // Dendritic branching sprite tendrils propagating outward into low-pressure mesosphere
    float tendrils = 0.0;
    float fineFilaments = 0.0;
    for (int i = 0; i < 11; i++) {
      float fi = float(i);
      float baseA = fi * TAU / 11.0 + sin(fi * 3.1 + t * 0.4) * 0.22;
      float meander = (pr_fbm(vec2(r * 11.0 - t * 2.5, fi * 6.7)) - 0.5) * 0.48;
      float micro = (pr_noise(vec2(r * 34.0 - t * 5.0, fi * 13.1)) - 0.5) * 0.16;
      float da = pr_angDiff(a, baseA + meander + micro);

      // Tendrils split & feather out at larger radii
      float spread = mix(155.0, 65.0, smoothstep(0.05, 0.44, r));
      float reach = (1.0 - smoothstep(0.03, 0.48, r));
      tendrils += pr_invSq(da * r, spread) * reach;
      fineFilaments += pr_invSq(da * r, 230.0) * (1.0 - smoothstep(0.02, 0.32, r));
    }

    // Relativistic cobalt-blue starter jet core (r < 0.15) transitioning to crimson N2 sprite halo (r > 0.15)
    float blueZone = (1.0 - smoothstep(0.04, 0.22, r));
    float crimsonZone = smoothstep(0.06, 0.24, r);

    float core = pr_invSq(r, 22.0) * pulse;
    float halo = pr_invSq(r, 4.8) * (0.55 + 0.55 * turb);

    vec3 col = vec3(0.012, 0.008, 0.022);
    // Deep cobalt-azure stratospheric blue jet core
    col += vec3(0.10, 0.46, 1.0) * (halo * blueZone * 1.7 + fineFilaments * blueZone * 1.5) * mask;
    // Excited molecular nitrogen crimson-magenta sprite tendrils
    col += vec3(1.0, 0.14, 0.44) * (halo * crimsonZone * 1.35 + tendrils * crimsonZone * 1.45) * pulse * mask;
    // High-altitude violet-pink streamer tips
    col += vec3(0.85, 0.35, 1.0) * pow(max(tendrils, 0.0), 1.6) * 0.85 * mask;
    // White-blue relativistic breakdown origin
    col += vec3(0.95, 0.98, 1.0) * (core * 3.5 + pr_sq(fineFilaments) * 1.3) * mask;
    return col;
  }

  // 9. Vacuum Arc Cathode Spots
  // Microscopic explosive electron-emission sites clustering around center shooting erratic metallic-cyan jets
  vec3 pr_fxVacuumArcCathode(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // 6 explosive micron-scale cathode spots orbiting & jumping near center (r ~ 0.03..0.07)
    float spots = 0.0;
    float jets = 0.0;
    float jetCores = 0.0;

    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float life = fract(t * (1.4 + 0.5 * pr_hash(vec2(fi, 2.1))) + fi * 0.17);
      float spotEnvelope = sin(life * PI); // Explosive ignition and extinction

      float spotA = fi * TAU / 6.0 + t * 0.9 + sin(t * 4.0 + fi * 2.3) * 0.45;
      float spotR = 0.028 + 0.032 * pr_hash(vec2(fi, floor(t * 2.0 + fi)));
      vec2 spotPos = vec2(cos(spotA), sin(spotA)) * spotR;

      float dSpot = length(uv - spotPos);
      spots += pr_invSq(dSpot, 52.0) * spotEnvelope;

      // High-velocity metallic plasma jet blasting radially outward from each cathode spot
      vec2 fromSpot = uv - spotPos;
      float rJet = length(fromSpot) + 1e-4;
      float aJet = atan(fromSpot.y, fromSpot.x);
      float turb = (pr_fbm(vec2(rJet * 16.0 - t * 9.0, fi * 7.7)) - 0.5) * 0.28;
      float daJet = pr_angDiff(aJet, spotA + turb);

      // Conical supersonic plasma expansion
      float coneSharpness = mix(180.0, 55.0, smoothstep(0.0, 0.36, rJet));
      float jetReach = (1.0 - smoothstep(0.02, 0.42, rJet)) * spotEnvelope;
      jets += pr_invSq(daJet * rJet, coneSharpness) * jetReach;
      jetCores += pr_invSq(daJet * rJet, 240.0) * (1.0 - smoothstep(0.01, 0.24, rJet)) * spotEnvelope;
    }

    // Diffuse metallic-vapor glow around central cathode
    float vapor = pr_invSq(r, 6.2) * (0.7 + 0.4 * pr_fbm(uv * 10.0 - t * 2.0));

    vec3 col = vec3(0.006, 0.012, 0.020);
    // Ionized titanium/copper-cyan metallic plasma plume
    col += vec3(0.08, 0.72, 0.95) * (vapor * 1.15 + jets * 1.35) * mask;
    // Electric emerald-cyan metal ion emission lines
    col += vec3(0.25, 1.0, 0.88) * (jetCores * 1.45 + spots * 0.8) * mask;
    // Blinding explosive cathode spot cores
    col += vec3(0.98, 0.99, 1.0) * (spots * 2.8 + pr_sq(jetCores) * 1.6 + pr_invSq(r, 26.0) * 1.4) * mask;
    return col;
  }

  // 10. Klystron RF Cavity Resonance
  // Standing electromagnetic wave nodes radiating concentrically in copper-gold & electric-violet ionized plasma
  vec3 pr_fxKlystronCavity(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float mask = pr_radialMask(r);

    // High-frequency TM010 / higher-order radial Bessel-like standing wave nodes
    float kWave = 46.0;
    float standing = abs(cos(r * kWave - sin(t * 7.5) * 1.6));
    float harmonic = abs(sin(r * kWave * 2.0 + t * 5.0));

    // Crisp concentric antinode rings modulated by subtle azimuthal cavity modes
    float azMode = 0.85 + 0.15 * cos(a * 8.0 - t * 2.0);
    float nodeRings = pow(max(standing, 0.0), 6.0) * pr_invSq(r, 3.8) * azMode;
    float fineHarmonics = pow(max(harmonic, 0.0), 10.0) * pr_invSq(r, 5.2) * 0.75;

    // Fine radial RF electric field lines bridging the standing wave antinodes
    float eField = pow(max(0.5 + 0.5 * cos(a * 16.0 + pr_fbm(uv * 9.0) * 1.2), 0.0), 8.0) * pr_invSq(r, 5.0);

    // Central electron beam bunching core
    float beamCore = pr_invSq(r, 22.0) * (0.90 + 0.10 * sin(t * 22.0));

    vec3 col = vec3(0.014, 0.009, 0.022);
    // Electric-violet RF ionized plasma field
    col += vec3(0.52, 0.22, 1.0) * (pr_invSq(r, 4.6) * 0.95 + fineHarmonics * 1.4 + eField * 0.9) * mask;
    // Resonant copper-gold electromagnetic antinode rings
    col += vec3(1.0, 0.64, 0.16) * (nodeRings * 2.1 + eField * 0.8) * mask;
    // White-gold bunched relativistic electron beam core & peak antinodes
    col += vec3(1.0, 0.96, 0.90) * (beamCore * 3.6 + pow(max(nodeRings, 0.0), 2.2) * 1.6) * mask;
    return col;
  }

  
`;

// The owner's page 10_skeuomorphic_plasma_electric_effects.html (2026-11-19): its own helpers (ps_), made safe for every GPU.
const PLASMA_S = `float ps_sq(float x) { return x * x; }
vec2 ps_sq(vec2 x) { return x * x; }
vec3 ps_sq(vec3 x) { return x * x; }



  float ps_hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float ps_noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(ps_hash(i), ps_hash(i + vec2(1.0, 0.0)), u.x),
      mix(ps_hash(i + vec2(0.0, 1.0)), ps_hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float ps_fbm(vec2 p) {
    float v = 0.0, a = 0.55;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * ps_noise(p);
      p = rot * p * 2.04 + vec2(11.3, 5.7);
      a *= 0.5;
    }
    return v;
  }

  vec3 ps_aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  // 1. Arc Reactor Core (sapphire-cyan central plasma core, geometric energy spokes & concentric rings)
  vec3 ps_fxArcReactor(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.05, 0.50, r));

    float core = exp(-r * 13.5) * (0.92 + 0.08 * sin(t * 14.0));
    float innerRing = exp(-ps_sq((r - 0.15) * 32.0));
    float outerRing = exp(-ps_sq((r - 0.28) * 24.0)) * (0.85 + 0.15 * cos(a * 10.0 - t * 3.0));

    // 10 clean radial energy spokes with fine electrical micro-arcs
    float spokeAng = mod(a + t * 0.22, TAU / 10.0) - TAU / 20.0;
    float spoke = exp(-abs(spokeAng) * r * 140.0) * smoothstep(0.06, 0.12, r) * (1.0 - smoothstep(0.26, 0.36, r));

    float microArcs = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float jag = (ps_fbm(vec2(r * 20.0 - t * 9.0, fi * 7.3)) - 0.5) * 0.35;
      float da = abs(atan(sin(a - (fi * TAU / 6.0 - t * 0.8 + jag)), cos(a - (fi * TAU / 6.0 - t * 0.8 + jag))));
      microArcs += exp(-da * r * 125.0) * (1.0 - smoothstep(0.05, 0.34, r));
    }

    vec3 col = vec3(0.01, 0.015, 0.03);
    col += vec3(0.06, 0.52, 1.0) * (exp(-r * 4.8) * 1.15 + innerRing * 1.3 + outerRing * 1.1 + spoke * 1.4 + microArcs * 0.9) * edgeFade;
    col += vec3(0.45, 0.92, 1.0) * (ps_sq(innerRing + outerRing * 0.8) + ps_sq(microArcs) * 1.3) * edgeFade;
    col += vec3(0.95, 0.99, 1.0) * (core * 2.2 + pow(max(spoke, 0.0), 2.4) * 1.5) * edgeFade;
    return col;
  }

  // 2. Magnetar Starburst (white-violet singularity radiating razor-sharp magnetic filaments & corona)
  vec3 ps_fxMagnetar(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.04, 0.50, r));

    float swirl = ps_fbm(vec2(a * 3.0 + r * 6.0 - t * 1.4, r * 10.0 - t * 2.2));
    float corona = exp(-r * 5.2) * (0.65 + 0.55 * swirl);

    float rays = 0.0;
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float dir = fi * TAU / 12.0 + sin(t * 0.9 + fi * 1.7) * 0.18 + r * 1.6;
      float bend = (ps_noise(vec2(r * 14.0 - t * 5.0, fi * 4.1)) - 0.5) * 0.25;
      float da = abs(atan(sin(a - (dir + bend)), cos(a - (dir + bend))));
      float pulse = 0.6 + 0.4 * sin(t * 12.0 + fi * 2.9);
      rays += exp(-da * r * 135.0) * (1.0 - smoothstep(0.02, 0.48, r)) * pulse;
    }

    vec3 col = vec3(0.012, 0.01, 0.028);
    col += vec3(0.48, 0.22, 1.0) * (corona * 1.4 + rays * 1.1) * edgeFade;
    col += vec3(0.82, 0.55, 1.0) * pow(max(rays, 0.0), 1.8) * 1.3 * edgeFade;
    col += vec3(0.98, 0.96, 1.0) * (exp(-r * 15.0) * 2.4 + pow(max(rays, 0.0), 2.8) * 1.8) * edgeFade;
    return col;
  }

  // 3. Z-Pinch Plasma Implosion (golden-white & electric-blue radial plasma jets and shock rings)
  vec3 ps_fxZPinch(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.04, 0.50, r));

    float pinchPulse = 0.85 + 0.15 * sin(t * 16.0);
    float shock1 = exp(-ps_sq((r - fract(t * 0.55) * 0.44) * 28.0)) * (1.0 - fract(t * 0.55));
    float shock2 = exp(-ps_sq((r - fract(t * 0.55 + 0.5) * 0.44) * 28.0)) * (1.0 - fract(t * 0.55 + 0.5));

    float jets = 0.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float ang = fi * TAU / 8.0 + (ps_fbm(vec2(r * 12.0 - t * 6.0, fi * 3.7)) - 0.5) * 0.35;
      float da = abs(atan(sin(a - ang), cos(a - ang)));
      jets += exp(-da * r * 105.0) * (1.0 - smoothstep(0.02, 0.46, r));
    }

    vec3 col = vec3(0.015, 0.015, 0.025);
    col += vec3(0.15, 0.58, 1.0) * ((shock1 + shock2) * 1.6 + exp(-r * 4.5) * 0.9 + jets * 0.85) * edgeFade;
    col += vec3(1.0, 0.68, 0.18) * (exp(-r * 8.5) * 1.6 + pow(max(jets, 0.0), 1.8) * 1.2) * pinchPulse * edgeFade;
    col += vec3(1.0, 0.98, 0.94) * (exp(-r * 17.0) * 2.5 + pow(max(jets, 0.0), 2.8) * 1.6) * edgeFade;
    return col;
  }

  // 4. High-Voltage Spark Gap (central spark core crackling with jagged branching white-cyan lightning)
  vec3 ps_fxSparkGap(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.05, 0.50, r));

    float bolts = 0.0;
    float branches = 0.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float seed = floor(t * 14.0 + fi * 1.3);
      float baseA = fi * TAU / 9.0 + (ps_hash(vec2(fi, seed)) - 0.5) * 0.55;
      float jag = (ps_fbm(vec2(r * 22.0 - t * 14.0, fi * 9.7 + seed)) - 0.5) * 0.75;
      float da = abs(atan(sin(a - (baseA + jag)), cos(a - (baseA + jag))));
      float flicker = step(0.28, ps_hash(vec2(seed, fi * 3.1)));
      bolts += exp(-da * r * 130.0) * (1.0 - smoothstep(0.02, 0.47, r)) * flicker;

      // Secondary forked streamer splitting outward past r = 0.14
      float forkJag = jag + (r - 0.14) * 1.35 * sin(fi * 4.0);
      float daFork = abs(atan(sin(a - (baseA + forkJag)), cos(a - (baseA + forkJag))));
      branches += exp(-daFork * r * 150.0) * smoothstep(0.12, 0.18, r) * (1.0 - smoothstep(0.25, 0.45, r)) * flicker;
    }

    vec3 col = vec3(0.01, 0.014, 0.028);
    col += vec3(0.16, 0.62, 1.0) * (exp(-r * 5.5) * 1.2 + bolts * 1.4 + branches * 1.0) * edgeFade;
    col += vec3(0.94, 0.98, 1.0) * (exp(-r * 16.0) * 2.2 + pow(max(bolts + branches, 0.0), 2.2) * 2.3) * edgeFade;
    return col;
  }

  // 5. Solar Corona Flare (superheated central sphere erupting with magnetic plasma loops & amber-white streamers)
  vec3 ps_fxSolarCorona(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.04, 0.50, r));

    float gran = ps_fbm(uv * 18.0 + vec2(t * 0.6, -t * 0.5));
    float coreSphere = (1.0 - smoothstep(0.09, 0.16, r)) * (0.85 + 0.3 * gran);

    // Magnetic coronal loops arching out from the central photosphere
    float loops = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float la = fi * TAU / 6.0 + t * 0.25 + sin(fi * 2.3) * 0.4;
      float da = abs(atan(sin(a - la), cos(a - la)));
      float loopArc = exp(-ps_sq((r - (0.14 + 0.11 * cos(da * 4.5))) * 36.0)) * (1.0 - smoothstep(0.05, 0.42, da));
      loops += loopArc;
    }

    float streamers = pow(max(0.5 + 0.5 * sin(a * 11.0 + ps_fbm(vec2(a * 3.0, r * 8.0 - t * 2.0)) * 4.0), 0.0), 3.0);
    float corona = streamers * exp(-r * 5.2) * smoothstep(0.08, 0.16, r);

    vec3 col = vec3(0.018, 0.01, 0.008);
    col += vec3(1.0, 0.28, 0.04) * (exp(-r * 4.6) * 1.25 + corona * 1.8 + loops * 1.3) * edgeFade;
    col += vec3(1.0, 0.72, 0.22) * (coreSphere * 1.6 + pow(max(loops, 0.0), 1.8) * 1.2 + corona * 0.9) * edgeFade;
    col += vec3(1.0, 0.98, 0.90) * (exp(-r * 13.0) * 2.1 + ps_sq(coreSphere) * 1.2) * edgeFade;
    return col;
  }

  // 6. Cherenkov Pulse Core (electric-cobalt & cyan radial shockwaves expanding from center with interference ripples)
  vec3 ps_fxCherenkov(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.05, 0.50, r));

    float wave = sin(r * 54.0 - t * 10.0) * 0.5 + 0.5;
    float subWave = cos(r * 92.0 - t * 16.0 + sin(a * 6.0) * 1.2) * 0.5 + 0.5;
    float pulseEnv = exp(-ps_sq((r - fract(t * 0.48) * 0.48) * 14.0));

    float ripples = pow(max(wave, 0.0), 3.0) * exp(-r * 4.2) * (0.7 + 0.6 * pulseEnv) + pow(max(subWave, 0.0), 5.0) * exp(-r * 6.5) * 0.5;
    float radialRays = pow(max(0.5 + 0.5 * cos(a * 16.0 + ps_fbm(uv * 8.0) * 2.5), 0.0), 6.0) * exp(-r * 5.8);

    vec3 col = vec3(0.008, 0.014, 0.032);
    col += vec3(0.06, 0.36, 1.0) * (exp(-r * 4.4) * 1.3 + ripples * 1.5) * edgeFade;
    col += vec3(0.25, 0.88, 1.0) * (ripples * 1.3 + radialRays * 1.1) * edgeFade;
    col += vec3(0.92, 0.99, 1.0) * (exp(-r * 15.5) * 2.2 + pow(max(ripples, 0.0), 2.5) * 1.2) * edgeFade;
    return col;
  }

  // 7. Dark Matter Arc Vortex (swirling spiral plasma tendrils & violet-indigo arcs spinning from center)
  vec3 ps_fxDarkMatterVortex(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.04, 0.50, r));

    float spiralA = a + r * 9.5 - t * 2.4 + (ps_fbm(vec2(r * 8.0, a * 2.0 - t)) - 0.5) * 1.1;
    float arms = pow(max(0.5 + 0.5 * cos(spiralA * 4.0), 0.0), 4.5) * exp(-r * 4.6) * smoothstep(0.03, 0.11, r);

    float arcs = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float arcSpin = fi * TAU / 5.0 - r * 11.0 + t * 2.8 + (ps_noise(vec2(r * 16.0, fi * 5.5 + t * 4.0)) - 0.5) * 0.7;
      float da = abs(atan(sin(a - arcSpin), cos(a - arcSpin)));
      arcs += exp(-da * r * 115.0) * (1.0 - smoothstep(0.04, 0.45, r));
    }

    vec3 col = vec3(0.012, 0.008, 0.025);
    col += vec3(0.32, 0.14, 0.95) * (arms * 1.8 + exp(-r * 5.0) * 0.9) * edgeFade;
    col += vec3(0.72, 0.35, 1.0) * (arcs * 1.4 + pow(max(arms, 0.0), 1.8) * 1.1) * edgeFade;
    col += vec3(0.96, 0.92, 1.0) * (exp(-r * 15.5) * 2.1 + pow(max(arcs, 0.0), 2.4) * 1.8) * edgeFade;
    return col;
  }

  // 8. Quark-Gluon Plasma Burst (white-hot central core radiating turbulent magenta, cyan & gold tendrils)
  vec3 ps_fxQuarkGluon(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.04, 0.50, r));

    float n1 = ps_fbm(vec2(cos(a) * 3.5 + r * 7.0 - t * 1.8, sin(a) * 3.5 + t * 1.4));
    float n2 = ps_fbm(vec2(a * 4.0 + t * 1.5, r * 12.0 - t * 3.2));

    float tendrils = 0.0;
    vec3 tintAccum = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float ang = fi * TAU / 9.0 + (n2 - 0.5) * 1.2 + sin(t * 1.6 + fi) * 0.3;
      float da = abs(atan(sin(a - ang), cos(a - ang)));
      float tMask = exp(-da * r * 95.0) * (1.0 - smoothstep(0.03, 0.48, r));
      vec3 cMode = (mod(fi, 3.0) < 0.5) ? vec3(1.0, 0.22, 0.72) :
                   (mod(fi, 3.0) < 1.5) ? vec3(0.15, 0.85, 1.0) :
                                          vec3(1.0, 0.72, 0.18);
      tintAccum += cMode * tMask;
      tendrils += tMask;
    }

    vec3 col = vec3(0.014, 0.012, 0.022);
    col += tintAccum * 1.35 * (0.7 + 0.5 * n1) * edgeFade;
    col += vec3(0.85, 0.45, 1.0) * exp(-r * 5.2) * 0.9 * edgeFade;
    col += vec3(1.0, 0.98, 0.96) * (exp(-r * 15.0) * 2.4 + pow(max(tendrils, 0.0), 2.3) * 1.4) * edgeFade;
    return col;
  }

  // 9. Piezo Crystal Discharge (sharp crystalline cyan-white fractal lightning fracturing radially from r=0)
  vec3 ps_fxPiezoDischarge(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.04, 0.50, r));

    float pulse = 0.75 + 0.25 * sin(t * 20.0);
    float bolts = 0.0;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      // Angularly quantized sharp crystalline kinks
      float rStep = floor(r * 26.0 - t * 6.0) / 26.0;
      float kink = (ps_hash(vec2(rStep * 19.0, fi * 7.1)) - 0.5) * 0.42;
      float dir = fi * TAU / 8.0 + kink;
      float da = abs(atan(sin(a - dir), cos(a - dir)));
      bolts += exp(-da * r * 145.0) * (1.0 - smoothstep(0.02, 0.47, r));
    }

    float facetRing = exp(-ps_sq((r - 0.19) * 34.0)) * (0.5 + 0.5 * cos(a * 8.0));

    vec3 col = vec3(0.01, 0.016, 0.028);
    col += vec3(0.12, 0.75, 1.0) * (exp(-r * 5.4) * 1.25 + bolts * 1.45 + facetRing * 0.9) * pulse * edgeFade;
    col += vec3(0.95, 0.99, 1.0) * (exp(-r * 16.5) * 2.3 + pow(max(bolts, 0.0), 2.1) * 2.4) * pulse * edgeFade;
    return col;
  }

  // 10. Antimatter Annihilation (gamma-white core radiating dual crimson-orange & electric-blue shock rings)
  vec3 ps_fxAntimatter(vec2 uv, float t) {
    float r = length(uv) + 1e-4;
    float a = atan(uv.y, uv.x);
    float edgeFade = (1.0 - smoothstep(0.04, 0.50, r));

    float waveR = fract(t * 0.44) * 0.46;
    float shockA = exp(-ps_sq((r - waveR) * 26.0)) * (1.0 - waveR * 1.8);
    float shockB = exp(-ps_sq((r - waveR * 0.62) * 30.0)) * (1.0 - waveR * 1.8);

    float filRed = 0.0;
    float filBlue = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float jag1 = (ps_fbm(vec2(r * 14.0 - t * 6.0, fi * 4.3)) - 0.5) * 0.45;
      float jag2 = (ps_fbm(vec2(r * 14.0 - t * 6.0, fi * 8.7 + 3.1)) - 0.5) * 0.45;
      float da1 = abs(atan(sin(a - (fi * TAU / 6.0 + t * 0.6 + jag1)), cos(a - (fi * TAU / 6.0 + t * 0.6 + jag1))));
      float da2 = abs(atan(sin(a - ((fi + 0.5) * TAU / 6.0 - t * 0.6 + jag2)), cos(a - ((fi + 0.5) * TAU / 6.0 - t * 0.6 + jag2))));
      filRed  += exp(-da1 * r * 110.0) * (1.0 - smoothstep(0.02, 0.46, r));
      filBlue += exp(-da2 * r * 110.0) * (1.0 - smoothstep(0.02, 0.46, r));
    }

    vec3 col = vec3(0.014, 0.012, 0.022);
    col += vec3(1.0, 0.24, 0.06) * (shockA * 1.8 + filRed * 1.45) * edgeFade;
    col += vec3(0.14, 0.58, 1.0) * (shockB * 1.7 + filBlue * 1.45) * edgeFade;
    col += vec3(1.0, 0.98, 0.96) * (exp(-r * 15.5) * 2.6 + pow(max(filRed + filBlue, 0.0), 2.3) * 1.5) * edgeFade;
    return col;
  }

  
`;

// The owner's page 10_photorealistic_procedural_visuals_230_230.html (2026-11-19): #1 and #7 only, its own helpers (pv_), safe for every GPU.
const PHOTO_V = `float pv_sq(float x) { return x * x; }
vec2 pv_sq(vec2 x) { return x * x; }
vec3 pv_sq(vec3 x) { return x * x; }



  float pv_hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  vec2 pv_hash2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }

  float pv_noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(pv_hash(i), pv_hash(i + vec2(1.0, 0.0)), u.x),
      mix(pv_hash(i + vec2(0.0, 1.0)), pv_hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float pv_fbm(vec2 p) {
    float v = 0.0, a = 0.55;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * pv_noise(p);
      p = rot * p * 2.04 + vec2(11.3, 5.7);
      a *= 0.5;
    }
    return v;
  }

  float pv_voronoi(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = pv_hash2(n + g);
        d1 = min(d1, length(g + o - f));
      }
    }
    return d1;
  }

  vec3 pv_aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  // 1. Photorealistic Human Iris Macro
  vec3 pv_fxIris(vec2 uv, float t) {
    float r = length(uv);
    float a = atan(uv.y, uv.x);

    float pupilR = 0.12 + 0.015 * sin(t * 1.4);
    float irisR = 0.42;

    // Sclera background
    vec3 sclera = mix(vec3(0.92, 0.88, 0.86), vec3(0.65, 0.55, 0.52), smoothstep(0.38, 0.56, r));

    // Radial stromal fibers
    float f1 = pv_fbm(vec2(a * 14.0, r * 12.0));
    float f2 = pv_fbm(vec2(a * 28.0 + f1 * 2.0, r * 22.0));
    float collarette = exp(-pv_sq((r - 0.21) * 18.0));

    vec3 irisCol = mix(vec3(0.08, 0.24, 0.34), vec3(0.22, 0.48, 0.55), f1);
    irisCol = mix(irisCol, vec3(0.76, 0.45, 0.16), (1.0 - smoothstep(0.14, 0.28, r)) * (0.6 + 0.4 * f2));
    irisCol += vec3(0.88, 0.68, 0.35) * collarette * 0.45;
    irisCol *= 0.65 + 0.65 * f2;

    // Limbal dark ring
    irisCol *= (1.0 - smoothstep(irisR - 0.06, irisR + 0.01, r));

    // Pupil & inner shadow
    vec3 col = mix(irisCol, sclera, smoothstep(irisR - 0.015, irisR + 0.015, r));
    col = mix(vec3(0.01), col, smoothstep(pupilR - 0.008, pupilR + 0.008, r));

    // Wet corneal softbox reflection
    vec2 specPos = uv - vec2(-0.12, 0.13);
    float spec = (1.0 - smoothstep(0.045, 0.075, length(specPos))) * 0.9;
    float spec2 = (1.0 - smoothstep(0.01, 0.03, length(uv - vec2(0.11, -0.10)))) * 0.35;
    col += vec3(1.0, 0.98, 0.95) * (spec + spec2);
    return col;
  }

  // 2. Liquid Mercury Ripple (chrome heightfield + studio reflection)
  float pv_mercuryH(vec2 uv, float t) {
    float r = length(uv);
    float w1 = sin(r * 38.0 - t * 4.5) * exp(-r * 2.6);
    float w2 = sin(r * 64.0 - t * 6.2) * exp(-r * 4.2) * 0.45;
    return (w1 + w2) * 0.035;
  }

  

  // 3. Water Droplet Caustics (sunlit pool floor + concentric surface waves)
  

  // 4. Molten Lava Caldera Vent (black basalt crust + blackbody magma)
  

  // 5. Smoked Bourbon & Crystal Ice Sphere
  

  // 6. Abyssal Bioluminescent Jellyfish
  

  // 7. Espresso Crema Macro (top-down ceramic cup)
  vec3 pv_fxEspressoMacro(vec2 uv, float t) {
    float r = length(uv);
    float a = atan(uv.y, uv.x);
    if (r > 0.47) return vec3(0.05, 0.04, 0.04);

    float flow = pv_fbm(vec2(a * 2.0, r * 7.0 - t * 0.5) + pv_fbm(uv * 5.0));
    float tiger = 0.5 + 0.5 * sin(r * 22.0 - t * 1.5 + flow * 8.0);
    float micro = pv_voronoi(uv * 52.0);

    vec3 dark = vec3(0.12, 0.045, 0.015);
    vec3 crema = vec3(0.80, 0.44, 0.16);
    vec3 foam = vec3(0.96, 0.76, 0.46);

    vec3 col = mix(dark, crema, smoothstep(0.2, 0.8, tiger));
    col = mix(col, foam, smoothstep(0.6, 0.9, flow) * 0.6);
    col += vec3(1.0, 0.92, 0.80) * (1.0 - smoothstep(0.02, 0.14, micro)) * 0.15;

    // White ceramic cup rim
    float rim = (1.0 - smoothstep(0.0, 0.022, abs(r - 0.455)));
    return mix(col, vec3(0.92, 0.90, 0.88), rim);
  }

  // 8. Solar Corona Eclipse (NASA-style HDR solar plasma)
  

  // 9. Crystal Dewdrop on Veined Emerald Leaf
  

  // 10. Iridescent Black Opal Sphere
  

  
`;

// #217 coffee bean spinning through space (owner-approved preview claude_bean_in_space_230_230.html)
const BEAN_FX = `mat3 beanRot(float t) {
  float a = t * 0.45, b = 0.6 + t * 0.23, c = 0.4 + 0.15 * sin(t * 0.2);
  float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cc = cos(c), sc = sin(c);
  mat3 ry = mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cb, sb, 0.0, -sb, cb);
  mat3 rz = mat3(cc, sc, 0.0, -sc, cc, 0.0, 0.0, 0.0, 1.0);
  return rz * ry * rx;
}
float beanHit(vec3 ro, vec3 rd, vec3 rad) {
  vec3 o = ro / rad, d = rd / rad;
  float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.0;
  float h = b * b - a * c;
  if (h < 0.0) return -1.0;
  return (-b - sqrt(h)) / a;
}
vec3 beanWarp(vec3 p) {
  float xn = clamp(p.x / 0.5, -1.0, 1.0);
  float tw = 0.22 * xn;
  float c = cos(tw), s = sin(tw);
  p.yz = mat2(c, -s, s, c) * p.yz;
  p.z += 0.045 * xn * xn;
  return p;
}
float beanCrease(vec3 q) {
  float xn = clamp(q.x / 0.5, -1.0, 1.0);
  float w = 0.035 * sqrt(max(1.0 - xn * xn, 0.0)) + 0.004;
  float cy = q.y - 0.045 * sin(q.x * 6.5 + 0.4) - 0.012 * sin(q.x * 17.0);
  return (1.0 - smoothstep(0.0, w, abs(cy))) * smoothstep(0.0, 0.05, q.z) * (1.0 - smoothstep(0.7, 0.95, abs(xn)));
}
float beanSdf(vec3 p) {
  vec3 q = beanWarp(p);
  float xn = clamp(q.x / 0.5, -1.0, 1.0);
  vec3 r = vec3(0.5, 0.35 * (1.0 + 0.09 * xn) * (q.y > 0.0 ? 1.04 : 0.96), q.z > 0.0 ? 0.13 : 0.25);
  float k0 = length(q / r), k1 = length(q / (r * r));
  float d = k0 * (k0 - 1.0) / max(k1, 1e-4);
  d += 0.01 * sin(q.x * 9.0 + 1.3) * sin(q.y * 11.0 + 0.7) * sin(q.z * 13.0 + 2.1);
  d += 0.004 * sin(q.x * 23.0 + 0.5) * sin(q.y * 19.0 + 2.2) * sin(q.z * 29.0 + 1.1);
  return d + beanCrease(q) * 0.035;
}
vec3 beanNormal(vec3 p) {
  vec2 e = vec2(0.002, -0.002);
  return normalize(e.xyy * beanSdf(p + e.xyy) + e.yyx * beanSdf(p + e.yyx) + e.yxy * beanSdf(p + e.yxy) + e.xxx * beanSdf(p + e.xxx) + vec3(0.0, 0.0, 1e-5));
}
vec4 bean(vec2 uv, float t, float shine) {
  vec3 ro = vec3(0.0, 0.0, 3.0);
  vec3 rd = normalize(vec3(uv, -1.75));
  mat3 R = beanRot(t);
  vec3 lo = ro * R, ld = rd * R;
  float s = beanHit(lo, ld, vec3(0.58, 0.46, 0.36));
  if (s < 0.0) return vec4(0.0);
  float dmin = 1.0, sBest = s;
  for (int i = 0; i < 32; i++) {
    float d = beanSdf(lo + ld * s);
    if (d < dmin) { dmin = d; sBest = s; }
    if (d < 0.0008 || s > 3.8) break;
    s += d * 0.75;
  }
  float cover = 1.0 - smoothstep(0.0008, 0.008, dmin);
  if (cover <= 0.0) return vec4(0.0);
  vec3 p = lo + ld * sBest;
  vec3 n = beanNormal(p);
  float ao = clamp(beanSdf(p + n * 0.04) / 0.04, 0.0, 1.0);
  float cr = beanCrease(beanWarp(p));
  vec3 nb = vec3(noise(p.xy * 24.0), noise(p.yz * 24.0 + 3.1), noise(p.zx * 24.0 + 7.3)) - 0.5;
  vec3 nf = vec3(noise(p.xy * 75.0 + 5.0), noise(p.yz * 75.0 + 9.0), noise(p.zx * 75.0 + 2.0)) - 0.5;
  n = normalize(n + 0.14 * nb + 0.08 * nf);
  float vein = smoothstep(0.86, 0.97, 1.0 - abs(2.0 * noise(p.xy * 28.0 + p.z * 13.0) - 1.0));
  vec3 N = R * n, V = -rd;
  vec3 L = normalize(vec3(-0.6, 0.7, 0.65));
  float dif = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 50.0) * (0.3 + 0.7 * noise(p.yz * 30.0 + 1.7)) * (1.0 - vein);
  float rimx = 1.0 - max(dot(N, V), 0.0);
  vec3 base = mix(u_c1, u_c2, 0.3 + 0.45 * fbm(p.xy * 7.0 + p.z * 3.0));
  base = mix(base, u_c2 * 1.5 + vec3(0.06), cr * smoothstep(0.45, 0.8, noise(p.xy * 40.0)) * 0.6);
  base *= (1.0 - 0.45 * vein) * (0.8 + 0.4 * noise(p.yz * 90.0 + p.x * 40.0));
  vec3 col = base * (0.18 + 0.95 * dif) * (0.3 + 0.7 * ao);
  col += vec3(1.0, 0.93, 0.82) * spec * 0.7 * ao * shine;
  col += mix(u_c3, vec3(1.0), 0.35) * rimx * rimx * rimx * 0.55 * ao * (0.5 + 0.5 * shine);
  col += u_c3 * max(dot(N, normalize(vec3(0.6, -0.5, 0.2))), 0.0) * 0.18 * ao;
  return vec4(col, cover);
}
`;
const SPACE_NEB = `vec3 space(vec2 uv, float t) {
  vec3 col = u_c3 * 0.06;
  float neb = fbm(uv * 2.2 + vec2(t * 0.02, -t * 0.01));
  float neb2 = fbm(uv * 4.5 - vec2(t * 0.015, 0.0) + neb);
  col += u_c3 * smoothstep(0.35, 0.9, neb * 0.6 + neb2 * 0.6) * 0.55;
  col += u_c2 * 0.25 * smoothstep(0.6, 1.0, neb2) * neb;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    vec2 g = (uv + vec2(t * 0.012, t * 0.005) * (1.0 + fk)) * (16.0 + 12.0 * fk);
    vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    vec2 rnd = hash2(id + fk * 17.3);
    float d = length(f - (rnd - 0.5) * 0.6);
    float tw = 0.65 + 0.35 * sin(t * (1.5 + 2.0 * rnd.y) + rnd.x * 30.0);
    col += vec3(0.85, 0.9, 1.0) * step(0.82, rnd.x) * tw * ((1.0 - smoothstep(0.0, 0.07, d)) + 0.25 * (1.0 - smoothstep(0.0, 0.2, d))) * (1.0 - 0.25 * fk);
  }
  return col;
}
`;
const SPACE_FLY = `vec3 space(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  vec3 col = u_c3 * (0.05 + 0.25 * fbm(uv * 2.5 + vec2(0.0, t * 0.03)) * smoothstep(0.0, 0.6, r));
  for (int layer = 0; layer < 4; layer++) {
    float fl = float(layer);
    float sectors = 34.0 + fl * 13.0;
    float id = floor((a + PI) / TAU * sectors);
    float rnd = hash(vec2(id, fl * 7.31)), rnd2 = hash(vec2(id * 1.7, fl + 3.1));
    float starA = (id + 0.2 + 0.6 * rnd2) / sectors * TAU - PI;
    float p = fract(rnd * 13.7 + t * (0.05 + 0.04 * rnd2));
    float z = 1.0 - p * 0.94;
    float size = 0.0025 + 0.006 * (1.0 - z);
    float d = length(uv - vec2(cos(starA), sin(starA)) * (0.03 + 0.05 * rnd) / z);
    col += vec3(0.85, 0.9, 1.0) * smoothstep(0.0, 0.25, p) * ((1.0 - smoothstep(0.0, size, d)) + 0.3 * (1.0 - smoothstep(0.0, size * 3.0, d)));
  }
  return col;
}
`;

export const FAMILIES = {
  wormhole: {
    name: 'Wormhole', c: ['#ffad38', '#fff5d1', '#523861'], light: [0.6, 0.9, 0.3],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float n = fbm(ang(a, 1.5) + vec2(0.0, 0.5 / r - t * 1.3));
  float rings = 0.5 + 0.5 * sin(0.7 / r - t * 2.2 + n * 4.0);
  float tunnel = pow(max(rings, 0.0), 2.0) * smoothstep(0.07, 0.16, r) * (1.0 - smoothstep(0.18, 0.95, r));
  float rd = (r - 0.36 - (n - 0.5) * 0.14) * 7.5; float rim = exp(-rd * rd); // (a square, not pow: pow of a negative is undefined)
  vec2 g = vec2(a / TAU * 40.0, r * 18.0 - t * 3.0); vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  float sparks = step(0.9, hash(id)) * (1.0 - smoothstep(0.0, 0.18, length(f))) * smoothstep(0.2, 0.45, r);
  vec3 col = mix(u_c3 * 0.3, u_c3, fbm(uv * 2.5 + t * 0.12)) * 0.5;
  col += u_c1 * (tunnel * 0.35 + rim * 0.8); // (toned down: the Gemini gains washed it out to white)
  col += u_c2 * (pow(max(rim, 0.0), 3.0) * 0.5 + sparks * 0.8);
  return col * smoothstep(0.08, 0.125, r);
}`,
  },
  hyperspace: {
    name: 'Hyperspace', c: ['#148cff', '#73faff', '#123387'], light: [0.55, 0.75, 0.2], sym: [24, 72, 36],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  vec3 col = u_c3 * 0.15;
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float sectors = floor(u_sym) + fl * 16.0;
    float id = floor((a + PI) / TAU * sectors);
    float centre = (id + 0.5) / sectors * TAU - PI;
    float dAng = abs(atan(sin(a - centre), cos(a - centre))) * r * sectors * 0.45;
    float rnd = hash(vec2(id, fl * 19.1));
    float z = fract(rnd * 17.3 + t * (0.65 + rnd * 0.9));
    float head = 0.08 + z * 0.72; float tail = max(0.0, head - (0.12 + rnd * 0.22));
    float len = smoothstep(tail, head, r) * (1.0 - smoothstep(head, head + 0.03, r));
    col += mix(u_c1, u_c2, rnd) * exp(-pow(max(dAng / mix(0.08, 0.24, z), 0.0), 2.0)) * len * (0.9 + z * 0.9);
  }
  return col;
}`,
  },
  warpspeed: {
    name: 'Warp Speed', c: ['#ffffff', '#7fb2ff', '#0a1430'], light: [0.97, 0.75, 0.1], sym: [24, 96, 48],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  vec3 col = u_c3 * (0.6 + 0.8 * fbm(uv * 3.0 + vec2(t * 0.05, 0.0)));
  col += u_c2 * exp(-r * 9.0) * 0.6;
  for (int layer = 0; layer < 4; layer++) {
    float fl = float(layer);
    float sectors = floor(u_sym) + fl * 13.0;
    float id = floor((a + PI) / TAU * sectors);
    float rnd = hash(vec2(id, fl * 7.31)), rnd2 = hash(vec2(id * 1.7, fl + 3.1));
    float starA = (id + 0.2 + 0.6 * rnd2) / sectors * TAU - PI;
    float dAng = abs(atan(sin(a - starA), cos(a - starA)));
    float p = fract(rnd * 13.7 + t * (0.35 + 0.25 * rnd2));
    float d0 = 0.025 + 0.05 * rnd;
    float z = 1.0 - p * 0.94, zPrev = 1.0 - max(p - 0.10, 0.0) * 0.94;
    float head = d0 / z, tail = d0 / zPrev;
    float along = smoothstep(tail, max(mix(tail, head, 0.85), tail + 1e-4), r) * (1.0 - smoothstep(head, head + 0.01, r));
    float across = 1.0 - smoothstep(0.0, 0.0025 + 0.004 * (1.0 - z), dAng * r);
    col += mix(u_c1, u_c2, rnd2) * (0.4 + 1.6 * (1.0 - z)) * along * across;
  }
  return col;
}`,
  },
  hypertunnel: {
    name: 'Hyperspace Tunnel', c: ['#1e3cff', '#5fd2ff', '#ffffff'], light: [0.45, 0.68, 0.97],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float v = 0.35 / r + t * 1.6;
  float tw = a + v * 0.25;
  float n1 = fbm(ang(tw, 1.6) + vec2(v * 0.55, 0.0));
  float n2 = fbm(ang(tw * 2.0, 2.4) + vec2(0.0, v * 1.1));
  float d = smoothstep(0.35, 0.85, n1 * 0.7 + n2 * 0.5) * smoothstep(0.02, 0.25, r);
  vec3 col = u_c1 * 0.12 + u_c1 * smoothstep(0.1, 0.6, d) + u_c2 * smoothstep(0.4, 0.9, d) + u_c3 * smoothstep(0.75, 1.1, d);
  return col + u_c3 * exp(-r * 14.0) * 1.2 + u_c2 * exp(-r * 5.0) * 0.35;
}`,
  },
  lightjump: {
    name: 'Light-Speed Jump', c: ['#ffffff', '#9fc8ff', '#d8ecff'], light: [0.97, 0.8, 0.92], sym: [24, 96, 40],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float ph = fract(t / 5.0);
  float stretch = smoothstep(0.25, 0.8, ph);
  float flash = smoothstep(0.78, 0.9, ph) * (1.0 - smoothstep(0.9, 1.0, ph));
  vec3 col = u_c3 * 0.04;
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float sectors = floor(u_sym) + fl * 17.0;
    float id = floor((a + PI) / TAU * sectors);
    float rnd = hash(vec2(id, fl * 5.17)), rnd2 = hash(vec2(id + 11.3, fl * 2.9));
    float starA = (id + 0.25 + 0.5 * rnd2) / sectors * TAU - PI;
    float dAng = abs(atan(sin(a - starA), cos(a - starA)));
    float rad = 0.06 + mod(0.4 * rnd + t * (0.01 + 0.02 * rnd2) * (1.0 + 6.0 * stretch), 0.46);
    float len = 0.004 + stretch * (0.02 + 0.25 * rad);
    float along = smoothstep(rad - len, rad - len * 0.6, r) * (1.0 - smoothstep(rad, rad + 0.004, r));
    float across = 1.0 - smoothstep(0.0, 0.0018 + 0.0018 * fl, dAng * r);
    col += mix(u_c1, u_c2, rnd2) * along * across * (0.8 + 1.2 * stretch);
  }
  col += u_c2 * exp(-r * 7.0) * stretch * 0.6;
  return mix(col, u_c3 * 1.4, flash);
}`,
  },
  hextunnel: {
    name: 'Hex Tunnel', c: ['#1aff59', '#bfff26', '#59ff8c'], light: [0.55, 0.6, 0.7], sym: [3, 8, 6],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float seg = TAU / max(3.0, floor(u_sym));
  float hexR = r * cos(mod(a + seg * 0.5, seg) - seg * 0.5);
  float z = 0.36 / (hexR + 0.03) - t * 1.3;
  float ring = (1.0 - smoothstep(0.0, 0.11, abs(fract(z) - 0.5)));
  float s = (a + PI) / seg;
  float struts = (1.0 - smoothstep(0.0, 0.08, min(abs(fract(s + z * 0.5) - 0.5), abs(fract(s - z * 0.5) - 0.5))));
  float frame = (1.0 - smoothstep(0.0, 0.03, abs(hexR - 0.22)));
  float plasma = fbm(ang(a, 2.0) + vec2(0.0, z * 1.8));
  vec3 col = u_c1 * 0.18 * (0.6 + plasma * 1.4);
  col += mix(u_c1, u_c2, plasma) * (ring + struts * 0.85);
  return col + u_c3 * frame * 1.8;
}`,
  },
  confetti: {
    name: 'Confetti', c: ['#ff4fa3', '#ffd23f', '#3fd8ff'], light: [0.6, 0.6, 0.6], sym: [12, 32, 20],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  vec3 col = vec3(0.04, 0.03, 0.02);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float z = 0.42 / (r + 0.06) - t * (1.0 + fi * 0.22) + fi * 2.7;
    vec2 g = vec2(a / TAU * floor(u_sym), z * 2.6); vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    vec2 rnd = hash2(id + fi * 37.0);
    f += (rnd - 0.5) * 0.28;
    float rect = step(abs(f.x), 0.24) * step(abs(f.y), 0.32) * step(0.28, rnd.x);
    vec3 c = rnd.y < 0.333 ? u_c1 : (rnd.y < 0.666 ? u_c2 : u_c3);
    col += c * rect * (0.8 + 0.35 * sin(t * 4.5 + rnd.x * 15.0)) * smoothstep(0.02, 0.14, r);
  }
  return col;
}`,
  },
  opart: {
    name: 'Op-Art Swirl', c: ['#fafafa', '#080808', '#000000'], light: [0.95, 0.05, 0.0], sym: [8, 28, 18],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv); float a = atan(uv.y, uv.x); float arms = floor(u_sym);
  float outer = step(0.0, sin(a * arms + sin(r * 15.0 - t * 2.4) * 1.3 + cos(a * 5.0 + r * 7.0) * 0.5 - t * 1.1));
  float inner = step(0.0, sin(a * (arms + 8.0) - r * 42.0 + t * 3.4)) * (1.0 - step(r, 0.032));
  float v = mix(outer, inner, step(r, 0.17)) * (1.0 - (1.0 - smoothstep(0.0, 0.012, abs(r - 0.17))));
  return mix(u_c2, u_c1, v);
}`,
  },
  eyes: {
    name: 'Eyes', c: ['#8c3805', '#ffb82e', '#faf0e6'], light: [0.3, 0.6, 0.93],
    glsl: `vec3 effect(vec2 uv, float t) {
  vec2 look = vec2(sin(t * 1.3) * 0.032, cos(t * 0.9) * 0.022);
  float blink = smoothstep(0.93, 0.99, sin(t * 1.7));
  vec3 col = vec3(0.04);
  for (int i = 0; i < 2; i++) {
    vec2 c = vec2(i == 0 ? -0.22 : 0.22, -0.02);
    vec2 p = (uv - c) / vec2(0.19, 0.26); float d = length(p);
    col = mix(col, vec3(0.15, 0.12, 0.11), (1.0 - smoothstep(0.98, 1.22, d)) * 0.7);
    if (d < 1.0) {
      vec3 sclera = mix(u_c3 * 0.7, u_c3, (1.0 - smoothstep(0.25, 1.0, d)));
      vec2 ip = uv - (c + look); float ir = length(ip);
      vec3 iris = mix(u_c1, u_c2, noise(ang(atan(ip.y, ip.x + 1e-4), 16.0) + vec2(ir * 55.0)));
      vec3 eye = mix(sclera, iris, step(ir, 0.125) * step(0.062, ir));
      eye *= 1.0 - (1.0 - smoothstep(0.0, 0.015, abs(ir - 0.125))) * 0.85;
      eye *= 1.0 - step(ir, 0.062) * 0.95;
      eye = mix(eye, vec3(1.0), (1.0 - smoothstep(0.016, 0.024, length(ip - vec2(0.035, 0.04))))); // the shine
      col = mix(vec3(0.12, 0.09, 0.09), eye, step(abs(p.y), 1.0 - blink));
    }
  }
  return col;
}`,
  },
  eclipse: {
    name: 'Eclipse Ring', c: ['#f22405', '#ff9414', '#fff5b8'], light: [0.5, 0.55, 0.85],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float swirl = fbm(ang(a + r * 1.75 - t * 0.28, 2.0) + vec2(0.0, r * 8.0 - t * 0.8));
  float ring = exp(-abs(r - 0.28 - (swirl - 0.5) * 0.09) * 14.0);
  float flares = fbm(ang(a - t * 0.15, 3.0) + vec2(0.0, r * 6.5 - t * 1.2));
  float corona = (1.0 - smoothstep(0.24, 0.56, r)) * smoothstep(0.16, 0.28, r) * (0.4 + flares * 1.8);
  float hole = smoothstep(0.19, 0.24, r);
  float heat = (ring * 1.4 + corona) * hole;
  vec3 col = mix(u_c1 * 0.12, u_c1 * 0.3, fbm(uv * 2.2));
  col += u_c1 * heat + u_c2 * smoothstep(0.45, 1.1, heat);
  return col + u_c3 * pow(max(ring, 0.0), 1.8) * hole;
}`,
  },
  silkorb: {
    name: 'Silk Orb', c: ['#eb2429', '#ffd19e', '#240305'], light: [0.5, 0.82, 0.08],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv);
  vec3 bg = mix(u_c3, u_c3 * 0.3, r);
  if (r > 0.44) return bg;
  vec3 n = normalize(vec3(uv, sqrt(max(0.0, 0.44 * 0.44 - r * r))));
  float fresnel = pow(max(1.0 - n.z, 0.0), 1.8);
  vec3 p = n * 2.5; p.xz *= rot2(t * 0.45); p.xy *= rot2(t * 0.3);
  float rib1 = exp(-abs(sin(p.x * 3.2 + sin(p.y * 3.8 + t) * 1.4)) * 5.2);
  float rib2 = exp(-abs(sin(p.y * 3.5 + cos(p.z * 3.6 - t * 0.8) * 1.4)) * 5.8);
  vec3 orb = u_c1 * 0.24 + u_c1 * (fresnel * 0.85 + rib1 * 0.8 + rib2 * 0.7);
  orb += u_c2 * (pow(max(rib1, rib2), 1.6) * 0.85 + (1.0 - smoothstep(0.0, 0.02, abs(r - 0.425))) * 0.75);
  return mix(bg, orb, (1.0 - smoothstep(0.415, 0.44, r)));
}`,
  },
  mandala: {
    name: 'Fire Mandala', c: ['#f21a03', '#ff940f', '#fff7b3'], light: [0.48, 0.53, 0.85], sym: [4, 12, 8],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv); float sym = TAU / max(2.0, floor(u_sym));
  float a = abs(mod(atan(uv.y, uv.x) + t * 0.22, sym) - sym * 0.5);
  vec2 p = vec2(cos(a), sin(a)) * r;
  float f1 = fbm(p * 13.0 - vec2(t * 1.2, 0.0)); float f2 = fbm(p * 24.0 + vec2(0.0, t * 1.6));
  float band = (1.0 - smoothstep(0.24, 0.46, r)) * smoothstep(0.06, 0.20, r);
  float accent = (1.0 - smoothstep(0.0, 0.016, abs(r - 0.095 - 0.012 * sin(a * 16.0)))) * 0.75;
  float e = (f1 * 0.9 + f2 * 0.55) * band * 2.2 + accent;
  return vec3(0.02) + u_c1 * smoothstep(0.18, 0.65, e) + u_c2 * smoothstep(0.48, 0.95, e) + u_c3 * smoothstep(0.78, 1.25, e);
}`,
  },
  hellfire: {
    name: 'Hellfire Portal', toned: true, c: FIRE_C, light: FIRE_L,
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  vec2 d = uv - vec2(0.0, 0.05); float r = length(d) + 1e-4; float a = atan(d.y, d.x);
  float swirl = fireWarp(vec2(a * 2.5 + r * 4.5 - t * 0.8, r * 6.5 - t * 1.3), t * 0.6);
  float ring = exp(-abs(r - 0.255 - (swirl - 0.5) * 0.09) * 18.0);
  float tongues = fbm5(vec2(a * 6.0 - r * 5.0 - t * 1.1, r * 8.0 - t * 1.8));
  float flare = (1.0 - smoothstep(0.22, 0.48, r)) * smoothstep(0.16, 0.26, r) * pow(max(tongues, 0.0), 1.6) * 2.4;
  float smoke = fbm5(uv * 4.5 + vec2(t * 0.15, -t * 0.3));
  float refl = exp(-abs(uv.x) * 3.5) * (1.0 - smoothstep(-0.48, -0.18, uv.y)) * (0.6 + 0.4 * sin(uv.y * 85.0 + t * 5.5));
  float heat = (ring * 1.6 + flare + refl * 0.95) * smoothstep(0.16, 0.22, r);
  vec3 bg = mix(vec3(0.03, 0.015, 0.015), vec3(0.16, 0.04, 0.03), smoke * (1.0 - smoothstep(0.15, 0.55, r)));
  return fireAces(bg + fireBody(heat));
}`,
  },
  bluejet: {
    name: 'Blue Plasma Jet', toned: true, c: ['#1459ff', '#40d9ff', '#f2faff'], light: [0.54, 0.62, 0.97], sym: [4, 12, 8],
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float turb = fireWarp(vec2(a * 4.0, r * 9.0 - t * 2.8), t);
  float jets = pow(max(0.5 + 0.5 * sin(a * floor(u_sym) + (turb - 0.5) * 2.5), 0.0), 2.5);
  float heat = exp(-r * 4.8) * (0.7 + 0.9 * turb) + jets * exp(-r * 5.5) * 0.9;
  return fireAces(vec3(0.01, 0.015, 0.03) + u_c1 * smoothstep(0.1, 0.7, heat) + u_c2 * smoothstep(0.45, 1.1, heat) + u_c3 * smoothstep(0.85, 1.5, heat));
}`,
  },
  embervortex: {
    name: 'Ember Vortex', toned: true, c: FIRE_C, light: FIRE_L, sym: [2, 6, 3],
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float spiral = a + r * 7.5 - t * 1.6;
  float n = fireWarp(vec2(cos(spiral), sin(spiral)) * r * 5.0, t);
  float arms = pow(max(0.5 + 0.5 * sin(spiral * floor(u_sym) + n * 4.0), 0.0), 2.2);
  float heat = (arms * 1.2 + 0.4 * n) * (1.0 - smoothstep(0.04, 0.54, r)) + exp(-r * 9.0);
  float sp = smoothstep(0.96, 0.99, fireHash(floor(vec2(spiral * 12.0, r * 28.0 - t * 5.0))));
  return fireAces(vec3(0.02, 0.01, 0.01) + fireBody(heat) + u_c3 * sp * (1.0 - smoothstep(0.08, 0.52, r)));
}`,
  },
  smoke: {
    name: 'Backlit Smoke', toned: true, c: FIRE_C, light: FIRE_L,
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv);
  float s1 = fireWarp(uv * 4.2, t * 0.5);
  float s2 = fbm5(uv * 8.0 - vec2(0.0, t * 0.7));
  float core = exp(-r * 6.5) * (0.8 + 0.6 * s1);
  float rim = smoothstep(0.35, 0.85, s1) * exp(-r * 3.8);
  return fireAces(mix(vec3(0.02, 0.02, 0.025), vec3(0.14, 0.11, 0.10), s2) + fireBody(core * 1.5 + rim * 0.9));
}`,
  },
  copper: {
    name: 'Copper-Green Flames', toned: true, c: ['#0abf59', '#59ffa6', '#fff2b8'], light: [0.4, 0.67, 0.86],
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float f = fireWarp(vec2(a * 3.0, r * 7.5 - t * 2.2), t);
  float heat = exp(-r * 4.2) * (0.55 + 1.15 * f);
  return fireAces(vec3(0.01, 0.02, 0.015) + u_c1 * smoothstep(0.12, 0.65, heat) + u_c2 * smoothstep(0.45, 0.95, heat) + u_c3 * smoothstep(0.85, 1.45, heat));
}`,
  },
  prominence: {
    name: 'Solar Prominence', toned: true, c: FIRE_C, light: FIRE_L,
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float rays = fbm5(vec2(a * 10.0, r * 4.0 - t * 1.2));
  float heat = exp(-r * 4.0) * (0.5 + 1.3 * pow(max(rays, 0.0), 1.4));
  return fireAces(vec3(0.015, 0.005, 0.005) + fireBody(heat * 1.35));
}`,
  },
  flamestar: {
    name: 'Flame Star', toned: true, c: FIRE_C, light: FIRE_L, sym: [3, 12, 6],
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float turb = fbm5(vec2(a * 6.0, r * 10.0 - t * 3.5));
  float star = pow(max(0.5 + 0.5 * cos(a * floor(u_sym) + (turb - 0.5) * 0.8), 0.0), 8.0);
  float heat = exp(-r * 7.5) * 1.4 + star * exp(-r * 3.2) * (0.8 + 0.6 * turb);
  return fireAces(vec3(0.015, 0.01, 0.01) + fireBody(heat));
}`,
  },
  volcano: {
    name: 'Volcanic Fire', toned: true, c: FIRE_C, light: FIRE_L,
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv);
  float n = fireWarp(uv * 5.5, t * 0.8);
  float crust = smoothstep(0.42, 0.68, n);
  float heat = exp(-r * 4.2) * (1.2 - 0.6 * crust) + (1.0 - crust) * exp(-r * 2.5) * 0.55;
  return fireAces(vec3(0.03, 0.025, 0.025) * (0.7 + 0.6 * n) + fireBody(heat * 1.3));
}`,
  },
  dragon: {
    name: 'Dragon Breath', toned: true, c: FIRE_C, light: FIRE_L,
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float wave = fract(r * 2.8 - t * 0.85);
  float f = fireWarp(vec2(a * 3.5, r * 6.0 - t * 2.4), t);
  float wd = (wave - 0.4) * 4.5; // (a square, not pow: pow of a negative is undefined)
  float heat = (exp(-r * 3.5) + exp(-wd * wd) * 0.6) * (0.5 + 0.9 * f);
  return fireAces(vec3(0.02, 0.008, 0.005) + fireBody(heat * 1.25));
}`,
  },
  violetball: {
    name: 'Violet Fireball', toned: true, c: ['#a61af2', '#ff598c', '#ffe6b8'], light: [0.5, 0.67, 0.86],
    glsl: FIRE + `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  float f = fireWarp(vec2(a * 3.0 + t * 0.6, r * 6.5 - t * 1.8), t);
  float heat = exp(-r * 4.5) * (0.6 + 1.2 * f);
  return fireAces(vec3(0.015, 0.008, 0.025) + u_c1 * smoothstep(0.12, 0.65, heat) + u_c2 * smoothstep(0.45, 0.95, heat) + u_c3 * smoothstep(0.85, 1.45, heat));
}`,
  },
  prarcwelder: { name: "Arc Welder Plasma Plume", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxArcWelder(uv, t)); }' },
  prmagnetarstarquake: { name: "Magnetar Alfv\u00e9n Starquake", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxMagnetarStarquake(uv, t)); }' },
  przpinchimplosion: { name: "Z-Pinch Electromagnetic Implosion", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxZPinchImplosion(uv, t)); }' },
  prdielectricbreakdown: { name: "Dielectric Breakdown Spark Gap", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxDielectricBreakdown(uv, t)); }' },
  prhallthruster: { name: "Hall Effect Thruster Ring", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxHallThruster(uv, t)); }' },
  prsolarcme: { name: "Solar Coronal Mass Ejection", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxSolarCME(uv, t)); }' },
  prpolywellconfinement: { name: "Polywell Inertial Confinement", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxPolywellConfinement(uv, t)); }' },
  prspritesbluejet: { name: "Sprites & Blue Jet Discharge", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxSpritesBlueJet(uv, t)); }' },
  prvacuumarccathode: { name: "Vacuum Arc Cathode Spots", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxVacuumArcCathode(uv, t)); }' },
  prklystroncavity: { name: "Klystron RF Cavity Resonance", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_R + 'vec3 effect(vec2 uv, float t) { return pr_aces(pr_fxKlystronCavity(uv, t)); }' },
  psarcreactor: { name: "Arc Reactor Core", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxArcReactor(uv, t)); }' },
  psmagnetar: { name: "Magnetar Starburst", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxMagnetar(uv, t)); }' },
  pszpinch: { name: "Z-Pinch Plasma Implosion", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxZPinch(uv, t)); }' },
  pssparkgap: { name: "High-Voltage Spark Gap", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxSparkGap(uv, t)); }' },
  pssolarcorona: { name: "Solar Corona Flare", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxSolarCorona(uv, t)); }' },
  pscherenkov: { name: "Cherenkov Pulse Core", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxCherenkov(uv, t)); }' },
  psdarkmattervortex: { name: "Dark Matter Arc Vortex", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxDarkMatterVortex(uv, t)); }' },
  psquarkgluon: { name: "Quark-Gluon Plasma Burst", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxQuarkGluon(uv, t)); }' },
  pspiezodischarge: { name: "Piezo Crystal Discharge", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxPiezoDischarge(uv, t)); }' },
  psantimatter: { name: "Antimatter Annihilation", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PLASMA_S + 'vec3 effect(vec2 uv, float t) { return ps_aces(ps_fxAntimatter(uv, t)); }' },
  pviris: { name: "Human Iris Macro", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PHOTO_V + 'vec3 effect(vec2 uv, float t) { return pv_aces(pv_fxIris(uv, t)); }' },
  pvespressomacro: { name: "Espresso Crema Macro", c: FIRE_C, light: FIRE_L, fixed: true, toned: true, glsl: PHOTO_V + 'vec3 effect(vec2 uv, float t) { return pv_aces(pv_fxEspressoMacro(uv, t)); }' },
  // from the owner's picks in claude_coffee_and_fun_effects_230_230.html (2026-11-19: "8 10 12 2")
  cremawhirl: {
    name: "Crema Whirlpool", c: ["#7a4a22", "#d9a76a", "#f5f5f5"], light: [0.31, 0.63, 0.96],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv); float a = atan(uv.y, uv.x);
  float swirl = a + r * 9.0 - t * 1.2;
  float n = fbm(ang(swirl, 1.5) + vec2(r * 6.0, 0.0));
  float bands = 0.5 + 0.5 * sin(swirl * 3.0 + n * 6.0);
  vec3 col = mix(u_c1 * 0.5, u_c1 * 1.15, bands);
  col = mix(col, u_c2, smoothstep(0.55, 0.95, n) * 0.6);
  vec2 g = (rot2(t * 0.8) * uv) * 40.0; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  col += u_c2 * step(0.82, hash(id)) * (1.0 - smoothstep(0.12, 0.3, length(f))) * 0.35;
  col *= 0.4 + 0.6 * smoothstep(0.0, 0.18, r);
  return mix(col, u_c3, smoothstep(0.44, 0.47, r));
}`,
  },
  synthwave: {
    name: "Synthwave Sun", c: ["#ffd319", "#ff2e88", "#2a0a4a"], light: [0.55, 0.59, 0.16],
    glsl: `vec3 effect(vec2 uv, float t) {
  vec3 col = mix(u_c2 * 0.45, u_c3, smoothstep(-0.05, 0.5, uv.y));
  vec2 sp = uv - vec2(0.0, 0.1);
  float sun = 1.0 - smoothstep(0.2, 0.205, length(sp));
  float cut = step(fract(sp.y * 18.0 - t * 0.4), 0.38 * (1.0 - smoothstep(-0.2, 0.02, sp.y)));
  col = mix(col, mix(u_c2, u_c1, smoothstep(-0.2, 0.2, sp.y)), sun * (1.0 - cut));
  if (uv.y < -0.05) {
    float depth = 0.12 / (-0.05 - uv.y + 0.02);
    vec2 g = vec2(uv.x * depth * 3.0, depth * 2.0 + t * 1.5);
    vec2 gl = abs(fract(g) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.03 * depth, min(gl.x, gl.y));
    col = u_c3 * 0.5 + u_c2 * line * (1.0 - smoothstep(0.0, 9.0, depth)) * 1.3;
  }
  return col;
}`,
  },
  lavalamp: {
    name: "Lava Lamp", c: ["#ff3d00", "#ffc400", "#3a0a4a"], light: [0.5, 0.5, 0.16],
    glsl: `vec3 effect(vec2 uv, float t) {
  float field = 0.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float sp = 0.15 + 0.1 * hash(vec2(fi, 1.3));
    vec2 d = uv - vec2(sin(t * sp * 0.7 + fi * 1.7) * 0.18, sin(t * sp + fi * 2.3) * 0.32);
    float rad = 0.07 + 0.05 * hash(vec2(fi, 4.1));
    field += rad * rad / (dot(d, d) + 1e-4);
  }
  vec3 bg = mix(u_c3, u_c3 * 1.6, 0.5 + 0.5 * uv.y);
  vec3 wax = mix(u_c1, u_c2, smoothstep(1.0, 3.0, field));
  return mix(bg, wax, smoothstep(0.9, 1.1, field)) + u_c2 * 0.15 * (1.0 - smoothstep(0.0, 0.5, length(uv)));
}`,
  },
  matrixrain: {
    name: "Matrix Rain", c: ["#00ff66", "#d8ffe0", "#001a08"], light: [0.5, 0.92, 0.05], sym: [10, 40, 22],
    glsl: `vec3 effect(vec2 uv, float t) {
  float cols = floor(u_sym);
  float rows = cols * 1.4;
  vec2 g = (uv + 0.5) * vec2(cols, rows);
  vec2 cell = floor(g); vec2 f = fract(g);
  float cr = hash(vec2(cell.x, 7.7));
  float headPos = fract(cr * 13.1 + t * (3.0 + 6.0 * cr) / rows) * (rows + 8.0);
  float behind = headPos - (rows - cell.y);
  float trail = step(0.0, behind) * (1.0 - smoothstep(0.0, 12.0, behind));
  float glyph = step(0.5, hash(floor(f * vec2(3.0, 5.0)) + cell * 7.0 + floor(t * (2.0 + 4.0 * cr)) * 13.0)) * step(0.15, f.x) * step(f.x, 0.85) * step(0.1, f.y) * step(f.y, 0.9);
  float head = step(0.0, behind) * (1.0 - smoothstep(0.0, 1.0, behind));
  return u_c3 * 0.3 + u_c1 * glyph * trail + u_c2 * glyph * head;
}`,
  },
  // from the owner's picks in claude_coffee_photoreal_effects_230_230.html (2026-11-19: "1 2 3")
  auroracorona: {
    name: "Aurora Corona", c: ["#2bff88", "#c04bff", "#050b1a"], light: [0.58, 0.65, 0.06],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  vec3 col = u_c3 * (0.6 + 0.4 * smoothstep(0.0, 0.5, r));
  vec2 sg = floor(uv * 90.0);
  col += vec3(step(0.985, hash(sg)) * (0.5 + 0.5 * sin(t * 3.0 + hash(sg + 7.0) * 20.0))) * 0.5;
  float fold = fbm(ang(a + 0.3 * sin(r * 6.0 - t * 0.6), 2.2) + vec2(0.0, t * 0.12));
  float rays = 0.5 + 0.5 * sin(a * 23.0 + fold * 9.0 + t * 0.4);
  rays = rays * rays;
  float curtain = smoothstep(0.35, 0.8, fold) * (0.35 + 0.65 * rays);
  float reach = smoothstep(0.03, 0.12, r) * (1.0 - smoothstep(0.32, 0.5, r - 0.08 * fold));
  col += mix(u_c1, u_c2, smoothstep(0.12, 0.42, r)) * curtain * reach * 1.4;
  return col + u_c1 * 0.25 * (1.0 - smoothstep(0.0, 0.1, r));
}`,
  },
  realfireworks: {
    name: "Realistic Fireworks", c: ["#ff4f6d", "#7fd0ff", "#060a1c"], light: [0.65, 0.75, 0.07],
    glsl: `float fwSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h);
}
vec3 effect(vec2 uv, float t) {
  vec3 col = u_c3 * (0.12 + 0.2 * (0.5 - uv.y));
  for (int b = 0; b < 3; b++) {
    float fb = float(b);
    float cyc = t / 2.6 + fb / 3.0;
    float tau = fract(cyc) * 2.6;
    float n = floor(cyc);
    vec2 c = (hash2(vec2(n, fb * 3.7)) - 0.5) * vec2(0.36, 0.26) + vec2(0.0, 0.06);
    vec3 tint = mix(u_c1, u_c2, hash(vec2(n * 1.3, fb)));
    float life = 1.0 - smoothstep(1.4, 2.4, tau);
    float t0 = max(tau - 0.15, 0.0);
    for (int k = 0; k < 36; k++) {
      float fk = float(k);
      vec2 rnd = hash2(vec2(fk, n * 7.0 + fb));
      float a0 = rnd.x * TAU;
      vec2 dir = vec2(cos(a0), sin(a0)) * (0.16 + 0.12 * rnd.y);
      vec2 p1 = c + dir * (1.0 - exp(-2.2 * tau)) + vec2(0.0, -0.06) * tau * tau;
      vec2 p0 = c + dir * (1.0 - exp(-2.2 * t0)) + vec2(0.0, -0.06) * t0 * t0;
      float d = fwSeg(uv, p0, p1);
      float tw = mix(1.0, step(0.45, hash(vec2(fk + n, floor(t * 24.0)))), smoothstep(1.0, 1.6, tau));
      float glow = (1.0 - smoothstep(0.0, 0.004, d)) + 0.35 * (1.0 - smoothstep(0.0, 0.016, d));
      col += mix(vec3(1.0, 0.95, 0.85), tint, smoothstep(0.0, 0.4, tau)) * glow * life * tw * 0.9;
    }
    col += mix(vec3(1.0), tint, 0.4) * (1.0 - smoothstep(0.0, 0.06, length(uv - c))) * (1.0 - smoothstep(0.0, 0.18, tau)) * 1.2;
  }
  return col;
}`,
  },
  centrebubbles: {
    name: "Bubbles from the Centre", c: ["#bfefff", "#ffffff", "#0b4f6c"], light: [0.87, 1.0, 0.23], sym: [6, 24, 12],
    glsl: `vec3 effect(vec2 uv, float t) {
  float r = length(uv) + 1e-4; float a = atan(uv.y, uv.x);
  vec3 col = mix(u_c3 * 1.3, u_c3 * 0.55, smoothstep(0.0, 0.5, r));
  col += u_c2 * 0.18 * (1.0 - smoothstep(0.0, 0.25, r));
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float sectors = floor(u_sym) + fl * 5.0;
    float id = floor((a + PI) / TAU * sectors);
    float rnd = hash(vec2(id, fl * 4.7)), rnd2 = hash(vec2(id + 2.3, fl));
    float p = fract(rnd * 9.1 + t * (0.18 + 0.12 * rnd2));
    float th = (id + 0.3 + 0.4 * rnd2) / sectors * TAU - PI;
    vec2 c = vec2(cos(th), sin(th)) * p * p * 0.5;
    float rad = 0.004 + 0.045 * p * (0.6 + 0.6 * rnd);
    float d = length(uv - c);
    float on = step(0.35, rnd2) * (1.0 - smoothstep(0.85, 1.0, p));
    float rim = (1.0 - smoothstep(0.0, 0.006 + 0.01 * p, abs(d - rad))) * on;
    float body = (1.0 - smoothstep(rad * 0.7, rad, d)) * on;
    float hl = (1.0 - smoothstep(0.0, rad * 0.32, length(uv - c - vec2(-rad, rad) * 0.38))) * on;
    col = mix(col, col * 0.85 + u_c1 * 0.12, body * 0.5);
    col += u_c1 * rim * 0.75 + u_c2 * hl * 0.9;
  }
  return col;
}`,
  },
  // #217: the bean (owner: "add both, and make 3 one without shiny effect on skin")
  beanspace: { name: 'Bean in Space', c: ['#2b150a', '#9a5a2c', '#a86d3c'], light: [0.1, 0.39, 0.45], glsl: BEAN_FX + SPACE_NEB + `vec3 effect(vec2 uv, float t) {
  vec4 b = bean(uv - vec2(0.025 * sin(t * 0.31), 0.02 * sin(t * 0.43)), t, 1.0);
  return mix(space(uv, t), b.rgb, b.a);
}` },
  beanflight: { name: 'Bean Space Flight', c: ['#2b150a', '#9a5a2c', '#a86d3c'], light: [0.1, 0.39, 0.45], glsl: BEAN_FX + SPACE_FLY + `vec3 effect(vec2 uv, float t) {
  vec4 b = bean(uv - vec2(0.025 * sin(t * 0.31), 0.02 * sin(t * 0.43)), t, 1.0);
  return mix(space(uv, t), b.rgb, b.a);
}` },
  beanmatte: { name: 'Matte Bean in Space', c: ['#2b150a', '#9a5a2c', '#a86d3c'], light: [0.1, 0.39, 0.45], glsl: BEAN_FX + SPACE_NEB + `vec3 effect(vec2 uv, float t) {
  vec4 b = bean(uv - vec2(0.025 * sin(t * 0.31), 0.02 * sin(t * 0.43)), t, 0.0);
  return mix(space(uv, t), b.rgb, b.a);
}` },
  // #218: rr.html no 9 Steam Study (steam, shaft, dust as written) with a new 3D porcelain cup, saucer and table; tone-mapped itself
  steamstudy: {
    name: 'Steam Study', c: ['#120b0a', '#8c5426', '#f5e8d4'], light: [0.05, 0.35, 0.9], toned: true,
    glsl: `float ss_h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float ss_h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float ss_noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f*f*(3.0 - 2.0*f);
  float a = ss_h21(i); float b = ss_h21(i + vec2(1.0, 0.0));
  float c = ss_h21(i + vec2(0.0, 1.0)); float d = ss_h21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float ss_fbm(vec2 p){
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++){ s += a*ss_noise(p); p = p*2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return s;
}
float ss_ell(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0 - 1.0)/max(k1, 1e-4); }
float ss_smin(float a, float b, float k){ float h = clamp(0.5 + 0.5*(b - a)/k, 0.0, 1.0); return mix(b, a, h) - k*h*(1.0 - h); }
float ss_smax(float a, float b, float k){ float h = clamp(0.5 + 0.5*(a - b)/k, 0.0, 1.0); return mix(b, a, h) + k*h*(1.0 - h); }
vec2 ss_map(vec3 p){
  float q = length(p.xz);
  float sau = max(abs(p.y - 0.022*smoothstep(0.1, 0.3, q)) - 0.006, q - 0.3);
  sau = min(sau, length(vec2(q - 0.1, p.y + 0.009)) - 0.004);
  vec3 cp = p - vec3(0.0, 0.256, 0.0);
  float inner = ss_ell(cp, vec3(0.171, 0.225, 0.171));
  float cup = ss_smax(max(max(ss_ell(cp, vec3(0.185, 0.284, 0.185)), 0.006 - p.y), -inner), cp.y, 0.006);
  vec3 hp = p - vec3(0.222, 0.15, 0.0);
  cup = ss_smin(cup, length(vec2(length(vec2(hp.x, hp.y/1.2)) - 0.05, hp.z)) - 0.012, 0.012);
  float coffee = max(inner, p.y - 0.2);
  float d = min(sau, cup);
  return coffee < d ? vec2(coffee, 2.0) : vec2(d, 1.0);
}
float ss_shadow(vec3 ro, vec3 rd){
  float res = 1.0, s = 0.01;
  for (int i = 0; i < 18; i++){
    float h = ss_map(ro + rd*s).x;
    res = min(res, 10.0*h/s);
    s += clamp(h, 0.006, 0.05);
    if (res < 0.001 || s > 0.6) break;
  }
  return clamp(res, 0.0, 1.0);
}
float ss_ao(vec3 p, vec3 n){
  float o = 0.0;
  for (int i = 1; i < 4; i++){ float hh = 0.018*float(i); o += (hh - ss_map(p + n*hh).x)/hh; }
  return clamp(1.0 - 0.45*o, 0.0, 1.0);
}
vec3 effect(vec2 uv, float t){
  float r = length(uv);
  vec3 col = u_c1*(0.9 + 0.5*uv.y);
  float shaft = exp(-7.0*abs(uv.x*0.8 - uv.y*0.55 + 0.12));
  float flicker = 0.85 + 0.15*ss_noise(vec2(t*0.7, 3.1));
  col += u_c3*shaft*0.10*flicker;
  col += u_c2*0.12*exp(-4.0*length(uv - vec2(0.3, -0.1)));
  vec3 bk = vec3(0.0, sin(0.3), cos(0.3));
  vec3 ro = vec3(0.0, 0.283, 0.0) + 3.0*bk;
  vec3 rd = normalize(-3.0*bk + vec3(uv.x, 0.0, 0.0) + vec3(0.0, cos(0.3), -sin(0.3))*uv.y);
  vec3 L = normalize(vec3(-0.8, 0.55, 0.25));
  vec3 KEY = mix(u_c3, u_c2, 0.25)*1.25;
  if (rd.y < 0.0){
    vec3 tp = ro + rd*((-0.013 - ro.y)/rd.y);
    float shT = length(tp.xz) < 0.75 ? ss_shadow(tp + vec3(0.0, 0.003, 0.0), L) : 1.0;
    vec3 tcol = u_c1*(0.9 + 0.8*ss_fbm(vec2(tp.x*2.5, tp.z*28.0)))*(0.7 + 1.1*shT)*(0.5 + 0.5*smoothstep(0.22, 0.42, length(tp.xz - vec2(0.03, -0.02))));
    tcol += KEY*pow(max(dot(reflect(rd, vec3(0.0, 1.0, 0.0)), L), 0.0), 10.0)*0.12*shT;
    col = mix(tcol, col, smoothstep(0.3, 1.2, -tp.z + 0.1*abs(tp.x)));
  }
  vec3 oc = ro - vec3(0.0, 0.12, 0.0);
  float bq = dot(oc, rd), hq = bq*bq - dot(oc, oc) + 0.1296;
  if (hq > 0.0){
    float s = max(-bq - sqrt(hq), 0.0), sEnd = -bq + sqrt(hq), dmin = 1.0, sb = s;
    for (int i = 0; i < 64; i++){
      float dd = ss_map(ro + rd*s).x;
      if (dd < dmin){ dmin = dd; sb = s; }
      if (dd < 0.0004 || s > sEnd) break;
      s += dd*0.9;
    }
    float cover = 1.0 - smoothstep(0.0004, 0.0045, dmin);
    if (cover > 0.0){
      vec3 p = ro + rd*sb;
      vec2 e = vec2(0.0015, -0.0015);
      vec3 n = normalize(e.xyy*ss_map(p + e.xyy).x + e.yyx*ss_map(p + e.yyx).x + e.yxy*ss_map(p + e.yxy).x + e.xxx*ss_map(p + e.xxx).x + vec3(0.0, 1e-5, 0.0));
      float sh = ss_shadow(p + n*0.003, L);
      float ao = ss_ao(p, n);
      float dif = max(dot(n, L), 0.0)*sh;
      float f5 = 1.0 - max(dot(n, -rd), 0.0); f5 = f5*f5*f5*f5*f5;
      vec3 R = reflect(rd, n);
      vec3 scol;
      if (ss_map(p).y > 1.5){
        vec2 xz = p.xz;
        float ca = cos(t*0.06), sa = sin(t*0.06);
        xz = vec2(ca*xz.x - sa*xz.y, sa*xz.x + ca*xz.y);
        vec3 esp = mix(u_c1*0.9, u_c2*0.8, ss_fbm(xz*17.0 + vec2(mod(t*0.1, 256.0), 0.0)));
        esp = mix(esp, mix(u_c2, u_c3, 0.4), smoothstep(0.6, 0.85, ss_noise(xz*28.0))*0.4);
        esp *= 0.6 + 0.4*(1.0 - smoothstep(0.13, 0.166, length(p.xz)));
        scol = esp*(u_c1*1.5*ao + KEY*dif*0.9) + KEY*smoothstep(0.2, 0.9, dot(R, L))*(0.03 + 0.5*f5)*sh;
      } else {
        float spe = pow(max(dot(n, normalize(L - rd)), 0.0), 80.0)*sh;
        float win = smoothstep(0.72, 0.95, dot(R, normalize(vec3(-0.9, 0.3, 0.3))));
        scol = u_c3*0.88*(u_c1*1.6*ao + u_c2*0.1*clamp(0.3 - n.y, 0.0, 1.0)*ao + KEY*dif);
        scol += KEY*(spe*0.8 + win*(0.12 + 0.88*f5)*0.7*(0.4 + 0.6*sh));
      }
      col = mix(col, scol, cover);
    }
  }
  col += u_c2*exp(-10.0*length(uv*vec2(1.0, 1.6)))*0.18;
  vec3 steamCol = vec3(0.0);
  float steamAcc = 0.0;
  for (int i = 0; i < 4; i++){
    float fi = float(i);
    float sc = 3.2 + fi*1.3;
    float spd = 0.55 + fi*0.22;
    float sway = sin(uv.y*(5.0 + fi*1.7) - t*(0.9 + fi*0.3) + fi*2.1)*(0.05 + 0.05*fi);
    float x = uv.x - sway - 0.02*sin(t*0.4 + fi);
    float yy = uv.y + 0.02;
    float width = 0.045 + 0.16*smoothstep(0.0, 0.45, yy);
    float env = (1.0 - smoothstep(width*0.55, width, abs(x)))*smoothstep(-0.02, 0.06, yy)*(1.0 - smoothstep(0.28, 0.50, uv.y));
    float dens = ss_fbm(vec2(x*sc, uv.y*(sc*0.7) - mod(t*spd, 512.0)) + fi*7.3);
    dens = smoothstep(0.42, 0.78, dens)*env;
    float a = dens*(0.30 - 0.045*fi);
    float lightCatch = shaft*flicker*(0.5 + 0.5*smoothstep(0.0, 0.4, uv.y));
    vec3 sc3 = mix(u_c3, u_c2, 0.15)*(0.55 + 0.9*lightCatch);
    steamCol += sc3*a*(1.0 - steamAcc);
    steamAcc += a*(1.0 - steamAcc);
  }
  col += steamCol*(1.0 - 0.5*col);
  vec2 mg = uv*14.0 + vec2(t*0.10, -t*0.06);
  vec2 mid = floor(mg);
  vec2 mf = fract(mg) - 0.5;
  float mh = ss_h21(mid);
  float mote = (1.0 - smoothstep(0.0, 0.05, length(mf - (vec2(ss_h1(mh*7.0), ss_h1(mh*13.0)) - 0.5)*0.5)))*step(0.82, mh)*shaft;
  col += u_c3*mote*0.20*flicker;
  col *= 1.0 - 0.34*smoothstep(0.34, 0.56, r);
  col = pow(max(col*1.15, 0.0), vec3(0.4545));
  col += (ss_h21(uv*463.0 + fract(t)*97.0) - 0.5)*0.03;
  return col;
}`,
  },
};

const VS = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
const rgb = hex => [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16) / 255 || 0);
const sourceOf = fx =>
  fx.kind === 'code'
    ? codeSource(String(fx.code || ''))
    : (f => `${HEAD}${ALL_HELPERS}\n${TONE}\n${f.glsl}${f.toned ? MAIN_RAW : MAIN}`)(FAMILIES[fx.family] || FAMILIES.wormhole);

// A WebGL context on a canvas for effects, or null (no WebGL: the BREW button looks as with no video).
export function makeEffectGL(canvas) {
  // alpha: until its first frame the canvas is see-through, so the still under it shows, never black (review B17);
  // every frame is drawn opaque (alpha 1)
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: true, powerPreference: 'low-power' });
  if (!gl) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  return { gl, programs: new Map() };
}
function program(ctx, fx) {
  const src = sourceOf(fx);
  let p = ctx.programs.get(src);
  if (p) return p;
  const { gl } = ctx;
  const shader = (type, text) => { const o = gl.createShader(type); gl.shaderSource(o, text); gl.compileShader(o); return o; };
  const fs = shader(gl.FRAGMENT_SHADER, src);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    p = { error: (gl.getShaderInfoLog(fs) || 'does not compile').trim().split('\n')[0] };
  } else {
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) p = { error: 'does not link (paste only the effect function, no main)' };
    else {
      const u = n => gl.getUniformLocation(prog, n);
      p = { prog, u: Object.fromEntries(['res', 'time', 'seed', 'c1', 'c2', 'c3', 'sym', 'zoom', 'glow', 'speed'].map(n => [n, u(`u_${n}`)])) };
    }
  }
  ctx.programs.set(src, p);
  return p;
}
// One frame of an effect at time t (seconds): '' when drawn, else the reason it can't be.
export function drawEffect(ctx, fx, w, h, t) {
  // a lost context draws nothing and says nothing: said here (review 4, B27), so the caller falls back
  if (ctx.gl.isContextLost()) return 'WebGL lost';
  const p = program(ctx, fx);
  if (p.error) return p.error;
  const { gl } = ctx;
  const q = paramsOf(fx);
  gl.viewport(0, 0, w, h);
  gl.useProgram(p.prog);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(p.u.res, w, h);
  gl.uniform1f(p.u.time, t);
  gl.uniform1f(p.u.seed, q.seed);
  gl.uniform3fv(p.u.c1, rgb(q.c1));
  gl.uniform3fv(p.u.c2, rgb(q.c2));
  gl.uniform3fv(p.u.c3, rgb(q.c3));
  gl.uniform1f(p.u.sym, q.sym);
  gl.uniform1f(p.u.zoom, q.zoom);
  gl.uniform1f(p.u.glow, q.glow);
  gl.uniform1f(p.u.speed, q.speed);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  return '';
}

// Stills (the idle BREW button, tiles): one shared context draws them into blob URLs. Library
// effects are kept for the page's lifetime; a Surprise one (keep: false) is the caller's to revoke.
let shared;
let flat; // the one 2D canvas stills are put together in
let flatCtx;
const stillCache = new Map();
export function effectStill(fx, { size = 230, t = 1.5, keep = true } = {}) {
  const key = JSON.stringify([fx.kind, fx.family, fx.params, fx.code, size, t]);
  if (keep && stillCache.has(key)) return stillCache.get(key);
  const job = new Promise(resolve => {
    if (shared && shared.gl.isContextLost()) shared = undefined; // lost (the browser took it back): a new one
    if (shared === undefined) {
      const c = document.createElement('canvas');
      shared = makeEffectGL(c);
      if (shared) shared.canvas = c;
    }
    if (!shared) return resolve(null);
    shared.canvas.width = shared.canvas.height = size;
    if (drawEffect(shared, fx, size, size, t)) return resolve(null);
    // The pixels read back into one kept 2D canvas (review 4, B26). toBlob straight from the WebGL canvas lost its
    // context (review 1), and a new 2D canvas per still did worse: after ~12 stills the browser dropped every WebGL
    // context on the page, the BREW button's too (measured 2026-11-19: 12 stills, both lost; this way: none).
    const gl = shared.gl;
    const px = new Uint8Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (!flat || flat.width !== size) {
      flat = document.createElement('canvas');
      flat.width = flat.height = size;
      flatCtx = flat.getContext('2d', { willReadFrequently: true });
    }
    const img = flatCtx.createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); // GL rows run bottom-up
    flatCtx.putImageData(img, 0, 0);
    flat.toBlob(blob => resolve(blob ? URL.createObjectURL(blob) : null), 'image/webp', 0.9); // copied now, encoded later
  });
  if (keep) stillCache.set(key, job);
  return job;
}

