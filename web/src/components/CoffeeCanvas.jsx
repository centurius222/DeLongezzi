import { useEffect, useRef, useState } from 'preact/hooks';
import { FAMILIES, loadEffect2d, paramsOf } from '../utils/brewEffects.js';
import { tryAgain } from '../utils/loadFile.js';
import { dbg } from '../utils/pageLog.js';

// The 2D effects (utils/coffee.js: De'Longezzi Coffee, Latte Art) drawn live, as EffectCanvas draws the WebGL effects: only while a shot runs
// (from t = 0), then its last picture stays while `hold`, else the idle one. A steady 20 a second: each picture is drawn
// ahead by background threads and shown at its time.
const GAP = 50;
export function CoffeeCanvas({ spec, running, hold = true, className = '', onFail }) {
  const { family } = spec; // another one is another component (EffectCanvas.jsx key)
  const { name } = FAMILIES[family];
  const ref = useRef(null);
  const params = useRef(null);
  params.current = paramsOf(spec);
  const mod = useRef(null);
  const coffee = useRef(null);
  const lastT = useRef(0);
  const run = useRef(0); // the current drawing; an older one stops itself
  const busy = useRef(Promise.resolve());
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    loadEffect2d()
      .then(async m => {
        const made = await tryAgain(() => (alive ? m.makeCoffee(family) : Promise.reject(new Error('closed'))));
        if (!alive) {
          made.stop();
          return;
        }
        mod.current = m;
        coffee.current = made;
        setReady(true);
      })
      .catch(err => {
        if (!alive) return;
        dbg(`brew effect ${name} does not run: ${err.message}`);
        onFail?.('the effect could not load');
      });
    return () => {
      alive = false;
      run.current += 1;
      coffee.current?.stop();
      coffee.current = null;
    };
  }, []);
  // the pixels it covers on screen (the panel is scaled to fit), at most ~0.4 MP
  const sizeOf = canvas =>
    Math.max(2, Math.min(632, Math.round(canvas.getBoundingClientRect().width * (window.devicePixelRatio || 1))));
  // one picture at a time: the threads answer one request each
  const picture = (z, t) => {
    const next = busy.current.then(() => coffee.current?.render(z, t, mod.current.coffeeLook(family, params.current)));
    busy.current = next.catch(() => {});
    return next;
  };
  const failed = err => {
    if (!coffee.current) return; // closed meanwhile
    dbg(`brew effect ${name} stopped: ${err.message}`);
    onFail?.(err.message);
  };
  const once = async t => {
    const mine = (run.current += 1);
    const z = sizeOf(ref.current);
    const rows = await picture(z, t);
    if (mine !== run.current || !rows || !ref.current) return;
    mod.current.showCoffee(ref.current, z, rows);
    lastT.current = t;
  };
  useEffect(() => {
    if (!ready) return undefined;
    if (!running) {
      once(hold ? lastT.current : 0).catch(failed);
      return undefined;
    }
    const mine = (run.current += 1);
    let drawn = 0;
    let ms = 0;
    let worst = 0;
    const go = async () => {
      const t0 = performance.now();
      let k = 0;
      let at = 0; // the effect's own time: a changed speed goes on from here
      let lastK = 0;
      while (mine === run.current && ref.current) {
        if (document.hidden) {
          await new Promise(r => setTimeout(r, 300));
          k = Math.ceil((performance.now() - t0) / GAP);
          continue;
        }
        const z = sizeOf(ref.current);
        const asked = performance.now();
        at += ((k - lastK) * GAP * params.current.speed) / 1000;
        lastK = k;
        const t = at;
        const rows = await picture(z, t);
        if (mine !== run.current || !rows) return;
        const took = performance.now() - asked;
        ms += took;
        worst = Math.max(worst, took);
        while (performance.now() - t0 < k * GAP - 4) await new Promise(requestAnimationFrame);
        if (mine !== run.current || !ref.current) return;
        mod.current.showCoffee(ref.current, z, rows);
        lastT.current = t;
        drawn += 1;
        k = Math.max(k + 1, Math.ceil((performance.now() - t0) / GAP));
      }
    };
    const began = performance.now();
    go().catch(failed);
    return () => {
      run.current += 1;
      const s = (performance.now() - began) / 1000;
      if (drawn)
        dbg(`${name}: ${(drawn / s).toFixed(1)} pictures a second over ${s.toFixed(0)} s, ${(ms / drawn).toFixed(0)} ms each, worst ${worst.toFixed(0)} ms`);
    };
  }, [running, hold, ready]);
  // settings changed while stopped: drawn again
  useEffect(() => {
    if (ready && !running) once(lastT.current).catch(failed);
  }, [spec]);
  // its size changed while stopped: drawn again
  const stopped = useRef(true);
  stopped.current = !running;
  useEffect(() => {
    if (!ready || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => stopped.current && once(lastT.current).catch(failed));
    ro.observe(ref.current);
    // the panel is scaled to the window, which the observer doesn't see: drawn at its new size once that has settled
    let timer = 0;
    const resized = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (stopped.current && ref.current && sizeOf(ref.current) !== ref.current.width) once(lastT.current).catch(failed);
      }, 300);
    };
    window.addEventListener('resize', resized);
    return () => {
      ro.disconnect();
      clearTimeout(timer);
      window.removeEventListener('resize', resized);
    };
  }, [ready]);
  return <canvas ref={ref} className={className} />;
}
