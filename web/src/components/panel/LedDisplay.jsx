import { useEffect, useRef } from 'preact/hooks';
import { usePanel } from './PanelStage.jsx';
import { ledColours, place, roundedRect, sized, soft } from './draw.js';

// Template V2's displays (TEMPLATE_V2_972_UPDATED.md, point 9): the numbers in the picture's own
// windows, as ordinary text in the theme's Numbers font, as that font is, lit in its Numbers color
// or text colour. tone: TEMP off its target, red when hotter, blue when colder, with a slow pulse
// (PanelScreen); dim: the LEDs at half brightness.

const TONES = { hot: '#ff2a2a', cold: '#2a7bff' };
const MARGIN = 2;

// The windows that show their numbers at one size, whatever the font and the value: the four
// readings and the two set values together (the owner, 2026-11-04: "stop at and temp are still
// bigger then others"), and the bar. pitch: the first dots' pitch; 100 % is as tall as 9 of
// those dots. w, h: the smallest window of the group; widest: the longest usual value. A wide font
// starts lower, so `grow` (the biggest Size it can take, here 120 %) still fits every window of
// the group; the bar has no room to grow.
const GROUPS = {
  main: { pitch: 7.04, w: 176, h: 76, widest: '88.8', grow: 1.2 },
  bar: { pitch: 5.68, w: 119, h: 62, widest: '88.8', grow: 1 },
};

function drawDisplay(canvas, spot, value, k, P, numbers) {
  const [g0, g1, g2, g3] = spot.glass;
  const [w0, , w2] = spot.win;
  const ctx = sized(canvas, [g0 - MARGIN, g1 - MARGIN, g2 + MARGIN, g3 + MARGIN], k);
  if (!value.trim()) return;
  const { pitch } = spot;
  const group = GROUPS[spot.group];
  ctx.font = `400 100px ${numbers.family}`;
  const digit = ctx.measureText('0').actualBoundingBoxAscent || 70;
  const inkOf = t => ctx.measureText(t).actualBoundingBoxRight || 1;
  const base = Math.min(
    (100 * 8.78 * group.pitch) / digit,
    (100 * group.w) / (group.grow * inkOf(group.widest)),
    (100 * group.h) / (group.grow * digit),
  );
  // a longer value than usual (1000 g or more on WEIGHT) gets smaller, alone, to stay in its window
  const px = Math.min(base * Math.min(numbers.size, group.grow), (100 * (w2 - w0)) / inkOf(value));
  const x = spot.center[0] - (inkOf(value) * px) / 200;
  const y = spot.center[1] + (digit * px) / 200;
  const paint = c => {
    c.font = `400 ${px}px ${numbers.family}`;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.fillText(value, x, y);
  };
  // lit numbers give off light: a wide haze over the glass behind them, then the sharp hot number
  if (P.a) {
    ctx.save();
    ctx.beginPath();
    roundedRect(ctx, g0, g1, g2 - g0, g3 - g1, 6);
    ctx.clip(); // the light stays in the glass
    ctx.globalCompositeOperation = 'lighter';
    soft(ctx, k, 2.4 * pitch, P.haze, paint);
    soft(ctx, k, 1.1 * pitch, P.haze2, paint);
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor = P.shine;
  ctx.shadowBlur = 0.3 * pitch * k;
  ctx.fillStyle = P.warm;
  paint(ctx);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.55; // a hot centre over the colour
  ctx.fillStyle = P.hot;
  paint(ctx);
  ctx.restore();
}

export function LedDisplay({ spot, value, tone = null, dim = false }) {
  const { k, led, glow, numbers, numbersReady } = usePanel();
  const ref = useRef(null);
  useEffect(() => {
    if (!numbersReady) return;
    const own = tone ? TONES[tone] : numbers.colour;
    const colours = own ? ledColours(own, glow) : led;
    drawDisplay(ref.current, spot, String(value), k, colours, numbers);
  }, [spot, value, tone, k, led, glow, numbers, numbersReady]);
  const [g0, g1, g2, g3] = spot.glass;
  const cls = ['panel-canvas', dim && 'panel-dim', tone && 'panel-pulse'];
  return (
    <canvas
      ref={ref}
      className={cls.filter(Boolean).join(' ')}
      style={place([g0 - MARGIN, g1 - MARGIN, g2 + MARGIN, g3 + MARGIN])}
    />
  );
}
