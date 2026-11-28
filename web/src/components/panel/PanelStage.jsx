import { createContext } from 'preact';
import { FaceOverlay } from './FaceOverlay.jsx';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { packPictureUrl } from '../Holiday.jsx';
import { STAGE } from '../../utils/panelSpots.js';
import { panelLetters, panelNumbers, ringEffectOf } from '../../utils/panelLetters.js';
import { fontsLoaded, ledColours, loadFont } from './draw.js';
import './panel.css';

// Template V2's stage (TEMPLATE_V2_972_UPDATED.md, point 9): fixed full screen, the theme's
// picture shown whole at its own scale, the bars in the theme's colours round it (customTheme.css
// --bars), the parts placed on it in layout px. It tells the parts how to draw (usePanel()).

const PanelContext = createContext(null);
export const usePanel = () => useContext(PanelContext);

// The picture's scale and place on this screen.
function measure(w, h) {
  const s = Math.min(w / STAGE.w, h / STAGE.h);
  return { s, ox: (w - STAGE.w * s) / 2, oy: (h - STAGE.h * s) / 2 };
}
// A canvas's device pixels per layout px (at most 4, as the mockup)
const pixels = s => Math.min(4, Math.round(s * (window.devicePixelRatio || 1) * 100) / 100);

export function PanelStage({ theme, offline = false, dead = false, overlayOff = false, children, ...rest }) {
  const rootRef = useRef(null);
  const [view, setView] = useState(() => measure(window.innerWidth, window.innerHeight));
  const [k, setK] = useState(() => pixels(view.s));

  // Turning the tablet, full screen, a phone's address bar, zoom: the stage follows at once, the
  // canvases are drawn again once the size has settled. The pixel-ratio query fires only once, so
  // it is armed again for the new ratio. All of it comes off when the panel goes (every visit to
  // another page), or each visit would add another set.
  useEffect(() => {
    const root = rootRef.current;
    let timer = 0;
    const redrawAll = () => {
      const { clientWidth: w, clientHeight: h } = root;
      if (!w || !h) return;
      const next = measure(w, h);
      setView(v => (v.s === next.s && v.ox === next.ox && v.oy === next.oy ? v : next));
      clearTimeout(timer);
      timer = setTimeout(() => setK(pixels(next.s)), 150);
    };
    const ro = new ResizeObserver(redrawAll);
    ro.observe(root);
    let mq = null;
    const onDpr = () => {
      watch();
      redrawAll();
    };
    const watch = () => {
      mq?.removeEventListener('change', onDpr);
      mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      mq.addEventListener('change', onDpr);
    };
    watch();
    const touch = () => {}; // iPad and iPhone show :active (the press) only with a touch listener
    root.addEventListener('touchstart', touch, { passive: true });
    return () => {
      ro.disconnect();
      clearTimeout(timer);
      mq?.removeEventListener('change', onDpr);
      root.removeEventListener('touchstart', touch);
    };
  }, []);

  // The words wait for the picture CustomThemeStyles loaded (with its retries) and the theme's
  // font: drawn once both are here, and again when either changes. A picture that is going keeps
  // its words until the next one has come.
  const letters = useMemo(
    () => panelLetters(theme),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme?.panelFont, theme?.panelEmboss, theme?.panelSize],
  );
  const fontReady = !!fontsLoaded.value[letters.name];
  // the displays' numbers, the same way
  const numbers = useMemo(
    () => panelNumbers(theme),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme?.panelNumFont, theme?.panelNumSize, theme?.panelNumColour],
  );
  const numbersReady = !!fontsLoaded.value[numbers.name];
  const url = packPictureUrl.value;
  const [picture, setPicture] = useState(null);
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    const img = new Image();
    img.onload = () => alive && setPicture(img);
    img.src = url;
    return () => {
      alive = false;
    };
  }, [url]);
  // the button names' and numbers' fonts only once the picture is in (the owner's order, 2026-11-23: picture
  // first, then numbers and button names, then the rest; asked for together, the machine refused the picture),
  // or after 3 s without it, so a picture that doesn't come never leaves the panel without numbers or knob
  const [waitOver, setWaitOver] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaitOver(true), 3000);
    return () => clearTimeout(t);
  }, []);
  const afterPicture = !!picture || waitOver;
  useEffect(() => {
    if (afterPicture) loadFont(letters.name);
  }, [afterPicture, letters.name]);
  useEffect(() => {
    if (afterPicture) loadFont(numbers.name);
  }, [afterPicture, numbers.name]);

  // the LEDs' colours, as CustomThemeStyles takes them
  const neon = /^#[0-9a-f]{6}$/i.test(theme?.neon || '') ? theme.neon : '#ff9a1a';
  const glow = Number.isFinite(theme?.glow) ? theme.glow : 100;
  const led = useMemo(() => ledColours(neon, glow), [neon, glow]);
  // the theme's V2 options (the editor; the owner, 2026-11-02): off, a ring draws itself when it
  // lights and the tank shows its LEDs
  const ringDraw = !theme?.ringFull;
  // the unlit ring's groove, off where it floats on a picture with no metal edge there (the owner,
  // 2026-11-06, on Nau: "make on off switch")
  const ringGroove = !theme?.ringNoGroove;
  // the lit ring's effect (the editor's Ring effect, utils/panelLetters.js RING_EFFECTS)
  const ringEffect = ringEffectOf(theme);
  // Brew band's white half moon under each ring (the recess's bright lip; meta bandNoMoon, #154)
  const bandMoon = !theme?.bandNoMoon;
  // Brew band's plastic: brightness 0-100 (50: as it is) and colour (none: slate; #155)
  const bandLight = Number.isFinite(theme?.bandLight) ? theme.bandLight : 50;
  const bandColour = /^#[0-9a-f]{6}$/i.test(theme?.bandColour || '') ? theme.bandColour : '';
  const tankLine = !!theme?.tankLine;
  // the carved letters' colour (none: cut into the picture)
  const carveColour = /^#[0-9a-f]{6}$/i.test(theme?.carveColour || '') ? theme.carveColour : null;
  // the slider knob's colour (none: the knob picture as it is, pink)
  const knobColour = /^#[0-9a-f]{6}$/i.test(theme?.knobColour || '') ? theme.knobColour : null;

  const panel = useMemo(
    () => ({
      ...view,
      k,
      picture,
      afterPicture,
      fontReady,
      letters,
      numbers,
      numbersReady,
      dead,
      led,
      glow,
      ringDraw,
      ringGroove,
      ringEffect,
      bandMoon,
      bandLight,
      bandColour,
      tankLine,
      carveColour,
      knobColour,
    }),
    [
      view,
      k,
      picture,
      afterPicture,
      fontReady,
      letters,
      numbers,
      numbersReady,
      dead,
      led,
      glow,
      ringDraw,
      ringGroove,
      ringEffect,
      bandMoon,
      bandLight,
      bandColour,
      tankLine,
      carveColour,
      knobColour,
    ],
  );

  // the picture's box: the stage's place and size on screen, on whole device pixels (#186)
  const dpr = window.devicePixelRatio || 1;
  const snap = v => Math.round(v * dpr) / dpr;
  const pictureBox = {
    left: snap(view.ox),
    top: snap(view.oy),
    width: snap(STAGE.w * view.s),
    height: snap(STAGE.h * view.s),
  };

  return (
    <div ref={rootRef} className={`panel-root ${dead ? 'panel-dead' : ''}`} {...rest}>
      <div className='panel-picture' style={pictureBox} aria-hidden='true' />
      <div
        className='panel-stage'
        style={{ transform: `translate(${view.ox}px, ${view.oy}px) scale(${view.s})` }}
      >
        <PanelContext.Provider value={panel}>{children}</PanelContext.Provider>
      </div>
      {/* #220: the theme's face overlay, light over the whole face (after the stage: on top of its parts) */}
      <FaceOverlay id={theme?.overlay} off={overlayOff || dead} box={pictureBox} />
      {offline && <div className='panel-offline'>Offline: reconnecting…</div>}
    </div>
  );
}
