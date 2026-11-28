import { signal } from '@preact/signals';
import { fetchWhenNotBusy } from './busyFetch.js';
import { loadFile } from './loadFile.js';
import { FAMILIES as GL_FAMILIES } from './brewFamilies.js';

// each family's details (no shader: brewFamilies.js, made from brewEffectsGL.js), and the ones drawn on a 2D canvas
// (utils/coffee.js): their own three colours, speed and glow (grain: the coffee's); never picked by Randomize or Surprise me
export const FAMILIES = {
  ...GL_FAMILIES,
  coffee: {
    name: "De'Longezzi Coffee",
    c: ['#0f0704', '#ed9e45', '#ffe6ad'], // dark coffee, crema, cream
    light: [0.3, 0.6, 0.85],
    canvas2d: true,
    grain: true,
  },
  latte1: {
    name: 'Latte Art 1',
    c: ['#803d09', '#be7020', '#f8eedd'], // darkest crema, crema, milk
    light: [0.25, 0.45, 0.9],
    canvas2d: true,
  },
  latte2: {
    name: 'Latte Art 2',
    c: ['#803d09', '#be7020', '#f8eedd'],
    light: [0.25, 0.45, 0.9],
    canvas2d: true,
  },
};
export const isCanvas2d = fx => fx?.kind === 'gen' && !!FAMILIES[fx.family]?.canvas2d;

// BREW effects (#209): drawn live by this device (WebGL), saved on the machine in one small file
// (/api/effects: {effects:[{id, name, kind:'gen', family, params} | {id, name, kind:'code', code}]}).
export const effectLibrary = signal({ effects: [] });
export const isEffectId = id => typeof id === 'string' && /^f[a-z]{10}$/.test(id);
const newId = () =>
  'f' + Array.from({ length: 10 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');

// The list and its version, or null when the machine is away or busy (then nothing is saved over it). Each
// save goes out with the version of the list it was made from (review B3; B13: not a shared variable that a
// background re-read could move on in between).
async function fetchEffects() {
  try {
    const r = await fetchWhenNotBusy('/api/effects', { tries: 20, delay: 500, init: { cache: 'no-store' } });
    if (!r.ok) return null;
    const j = await r.json();
    if (!Array.isArray(j.effects)) return null;
    return { list: j.effects, version: r.headers.get('X-Fx-Version') || '' };
  } catch {
    return null;
  }
}
export async function loadEffects() {
  const got = await fetchEffects();
  if (got) effectLibrary.value = { effects: got.list };
  return effectLibrary.value;
}
// One change at a time on this page (review B4). 409 (another device saved first, a save or a storage walk is
// on): read again and redo it, up to 6 times over ~10 s (review B16: a walk takes ~6 s).
let queue = Promise.resolve();
function change(fn) {
  const run = queue.then(async () => {
    for (let attempt = 1; ; attempt++) {
      const got = await fetchEffects();
      if (!got) throw new Error('the machine did not answer: nothing changed');
      const next = fn(got.list);
      const form = new FormData();
      form.append('file', new Blob([JSON.stringify({ effects: next })], { type: 'application/json' }), 'fx.json');
      const r = await fetch(`/api/effects?base=${encodeURIComponent(got.version)}`, { method: 'POST', body: form });
      if (r.ok) {
        effectLibrary.value = { effects: next };
        return;
      }
      if (r.status === 409 && attempt < 6) {
        await new Promise(resolve => setTimeout(resolve, 700 * attempt));
        continue;
      }
      throw new Error(
        r.status === 413 ? 'not enough room for more effects' : r.status === 409 ? 'the machine was busy: try again' : `save failed (${r.status})`,
      );
    }
  });
  queue = run.catch(() => {});
  return run;
}
export async function addEffect(fx) {
  const id = newId();
  await change(list => [...list, { ...fx, id, name: (fx.name || 'Effect').slice(0, 32) }]);
  return id;
}
export const updateEffect = fx => change(list => list.map(e => (e.id === fx.id ? { ...fx } : e)));
export const renameEffect = (id, name) => change(list => list.map(e => (e.id === id ? { ...e, name } : e)));
export const deleteEffect = id => change(list => list.filter(e => e.id !== id));

// One name, one effect (2026-11-24): a saved effect can't take the name of another saved one or of one in the
// generator's list (both are in the theme editor's menu). exceptId: the effect being saved or renamed.
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const nameTaken = (name, exceptId) =>
  Object.values(FAMILIES).some(f => sameName(f.name, name)) ||
  effectLibrary.value.effects.some(e => e.id !== exceptId && sameName(e.name || '', name));
// The name for one left empty: numbered when it is taken ("Wormhole 2").
export function freeName(base, exceptId) {
  if (!nameTaken(base, exceptId)) return base;
  for (let n = 2; ; n++) {
    const name = `${base.slice(0, 28)} ${n}`;
    if (!nameTaken(name, exceptId)) return name;
  }
}

export const CODE_TEMPLATE = `// One effect: the colour of each point of the round button.
// uv: -0.5 to 0.5 from the centre; t: seconds. Helpers: hash, noise, fbm, rot2, ang, PI, TAU;
// colours u_c1, u_c2, u_c3.
vec3 effect(vec2 uv, float t) {
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  float rings = 0.5 + 0.5 * sin(30.0 * r - t * 4.0 + 3.0 * sin(a * 3.0 + t));
  return mix(u_c1, u_c2, rings) * (1.0 - smoothstep(0.1, 0.5, r));
}`;
const CODE_PARAMS = { c1: '#ff7a18', c2: '#ffd36b', c3: '#3a1c71', sym: 8, zoom: 1, glow: 1, speed: 1, seed: 0 };

// An effect's settings with the defaults filled in, kept in range (review B32: settings from a backup or another
// page, a 3-digit colour or a count of 0, could make NaN in the shader: a black effect).
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
export function paramsOf(fx) {
  const f = fx.kind === 'code' ? null : FAMILIES[fx.family] || FAMILIES.wormhole;
  const base = f
    ? { c1: f.c[0], c2: f.c[1], c3: f.c[2], sym: f.sym ? f.sym[2] : 8, zoom: 1, glow: 1, speed: 1, seed: 0 }
    : CODE_PARAMS;
  const q = { ...base, ...(fx.params || {}) };
  for (const k of ['c1', 'c2', 'c3']) if (!HEX.test(String(q[k]))) q[k] = base[k];
  q.speed = clamp(q.speed, 0.1, 3, 1);
  q.zoom = clamp(q.zoom, 0.3, 3, 1);
  q.glow = clamp(q.glow, 0, 3, 1);
  q.seed = clamp(q.seed, 0, 1000, 0);
  q.sym = f?.sym ? Math.round(clamp(q.sym, f.sym[0], f.sym[1], f.sym[2])) : clamp(q.sym, 1, 64, 8);
  if (f?.grain) q.grain = clamp(q.grain, 0.3, 1.6, 1);
  return q;
}

function hslHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h * 12) % 12;
    return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
// A random generated effect (the generator's Randomize, and Surprise me): a family, colours that go
// together (close, opposite or three apart), its count, speed, zoom, glow and noise seed.
export function randomEffect() {
  const keys = Object.keys(GL_FAMILIES);
  const family = keys[Math.floor(Math.random() * keys.length)];
  const f = FAMILIES[family];
  const h = Math.random();
  const scheme = Math.floor(Math.random() * 3);
  const hues = [h, h + [0.08, 0.5, 0.333][scheme], h + [0.16, 0.08, 0.666][scheme]].map(x => x % 1);
  const [c1, c2, c3] = hues.map((x, i) => hslHex(x, f.light[i] > 0.9 || f.light[i] < 0.1 ? 0.25 : 0.85, f.light[i]));
  const r2 = (lo, hi) => Math.round((lo + Math.random() * (hi - lo)) * 100) / 100;
  const params = { c1, c2, c3, speed: r2(0.6, 1.5), zoom: r2(0.9, 1.15), glow: r2(0.85, 1.25), seed: Math.floor(Math.random() * 100) };
  if (f.sym) params.sym = f.sym[0] + Math.floor(Math.random() * (f.sym[1] - f.sym[0] + 1));
  return { kind: 'gen', family, name: f.name, params };
}

// The shaders and their drawing load only when an effect is drawn (2026-11-23: in the startup file they cost
// every page load about 27 KB before the splash)
export const loadEffectGL = () => loadFile(() => import('./brewEffectsGL.js'));
export const loadEffect2d = () => loadFile(() => import('./coffee.js'));
export const effectStill = (fx, opts) =>
  isCanvas2d(fx)
    ? loadEffect2d().then(m => m.coffeeStill(fx.family, paramsOf(fx)))
    : loadEffectGL().then(m => m.effectStill(fx, opts));

// A saved effect as it may come from a backup file: a known kind, an effect id, sane sizes.
export const validEffect = e =>
  e && isEffectId(e.id) && typeof e.name === 'string' && e.name.length <= 32 &&
  ((e.kind === 'gen' && FAMILIES[e.family]) || (e.kind === 'code' && typeof e.code === 'string' && e.code.length <= 8000));
// A restore: each backup effect added, or put in place of the one with its id.
export const mergeEffects = list =>
  change(cur => [...cur.filter(e => !list.some(n => n.id === e.id)), ...list]);

// #219: a theme's pick straight from the generator's list (the theme editor's "All effects" group):
// 'fam:' + the family's key, drawn with the family's own colours; nothing is saved to the effects list.
// A key this page doesn't know (a backup from newer firmware) is no pick: the theme falls back to the default.
export const isFamId = id =>
  typeof id === 'string' && id.startsWith('fam:') && Object.prototype.hasOwnProperty.call(FAMILIES, id.slice(4));
const famSpecs = new Map(); // one object per pick, so the BREW button's canvas keeps it
export function famSpec(id) {
  if (!isFamId(id)) return null;
  if (!famSpecs.has(id)) famSpecs.set(id, { id, kind: 'gen', family: id.slice(4), name: FAMILIES[id.slice(4)].name, params: {} });
  return famSpecs.get(id);
}
