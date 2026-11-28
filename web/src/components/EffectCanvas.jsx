import { useEffect, useRef, useState } from 'preact/hooks';
import { isCanvas2d, loadEffectGL } from '../utils/brewEffects.js';
import { CoffeeCanvas } from './CoffeeCanvas.jsx';
import { dbg } from '../utils/pageLog.js';

// One effect drawn live (#209): in the BREW button while a shot runs, then frozen on its last frame
// (as a video); in a library tile when tapped; in the editors' preview. It draws only while
// `running` and the page is visible; a new run starts at t = 0 (a video starts from its first
// frame). No WebGL, a lost context or code that doesn't compile: onFail(reason).
const IDLE_T = 1.5; // the idle frame (the still is drawn at this time too)
// the 2D effects have their own drawing (CoffeeCanvas.jsx); everything else is WebGL
export function EffectCanvas({ spec, ...rest }) {
  return isCanvas2d(spec) ? <CoffeeCanvas key={spec.family} spec={spec} {...rest} /> : <EffectCanvasGL spec={spec} {...rest} />;
}

function EffectCanvasGL({ spec, running, hold = true, className = '', onFail }) {
  const ref = useRef(null);
  const ctx = useRef(null);
  // the drawing code (brewEffectsGL.js), loaded with the first effect shown (2026-11-23: not in the startup file);
  // ready: loaded and a context made, so the effects below draw then
  const gfx = useRef(null);
  const [ready, setReady] = useState(false);
  const specRef = useRef(spec);
  specRef.current = spec;
  const runningRef = useRef(running);
  runningRef.current = running;
  const lastT = useRef(IDLE_T);
  const fit = canvas => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    let h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    const k = Math.min(1, Math.sqrt(400000 / (w * h))); // at most ~0.4 MP: a big V2 BREW stays light
    // even sizes: no pixel sits exactly on the centre, where atan(0, 0) is undefined
    w = Math.max(2, Math.round((w * k) / 2) * 2);
    h = Math.max(2, Math.round((h * k) / 2) * 2);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return [w, h];
  };
  const frame = t => {
    const canvas = ref.current;
    if (!ctx.current || !canvas || !gfx.current) return false;
    const [w, h] = fit(canvas);
    const err = gfx.current.drawEffect(ctx.current, specRef.current, w, h, t);
    if (err) {
      dbg(`brew effect "${specRef.current.name || specRef.current.family || 'pasted'}" does not run: ${err}`);
      onFail?.(err);
      return false;
    }
    lastT.current = t;
    return true;
  };
  useEffect(() => {
    const canvas = ref.current;
    let alive = true;
    const lost = e => {
      e.preventDefault();
      onFail?.('WebGL lost');
    };
    loadEffectGL()
      .then(m => {
        if (!alive) return;
        gfx.current = m;
        ctx.current = m.makeEffectGL(canvas);
        if (!ctx.current) {
          dbg('brew effect: no WebGL here, the plain button is shown');
          onFail?.('no WebGL');
          return;
        }
        canvas.addEventListener('webglcontextlost', lost);
        setReady(true);
      })
      .catch(() => {
        if (!alive) return;
        dbg('brew effect: its drawing code did not load, the plain button is shown');
        onFail?.('the effect could not load');
      });
    return () => {
      alive = false;
      canvas.removeEventListener('webglcontextlost', lost);
      ctx.current?.gl.getExtension('WEBGL_lose_context')?.loseContext(); // give the context back now
      ctx.current = null;
    };
  }, []);
  // running: from t = 0 at ~30 fps while the page is visible (review B11: the shot's chart draws too);
  // stopped: the last frame stays while `hold` (the shot's time showing), else the idle frame (review B10)
  useEffect(() => {
    if (!running) {
      if (!hold) lastT.current = IDLE_T;
      frame(lastT.current);
      return undefined;
    }
    let raf = 0;
    let drawnAt = 0;
    const t0 = performance.now();
    const tick = now => {
      if (now - drawnAt >= 30 && !document.hidden) {
        if (!frame((now - t0) / 1000)) return;
        drawnAt = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, hold, ready]);
  // settings changed while stopped (an editor's slider): the frame again at the same time
  useEffect(() => {
    if (!running) frame(lastT.current);
  }, [spec, ready]);
  // its size changed while stopped (first shown at 0 size, a turned tablet): drawn again (review B9)
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => !runningRef.current && frame(lastT.current));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return <canvas ref={ref} className={className} />;
}
