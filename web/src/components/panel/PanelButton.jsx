import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useHoldRepeat } from '../../pages/Home/cards/ManualCard.jsx';
import { usePanel } from './PanelStage.jsx';
import {
  carve,
  fitWord,
  bandSpill,
  fxLayer,
  grooveRing,
  litRing,
  plasticRing,
  RING_FX_LAYERS,
  paintWords,
  place,
  sized,
  wordsBox,
  wordsOf,
} from './draw.js';

// Template V2's buttons (TEMPLATE_V2_972_UPDATED.md, points 8 and 9): the picture's own buttons. A
// press shows that piece of the picture pushed in; the words are carved into it; `lit` makes them
// glow, with the button's LED ring, which also lights while a finger is on the button (the owner,
// 2026-11-02: "like stand by"; panel.css). `words`: PROFILES' profile name in place of its word. `hold`
// repeats while held (TEMP and STOP AT), with its pointer handlers only, or a tap would step twice.
// `lights`: a finger on it lights the letters lit by that name, its own too (TARE; panel.css).
// `fullRing`: its ring lights whole at once, never drawing itself, as a hold button's (ON/OFF).
// `disabled`: no press, darkened; `dim`: darkened, still works; while the whole panel is off
// (offline, a machine error) only a `live` button works (SETTINGS).

// Pressed, by our own mark (the owner, 2026-11-26): the light and the pushed-in look followed the browser's
// :active, which a Windows tablet kept on after a press-and-hold (the finger long gone). Set when the finger
// (or cursor) goes down, cleared when it lifts, leaves or is cancelled; shown at least 120 ms so a quick tap
// still flashes. Returns [held, handlers].
export function usePressed() {
  const [held, setHeld] = useState(false);
  const since = useRef(0);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const down = () => {
    clearTimeout(timer.current);
    since.current = Date.now();
    setHeld(true);
  };
  const up = () => {
    clearTimeout(timer.current);
    const left = 120 - (Date.now() - since.current);
    if (left > 0) timer.current = setTimeout(() => setHeld(false), left);
    else setHeld(false);
  };
  return [
    held,
    { onPointerDown: down, onPointerUp: up, onPointerCancel: up, onPointerLeave: up, onLostPointerCapture: up },
  ];
}

// One set of pointer handlers from two (the hold's repeat and the pressed mark use the same events).
const joinHandlers = (a, b) => {
  const out = { ...a };
  for (const [key, fn] of Object.entries(b))
    out[key] = a[key]
      ? e => {
          a[key](e);
          fn(e);
        }
      : fn;
  return out;
};

// The words' canvas reaches this far round them, for the glow (layout px)
const PAD = 18;

export function PanelButton({
  spot,
  words,
  lit = false,
  flash = false,
  disabled = false,
  dim = false,
  live = false,
  hold = false,
  fullRing = false,
  lights,
  onPress,
  onBlocked,
}) {
  const {
    k,
    picture,
    fontReady,
    letters,
    dead,
    led,
    ringDraw,
    ringGroove,
    ringEffect,
    bandMoon,
    bandLight,
    bandColour,
    carveColour,
  } = usePanel();
  const rainbow = ringEffect === 'rainbow';
  // the effect's extra layers over the lit ring (draw.js RING_FX_LAYERS; panel.css moves them)
  const fx = Array.from({ length: RING_FX_LAYERS[ringEffect] || 0 }, (_, i) => i);
  const deadOff = dead && !live;
  const off = disabled || deadOff;
  // greyed out by the mode (onBlocked given): it does nothing, a press only says what to press
  // (the owner, 2026-11-02)
  const blocked = disabled && !deadOff && !!onBlocked;
  // always called (a hook); a hold that is running when the button turns off stops at once
  const repeat = useHoldRepeat(onPress, off);
  const [held, press] = usePressed();
  const handlers = blocked
    ? joinHandlers({ onClick: onBlocked }, press)
    : off
      ? {}
      : joinHandlers(hold ? repeat : { onClick: onPress }, press);
  // − and + (hold) and ON/OFF (fullRing) light their whole ring at once, never drawing it (the
  // owner, 2026-11-02: "they should always only come on when pressed even if in circle mode", "off
  // on half circle should always just light up when pressed like plus minus buttons")
  const draws = ringDraw && !hold && !fullRing;

  const { x, y, r } = spot;
  const own = spot.words?.[0]?.[0];
  const name = words && words !== own ? words : null;
  const list = useMemo(() => wordsOf(spot, letters.size), [spot, letters.size]);
  const wbox = useMemo(() => (list.length ? wordsBox(list, PAD) : null), [list]);
  // the part: the button with its LED ring and the ring's glow (SETTINGS has no ring); only the
  // piece inside `show` for TARE and OFF, which sit half under a display
  const part = useMemo(() => {
    // Fire's flames reach further out than any other ring's light (#157)
    const out = ringEffect === 'fire' ? 44 : 22; // Fire: its longer flames
    const [cx, cy, R] = spot.ring ? [spot.ring[0], spot.ring[1], spot.ring[2] + out] : [x, y, r];
    const box = [cx - R, cy - R, cx + R, cy + R];
    const s = spot.show;
    return s
      ? [
          Math.max(box[0], s[0]),
          Math.max(box[1], s[1]),
          Math.min(box[2], s[2]),
          Math.min(box[3], s[3]),
        ]
      : box;
  }, [spot, x, y, r, ringEffect]);

  const ink = useRef(null);
  const glow = useRef(null);
  const ringOff = useRef(null);
  const ringOn = useRef(null);
  const fxRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];
  const spill = useRef(null);
  const band = ringEffect === 'band';
  // carved again only when the picture, the words or the scale change
  useEffect(() => {
    if (wbox && picture && fontReady)
      carve(ink.current, wbox, k, paintWords(list, name, letters), carveColour, letters.emboss);
  }, [list, wbox, name, k, picture, fontReady, letters, carveColour]);
  // the backlit words: a light core with a glow in the theme's colour
  useEffect(() => {
    if (!wbox || !fontReady) return;
    const ctx = sized(glow.current, wbox, k);
    const paint = paintWords(list, name, letters);
    ctx.shadowColor = led.glow;
    ctx.shadowBlur = 12 * k;
    paint(ctx, led.neon);
    ctx.shadowBlur = 5 * k;
    paint(ctx, led.hot);
  }, [list, wbox, name, k, fontReady, letters, led]);
  // the LED ring (utils/panelSpots.js, centred on the button's metal edge): a smoky groove, lit
  // when on
  useEffect(() => {
    if (!spot.ring) return;
    const [rx, ry, rr] = spot.ring;
    const off = sized(ringOff.current, part, k);
    // Brew band: its plastic ring is always there, lit or not
    if (ringEffect === 'band') plasticRing(off, k, [x, y, r], bandMoon, bandLight, bandColour);
    else if (ringGroove) grooveRing(off, rx, ry, rr, 5);
    litRing(ringEffect, sized(ringOn.current, part, k), k, led, rx, ry, rr, 5, [x, y, r]);
  }, [spot, part, k, led, ringGroove, ringEffect, bandMoon, bandLight, bandColour, x, y, r]);
  // Brew band: its colour on the face's edge, lit with the words
  useEffect(() => {
    if (band && spot.ring)
      bandSpill(sized(spill.current, [x - r, y - r, x + r, y + r], k), led, [x, y, r]);
  }, [band, spot, k, led, x, y, r]);
  useEffect(() => {
    if (!spot.ring) return;
    const [rx, ry, rr] = spot.ring;
    fx.forEach(i => fxLayer(ringEffect, sized(fxRefs[i].current, part, k), k, led, rx, ry, rr, i));
  }, [spot, part, k, led, ringEffect, fx.length]);

  // canvases inside the button are placed from its top left corner
  const inBtn = box =>
    place([box[0] - (x - r), box[1] - (y - r), box[2] - (x - r), box[3] - (y - r)]);
  const cls = [
    'panel-part',
    spot.show && 'panel-clip',
    (lit || flash) && 'panel-on',
    flash && 'panel-flash',
    dim && 'panel-dim',
  ];
  return (
    <div className={cls.filter(Boolean).join(' ')} style={place(part)}>
      {spot.ring && (
        <canvas ref={ringOff} className='panel-canvas' style={place([0, 0, ...size(part)])} />
      )}
      {spot.ring && (
        <canvas
          ref={ringOn}
          className={`panel-canvas panel-ring ${draws ? 'panel-ring-draw' : ''} ${rainbow ? 'panel-ring-rainbow' : ''}`}
          style={{ ...place([0, 0, ...size(part)]), ...ringCentre(spot.ring, part) }}
        />
      )}
      {spot.ring &&
        fx.map(i => (
          <canvas
            key={`${ringEffect}${i}`}
            ref={fxRefs[i]}
            className={`panel-canvas panel-fx panel-fx-${ringEffect} panel-fx-${i}`}
            style={{ ...place([0, 0, ...size(part)]), ...ringCentre(spot.ring, part) }}
          />
        ))}
      <button
        type='button'
        className={`panel-btn ${blocked ? 'panel-blocked' : ''} ${held && !off ? 'panel-held' : ''}`}
        style={{
          left: x - r - part[0],
          top: y - r - part[1],
          width: 2 * r,
          height: 2 * r,
          backgroundPosition: `${r - x}px ${r - y}px`,
        }}
        disabled={off && !blocked}
        aria-label={name || own}
        data-lights={lights}
        {...handlers}
      >
        {band && spot.ring && (
          <canvas
            ref={spill}
            className='panel-canvas panel-lit panel-screen'
            style={inBtn([x - r, y - r, x + r, y + r])}
          />
        )}
        {wbox && <canvas ref={ink} className='panel-canvas panel-ink' style={inBtn(wbox)} />}
        {wbox && (
          <canvas
            ref={glow}
            className='panel-canvas panel-lit'
            data-lit-by={lights}
            style={inBtn(wbox)}
          />
        )}
      </button>
    </div>
  );
}

const size = ([x0, y0, x1, y1]) => [x1 - x0, y1 - y0];

// Where a ring's centre is on its canvas, for the ring drawing itself round it (panel.css).
export const ringCentre = ([rx, ry], part) => ({
  '--rx': `${rx - part[0]}px`,
  '--ry': `${ry - part[1]}px`,
});

// The words engraved on the panel (TANK, Scale, STOP AT, TEMP), carved like the buttons' words.
// litBy: its letters glow while a finger is on a part that lights that name (STOP AT's window,
// PanelScreen; panel.css).
export function PanelLabel({ label, litBy }) {
  const { k, picture, fontReady, letters, led, carveColour } = usePanel();
  // these sit close to their neighbours, so a bigger Size leaves them as they are
  const size = Math.min(1, letters.size);
  const [name, cx, cy, fullW, fullH] = label;
  const text = name.toUpperCase();
  const w = fullW * size;
  const h = fullH * size;
  const ref = useRef(null);
  const box = useMemo(
    () => [cx - w / 2 - 4, cy - h / 2 - 4, cx + w / 2 + 4, cy + h / 2 + 4],
    [cx, cy, w, h],
  );
  useEffect(() => {
    if (!picture || !fontReady) return;
    carve(
      ref.current,
      box,
      k,
      (ctx, colour) => fitWord(ctx, text, cx, cy, w, h, 0, colour, letters),
      carveColour,
      letters.emboss,
    );
  }, [text, cx, cy, w, h, box, k, picture, fontReady, letters, carveColour]);
  // the letters lit: a light core with a glow in the theme's colour, as a lit button's words
  const glow = useRef(null);
  const gbox = useMemo(
    () => [cx - w / 2 - PAD, cy - h / 2 - PAD, cx + w / 2 + PAD, cy + h / 2 + PAD],
    [cx, cy, w, h],
  );
  useEffect(() => {
    if (!fontReady) return;
    const ctx = sized(glow.current, gbox, k);
    ctx.shadowColor = led.glow;
    ctx.shadowBlur = 12 * k;
    fitWord(ctx, text, cx, cy, w, h, 0, led.neon, letters);
    ctx.shadowBlur = 5 * k;
    fitWord(ctx, text, cx, cy, w, h, 0, led.hot, letters);
  }, [text, cx, cy, w, h, gbox, k, fontReady, letters, led]);
  return (
    <>
      <canvas ref={ref} className='panel-canvas' style={place(box)} />
      <canvas
        ref={glow}
        className='panel-canvas panel-lit'
        data-lit-by={litBy}
        style={place(gbox)}
      />
    </>
  );
}
