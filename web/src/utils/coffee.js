import shapesUrl from './coffeeShapes.png';
import latte1Url from './latte1.webp';
import latte2Url from './latte2.webp';
import { FAMILIES } from './brewEffects.js';
import { tryAgain } from './loadFile.js';

// The BREW effects drawn on a 2D canvas by background threads (2026-11-24); no WebGL, so nothing to compile.
// De'Longezzi Coffee (coffeeWorker.js), the owner's own sequence: the world map stands still, a coffee nebula swirls to the
// right, De'Longezzi stands still, swirl to the left, De'Longezzi, swirl to the right, the map again. coffeeShapes.png: how
// far each point is from the letters' edge (red) and the continents' (green).
const HOLD = 2; // s still
const SWIRL = 5; // s of swirl
const LOOP = 3 * (HOLD + SWIRL);
export const COFFEE_IDLE_T = 0; // the first picture at rest: the idle picture, and where a shot starts
const threads = () => Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));

// The effect's settings as the threads take them: each colour against the effect's own, so its own colours draw
// exactly as made.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const against = (hex, own) => {
  const o = rgb(own);
  return rgb(hex).map((v, i) => v / o[i]);
};
export function coffeeLook(family, q) {
  const own = FAMILIES[family].c;
  return {
    key: [q.c1, q.c2, q.c3].join(),
    dark: against(q.c1, own[0]),
    crema: against(q.c2, own[1]),
    cream: against(q.c3, own[2]),
    glow: q.glow,
    grain: q.grain,
  };
}

function coffeeState(time) {
  const s = time % LOOP;
  const leg = Math.floor(s / (HOLD + SWIRL));
  const t = s - leg * (HOLD + SWIRL) - HOLD; // into this swirl
  const part = (from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));
  const e = (from, to) => {
    const x = part(from, to);
    return x * x * x * (x * (6 * x - 15) + 10);
  };
  const q = (from, to) => {
    const x = part(from, to);
    return x * x * (3 - 2 * x);
  };
  const half = t > SWIRL / 2; // the shape changes inside the nebula
  return {
    D: leg === 1 ? 1 : -1, // left, else right
    A: q(0, 2.1) - q(2.8, SWIRL), // the twist
    C: e(0.9, 2.2) - e(2.9, 4.2), // how much is nebula
    X: leg === 0 ? Number(half) : leg === 1 ? 1 : Number(!half), // 0 the map, 1 the letters
    SP: 4 * Math.PI * e(0, SWIRL), // two whole turns
    T: s, // the stars' twinkle
  };
}

// Latte Art 1 and 2 (latteWorker.js): five designs each; one stands still, is twisted (the middle turns furthest) and
// untwists as the next. Their shapes, from the owner's picture, lie side by side in one small picture: 1 tulip, coffee bean,
// rosetta, clover, bear; 2 heart, daisy, moon, bunny, strawberry.
const ART_N = 5;
const ART_HOLD = 2.4;
const ART_MOVE = 6.5;
function latteState(time) {
  const s = time % (ART_N * (ART_HOLD + ART_MOVE));
  const leg = Math.floor(s / (ART_HOLD + ART_MOVE));
  const t = s - leg * (ART_HOLD + ART_MOVE) - ART_HOLD;
  const part = (from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));
  const q = (from, to) => {
    const x = part(from, to);
    return x * x * (3 - 2 * x);
  };
  const x = part(0, ART_MOVE);
  return {
    a: leg,
    b: (leg + 1) % ART_N,
    A: q(0, 2.9) - q(3.6, ART_MOVE), // the twist
    E: q(2.3, 4.2), // one design to the next
    SP: 4 * Math.PI * x * x * x * (x * (6 * x - 15) + 10), // two whole turns
    D: leg % 2 ? 1 : -1,
  };
}

// a picture's pixels (its red)
const loadPicture = (url, w, h) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      resolve((x, channel) => {
        const { data } = g.getImageData(x, 0, 256, 256);
        const out = new Uint8Array(65536);
        for (let i = 0; i < 65536; i++) out[i] = data[i * 4 + channel];
        return out;
      });
    };
    img.onerror = () => reject(new Error('its shapes did not load'));
    img.src = url;
  });

// how far inside its milk each point of a design is (1/16384 of the cup's radius), from the milk itself
const SIDE = 256;
function distances(milk) {
  const line = (f, n) => {
    const d = new Float64Array(n);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    let k = 0;
    z[0] = -1e20;
    z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s;
      do {
        const r = v[k];
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
      } while (s <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = 1e20;
    }
    for (let q = 0, i = 0; q < n; q++) {
      while (z[i + 1] < q) i++;
      d[q] = f[v[i]] + (q - v[i]) * (q - v[i]);
    }
    return d;
  };
  const spread = a => {
    const f = new Float64Array(SIDE);
    for (let x = 0; x < SIDE; x++) {
      for (let y = 0; y < SIDE; y++) f[y] = a[y * SIDE + x];
      const d = line(f, SIDE);
      for (let y = 0; y < SIDE; y++) a[y * SIDE + x] = d[y];
    }
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) f[x] = a[y * SIDE + x];
      const d = line(f, SIDE);
      for (let x = 0; x < SIDE; x++) a[y * SIDE + x] = d[x];
    }
  };
  const outer = new Float64Array(SIDE * SIDE);
  const inner = new Float64Array(SIDE * SIDE);
  for (let i = 0; i < SIDE * SIDE; i++) {
    const part = Math.min(1, Math.max(0, (milk[i] / 255 - 0.13) / 0.22));
    if (part <= 0) outer[i] = 1e6;
    else if (part >= 1) inner[i] = 1e6;
    else {
      const d = 0.5 - part;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  spread(outer);
  spread(inner);
  const out = new Int16Array(SIDE * SIDE);
  for (let i = 0; i < SIDE * SIDE; i++)
    out[i] = Math.max(-32767, Math.min(32767, Math.round((Math.sqrt(inner[i]) - Math.sqrt(outer[i])) * 128)));
  return out;
}
async function latteArt(url) {
  const get = await loadPicture(url, ART_N * SIDE, SIDE);
  const milk = Array.from({ length: ART_N }, (_, i) => get(i * SIDE, 0));
  const inside = [];
  for (const m of milk) {
    inside.push(distances(m));
    await new Promise(r => setTimeout(r)); // the page goes on in between
  }
  return { art: [...milk, ...inside] };
}

const latteThread = () => new Worker(new URL('./latteWorker.js', import.meta.url), { type: 'module' });
const DRAWN = {
  coffee: {
    thread: () => new Worker(new URL('./coffeeWorker.js', import.meta.url), { type: 'module' }),
    shapes: async () => {
      const get = await loadPicture(shapesUrl, SIDE, SIDE);
      return { sdf: { l: get(0, 0), m: get(0, 1) } };
    },
    state: coffeeState,
  },
  latte1: { thread: latteThread, shapes: () => latteArt(latte1Url), state: latteState },
  latte2: { thread: latteThread, shapes: () => latteArt(latte2Url), state: latteState },
};
const shapes = new Map(); // family -> promise
function loadShapes(family) {
  if (!shapes.has(family)) {
    shapes.set(
      family,
      DRAWN[family].shapes().catch(err => {
        shapes.delete(family); // asked again next time
        throw err;
      }),
    );
  }
  return shapes.get(family);
}

// The drawing threads: render(size, t) gives the rows of one picture; one at a time.
export async function makeCoffee(family, count = threads()) {
  const made = DRAWN[family];
  const parts = await loadShapes(family);
  const workers = [];
  let dead = false;
  let fail = () => {};
  const stop = () => {
    dead = true;
    workers.forEach(w => w.terminate());
    fail(new Error('stopped'));
  };
  try {
    await Promise.all(
      Array.from(
        { length: count },
        () =>
          new Promise((resolve, reject) => {
            const w = made.thread();
            workers.push(w);
            w.onmessage = resolve;
            w.onerror = ev => reject(new Error(ev.message || 'a drawing thread did not start'));
            w.postMessage(parts);
          }),
      ),
    );
  } catch (err) {
    stop();
    throw err;
  }
  let size = 0;
  const split = z => {
    size = z;
    // strips of equal work: the round's rows
    const upTo = [];
    let total = 0;
    for (let y = 0; y < z; y++) {
      const v = (2 * (y + 0.5)) / z - 1;
      total += Math.sqrt(Math.max(0, 1 - v * v)) + 0.05;
      upTo.push(total);
    }
    let y = 0;
    workers.forEach((w, i) => {
      const from = y;
      while (y < z && (i === count - 1 || upTo[y] < (total * (i + 1)) / count)) y++;
      w.postMessage({ size: z, y0: from, y1: y });
    });
  };
  const render = (z, t, look) =>
    new Promise((resolve, reject) => {
      if (dead) {
        reject(new Error('stopped'));
        return;
      }
      fail = reject;
      if (z !== size) split(z);
      let left = count;
      const rows = [];
      const u = { ...made.state(t), K: look };
      workers.forEach(w => {
        w.onmessage = ev => {
          rows.push(ev.data);
          left -= 1;
          if (!left) resolve(rows);
        };
        w.onerror = ev => reject(new Error(ev.message || 'a drawing thread stopped'));
        w.postMessage({ u });
      });
    });
  return { render, stop };
}

export function showCoffee(canvas, size, rows) {
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const g = canvas.getContext('2d');
  for (const r of rows) {
    const px = new Uint8ClampedArray(r.buf);
    if (px.length) g.putImageData(new ImageData(px, size, px.length / 4 / size), 0, r.y0);
  }
}

// The idle picture (a blob URL), drawn once for each look by one thread.
const stills = new Map();
export function coffeeStill(family, q, { size = 320 } = {}) {
  const look = coffeeLook(family, q);
  const id = `${family},${look.key},${look.glow},${look.grain},${size}`;
  if (!stills.has(id)) {
    const still = (async () => {
      const coffee = await tryAgain(() => makeCoffee(family, 1));
      const canvas = document.createElement('canvas');
      showCoffee(canvas, size, await coffee.render(size, COFFEE_IDLE_T, look));
      coffee.stop();
      return new Promise(resolve => {
        canvas.toBlob(blob => resolve(blob ? URL.createObjectURL(blob) : null), 'image/webp', 0.9);
      });
    })().catch(() => {
      stills.delete(id); // tried again next time
      return null;
    });
    stills.set(id, still);
  }
  return stills.get(id);
}
