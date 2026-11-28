import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import knobUrl from '../../assets/panel-knob.webp'; // the one knob for every V2 theme
import { withAlpha } from '../../utils/customThemeFit.js';
import { usePanel } from './PanelStage.jsx';
import { place, roundedRect, sized, soft } from './draw.js';

// Template V2's pressure slider (TEMPLATE_V2_972_UPDATED.md, point 10): the knob (one picture, with
// its own light and shadow) slides along the picture's empty slot, and the groove glows faintly up
// to it (the mockup's placeKnob and renderGroove). A drag sets the manual pressure, 0 to 12 bar in
// 0.1 steps as today's slider (PressureRow), sent only when the 0.1 step changes: sending every
// pointer move would flood the machine with req:manual-pressure. dim: dimmed in profile mode, still
// works. While the panel is off (offline, a machine error) a drag ends at once and none starts.

const ROOM = 10; // round the slot, for the groove's light

// The knob in a colour of its own (the theme's Knob color; the owner, 2026-11-02: "if wwe ha red it
// wuld still be silver but it will look reddish silver"): the picture made silver (each pixel its
// own lightness, no colour), with TINT of the colour laid over it as the `color` blend does (the
// colour's hue at that lightness). KNOB_PINK at that strength gives back the knob as it is, so pink
// stays today's pink. Made once per colour.
const TINT = 0.22;
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
// the colour (0-1) at lightness l, kept inside 0-1 as the blend's ClipColor does
function atLightness([r, g, b], l) {
  const d = l - lum(r, g, b);
  let c = [r + d, g + d, b + d];
  const n = Math.min(...c);
  if (n < 0) c = c.map(v => l + ((v - l) * l) / (l - n));
  const x = Math.max(...c);
  if (x > 1) c = c.map(v => l + ((v - l) * (1 - l)) / (x - l));
  return c;
}
// The knob's picture's address for a load: a retry after a failed one is fetched anew (?r=N), so
// the failure isn't reused.
const knobAt = attempt =>
  attempt && !knobUrl.startsWith('data:') ? `${knobUrl}?r=${attempt}` : knobUrl;
// The knob as it is, once its picture has loaded: its address.
function loadKnob(attempt = 0) {
  const img = new Image();
  img.src = knobAt(attempt);
  return img.decode().then(() => img.src);
}
// Kept for the last few colours only: the editor's colour picker sends a new one on every move.
const KEEP = 4;
const tinted = new Map(); // colour -> the knob's picture in it (a data URL), once made
const tinting = new Map(); // colour -> its making
function tintKnob(colour, attempt = 0) {
  if (!tinting.has(colour)) {
    const img = new Image();
    img.src = knobAt(attempt);
    const made = img.decode().then(() => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const px = data.data;
      const tint = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16) / 255);
      for (let i = 0; i < px.length; i += 4) {
        const l = lum(px[i], px[i + 1], px[i + 2]) / 255;
        const t = atLightness(tint, l);
        for (let j = 0; j < 3; j++) px[i + j] = Math.round(255 * ((1 - TINT) * l + TINT * t[j]));
      }
      ctx.putImageData(data, 0, 0);
      const url = c.toDataURL();
      if (tinting.get(colour) === made) tinted.set(colour, url); // not if dropped meanwhile
      return url;
    });
    made.catch(() => tinting.delete(colour)); // tried again by the next call
    tinting.set(colour, made);
    // the oldest colours go (a Map keeps the order they came in)
    for (const old of [...tinting.keys()].slice(0, Math.max(0, tinting.size - KEEP))) {
      tinting.delete(old);
      tinted.delete(old);
    }
  }
  return tinting.get(colour);
}
// A failed load (a busy machine) is tried again after 2, 5 and 10 s, then every 30 s for 10 min,
// as the theme picture is (Holiday.jsx), the plain knob's too; meanwhile a coloured knob shows the
// knob as it is.
const RETRY_MS = [2000, 5000, 10000, ...Array(19).fill(30000)];

export function PanelSlider({ spot, value, dim = false, onChange, onBlocked }) {
  const { k, s, ox, dead, led, knobColour, afterPicture } = usePanel();
  // the knob's picture: as it is, or in the theme's knob colour (shown once made; until then none,
  // so today's pink never flashes first)
  // asked for only once the panel's picture is in, or after 3 s (the owner's order, 2026-11-23): until then no knob
  const [knobSrc, setKnobSrc] = useState(null);
  useEffect(() => {
    if (!afterPicture) return undefined; // after the panel's picture, or 3 s (PanelStage)
    let alive = true;
    let timer = 0;
    setKnobSrc(knobColour ? tinted.get(knobColour) || null : knobUrl);
    const make = n => (knobColour ? tintKnob(knobColour, n) : loadKnob(n));
    const attempt = n =>
      make(n)
        .then(url => alive && setKnobSrc(url))
        .catch(() => {
          if (!alive) return;
          if (knobColour) setKnobSrc(knobUrl);
          if (n < RETRY_MS.length) timer = setTimeout(() => attempt(n + 1), RETRY_MS[n]);
        });
    attempt(0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [knobColour, afterPicture]);
  const { slot, knobArea, grip, home, min, max, maxBar, track } = spot;
  const toBar = c => Math.round(((maxBar * (c - min)) / (max - min)) * 10) / 10;
  const atValue = min + (Math.max(0, Math.min(maxBar, value)) / maxBar) * (max - min);
  const [dragAt, setDragAt] = useState(null); // the knob's centre while it is dragged
  const center = dragAt ?? atValue;
  const grab = useRef(null); // where on the knob it was taken, while dragging
  const sent = useRef(value);

  // the groove's light: drawn once along the whole slot, shown up to the knob
  const groove = useRef(null);
  const box = useMemo(
    () => [slot[0] - ROOM, slot[1] - ROOM, slot[2] + ROOM, slot[3] + ROOM],
    [slot],
  );
  useEffect(() => {
    const [s0, t0, s1, t1] = slot;
    const h = t1 - t0;
    const ctx = sized(groove.current, box, k);
    soft(ctx, k, 4, withAlpha(led.neon, 0.13 * led.a), c => {
      c.beginPath();
      roundedRect(c, s0, t0, s1 - s0, h, h / 2);
      c.fill();
    });
    ctx.fillStyle = withAlpha(led.neon, 0.09 * led.a);
    ctx.beginPath();
    roundedRect(ctx, s0 + 2, t0 + h * 0.3, s1 - s0 - 2, h * 0.4, h * 0.2);
    ctx.fill();
  }, [slot, box, k, led]);

  const letGo = () => {
    grab.current = null;
    setDragAt(null);
  };
  // the panel turned off mid-drag, or the mode greyed the slider out mid-drag (REVIEW_980.md R3-2:
  // its release handler was swapped out and the knob stayed stuck where it was dragged): the drag
  // ends here, like a held button's repeat
  const blocked = !!onBlocked;
  useEffect(() => {
    if (!dead && !blocked) return;
    grab.current = null;
    setDragAt(null);
  }, [dead, blocked]);
  const xOf = e => (e.clientX - ox) / s; // a pointer's place in layout px
  // greyed out by the mode (onBlocked given): no drag, a press only says what to press
  const handlers = dead
    ? {}
    : onBlocked
      ? { onPointerDown: onBlocked }
      : {
          onPointerDown: e => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            grab.current = xOf(e) - center;
            sent.current = value;
          },
          onPointerMove: e => {
            if (grab.current === null) return;
            const c = Math.max(min, Math.min(max, xOf(e) - grab.current));
            setDragAt(c);
            const bar = toBar(c);
            if (bar !== sent.current) {
              sent.current = bar;
              onChange(bar);
            }
          },
          onPointerUp: letGo,
          onPointerCancel: letGo,
        };

  const shift = center - home; // the knob picture has its centre at `home`
  // The knob's trail: shown again under the knob, but only inside the track's channel, so it stops
  // at the channel's round end (the owner: "it has to stop there"; #159). The channel in the knob
  // picture's own px, its left end a half circle.
  const kx = knobArea[0] + shift;
  const trailPath = (() => {
    const [x0, t, x1, b] = track;
    const r = (b - t) / 2;
    const L = x0 - kx;
    const T = t - knobArea[1];
    const B = b - knobArea[1];
    return `M ${L + r} ${T} H ${x1 - kx} V ${B} H ${L + r} A ${r} ${r} 0 0 1 ${L + r} ${T} Z`;
  })();
  return (
    <>
      <canvas
        ref={groove}
        className={`panel-canvas panel-screen ${dim ? 'panel-dim' : ''}`}
        style={{ ...place(box), clipPath: `inset(0 ${Math.max(0, box[2] - center)}px 0 0)` }}
      />
      <div
        className={`panel-knob panel-knob-trail ${dim ? 'panel-dim' : ''}`}
        style={{
          ...place([kx, knobArea[1], knobArea[2] + shift, knobArea[3]]),
          clipPath: `path('${trailPath}')`,
          backgroundImage: knobSrc ? `url(${knobSrc})` : 'none',
        }}
      />
      <div
        className={`panel-knob ${dim ? 'panel-dim' : ''}`}
        style={{
          ...place([knobArea[0] + shift, knobArea[1], knobArea[2] + shift, knobArea[3]]),
          backgroundImage: knobSrc ? `url(${knobSrc})` : 'none',
        }}
      >
        <div
          className='panel-slider-grip'
          style={place([
            grip[0] - knobArea[0],
            grip[1] - knobArea[1],
            grip[2] - knobArea[0],
            grip[3] - knobArea[1],
          ])}
          role='slider'
          aria-label='Pressure'
          aria-valuemin={0}
          aria-valuemax={maxBar}
          aria-valuenow={value}
          {...handlers}
        />
      </div>
    </>
  );
}
