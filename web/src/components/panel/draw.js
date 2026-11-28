import { signal } from '@preact/signals';
import { glowColours, withAlpha } from '../../utils/customThemeFit.js';

// Template V2's drawing (TEMPLATE_V2_972_UPDATED.md, point 9), moved from the mockup
// (screenV2/new/test-chrome-3 (2).html). Every part draws on canvases in layout px (the picture's
// 1586 x 992), at k device pixels per layout px (the stage's scale times the screen's pixel ratio).
// Blurs are shadows thrown from off the canvas (soft()): the mockup's canvas `filter` is missing
// on older Safari, where its glows came out as hard blobs.

// The carved words' fonts are bundled (panel.css, utils/panelLetters.js); a letter a font lacks (a
// profile name in another alphabet) comes from the system font.

// The fonts that have loaded (or failed: the system font then), each once per page.
export const fontsLoaded = signal({});
const fontLoads = new Set();
export function loadFont(name) {
  if (fontLoads.has(name)) return;
  fontLoads.add(name);
  (document.fonts?.load(`400 100px "${name}"`) ?? Promise.resolve())
    .catch(() => {})
    .then(() => {
      fontsLoaded.value = { ...fontsLoaded.value, [name]: true };
    });
}

export const place = ([x0, y0, x1, y1]) => ({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 });

// A canvas covering [x0, y0, x1, y1] at k device pixels per layout px; drawn on in layout px.
export function sized(canvas, [x0, y0, x1, y1], k) {
  canvas.width = Math.max(1, Math.round((x1 - x0) * k));
  canvas.height = Math.max(1, Math.round((y1 - y0) * k));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  return ctx;
}

// A rounded rectangle's path (ctx.roundRect is missing on older Safari).
export function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// What draw() paints, blurred (the mockup's `filter: blur()`, blur in layout px): the shape goes
// far off the canvas and only its shadow lands back on it. For the canvas's own transform (sized).
const FAR = 20000;
export function soft(ctx, k, blur, colour, draw) {
  ctx.save();
  ctx.shadowColor = colour;
  ctx.shadowBlur = 2 * blur * k; // a shadow's blur is twice a CSS blur's radius
  ctx.shadowOffsetX = FAR * k; // device px: a shadow's offset ignores the transform
  ctx.translate(-FAR, 0);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  draw(ctx);
  ctx.restore();
}

// The LEDs' colours from the theme's colour and glow (utils/customThemeFit.js): a white-hot
// centre in the colour, halos as strong as the glow; at no glow the colour itself, flat.
export function ledColours(neon, glow = 100) {
  const { a, core, tabCore } = glowColours(neon, glow);
  return {
    a,
    neon,
    hot: tabCore, // a lit word's or dot's centre
    warm: core, // a lit dot's edge
    shine: withAlpha(neon, 0.9 * a),
    glow: withAlpha(neon, 0.95 * a), // round lit words and the LED ring
    ring: withAlpha(neon, 0.55 * a),
    haze: withAlpha(neon, 0.48 * a),
    haze2: withAlpha(neon, 0.4 * a),
  };
}

// Every button's LED ring, as the mockup's STANDBY ring (the owner, 2026-11-02: every button glows
// "like stand by", with its ring on all of them): drawn by the app, not in the picture, centred on
// the button's metal edge (utils/panelSpots.js `ring`). Lit (glowRing): a soft halo, the line in
// the colour and a hot core at radius rr.
export function glowRing(ctx, k, led, cx, cy, rr, width) {
  const ring = (c, w) => {
    c.lineWidth = w;
    c.beginPath();
    c.arc(cx, cy, rr, 0, 2 * Math.PI);
    c.stroke();
  };
  soft(ctx, k, 16, led.ring, c => ring(c, 16));
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 14 * k;
  ctx.strokeStyle = led.neon;
  ring(ctx, width);
  ctx.shadowBlur = 4 * k;
  ctx.strokeStyle = led.hot;
  ring(ctx, width * 0.45);
}

// The lit ring as a rainbow (the theme's Ring effect "Rainbow", PLAN_977.md #148): the colours run
// once round it (a conic gradient from the ring's centre) and panel.css turns the canvas, so they
// circle; a soft halo of the same colours, as strong as the glow, and the hot core as glowRing's.
// The button's words stay in the theme's colour. No conic gradients (older browsers): glowRing.
const RAINBOW = [0, 30, 60, 120, 180, 220, 270, 310, 360];
export function rainbowRing(ctx, k, led, cx, cy, rr, width) {
  if (!ctx.createConicGradient) return glowRing(ctx, k, led, cx, cy, rr, width);
  const colours = alpha => {
    const g = ctx.createConicGradient(0, cx, cy);
    RAINBOW.forEach((h, i) =>
      g.addColorStop(i / (RAINBOW.length - 1), `hsla(${h}, 100%, 55%, ${alpha})`),
    );
    return g;
  };
  const ring = w => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, 2 * Math.PI);
    ctx.stroke();
  };
  // the halo: wide faint strokes under narrower stronger ones (a shadow can't take a gradient)
  for (const [w, alpha] of [
    [26, 0.08],
    [18, 0.14],
    [12, 0.24],
  ]) {
    ctx.strokeStyle = colours(alpha * led.a);
    ring(w);
  }
  ctx.strokeStyle = colours(1);
  ring(width);
  ctx.shadowColor = 'rgba(255, 255, 255, 0.6)';
  ctx.shadowBlur = 4 * k;
  ctx.strokeStyle = led.hot;
  ring(width * 0.45);
}

// Ring effect "Fizzy" (#149): small bubbles round the lit ring, in the colour and white-hot, a
// different scatter on each of the two layers (seed); panel.css lets them rise off the ring and
// fade, one layer half a beat after the other, so it keeps fizzing while lit.
export function fizzRing(ctx, k, led, cx, cy, rr, seed) {
  let n = seed * 9301 + 49297;
  const rand = () => (n = (n * 9301 + 49297) % 233280) / 233280;
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 6 * k;
  for (let i = 0; i < 30; i++) {
    const t = rand() * 2 * Math.PI;
    const d = rr - 3 + rand() * 12;
    const size = 1.2 + rand() * 3;
    ctx.fillStyle = rand() < 0.4 ? led.hot : led.neon;
    ctx.beginPath();
    ctx.arc(cx + d * Math.cos(t), cy + d * Math.sin(t), size, 0, 2 * Math.PI);
    ctx.fill();
  }
}

// Ring effect "Neon pulse" (#149): a wide soft halo round the lit ring that panel.css swells and
// fades slowly; the ring itself stays steady, so it can't be taken for a blinking (busy) button.
export function pulseHalo(ctx, k, led, cx, cy, rr) {
  const ring = (c, w) => {
    c.lineWidth = w;
    c.beginPath();
    c.arc(cx, cy, rr, 0, 2 * Math.PI);
    c.stroke();
  };
  soft(ctx, k, 14, led.glow, c => ring(c, 14));
  soft(ctx, k, 6, led.glow, c => ring(c, 6));
}

// Ring effect "Liquid" (#150): the lit ring is two wavy lines (5 and 7 waves round it), which
// panel.css turns opposite ways at different speeds, so the band ripples like liquid; under them
// (halo) only the soft halo of a plain lit ring.
export function liquidRing(ctx, k, led, cx, cy, rr, layer) {
  const [waves, amp, width, colour, phase] =
    layer === 1 ? [5, 3.5, 5, led.neon, 0] : [7, 2.8, 2.6, led.hot, 1.3];
  ctx.lineWidth = width;
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 10 * k;
  ctx.strokeStyle = colour;
  ctx.beginPath();
  for (let i = 0; i <= 180; i++) {
    const t = (i / 180) * 2 * Math.PI;
    const r = rr + amp * Math.sin(waves * t + phase);
    if (i) ctx.lineTo(cx + r * Math.cos(t), cy + r * Math.sin(t));
    else ctx.moveTo(cx + r * Math.cos(t), cy + r * Math.sin(t));
  }
  ctx.closePath();
  ctx.stroke();
}
export function haloRing(ctx, k, led, cx, cy, rr) {
  soft(ctx, k, 16, led.ring, c => {
    c.lineWidth = 16;
    c.beginPath();
    c.arc(cx, cy, rr, 0, 2 * Math.PI);
    c.stroke();
  });
}

// Ring effect "Dots" (#151, the owner on Deep Sea Fishing's LED dots: "can you create dots
// circle"): the lit ring is 24 small LEDs, each a glowing dot with a white-hot centre; over them
// (dotsChase) a brighter head with a fading tail on the same places, which panel.css turns one dot
// at a time, so the light runs round them.
export const RING_DOTS = 24;
const dotAt = (cx, cy, rr, i) => {
  const t = (i / RING_DOTS) * 2 * Math.PI - Math.PI / 2;
  return [cx + rr * Math.cos(t), cy + rr * Math.sin(t)];
};
export function dotsRing(ctx, k, led, cx, cy, rr) {
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 8 * k;
  for (let i = 0; i < RING_DOTS; i++) {
    const [x, y] = dotAt(cx, cy, rr, i);
    ctx.fillStyle = led.neon;
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = led.warm;
    ctx.beginPath();
    ctx.arc(x, y, 1.5, 0, 2 * Math.PI);
    ctx.fill();
  }
}
export function dotsChase(ctx, k, led, cx, cy, rr) {
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 12 * k;
  [1, 0.6, 0.35, 0.15].forEach((alpha, j) => {
    const [x, y] = dotAt(cx, cy, rr, -j);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = led.hot;
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, 2 * Math.PI);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

// A seeded random row, so a layer looks the same each time it is drawn.
const seeded = seed => {
  let n = seed * 7919 + 104729;
  return () => (n = (n * 9301 + 49297) % 233280) / 233280;
};

// Ring effect "Sonar" (#152): a thin glowing ring at the lit ring, which panel.css grows and fades.
export function sonarRing(ctx, k, led, cx, cy, rr) {
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 8 * k;
  ctx.strokeStyle = led.neon;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, rr, 0, 2 * Math.PI);
  ctx.stroke();
}

// "Electric" (#152): a jagged line round the ring, small jumps with a few big spikes, white-hot in
// the colour's glow; each of the three layers is a different crackle (seed).
export function zapRing(ctx, k, led, cx, cy, rr, seed) {
  const rand = seeded(seed);
  ctx.beginPath();
  for (let i = 0; i <= 90; i++) {
    const t = (i / 90) * 2 * Math.PI;
    const jump = rand() < 0.12 ? 9 : 3.5;
    const r = rr + (i % 90 ? (rand() - 0.5) * 2 * jump : 0);
    if (i) ctx.lineTo(cx + r * Math.cos(t), cy + r * Math.sin(t));
    else ctx.moveTo(cx + r * Math.cos(t), cy + r * Math.sin(t));
  }
  ctx.lineJoin = 'bevel';
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 12 * k;
  ctx.strokeStyle = led.neon;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.shadowBlur = 3 * k;
  ctx.strokeStyle = led.hot;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

// "Comet" (#152): under it a faint ring (faintRing); the comet a head at the top with a tail
// fading back over a third of the ring, which panel.css turns.
export function faintRing(ctx, k, led, cx, cy, rr) {
  haloRing(ctx, k, { ...led, ring: withAlpha(led.neon, 0.25 * led.a) }, cx, cy, rr);
  ctx.strokeStyle = withAlpha(led.neon, 0.35);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, rr, 0, 2 * Math.PI);
  ctx.stroke();
}
export function cometRing(ctx, k, led, cx, cy, rr) {
  const head = -Math.PI / 2;
  const steps = 40;
  ctx.lineCap = 'round';
  ctx.shadowColor = led.glow;
  ctx.shadowBlur = 10 * k;
  for (let i = 0; i < steps; i++) {
    const f = i / steps; // 0 the tail's end, 1 the head
    ctx.globalAlpha = f * f;
    ctx.strokeStyle = f > 0.85 ? led.hot : led.neon;
    ctx.lineWidth = 2 + 4 * f;
    const a0 = head - (2 * Math.PI) / 3 + (f * 2 * Math.PI) / 3;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, a0, a0 + (2 * Math.PI) / 3 / steps + 0.01);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = led.hot;
  ctx.shadowBlur = 14 * k;
  ctx.beginPath();
  ctx.arc(cx + rr * Math.cos(head), cy + rr * Math.sin(head), 4.5, 0, 2 * Math.PI);
  ctx.fill();
}

// "Fire" (#152, #157; the owner: "how can we make fire look like more realistic , and maybe be
// more transapernt", "if i have blue clor sleected can it be blue flame"; of the versions tried in
// the demo (PLAN_978.md #157) the owner chose this one, "yes this one, can you make them reach out
// more"): flames in the theme's colour, each white-hot at its base, the colour through its body,
// a deeper shade toward its tip and fading out there, soft edged, leaning a little, added on top
// of each other as light is ('lighter'), so the picture shows through; a blue theme gives a gas
// burner's blue flames, an orange one ordinary fire. 14-32 px long (8-20 at first: "reach out
// more"; PanelButton gives Fire a wider canvas). Layers 0-3 are different flames that panel.css
// stretches, shrinks and sways each at its own pace.
const rgba = (c, a) => `rgba(${c.join(', ')}, ${a})`;
// Under Fire's flames: no crisp lit ring (the owner: "what is throwing it away its round ring"),
// only a soft glow at their base, stronger in some places than others, as a fire's is.
// With no lit ring under them the flames start closer in, just off the button's face, not out on
// the ring (the owner: "can you make fire smalle in dameter since we dont have ring").
const FIRE_IN = 0.83; // the face's edge (0.89 first; the owner: "more smaller")
export function fireBase(ctx, k, led, cx, cy, rr) {
  const rand = seeded(3);
  const parts = 14;
  soft(ctx, k, 9, led.ring, c => {
    c.lineWidth = 10;
    c.lineCap = 'round';
    for (let i = 0; i < parts; i++) {
      const a0 = (i / parts) * 2 * Math.PI;
      c.globalAlpha = 0.45 + 0.55 * rand();
      c.beginPath();
      c.arc(cx, cy, FIRE_IN * rr + 3, a0, a0 + (2 * Math.PI) / parts + 0.05);
      c.stroke();
    }
    c.globalAlpha = 1;
  });
}
export function fireRing(ctx, k, led, cx, cy, rr, layer) {
  const rand = seeded(layer + 10);
  const neon = rgbOf(led.neon);
  const white = mixTo(neon, 255, 0.85 * led.a);
  const deep = mixTo(neon, 0, 0.45);
  ctx.globalCompositeOperation = 'lighter';
  const n = 20;
  ctx.shadowColor = rgba(neon, 0.35);
  ctx.shadowBlur = 5 * k;
  for (let i = 0; i < n; i++) {
    const t = ((i + rand()) / n) * 2 * Math.PI;
    const h = 16 + rand() * 21; // 16-37 px (14-32 before: "just little bit longer")
    const w = 4.5 + rand() * 4;
    const lean = (rand() - 0.5) * 0.9;
    const flame = (len, wide, base, body, tip, strength) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t);
      const x0 = FIRE_IN * rr;
      const g = ctx.createLinearGradient(x0, 0, x0 + len, 0);
      g.addColorStop(0, rgba(base, 0.75 * strength));
      g.addColorStop(0.3, rgba(body, 0.65 * strength));
      g.addColorStop(0.7, rgba(tip, 0.35 * strength));
      g.addColorStop(1, rgba(tip, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0, -wide / 2);
      ctx.bezierCurveTo(
        x0 + len * 0.35,
        -wide * 0.75,
        x0 + len * 0.7,
        lean * len * 0.2 - wide * 0.2,
        x0 + len,
        lean * len * 0.4,
      );
      ctx.bezierCurveTo(
        x0 + len * 0.7,
        lean * len * 0.2 + wide * 0.2,
        x0 + len * 0.35,
        wide * 0.75,
        x0,
        wide / 2,
      );
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    flame(h, w, white, neon, deep, 0.6);
    flame(h * 0.5, w * 0.5, mixTo(neon, 255, 0.95 * led.a), white, neon, 0.55);
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Ring effect "Brew band" (#153, the owner's photos of a real machine's buttons, Images/brew.jpeg
// and Images/breville-barista-express-11.jpg: "make buttons glow to look exactly like this", "it
// should be plain plastic ring first then it can be lit, you are missing depth shadows"), measured
// on the second photo: a plastic ring 0.22 of the face's radius wide (0.17 here, thinner), flush round the face, set in
// a recess in the metal. Unlit (plasticRing, always there): smoky slate (rgb 98, 103, 131), darker
// at its outside edge and along the top, where the recess shades it; round it the recess's metal
// lip, dark at the top and bright at the bottom. Lit (brewBand, over it): the plastic glows almost
// white through its middle (rgb 242, 252, 254) with thin vivid lines in the colour at both edges,
// and hardly any glow outside it. The face's edge (bandSpill) takes a little of the colour.
// face: the button's [x, y, r].
const towardWhite = (hex, w) => {
  const v = parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map(b => Math.round(((v >> b) & 255) * (1 - w) + 255 * w)).join(', ')})`;
};
const annulus = (ctx, cx, cy, r0, r1) => {
  ctx.beginPath();
  ctx.arc(cx, cy, r1, 0, 2 * Math.PI);
  ctx.arc(cx, cy, r0, 0, 2 * Math.PI, true);
};
const bandRadii = r => {
  const inner = r + Math.max(1, 0.02 * r);
  const outer = inner + 0.17 * r; // 0.22 as measured; the owner: "just make it little thinner"
  return { inner, outer, lip: outer + 0.1 * r };
};
// moon: the lip's bright bottom, the white half moon under the ring (the theme's "White half moon"
// switch, #154, the owner: "i need option to turn off that white half moon under", "would be just
// easier to make button on off").
// light 0-100 and colour (the theme's "Band brightness" and "Band colour", #155, the owner: "add
// slider for luminosity of the brew ring , right now it only purplish blue grey color"): the
// plastic's colour (none: the photo's slate), darker toward 0 (near black), lighter toward 100
// (pale frosted); 50 is the colour itself. Its shading and the recess stay at any setting.
export const BAND_SLATE = '#626783';
const mixTo = ([r, g, b], to, w) => [r, g, b].map(c => Math.round(c * (1 - w) + to * w));
const rgbOf = hex => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
export function plasticRing(ctx, k, face, moon = true, light = 50, colour = '') {
  const [cx, cy, r] = face;
  const { inner, outer, lip } = bandRadii(r);
  // the recess's lip: shaded at the top, catching the light at the bottom
  const l = ctx.createLinearGradient(0, cy - lip, 0, cy + lip);
  l.addColorStop(0, 'rgba(20, 16, 22, 0.4)');
  l.addColorStop(0.35, 'rgba(20, 16, 22, 0)');
  l.addColorStop(0.7, 'rgba(255, 255, 255, 0)');
  l.addColorStop(1, moon ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = l;
  annulus(ctx, cx, cy, outer, lip);
  ctx.fill();
  // the gap against the face
  ctx.fillStyle = 'rgba(20, 20, 28, 0.7)';
  annulus(ctx, cx, cy, r, inner);
  ctx.fill();
  // the plastic: slate, darker at its outside edge
  const t = (Math.max(0, Math.min(100, light)) - 50) / 50;
  const base0 = rgbOf(/^#[0-9a-f]{6}$/i.test(colour) ? colour : BAND_SLATE);
  const base = t < 0 ? mixTo(base0, 0, -t * 0.8) : mixTo(base0, 255, t * 0.7);
  const css = c => `rgb(${c.join(', ')})`;
  const g = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  g.addColorStop(0, css(mixTo(base, 255, 0.04)));
  g.addColorStop(0.6, css(base));
  g.addColorStop(0.85, css(mixTo(base, 0, 0.2)));
  g.addColorStop(1, css(mixTo(base, 0, 0.37)));
  ctx.fillStyle = g;
  annulus(ctx, cx, cy, inner, outer);
  ctx.fill();
  // the recess shades its top
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const v = ctx.createLinearGradient(0, cy - outer, 0, cy + outer);
  v.addColorStop(0, 'rgba(10, 8, 14, 0.4)');
  v.addColorStop(0.4, 'rgba(10, 8, 14, 0)');
  v.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
  ctx.fillStyle = v;
  annulus(ctx, cx, cy, inner, outer);
  ctx.fill();
  ctx.restore();
}
export function brewBand(ctx, k, led, face) {
  const [cx, cy, r] = face;
  const a = led.a;
  const { inner, outer } = bandRadii(r);
  // hardly any glow outside it
  soft(ctx, k, 4, withAlpha(led.neon, 0.4 * a), c => {
    c.lineWidth = outer - inner;
    c.beginPath();
    c.arc(cx, cy, (inner + outer) / 2, 0, 2 * Math.PI);
    c.stroke();
  });
  // the lit plastic: the colour at both edges, almost white through the middle
  const g = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  g.addColorStop(0, led.neon);
  g.addColorStop(0.14, towardWhite(led.neon, 0.6 * a));
  g.addColorStop(0.32, towardWhite(led.neon, 0.92 * a));
  g.addColorStop(0.7, towardWhite(led.neon, 0.92 * a));
  g.addColorStop(0.86, towardWhite(led.neon, 0.6 * a));
  g.addColorStop(1, led.neon);
  ctx.fillStyle = g;
  annulus(ctx, cx, cy, inner, outer);
  ctx.fill();
  // the recess still shades its top a little
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const v = ctx.createLinearGradient(0, cy - outer, 0, cy + outer);
  v.addColorStop(0, 'rgba(0, 20, 60, 0.18)');
  v.addColorStop(0.4, 'rgba(0, 20, 60, 0)');
  ctx.fillStyle = v;
  annulus(ctx, cx, cy, inner, outer);
  ctx.fill();
  ctx.restore();
}
// On the face itself (a canvas over it, screen-blended): the band's colour on its outer edge.
export function bandSpill(ctx, led, face) {
  const [cx, cy, r] = face;
  const g = ctx.createRadialGradient(cx, cy, 0.8 * r, cx, cy, r);
  g.addColorStop(0, withAlpha(led.neon, 0));
  g.addColorStop(1, withAlpha(led.neon, 0.16 * led.a));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.fill();
}

// Each Ring effect in one place: the lit ring itself (litRing) and its extra layers (fxLayer, how
// many: RING_FX_LAYERS), which panel.css moves. '' (Plain) and unknown names: the plain lit ring.
export const RING_FX_LAYERS = {
  fizzy: 2,
  pulse: 1,
  liquid: 2,
  dots: 1,
  sonar: 3,
  electric: 3,
  comet: 1,
  fire: 4,
};
export function litRing(effect, ctx, k, led, cx, cy, rr, width, face) {
  if (effect === 'band') return brewBand(ctx, k, led, face);
  const base =
    {
      rainbow: rainbowRing,
      liquid: haloRing,
      dots: dotsRing,
      electric: haloRing,
      comet: faintRing,
      fire: fireBase,
    }[effect] || glowRing;
  base(ctx, k, led, cx, cy, rr, width);
}
export function fxLayer(effect, ctx, k, led, cx, cy, rr, i) {
  if (effect === 'fizzy') fizzRing(ctx, k, led, cx, cy, rr, i + 1);
  else if (effect === 'pulse') pulseHalo(ctx, k, led, cx, cy, rr);
  else if (effect === 'liquid') liquidRing(ctx, k, led, cx, cy, rr, i + 1);
  else if (effect === 'dots') dotsChase(ctx, k, led, cx, cy, rr);
  else if (effect === 'sonar') sonarRing(ctx, k, led, cx, cy, rr);
  else if (effect === 'electric') zapRing(ctx, k, led, cx, cy, rr, i + 1);
  else if (effect === 'comet') cometRing(ctx, k, led, cx, cy, rr);
  else if (effect === 'fire') fireRing(ctx, k, led, cx, cy, rr, i);
}

// The ring off (the mockup's STANDBY ring): a smoky groove with a thin lit edge along its top.
export function grooveRing(ctx, cx, cy, rr, width) {
  ctx.lineWidth = width;
  ctx.strokeStyle = 'rgba(25, 22, 28, 0.62)';
  ctx.beginPath();
  ctx.arc(cx, cy, rr, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy, rr + width / 2, 0.9 * Math.PI, 2.05 * Math.PI, true);
  ctx.stroke();
}

// A spot's words in layout px: [text, centre x, centre y, width, height, turn].
// size: the theme's Size; two lines (BREW BUTTON) move apart with it. TARE, OFF and SETTINGS sit
// half hidden or at the screen's edge: a bigger Size leaves them as they are.
export const wordsOf = (spot, size = 1) =>
  (spot.words || []).map(([text, w, h, dx, dy, turn = 0]) => {
    const s = spot.show || turn ? Math.min(1, size) : size;
    return [text, spot.x + dx, spot.y + (spot.words.length > 1 ? dy * s : dy), w * s, h * s, turn];
  });

// The area the words cover (turned ones too), with `pad` round them.
export function wordsBox(words, pad) {
  let box = null;
  for (const [, cx, cy, w, h, turn] of words) {
    const t = (turn * Math.PI) / 180;
    const ex = Math.abs((w / 2) * Math.cos(t)) + Math.abs((h / 2) * Math.sin(t)) + pad;
    const ey = Math.abs((w / 2) * Math.sin(t)) + Math.abs((h / 2) * Math.cos(t)) + pad;
    const b = [cx - ex, cy - ey, cx + ex, cy + ey];
    box = box
      ? [
          Math.min(box[0], b[0]),
          Math.min(box[1], b[1]),
          Math.max(box[2], b[2]),
          Math.max(box[3], b[3]),
        ]
      : b;
  }
  return box;
}

// A word in its box (w along the text, h across it) centred at cx, cy, turned by `turn` degrees:
// capitals as tall as the box times the font's scale, the same for every word (never each word's
// own height: #127), the font's own letter shapes spaced out to w, or squeezed if wider. A font
// wider than Anton gets a lower scale (utils/panelLetters.js) so little squeezing is left.
export function fitWord(ctx, word, cx, cy, w, h, turn, colour, letters) {
  if (!word) return;
  const { family, scale } = letters;
  const text = letters.upper ? word.toUpperCase() : word;
  ctx.save();
  ctx.font = `400 100px ${family}`;
  const cap = ctx.measureText('H').actualBoundingBoxAscent || 70;
  const capH = h * scale;
  ctx.font = `400 ${(100 * capH) / cap}px ${family}`;
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  ctx.translate(cx, cy);
  if (turn) ctx.rotate((turn * Math.PI) / 180);
  const m = ctx.measureText(text);
  const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const chars = [...text];
  if (ink >= w || chars.length < 2) {
    ctx.scale(Math.min(1, w / ink), 1);
    ctx.fillText(text, -ink / 2 + m.actualBoundingBoxLeft, capH / 2);
  } else {
    // letter by letter (a canvas's letterSpacing is missing on older browsers), kerning kept
    const gap = (w - ink) / (chars.length - 1);
    const x0 = -w / 2 + m.actualBoundingBoxLeft;
    chars.forEach((c, i) => {
      const before = ctx.measureText(chars.slice(0, i).join('')).width;
      ctx.fillText(c, x0 + before + i * gap, capH / 2);
    });
  }
  ctx.restore();
}

// A name (PROFILES shows the picked profile's): capitals as tall as the box, at the font's own
// width, centred; wider than the box, as written for as many letters as fit, the rest cut off with
// no "…" (the owner, 2026-11-02: "9 Bar Espresso would show  exactly as is till cut out").
export function fitName(ctx, name, cx, cy, w, h, colour, letters) {
  const { family, scale } = letters;
  const text = letters.upper ? name.toUpperCase() : name;
  ctx.font = `400 100px ${family}`;
  const cap = ctx.measureText('H').actualBoundingBoxAscent || 70;
  const capH = h * scale;
  ctx.font = `400 ${(100 * capH) / cap}px ${family}`;
  const ink = t => {
    const m = ctx.measureText(t);
    return [m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.actualBoundingBoxLeft];
  };
  // a wide font (scale under 1) squeezes a little first, as its words do, or Default loses its t
  const room = scale < 1 ? w / 0.85 : w;
  const chars = [...text];
  let shown = text;
  let [inkW, left] = ink(shown);
  for (let n = chars.length - 1; inkW > room && n > 0; n--) {
    shown = chars.slice(0, n).join('').trimEnd();
    [inkW, left] = ink(shown);
  }
  ctx.save();
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour;
  ctx.translate(cx, cy);
  ctx.scale(Math.min(1, w / inkW), 1);
  ctx.fillText(shown, -inkW / 2 + left, capH / 2);
  ctx.restore();
}

// paint(ctx, colour) for a part's words; name: PROFILES' profile name in place of its word.
export const paintWords = (words, name, letters) => (ctx, colour) => {
  if (name) {
    const [, cx, cy, w, h] = words[0];
    fitName(ctx, name, cx, cy, w, h, colour, letters);
    return;
  }
  for (const [text, cx, cy, w, h, turn] of words)
    fitWord(ctx, text, cx, cy, w, h, turn, colour, letters);
};

// Words cut into the metal as the picture's + and - are (the owner, 2026-11-03: "depth and realism
// , comparing them to plus and minus buttns"; option G is Deep): a flat floor, a soft shadow from
// the top and left walls, a bright lip outside the cut below and right, a faint dark one above and
// left. emboss: utils/panelLetters.js. colour: the theme's carved letters colour, for the floor.
export function carve(canvas, box, k, paint, colour, emboss) {
  const ctx = sized(canvas, box, k);
  const [x0, y0] = box;
  const W = canvas.width;
  const H = canvas.height;
  const layer = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const t = c.getContext('2d');
    t.setTransform(1, 0, 0, 1, 0, 0);
    return [c, t];
  };
  const [mask, m] = layer();
  m.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  paint(m, '#fff');
  // the floor
  const [cut, c] = layer();
  c.fillStyle = colour || emboss.floor;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(mask, 0, 0);
  // the shadow: all that is not the letters, moved and blurred, kept inside them. Blurred as
  // soft() does, a shadow thrown from off the canvas (no canvas `filter` on older Safari).
  const [rest, r] = layer();
  r.fillStyle = '#000';
  r.fillRect(0, 0, W, H);
  r.globalCompositeOperation = 'destination-out';
  r.drawImage(mask, 0, 0);
  const [shade, s] = layer();
  s.shadowColor = '#000';
  s.shadowBlur = 2 * emboss.blur * k;
  s.shadowOffsetX = 2 * W + emboss.dx * k;
  s.shadowOffsetY = emboss.dy * k;
  s.drawImage(rest, -2 * W, 0);
  c.globalCompositeOperation = 'source-atop';
  c.globalAlpha = emboss.shade;
  c.drawImage(shade, 0, 0);
  c.globalAlpha = 1;
  // a lip: the letters moved by dx, dy, less the letters
  const lip = (dx, dy, tint, alpha) => {
    const [e, t] = layer();
    t.drawImage(mask, dx * k, dy * k);
    t.globalCompositeOperation = 'destination-out';
    t.drawImage(mask, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = tint;
    t.fillRect(0, 0, W, H);
    ctx.globalAlpha = alpha;
    ctx.drawImage(e, 0, 0);
    ctx.globalAlpha = 1;
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  lip(emboss.lip * 0.7, emboss.lip, '#fff', emboss.lipA);
  lip(-0.5, -0.6, '#000', emboss.darkA);
  ctx.drawImage(cut, 0, 0);
}
