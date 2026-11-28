import { signal } from '@preact/signals';
import { fetchVideoList } from './brewVideos.js';
import { mergeEffects, validEffect } from './brewEffects.js';
import { dbg } from './pageLog.js';
import { canvasToPicture } from './pictureEncode.js';
import { fetchWhenNotBusy } from './busyFetch.js';

// Custom themes (docs/MULTI_SHAPE_PLAN.txt): made in Settings > Web Settings > Custom
// Themes from one picture on the 16:10 template, kept on the machine (/api/custom-themes),
// shown like a holiday (picked by hand or on their own dates) on the Western layout
// (customTheme.css, utils/customThemeFit.js).

// [{ id, name, neon, glow, clock, when, fit, bars, nudge, tag }]
export const customThemes = signal([]);
export const customStorage = signal({ free: 0, total: 0 });
// The machine's list has come at least once: an empty list alone can't tell "not here yet" from
// "no themes" (utils/panelTheme.js shows the remembered panel only while it hasn't).
export const customThemesLoaded = signal(false);

// "u" + lowercase letters, up to 16: the machine keeps it as holidayMode like a holiday id.
export const isCustomId = id => typeof id === 'string' && /^u[a-z]{1,15}$/.test(id);

// Template V2 (TEMPLATE_V2_972_UPDATED.md): a theme made for the one-page panel says
// fit: { template: 'v2' } in its meta; '16:10' or no fit is V1, the master layout.
export const isPanelTheme = t => t?.fit?.template === 'v2';

// An id from a name, not taken yet: "Pizza Friday!" -> "upizzafriday", then "upizzafridayb" ...
export function idFromName(name, taken = []) {
  const base = ('u' + name.toLowerCase().replace(/[^a-z]+/g, '')).slice(0, 15) || 'utheme';
  const id = base.length > 1 ? base : 'utheme';
  if (!taken.includes(id)) return id;
  for (const c of 'bcdefghijklmnopqrstuvwxyz') {
    const next = id.slice(0, 15) + c;
    if (!taken.includes(next)) return next;
  }
  return id;
}

// The themes being edited in Settings register their saves here, so the page's own Save Settings /
// Save & Restart saves them too (one Save for everything). A set: the regular and the Permanent
// list can each have one open (REVIEW_980.md R5-23: one slot, and closing one dropped the other).
export const pendingThemeSaves = new Set();

// One read at a time per page (#179): a restore's change events started many at once.
let listLoading = null;
// The picked theme's settings alone, before the whole list (2026-11-23: the list, 68 themes and 89 KB, held back
// the panel and its picture): GET /custom/<id>/meta.json, its picture's tag in X-Theme-Tag. null until it came or
// when it can't (an older machine: 404; busy): then the list as before.
export const earlyTheme = signal(null);
const earlyAsked = new Set();
export async function fetchEarlyTheme(id) {
  if (!isCustomId(id) || earlyAsked.has(id)) return;
  earlyAsked.add(id);
  try {
    const r = await fetch(`/custom/${id}/meta.json`, { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return;
    const meta = await r.json();
    if (meta && typeof meta === 'object') earlyTheme.value = { ...meta, id, tag: r.headers.get('X-Theme-Tag') || '' };
  } catch {
    // the list as before
  }
}

export function loadCustomThemes() {
  if (!listLoading) listLoading = readCustomThemes().finally(() => (listLoading = null));
  return listLoading;
}

// While the machine is busy re-reading its themes (503, e.g. ~2 min after a restore) or away for
// a moment, the page asks again every 2 s, up to 3 minutes (#179, the owner: "all gone" after a
// restore: the page gave up after 15 s and showed an empty list while the machine had all 65).
async function readCustomThemes() {
  // the debug log (#164): every read, how it went and how long it took
  const t0 = performance.now();
  const took = () => Math.round(performance.now() - t0);
  const shown = () => customThemes.value.length;
  let busy = 0;
  let status = 0;
  let size = 0;
  for (;;) {
    let again = false;
    try {
      const r = await fetch('/api/custom-themes', { cache: 'no-store' });
      status = r.status;
      if (r.status === 503) {
        busy++;
        again = true;
      } else if (!r.ok) {
        dbg(`theme list FAILED status ${status} after ${took()} ms, busy ${busy}x; ${shown()} on screen`);
        return;
      } else {
        const text = await r.text();
        size = text.length;
        const j = JSON.parse(text);
        customThemes.value = Array.isArray(j.themes) ? j.themes : [];
        customStorage.value = { free: j.free || 0, total: j.total || 0 };
        customThemesLoaded.value = true;
        dbg(`theme list ${shown() ? 'ok' : 'EMPTY'}: ${shown()} themes, ${size} B, ${took()} ms, busy ${busy}x`);
        return;
      }
    } catch (e) {
      // the machine away for a moment (a restart, Wi-Fi): asked again too
      dbg(`theme list try failed ${e?.message || e} (status ${status}, ${size} B) after ${took()} ms`);
      again = true;
    }
    if (!again || took() > 180000) {
      dbg(`theme list gave up after ${took()} ms, busy ${busy}x; ${shown()} on screen`);
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

// The picture as WebP (JPEG where a browser can't make WebP, e.g. Safari), at most
// 1587 px wide (the 16:10 template's size): the machine does no picture work.
// quality 0.35: painted pictures lose nothing visible at screen size, and it is ~60% smaller than 0.88
// (Beach 605 -> 242 KB, Matrix 328 -> 124 KB; same in Chrome and Firefox).
// A picture taller than twice that width is made smaller too (REVIEW_980.md R3-6: only the width
// was capped, so a very long screenshot stayed huge); a theme picture (landscape) never gets near
// it. And one over the machine's 1 MB per picture is said here, not as an upload's "400".
const MAX_PICTURE_HEIGHT = 2 * 1587;
const PICTURE_MAX_BYTES = 1024 * 1024; // the machine's limit (HOLIDAY_FILE_MAX_BYTES)
export async function shrinkPicture(file, maxWidth = 1587, quality = 0.35) {
  const img = await createImageBitmap(file);
  let out = file;
  try {
    const scale = Math.min(1, maxWidth / img.width, MAX_PICTURE_HEIGHT / img.height);
    // A WebP already at size goes up exactly as it is when it is under 150 KB (PLAN_979.md #184, the
    // owner: tank.webp, 113 KB, was re-encoded at 0.35 to 104 KB and lost its quality for 9 KB), or
    // when it is smaller than the browser's own (a desktop encoder packs tighter, e.g. Christmas
    // 140 KB vs 156 KB).
    const atSize = file.type === 'image/webp' && scale === 1;
    if (!(atSize && file.size < 150 * 1024)) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const made = await canvasToPicture(canvas, quality);
      out = atSize && file.size < made.size ? file : made;
    }
  } finally {
    img.close(); // its decoded pixels go now, not at some garbage collection (R3-7)
  }
  if (out.size > PICTURE_MAX_BYTES) {
    throw new Error(
      `The picture is ${(out.size / 1048576).toFixed(1)} MB even made smaller; the machine takes up to 1 MB. Use a smaller or simpler picture.`,
    );
  }
  return out;
}

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', body });
  if (!r.ok) throw new Error(`${url.split('?')[0]}: ${r.status}`);
}

// The picture upload, reporting how much has gone up (0-100), which fetch can't.
function postWithProgress(url, body, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = e => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`${url.split('?')[0]}: ${xhr.status}`));
    xhr.onerror = () => reject(new Error(`${url.split('?')[0]}: upload failed`));
    xhr.send(body);
  });
}

// Saves a theme: the picture (when a new one is given; onProgress hears 0-100 while it goes up),
// then its settings.
// The theme picker's small copy of a picture (240 x 150, about 10 KB).
export async function makeThumb(picture) {
  const img = await createImageBitmap(picture);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 150;
    canvas.getContext('2d').drawImage(img, 0, 0, 240, 150);
    return await canvasToPicture(canvas, 0.7);
  } finally {
    img.close(); // (R3-7)
  }
}

async function postThumb(id, blob) {
  const form = new FormData();
  form.append('file', blob, 'thumb.webp');
  await post(`/api/custom-theme-file?id=${id}&name=thumb`, form);
}

export async function uploadThumb(id, picture) {
  await postThumb(id, await makeThumb(picture));
}

// waitThumb: wait for the small picture too (a restore, PLAN_979.md #171: the next theme's
// picture went up while this one's small picture still was; the machine takes one picture upload
// at a time, refused both with 400, and the restore stopped). A normal save doesn't wait.
// reload: false: the list isn't read again after this save (a restore reads it once at the end,
// #174: 65 re-reads each waited out ~25 s of "busy" while the machine kept re-reading its themes)
export async function saveCustomTheme(
  id,
  meta,
  picture,
  onProgress = () => {},
  { waitThumb = false, reload = true } = {},
) {
  // the debug log (#164): each save's result
  const t0 = performance.now();
  try {
    const { after, made } = await saveTheme(id, meta, picture, onProgress, reload);
    let thumbOk = null; // null: not waited for, or no picture
    if (waitThumb) {
      thumbOk = await after;
      // A restore (REVIEW_980.md R3-4): a refused small picture is tried again, twice (2 s, then
      // 4 s later); before, it was only noted and the theme counted as done without it.
      for (let attempt = 2; thumbOk === false && attempt <= 3; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 2000 * (attempt - 1)));
        thumbOk = await made.then(blob => postThumb(id, blob)).then(
          () => true,
          e => {
            dbg(`theme small picture try ${attempt} FAILED ${id}: ${e?.message || e}`);
            return false;
          },
        );
      }
    }
    dbg(`theme saved ${id}${picture ? ' with picture' : ''} in ${Math.round(performance.now() - t0)} ms`);
    return { thumbOk };
  } catch (e) {
    dbg(`theme save FAILED ${id}: ${e?.message || e} after ${Math.round(performance.now() - t0)} ms`);
    throw e;
  }
}

async function saveTheme(id, meta, picture, onProgress, reload = true) {
  if (picture) {
    const form = new FormData();
    form.append('file', picture, 'page.webp');
    await postWithProgress(`/api/custom-theme-file?id=${id}`, form, onProgress);
  }
  const form = new URLSearchParams();
  form.append('meta', JSON.stringify(meta));
  await post(`/api/custom-theme-meta?id=${id}`, form);
  // Done for the user now: this page shows the saved theme at once, while the machine re-reads its
  // themes (a few seconds) and the picker's small picture goes up in the background.
  const old = customThemes.value.find(t => t.id === id);
  customThemes.value = [
    ...customThemes.value.filter(t => t.id !== id),
    { ...old, ...meta, id, tag: picture ? `"saved-${Date.now()}"` : old?.tag },
  ];
  // true / false: the small picture went up or was refused (only noted on a normal save: the list
  // shows the full picture instead, #174); null: no new picture. Made once: a restore's retries send
  // the same one again (REVIEW_980.md R5-8: each made it again from the full picture).
  const made = picture ? makeThumb(picture) : null;
  const after = made
    ? made.then(blob => postThumb(id, blob)).then(
        () => true,
        e => {
          dbg(`theme small picture FAILED ${id}: ${e?.message || e}`);
          return false;
        },
      )
    : Promise.resolve(null);
  if (reload) after.then(() => loadCustomThemes());
  return { after, made }; // in an object: an async function would wait for a returned promise itself
}

// Backup of every custom theme in one file (Settings > Custom Themes): each theme's settings
// and its picture (base64). The settings file and the new-board file don't hold them; the
// full 16 MB backup does, as part of the storage.
const toBase64 = async r => {
  const bytes = new Uint8Array(await r.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fromBase64 = (b64, type) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
};

// A file for the backup (REVIEW_980.md R3-1): the machine answers "busy" (503) while it sends
// something else or re-reads its lists, and the backup used to skip such a theme without a word.
// Now it asks again every second (up to 15 times), and a fetch error (Wi-Fi) twice more.
function fetchForBackup(url) {
  return fetchWhenNotBusy(url, { tries: 15, delay: 1000, errors: 2, init: { cache: 'no-store' } });
}

// One file for the backup, read to the end (REVIEW_980.md R5-3): asked again while the machine is
// busy (fetchForBackup), and fetched again (twice, a second apart) when the connection drops before
// all of it is in: a dropped download used to fail the whole backup. No b64: not sent.
async function downloadForBackup(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetchForBackup(url);
      if (!r.ok) return { status: r.status };
      return { b64: await toBase64(r), type: r.headers.get('content-type') };
    } catch (e) {
      if (attempt >= 3) return { status: 0, error: e?.message || String(e) };
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

// Returns what went in and, by name, what the machine still didn't send (said on screen, not skipped
// silently).
// onStep says how far it is ("Backing up theme 12 of 65: Aquarium", REVIEW_980.md R5-5).
export async function exportCustomThemes(onStep = () => {}) {
  await loadCustomThemes();
  const themes = [];
  const missing = [];
  const list = customThemes.value;
  for (const [i, { id, tag, ...meta }] of list.entries()) {
    onStep(`Backing up theme ${i + 1} of ${list.length}: ${meta.name || id}`);
    const got = await downloadForBackup(`/custom/${id}/page.webp`);
    if (!got.b64) {
      missing.push(meta.name || id);
      dbg(`backup: theme ${id} not sent (${got.status || got.error || 'no answer'})`);
      continue;
    }
    themes.push({ id, meta, picture: got.b64 });
  }
  // the brew button video library too (Settings > Pictures), so a restore brings the themes' videos
  // back; its list asked for up to 3 times (R5-2: a list not read meant "no videos" without a word)
  const videos = [];
  let lib = null;
  for (let i = 0; i < 3 && !lib; i++) {
    if (i) await new Promise(resolve => setTimeout(resolve, 2000));
    lib = await fetchVideoList();
  }
  if (!lib) {
    missing.push('every brew button video');
    dbg('backup: video list not sent');
  }
  const vids = lib?.videos || [];
  for (const [j, v] of vids.entries()) {
    onStep(`Backing up video ${j + 1} of ${vids.length}: ${v.name || v.id}`);
    const [video, still] = await Promise.all([
      downloadForBackup(`/vid/${v.id}/video`),
      downloadForBackup(`/vid/${v.id}/still`),
    ]);
    if (!video.b64 || !still.b64) {
      missing.push(`video ${v.name || v.id}`);
      dbg(`backup: video ${v.id} not sent (${video.status ?? video.error ?? 'ok'} / ${still.status ?? still.error ?? 'ok'})`);
      continue;
    }
    videos.push({ id: v.id, name: v.name, type: video.type, once: !!v.once, video: video.b64, still: still.b64 });
  }
  // the effects too (#209), asked up to 3 times like the video list
  let fxList = null;
  for (let i = 0; i < 3 && !fxList; i++) {
    if (i) await new Promise(resolve => setTimeout(resolve, 2000));
    const r = await fetch('/api/effects', { cache: 'no-store' }).catch(() => null);
    fxList = r?.ok ? (await r.json().catch(() => ({}))).effects : null;
  }
  if (!Array.isArray(fxList)) {
    missing.push('every brew button effect');
    dbg('backup: effect list not sent');
  }
  const effects = Array.isArray(fxList) ? fxList : [];
  const blob = new Blob(
    [JSON.stringify({ format: 'delongezzi-custom-themes', version: 3, themes, videos, effects })],
    { type: 'application/json' },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `delongezzi-custom-themes-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return { themes: themes.length, videos: videos.length, effects: effects.length, missing };
}

// Restores a backup file: every theme in it is saved again (an existing one with the same id
// is replaced). Returns how many were restored, and the names of any whose small picture the
// machine kept refusing ({ done, noThumb }).
// Each step tried up to 3 times (2 s, then 4 s apart) before the restore stops (#176); onStep
// says what is happening ("Restoring theme 12 of 65: Aquarium", "Retrying ... (try 2 of 3)").
async function withRetry(what, onStep, run) {
  for (let attempt = 1; ; attempt++) {
    onStep(attempt === 1 ? `Restoring ${what}` : `Retrying ${what} (try ${attempt} of 3)`);
    try {
      return await run();
    } catch (e) {
      dbg(`restore ${what}: try ${attempt} failed: ${e?.message || e}`);
      if (attempt === 3) throw new Error(`${what}: ${e?.message || e}`);
      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
}

export async function importCustomThemes(file, onStep = () => {}) {
  const data = JSON.parse(await file.text());
  if (data?.format !== 'delongezzi-custom-themes' || !Array.isArray(data.themes)) {
    throw new Error('not a DeLongezzi custom themes backup');
  }
  let done = 0;
  const noThumb = []; // restored, but the small picture still refused after 3 tries (R3-4)
  const themes = data.themes.filter(t => isCustomId(t.id) && typeof t.picture === 'string' && t.meta);
  try {
    for (const [i, t] of themes.entries()) {
      const { thumbOk } = await withRetry(`theme ${i + 1} of ${themes.length}: ${t.meta.name || t.id}`, onStep, () =>
        saveCustomTheme(t.id, t.meta, fromBase64(t.picture, 'image/webp'), undefined, {
          waitThumb: true,
          reload: false,
        }),
      );
      if (thumbOk === false) noThumb.push(t.meta.name || t.id);
      done++;
    }
    // videos (backups since version 2): the same ids, so the themes' picks still match
    const videos = (Array.isArray(data.videos) ? data.videos : []).filter(
      v => /^v[a-z]{1,15}$/.test(v.id) && typeof v.video === 'string' && typeof v.still === 'string',
    );
    for (const [j, v] of videos.entries()) {
      await withRetry(`video ${j + 1} of ${videos.length}: ${v.name || v.id}`, onStep, () => restoreVideo(v));
    }
    // effects (backups since version 3, #209): the same ids, so the themes' picks still match
    const effects = (Array.isArray(data.effects) ? data.effects : []).filter(validEffect);
    if (effects.length)
      await withRetry(`${effects.length} brew button effect${effects.length === 1 ? '' : 's'}`, onStep, () =>
        mergeEffects(effects),
      );
  } catch (e) {
    // a restore that stops says what did go in (REVIEW_980.md R5-6)
    e.done = done;
    e.noThumb = noThumb;
    throw e;
  }
  onStep('Reading the restored themes…');
  await loadCustomThemes(); // once, at the end (#174)
  return { done, noThumb };
}

async function restoreVideo(v) {
  const send = async (part, blob) => {
    const form = new FormData();
    form.append('file', blob, part);
    const r = await fetch(`/api/video-file?id=${v.id}&part=${part}`, { method: 'POST', body: form });
    if (!r.ok)
      throw new Error(r.status === 413 ? "not enough video space for the backup's videos" : `video: ${r.status}`);
  };
  await send('video', fromBase64(v.video, v.type || 'video/mp4'));
  await send('still', fromBase64(v.still, 'image/webp'));
  await fetch(`/api/video-name?id=${v.id}`, {
    method: 'POST',
    body: new URLSearchParams({ name: v.name || 'Video' }),
  });
  if (v.once)
    await fetch(`/api/video-loop?id=${v.id}`, { method: 'POST', body: new URLSearchParams({ loop: '0' }) });
}

export async function deleteCustomTheme(id) {
  await post(`/api/custom-theme-delete?id=${id}`, new URLSearchParams());
  await loadCustomThemes();
}
