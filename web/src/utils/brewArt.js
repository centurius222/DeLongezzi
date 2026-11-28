import { computed, effect, signal } from '@preact/signals';
import { activeHoliday } from './holidays.js';
import { customThemes, isCustomId } from './customThemes.js';
import { fetchVideoList } from './brewVideos.js';
import { panelTheme } from './panelTheme.js';
import { fetchWhenNotBusy } from './busyFetch.js';
import { effectLibrary, effectStill, famSpec, isEffectId, isFamId, loadEffects, randomEffect } from './brewEffects.js';
import { packPictureDue, packPictureUrl } from './packPicture.js';
import { dbg } from './pageLog.js';

// Custom brew-button art (Settings > Pictures > Brew Button Videos, user 2026-09-24 / 2026-10-02):
// a still for idle and a video (MP4, or animated WebP/GIF) that loops while brewing, from the
// video library (utils/brewVideos.js). Which one: the active custom theme's own pick, else the
// Settings choice (one video, or another each shot when shuffling). Each is loaded once and kept
// for the page's lifetime: the small still first, the video ANIM_DELAY_MS later, so it is not
// part of the page-load burst. With none picked the button keeps exactly today's look. Settings
// calls resetBrewArt() after a save or an upload so the button picks up the change.
const ANIM_DELAY_MS = 3000;
// the theme's picture shown or none on its way (Holiday.jsx), or `ms` passed
const pictureReady = () => !packPictureDue.value || !!packPictureUrl.value;
const pictureShown = ms =>
  new Promise(resolve => {
    if (pictureReady()) return resolve();
    const t = setTimeout(done, ms);
    const stop = effect(() => {
      if (pictureReady()) done();
    });
    function done() {
      clearTimeout(t);
      setTimeout(() => stop());
      resolve();
    }
  });

const state = signal(null); // { numColor, numOpacity, numSize, video, mode, videos: [{id, tag}] }
const shuffleId = signal('');
let shuffleNext = '';
let statePromise = null;
const arts = new Map(); // id -> { still, anim, video, videoUrl }
const stills = new Map(); // id -> promise
const anims = new Map(); // id -> promise
// A video still downloading for a theme that was left stops (user 2026-10-18): the machine sends
// one file at a time per device, and the next theme's picture waited behind the last theme's
// video (933 log: up to 3.5 s on the tablet). Picked again, it loads again.
const animAborts = new Map(); // id -> AbortController while its video downloads
const animHolds = new Map(); // id -> brew buttons showing it now

// Surprise me (#209): a new random effect at each shot, never saved. Its id changes with it
// ('fsurprise' + a count) so the BREW button's art follows (useBrewArt keys on the id); the next one
// is made a shot ahead, its still drawn already, so a shot never starts on a blank button.
let surpriseN = 0;
let surpriseNext = '';
let surpriseAt = 0; // when it last moved on (one advance per shot)
const surpriseSpecs = new Map(); // id -> effect
const surpriseId = signal('');
const isSurprise = id => typeof id === 'string' && id.startsWith('fsurprise');
const isFx = id => isEffectId(id) || isSurprise(id) || isFamId(id); // #219: 'fam:' picks
const specOf = id => surpriseSpecs.get(id) || effectLibrary.value.effects.find(e => e.id === id) || famSpec(id);
function makeSurprise() {
  surpriseN += 1;
  const id = `fsurprise${surpriseN}`;
  surpriseSpecs.set(id, randomEffect());
  loadBrewStill(id); // drawn now, ready when its shot starts
  return id;
}
function nextSurprise() {
  const before = surpriseId.value;
  surpriseId.value = surpriseNext || makeSurprise();
  surpriseNext = makeSurprise();
  // keep the one on screen (frozen after its shot), this shot's and the next; the rest go
  for (const id of [...surpriseSpecs.keys()]) {
    if (id === before || id === surpriseId.value || id === surpriseNext) continue;
    surpriseSpecs.delete(id);
    const a = arts.get(id);
    if (a?.still) URL.revokeObjectURL(a.still);
    arts.delete(id);
    stills.delete(id);
  }
}

function pickOther(ids, not) {
  const pool = ids.filter(id => id !== not);
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : ids[0] || '';
}

export function loadBrewState() {
  if (!statePromise) {
    statePromise = Promise.all([
      fetch('/api/settings', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null),
      fetchVideoList(),
      loadEffects(), // #209: the saved effects (one small file)
    ]).then(([got, list]) => {
      // a read that failed keeps what is shown (REVIEW_980.md R3-3): one "busy" answer or a Wi-Fi
      // blip used to reset the brew button to no video and white numbers until the next minute
      if ((!got || !list) && state.value) {
        statePromise = null; // the next call asks again
        return state.value;
      }
      const s = got || {};
      const lib = list || { videos: [] };
      const videos = (lib.videos || []).map(v => ({ id: v.id, tag: v.tag || '', once: !!v.once }));
      state.value = {
        // The seconds' colour, opacity and size over the art (Settings > Brew Button Numbers).
        numColor: s.brewNumColor || '#ffffff',
        numOpacity: (s.brewNumOpacity ?? 60) / 100,
        numSize: (s.brewNumSize ?? 100) / 100,
        video: s.brewVideo || '',
        mode: ['shuffle', 'surprise'].includes(s.brewVideoMode) ? s.brewVideoMode : 'fixed', // #209: surprise
        videos,
      };
      const ids = videos.map(v => v.id);
      // Shuffling keeps its video and the next one across re-reads (REVIEW_980.md R3-5: each
      // re-read, once a minute and on every return to the page, picked a new next one and
      // downloaded it, so a tablet left open slowly downloaded every video into memory); new
      // picks only for one that left the library.
      if (!ids.includes(shuffleId.value)) shuffleId.value = pickOther(ids, '');
      if (!ids.includes(shuffleNext) || (shuffleNext === shuffleId.value && ids.length > 1))
        shuffleNext = pickOther(ids, shuffleId.value);
      // shuffling: the next shot's video comes a little after the page has settled (once: a re-read
      // asks for it again only if it isn't loaded or loading)
      if (state.value.mode === 'shuffle' && !anims.has(shuffleNext))
        setTimeout(() => loadBrewAnim(shuffleNext), 10000);
      if (!surpriseId.value) nextSurprise(); // #209: an idle still for Surprise me before the first shot
      return state.value;
    });
  }
  return statePromise;
}

// The video the brew button shows now: '' = none (the plain button).
export const brewVideoId = computed(() => {
  const st = state.value;
  if (!st) return '';
  const ids = st.videos.map(v => v.id).concat(effectLibrary.value.effects.map(e => e.id)); // #209: effects
  const hol = activeHoliday.value;
  // Template V2: until the machine's list has come, the panel's remembered theme, so BREW shows
  // that theme's video at once, not Settings' default first
  const theme =
    (isCustomId(hol) ? customThemes.value.find(t => t.id === hol) : null) || panelTheme.value;
  const choice = theme?.brewVideo;
  // Original cup, or a V2 theme's None (nothing on BREW): no video
  if (choice === 'none' || choice === 'blank') return '';
  if (choice === 'surprise') return surpriseId.value; // #209
  if (choice && ids.includes(choice)) return choice; // a deleted video: the theme falls back to the default
  if (isFamId(choice)) return choice; // #219: an effect from the generator's list (built in, never deleted)
  if (st.mode === 'shuffle') return shuffleId.value;
  if (st.mode === 'surprise') return surpriseId.value; // #209
  return ids.includes(st.video) ? st.video : '';
});

// The brew button's video plays once and holds its last frame, instead of looping.
export const brewVideoOnce = computed(() => {
  const id = brewVideoId.value;
  return !!state.value?.videos.find(v => v.id === id)?.once;
});

// The seconds' colour, opacity and size (Settings > Brew Button Numbers), over a video or
// picture and over the Original cup alike (user 2026-10-08).
export const brewNumStyle = computed(() => {
  const st = state.value;
  return st
    ? { color: st.numColor, opacity: st.numOpacity, transform: `scale(${st.numSize})` }
    : {};
});

const tagOf = id => state.value?.videos.find(v => v.id === id)?.tag || '';

export function getBrewArt(id) {
  const a = id && arts.get(id);
  if (!a || !a.still || !state.value) return null;
  const { numColor, numOpacity, numSize } = state.value;
  return { ...a, numColor, numOpacity, numSize };
}

// The machine turns pictures and videos away with 503 while it is busy (2026-10-16): ask again
// every 1 s, up to 10 times, instead of giving up until the next page load.
function fetchBusy(url, signal) {
  return fetchWhenNotBusy(url, { tries: 10, delay: 1000, init: { signal } });
}

// A brew button shows this video now / no longer: with no button left showing it, its download
// stops (while shuffling, the shuffle's next video is left to load).
export function holdBrewAnim(id) {
  if (id) animHolds.set(id, (animHolds.get(id) || 0) + 1);
}

export function releaseBrewAnim(id) {
  if (!id) return;
  const n = (animHolds.get(id) || 0) - 1;
  if (n > 0) {
    animHolds.set(id, n);
    return;
  }
  animHolds.delete(id);
  // The shuffle's next video goes on loading only while shuffling: the next one is picked in every mode
  // (loadBrewState), so with a fixed video a left theme's video that it happened to be went on downloading
  // next to the new theme's picture (2026-11-23).
  const mode = state.value?.mode;
  const keep = id === shuffleNext && mode === 'shuffle';
  const ctl = animAborts.get(id);
  if (ctl && !ctl.signal.aborted)
    dbg(`BREW video ${id} left (${mode}, shuffle's next ${shuffleNext || 'none'}): ${keep ? 'its download goes on' : 'its download stopped'}`);
  if (!keep) ctl?.abort();
}

// An effect whose files did not come: forgotten, and asked for again 10 s later while a button shows it, at most 6
// times (2026-11-24: one dropped file left BREW with only its words until the page was opened again).
const stillTries = new Map();
function stillMissed(id) {
  stills.delete(id);
  const tries = (stillTries.get(id) || 0) + 1;
  stillTries.set(id, tries);
  if (tries > 6) return;
  setTimeout(() => {
    if (!arts.has(id) && animHolds.get(id)) brewArtGen.value += 1;
  }, 10000);
}

export function loadBrewStill(id) {
  if (!id) return Promise.resolve(null);
  if (!stills.has(id)) {
    stills.set(
      id,
      (async () => {
        // the theme picture first (2026-11-23, the owner: "effects are still arriving before background
        // image"): an effect's still is drawn, a video's downloaded, once it is in (at most 15 s)
        await pictureShown(15000);
        if (isFx(id)) {
          // #209: an effect's still is drawn here, nothing to download
          const fx = specOf(id);
          const still = fx ? await effectStill(fx, { keep: !isSurprise(id) }).catch(() => null) : null;
          if (still) {
            arts.set(id, { ...arts.get(id), still, effect: fx, video: false });
            stillTries.delete(id);
          } else if (fx) stillMissed(id);
          return;
        }
        try {
          const r = await fetchBusy(`/vid/${id}/still?v=${encodeURIComponent(tagOf(id))}`);
          if (r.ok) arts.set(id, { ...arts.get(id), still: URL.createObjectURL(await r.blob()) });
        } catch {
          // no still: the plain button
        }
      })(),
    );
  }
  return stills.get(id).then(() => getBrewArt(id));
}

export function loadBrewAnim(id, delay = ANIM_DELAY_MS) {
  if (!id) return Promise.resolve(null);
  if (isFx(id)) return loadBrewStill(id); // #209: an effect has nothing to download
  // stopped (its theme was left) and wanted again: a fresh download
  if (animAborts.get(id)?.signal.aborted) anims.delete(id);
  if (!anims.has(id)) {
    const ctl = new AbortController();
    animAborts.set(id, ctl);
    const load = (async () => {
      try {
        if (!(await loadBrewStill(id))) return;
        await new Promise(resolve => setTimeout(resolve, delay));
        // the theme's picture first (2026-11-23: on the owner's tablet a theme picture took 4.6 s with this
        // video, ~300 KB, downloading next to it): the video waits until it is shown, at most 15 s
        await pictureShown(15000);
        if (ctl.signal.aborted) return;
        const r = await fetchBusy(
          `/vid/${id}/video?v=${encodeURIComponent(tagOf(id))}`,
          ctl.signal,
        );
        if (r.ok) {
          const video = (r.headers.get('content-type') || '').startsWith('video/');
          const blob = await r.blob();
          // MP4/WebM plays in a <video>, which can freeze on the current frame.
          arts.set(id, {
            ...arts.get(id),
            anim: blob,
            video,
            videoUrl: video ? URL.createObjectURL(blob) : null,
          });
        }
      } catch {
        // keep the still
      } finally {
        if (animAborts.get(id) === ctl) animAborts.delete(id);
        // stopped before it arrived: forgotten, so picking the theme again loads it again
        if (ctl.signal.aborted && anims.get(id) === load && !arts.get(id)?.anim) anims.delete(id);
      }
    })();
    anims.set(id, load);
  }
  return anims.get(id).then(() => getBrewArt(id));
}

// A shot starts: when shuffling (and the theme doesn't pick a video), the next video takes over
// if it has arrived (never one that would still be loading), and the one after it starts loading.
export function onShotStart() {
  const st = state.value;
  if (!st) return;
  if (isSurprise(brewVideoId.value)) {
    // one advance per shot (review B22: two BREW buttons on a page each called this)
    if (Date.now() - surpriseAt < 2000) return;
    surpriseAt = Date.now();
    nextSurprise(); // #209: a new effect for this shot
    const fx = surpriseSpecs.get(surpriseId.value);
    dbg(`brew effect surprise: ${fx?.family} (seed ${fx?.params?.seed})`); // at a shot only (review B7)
    return;
  }
  if (st.mode !== 'shuffle' || brewVideoId.value !== shuffleId.value) return;
  if (shuffleNext && arts.get(shuffleNext)?.anim) shuffleId.value = shuffleNext;
  shuffleNext = pickOther(
    st.videos.map(v => v.id),
    shuffleId.value,
  );
  loadBrewAnim(shuffleNext, 0);
}

// Bumped when loaded art is dropped (refreshBrewState, resetBrewArt, dropBrewArt): a BREW button
// already on screen loads it again (#209: an effect edited on another device, or a video replaced
// under the same id, showed only after the page was opened again; useBrewArt keys on the id).
export const brewArtGen = signal(0);

// One effect's art dropped (edited or deleted on this page): BREW buttons showing it draw it again
// (#209, review B19: not resetBrewArt, which fetched every video again).
export function dropBrewArt(id) {
  arts.delete(id);
  stills.delete(id);
  anims.delete(id);
  brewArtGen.value += 1;
}

// Read the machine's choice and library again (another device may have changed them); art
// already loaded is kept unless its video was replaced (a new tag) or its effect changed (#209).
export function refreshBrewState() {
  const before = state.value;
  const shuffling = shuffleId.value;
  const fxBefore = new Map(effectLibrary.value.effects.map(e => [e.id, JSON.stringify(e)]));
  statePromise = null;
  return loadBrewState().then(st => {
    let dropped = false;
    for (const v of st.videos) {
      const old = before?.videos.find(o => o.id === v.id);
      if (old && old.tag !== v.tag) {
        const a = arts.get(v.id);
        if (a?.still) URL.revokeObjectURL(a.still);
        if (a?.videoUrl) URL.revokeObjectURL(a.videoUrl);
        arts.delete(v.id);
        stills.delete(v.id);
        anims.delete(v.id);
        dropped = true;
      }
    }
    // #209: an effect changed on another device (Edit): drawn again
    for (const e of effectLibrary.value.effects) {
      const old = fxBefore.get(e.id);
      if (old && old !== JSON.stringify(e)) {
        arts.delete(e.id);
        stills.delete(e.id);
        anims.delete(e.id);
        dropped = true;
      }
    }
    if (dropped) brewArtGen.value += 1;
    // keep shuffling where it was
    if (st.videos.some(v => v.id === shuffling)) shuffleId.value = shuffling;
  });
}

// Surprise's arts stay (#209, review B20: every Settings save calls this, and dropping the prepared next
// surprise made the next shot start on a blank button); a library effect's still belongs to brewEffects'
// cache (not revoked here).
export function resetBrewArt() {
  for (const [id, a] of [...arts]) {
    if (isSurprise(id)) continue; // not from the machine: nothing to read again
    if (a.still && !a.effect) URL.revokeObjectURL(a.still);
    if (a.videoUrl) URL.revokeObjectURL(a.videoUrl);
    arts.delete(id);
  }
  for (const id of [...stills.keys()]) if (!isSurprise(id)) stills.delete(id);
  for (const id of [...anims.keys()]) if (!isSurprise(id)) anims.delete(id);
  statePromise = null;
  loadBrewState();
  brewArtGen.value += 1;
}
