// Debug log (PLAN_979.md #164, the owner: "make log on off slider", "put it in diagnostic"): one
// switch in Settings > Diagnostics, OFF by default, kept on the machine as the time it turns
// itself off (24 h after it was turned on; "if somebody forgets log can it have limit"). While it
// is on, every open page notes what kept going wrong (the theme list, pictures, saves, the
// connection, the scale) and how long things take, and sends its lines to the machine in one
// small batch every 30 s; the machine keeps the newest 750 to 1500 lines (/api/debug-log). Off: each
// note is one check and nothing else. Nothing secret is noted: addresses go without their query.
// (Build 967's PAGE lines, removed then, are not back: these go to their own file, only when on.)
import { signal } from '@preact/signals';

// the time (ms, this device's clock) the log turns itself off; 0 = off
export const debugUntil = signal(0);
export const debugOn = () => debugUntil.value > Date.now();

// Until the machine's settings have come, notes wait here (a page load's own timings come
// first); then they are kept if the log is on, dropped if not.
let known = false;
let queue = [];
const MAX_QUEUE = 200;

// From the machine's settings (/api/settings debugUntil), or the switch.
export function setDebugUntil(until) {
  debugUntil.value = Number(until) || 0;
  known = true;
  if (!debugOn()) queue = [];
  else if (queue.length) schedule();
}

// Which device a line came from: its kind and browser, and a short id of its own.
function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPad/.test(ua)
    ? 'iPad'
    : /iPhone/.test(ua)
      ? 'iPhone'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Other';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  let id = '';
  try {
    id = localStorage.getItem('delongezzi-debug-id') || '';
    if (!id) {
      id = Math.random().toString(36).slice(2, 5);
      localStorage.setItem('delongezzi-debug-id', id);
    }
  } catch {
    id = '?';
  }
  return `${os}-${browser}#${id}`;
}
const DEVICE = deviceName();

const two = n => String(n).padStart(2, '0');
function stamp() {
  const d = new Date();
  return (
    `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ` +
    `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`
  );
}

// One line for the log.
export function dbg(text) {
  // (the theme editor's preview never hears the machine's settings: its notes are never sent)
  if (known && !debugOn()) return;
  if (queue.length >= MAX_QUEUE) queue.shift();
  queue.push(`${stamp()} ${DEVICE} ${text}`);
  if (known) schedule();
}

let timer = null;
function schedule() {
  if (!timer) timer = setTimeout(flushDebug, 30000);
}

// Sends what is waiting now (also when the page is hidden or closed, and before Diagnostics
// shows the log).
export function flushDebug() {
  clearTimeout(timer);
  timer = null;
  if (!known || !debugOn() || !queue.length) return Promise.resolve();
  const body = new URLSearchParams({ lines: queue.join('\n') });
  queue = [];
  return fetch('/api/debug-log', { method: 'POST', body, keepalive: true }).catch(() => {});
}
document.addEventListener(
  'visibilitychange',
  () => document.visibilityState === 'hidden' && flushDebug(),
);
addEventListener('pagehide', () => flushDebug());

const path = url => {
  try {
    return new URL(url, location.href).pathname;
  } catch {
    return String(url).split('?')[0];
  }
};

// The page load's own times, once it has loaded.
addEventListener('load', () =>
  setTimeout(() => {
    const n = performance.getEntriesByType('navigation')[0];
    if (!n) return;
    dbg(
      // the screen's pixel ratio and size too (#185: how big the theme picture is really drawn)
      `page open ${location.pathname} ${innerWidth}x${innerHeight}, pixel ratio ${devicePixelRatio}, ` +
        `screen ${screen.width}x${screen.height}: ` +
        `html ${Math.round(n.responseEnd)} ms, ready ${Math.round(n.domContentLoadedEventEnd)} ms, ` +
        `loaded ${Math.round(n.loadEventEnd)} ms`,
    );
  }, 0),
);

// Every file and request (the owner, 2026-11-23: "enable loggging for every paramether so we see whats logging and
// for how long"; only with the Debug switch on, like every line here; the log's own sending left out), all in ms
// from the page's start: when it was asked for, how long it queued in the browser (all connections busy), how long
// the machine took to answer, how long the download took, its size and what asked for it. Over 3 s: SLOW.
const ms = v => Math.round(v);
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      if (e.name.includes('/api/debug-log')) continue;
      const queued = e.requestStart ? e.requestStart - e.startTime : 0;
      const answer = e.responseStart && e.requestStart ? e.responseStart - e.requestStart : 0;
      const download = e.responseStart ? e.responseEnd - e.responseStart : 0;
      dbg(
        `file ${path(e.name)} asked at ${ms(e.startTime)}, done at ${ms(e.responseEnd)} (${ms(e.duration)} ms: queued ${ms(queued)}, ` +
          `machine ${ms(answer)}, download ${ms(download)}), ${e.encodedBodySize || e.transferSize || 0} B, ${e.initiatorType}` +
          `${e.duration > 3000 ? ' SLOW' : ''}`,
      );
    }
  }).observe({ type: 'resource', buffered: true });
} catch {
  // an old browser: no file lines
}
// the first paint and first content, in ms from the page's start
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) dbg(`${e.name} at ${ms(e.startTime)}`);
  }).observe({ type: 'paint', buffered: true });
} catch {
  // an old browser: no paint lines
}

// Pages (index.jsx's Router): a page whose code has to load first says how long it took.
let routeStart = 0;
export function noteRouteStart() {
  routeStart = performance.now();
}
export function noteRouteShown(url) {
  if (!routeStart) return;
  dbg(`page ${path(url)} shown in ${Math.round(performance.now() - routeStart)} ms`);
  routeStart = 0;
}
export function noteRoute(url) {
  if (!routeStart) dbg(`page ${path(url)}`);
}

// Kept for their callers (index.jsx, ThemePicker.jsx, Holiday.jsx).
export function setNoteLink(_api) {}

export function pageNote(text) {
  dbg(text);
}

export function notePick(id) {
  dbg(`theme picked ${id}`);
}

export function noteShown(id) {
  dbg(`theme picture shown ${id} at ${Math.round(performance.now())} ms after page open`);
}
