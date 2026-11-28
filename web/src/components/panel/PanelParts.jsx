import { useEffect, useMemo, useRef } from 'preact/hooks';
import { usePanel } from './PanelStage.jsx';
import { ledColours, place, roundedRect, sized, soft } from './draw.js';
import { withAlpha } from '../../utils/customThemeFit.js';

// Template V2's smaller parts (TEMPLATE_V2_972_UPDATED.md, point 9), drawn as the mockup draws
// them: the tank's VU meter, the scale's dot, the logo's hover line and the note over BREW.

// ---- tank: the water level as a VU meter in the picture's housing, red at the bottom, yellow,
//      green on top; no reading: every segment dark
const ZONES = [
  { upTo: 10, rgb: [255, 42, 42] },
  { upTo: 20, rgb: [255, 206, 26] },
  { upTo: 31, rgb: [52, 255, 92] },
];
const zoneOf = n => ZONES.find(z => n < z.upTo).rgb; // n: the segment counted from the bottom

function drawTank(canvas, spot, box, k, lit) {
  const [x0, y0, x1, y1] = spot.housing;
  const ctx = sized(canvas, box, k);
  const seg = i => [
    spot.segX[0],
    spot.segTop + i * spot.pitch,
    spot.segX[1] - spot.segX[0],
    spot.segH,
  ];
  // light spilling onto the housing walls from the lit segments
  ctx.save();
  ctx.beginPath();
  roundedRect(ctx, x0, y0, x1 - x0, y1 - y0, 6);
  ctx.clip();
  for (const { rgb } of ZONES) {
    soft(ctx, k, 4, `rgba(${rgb.join(', ')}, 0.35)`, c => {
      c.beginPath();
      for (let i = 0; i < spot.count; i++) {
        const n = spot.count - 1 - i;
        if (n >= lit || zoneOf(n) !== rgb) continue;
        const [sx, sy, sw, sh] = seg(i);
        c.rect(sx - 6, sy - 2, sw + 12, sh + 4);
      }
      c.fill();
    });
  }
  ctx.restore();
  // the segments: unlit ones faintly tinted, lit ones glowing with a bright core
  for (let i = 0; i < spot.count; i++) {
    const n = spot.count - 1 - i;
    const [r, g, b] = zoneOf(n);
    const [sx, sy, sw, sh] = seg(i);
    ctx.save();
    if (n < lit) {
      ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.8)`;
      ctx.shadowBlur = 2.5 * k; // a tight glow: a wider one ran the segments together
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    } else {
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.13)`;
    }
    ctx.beginPath();
    roundedRect(ctx, sx, sy, sw, sh, 1.2);
    ctx.fill();
    ctx.restore();
    if (n < lit) {
      // a lighter centre, like a real lit LED
      const up = v => Math.min(255, v + 120);
      ctx.fillStyle = `rgba(${up(r)}, ${up(g)}, ${up(b)}, 0.55)`;
      ctx.fillRect(sx + sw * 0.18, sy + sh * 0.3, sw * 0.64, sh * 0.4);
    }
  }
}

// The tank as a line (the theme's "Tank as a line"; the owner, 2026-11-02): one thick glowing bar in
// the LEDs' colour, red under 20 % so an empty tank still warns; no reading: the empty channel.
function drawTankLine(canvas, spot, box, k, percent, P) {
  const [x0, y0, x1, y1] = spot.housing;
  const ctx = sized(canvas, box, k);
  const [sx0, sx1] = spot.segX;
  const w = sx1 - sx0;
  const top = spot.segTop;
  const bottom = spot.segTop + (spot.count - 1) * spot.pitch + spot.segH;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  roundedRect(ctx, sx0, top, w, bottom - top, w / 2);
  ctx.fill();
  if (typeof percent !== 'number' || percent <= 0) return;
  const h = ((bottom - top) * Math.min(100, percent)) / 100;
  const y = bottom - h;
  ctx.save();
  ctx.beginPath();
  roundedRect(ctx, x0, y0, x1 - x0, y1 - y0, 6);
  ctx.clip();
  soft(ctx, k, 5, withAlpha(P.neon, 0.45 * P.a), c => {
    c.beginPath();
    roundedRect(c, sx0 - 3, y - 3, w + 6, h + 6, w / 2);
    c.fill();
  });
  ctx.restore();
  ctx.save();
  ctx.shadowColor = P.glow;
  ctx.shadowBlur = 6 * k;
  ctx.fillStyle = P.neon;
  ctx.beginPath();
  roundedRect(ctx, sx0, y, w, h, Math.min(w, h) / 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 0.8; // a hot core down the middle
  ctx.fillStyle = P.hot;
  ctx.beginPath();
  roundedRect(ctx, sx0 + w * 0.3, y + 2, w * 0.4, Math.max(0, h - 4), w * 0.2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function PanelTank({ spot, percent }) {
  const { k, tankLine, led, glow } = usePanel();
  const ref = useRef(null);
  const [x0, y0, x1, y1] = spot.housing;
  const box = useMemo(() => [x0 - 6, y0 - 6, x1 + 6, y1 + 6], [x0, y0, x1, y1]);
  const lit =
    typeof percent === 'number'
      ? Math.round((spot.count * Math.max(0, Math.min(100, percent))) / 100)
      : 0;
  const low = typeof percent === 'number' && percent < 20;
  useEffect(() => {
    if (!tankLine) drawTank(ref.current, spot, box, k, lit);
    else drawTankLine(ref.current, spot, box, k, percent, low ? ledColours('#ff2a2a', glow) : led);
  }, [spot, box, k, lit, tankLine, percent, low, led, glow]);
  return <canvas ref={ref} className='panel-canvas' style={place(box)} />;
}

// ---- the scale's dot (Bluetooth): the symbol on the picture's blue button, lit while a scale
//      is connected
function drawBluetooth(canvas, spot, box, k, on) {
  const { x: cx, y: cy, r } = spot;
  const ctx = sized(canvas, box, k);
  const h = spot.rune;
  const w = h * 0.3;
  const H = h / 2;
  const Q = h / 4;
  const rune = () => {
    ctx.beginPath();
    ctx.moveTo(cx - w, cy - Q);
    ctx.lineTo(cx + w, cy + Q);
    ctx.lineTo(cx, cy + H);
    ctx.lineTo(cx, cy - H);
    ctx.lineTo(cx + w, cy - Q);
    ctx.lineTo(cx - w, cy + Q);
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.7;
  if (!on) {
    // not connected: only the symbol, dim, as if printed on the button
    ctx.strokeStyle = 'rgba(200, 215, 255, 0.42)';
    rune();
    ctx.stroke();
    return;
  }
  // a soft blue halo on the panel
  soft(ctx, k, 10, 'rgba(40, 120, 255, 0.55)', c => {
    c.beginPath();
    c.arc(cx, cy, r + 4, 0, 2 * Math.PI);
    c.fill();
  });
  // the lit face: bright in the middle, deeper blue at the edge, a small shine at the top left
  const face = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r * 0.92);
  face.addColorStop(0, '#9fd0ff');
  face.addColorStop(0.45, '#2f86ff');
  face.addColorStop(1, '#0b44d8');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.32, cy - r * 0.42, r * 0.32, r * 0.17, -0.5, 0, 2 * Math.PI);
  ctx.fill();
  // the symbol, glowing white
  ctx.save();
  ctx.shadowColor = 'rgba(190, 225, 255, 0.95)';
  ctx.shadowBlur = 6 * k;
  ctx.strokeStyle = '#ffffff';
  rune();
  ctx.stroke();
  ctx.restore();
}

export function PanelBluetooth({ spot, on }) {
  const { k } = usePanel();
  const ref = useRef(null);
  const { x, y, r } = spot;
  const box = useMemo(() => [x - r - 22, y - r - 22, x + r + 22, y + r + 22], [x, y, r]);
  useEffect(() => drawBluetooth(ref.current, spot, box, k, !!on), [spot, box, k, on]);
  return <canvas ref={ref} className='panel-canvas panel-screen' style={place(box)} />;
}

// ---- logo: the picture's own, with no glow (the owner, 2026-11-02: "remove delongezzi glow but
//      leave mouse over delongezzi light thru"); a touch area over it, held 0.7 s, opens the theme
//      picker (ThemePicker.jsx finds it by data-slot='logo').
const LOGO_ROOM = 16; // the touch area reaches this far round the logo

// The groove as one thin closed line, in layout px of the logo's own spot (mockup LAYOUT.logo.area,
// 10.1 12.4 to 305.9 100.0): the groove mask thinned to its centre and walked round, made once from
// assets/panel/logo-groove.png (2026-11-02). While the pointer is on the logo a short piece of it runs
// round and round (the owner: "i need line to be really thin and no trail needed"; panel.css).
const LOGO_VIEW = '10.1 12.4 295.8 87.6';
const LOGO_LINE =
  'M19.8 30.0 L21.0 28.7 L21.5 27.5 L22.3 27.5 L25.6 25.0 L29.7 25.0 L33.0 27.5 L61.1 27.5 L61.9 28.3 L66.1 29.1 L69.4 31.6 L70.2 31.6 L74.8 36.2 L74.8 37.0 L77.6 39.9 L87.1 39.9 L88.8 37.4 L88.8 35.7 L91.3 32.4 L92.1 32.4 L93.8 30.8 L97.1 30.8 L100.4 27.5 L101.2 27.5 L105.3 25.0 L108.2 25.0 L111.5 27.5 L112.3 27.5 L114.8 30.0 L119.8 30.0 L120.6 30.8 L121.4 30.8 L123.5 32.9 L123.5 33.7 L124.3 34.5 L124.3 40.3 L124.7 40.7 L136.7 40.7 L137.6 39.9 L143.7 39.9 L144.6 40.7 L168.9 40.7 L169.8 39.9 L172.3 39.1 L172.3 37.4 L174.7 34.9 L175.6 34.9 L178.0 33.3 L186.3 33.3 L187.1 32.4 L215.2 32.4 L217.7 30.8 L221.4 30.8 L222.2 31.6 L223.1 31.6 L227.6 36.2 L228.4 38.6 L230.5 40.7 L273.9 40.7 L274.7 39.9 L277.2 34.1 L282.1 29.1 L283.0 29.1 L285.5 27.5 L289.2 27.5 L290.0 28.3 L291.6 28.3 L295.4 31.2 L295.4 32.0 L297.0 34.5 L297.0 39.9 L296.2 40.7 L296.2 42.4 L295.4 43.2 L294.5 45.7 L292.1 48.1 L292.1 49.8 L291.2 50.6 L291.2 53.1 L290.4 53.9 L290.4 57.2 L289.6 58.1 L289.6 60.5 L288.8 61.4 L288.8 64.7 L287.9 65.5 L287.9 68.8 L287.1 69.6 L287.1 72.1 L286.3 72.9 L286.3 75.4 L285.5 76.2 L285.5 77.9 L283.0 81.2 L282.1 81.2 L281.3 82.0 L204.5 82.0 L196.2 90.3 L166.9 90.3 L158.6 82.0 L78.5 82.0 L76.0 80.4 L64.8 80.4 L64.0 81.2 L62.4 81.2 L61.5 82.0 L50.8 82.0 L50.0 82.9 L30.5 82.9 L29.7 82.0 L25.6 82.0 L24.8 81.2 L23.9 81.2 L21.0 77.5 L19.8 74.6 L19.8 72.1 L20.2 70.5 L24.4 66.3 L25.2 66.3 L26.8 64.7 L28.5 64.7 L28.5 63.8 L29.3 63.0 L29.3 59.7 L30.1 58.9 L30.1 56.4 L31.0 55.6 L31.0 46.1 L28.1 43.2 L27.2 43.2 L26.0 41.9 L25.6 40.7 L23.9 40.7 L22.7 39.5 L22.7 38.6 L20.2 35.3 L20.2 32.9 L19.8 32.4 L19.8 30.4 L20.2 30.0 Z';

export function PanelLogo({ spot }) {
  const [x0, y0, x1, y1] = spot.area;
  return (
    <>
      <div
        data-slot='logo'
        className='panel-logo'
        style={place([x0 - LOGO_ROOM, y0 - LOGO_ROOM, x1 + LOGO_ROOM, y1 + LOGO_ROOM])}
      />
      {/* right after the logo: panel.css lights it from the logo's :hover */}
      <svg
        className='panel-logo-run'
        viewBox={LOGO_VIEW}
        style={place(spot.area)}
        aria-hidden='true'
      >
        <path className='panel-logo-dash' d={LOGO_LINE} pathLength='100' />
      </svg>
    </>
  );
}

// ---- the note over BREW ("Press MANUAL or PROFILES first"), for as long as PanelScreen shows it
export function PanelNote({ spot, text }) {
  return (
    <div className='panel-note' role='status' style={{ left: spot.x, top: spot.y }}>
      {text}
    </div>
  );
}

// ---- a display that works as a button (the owner, 2026-11-02: "make whole weight window act as
//      tare when touched same for stop at window, do not use any shadows just make them
//      clickable"): a plain touch area over its glass, no press shadow, ring or glow; off while
//      the panel is off. `lights`: a finger on it lights the letters lit by that name (TARE's from
//      the WEIGHT window, STOP AT's from its window; panel.css)
export function PanelHotspot({ box, label, disabled = false, lights, onPress, onBlocked }) {
  const { dead } = usePanel();
  const off = disabled || dead;
  const blocked = disabled && !dead && !!onBlocked; // a press only says what to press
  const handlers = blocked ? { onClick: onBlocked } : off ? {} : { onClick: onPress };
  return (
    <button
      type='button'
      className={`panel-hotspot ${blocked ? 'panel-blocked' : ''}`}
      style={place(box)}
      aria-label={label}
      disabled={off && !blocked}
      data-lights={lights}
      {...handlers}
    />
  );
}
