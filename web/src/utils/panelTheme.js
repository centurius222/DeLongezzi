import { computed, effect, signal } from '@preact/signals';
import { activeHoliday, holidayModeSignal, machineSettingsKnown } from './holidays.js';
import { customThemes, customThemesLoaded, earlyTheme, fetchEarlyTheme, isCustomId, isPanelTheme } from './customThemes.js';
import { PREVIEW } from './themePreview.js';

// Template V2 (TEMPLATE_V2_972_UPDATED.md): the one-page panel shows on Home in every mode while a
// V2 theme is on and the screen is landscape; portrait keeps today's pages.

const wide = window.matchMedia('(orientation: landscape)');
const landscape = signal(wide.matches);
wide.addEventListener('change', e => (landscape.value = e.matches));

// The last V2 theme this device showed: after a reload the panel shows at once, instead of the
// dashboard until /api/custom-themes answers (up to ~15 s after a restart). Never in the editor's
// preview: it shares this browser's storage, and its theme is the one being edited, with a picture
// that only lives in the editor.
const LAST_KEY = 'delongezzi-panel-theme';
const readLast = () => {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
  } catch {
    return null;
  }
};
const last = signal(PREVIEW ? null : readLast());

// The V2 theme that is on, in landscape; null for V1, no theme, or portrait.
// A custom theme picked but the theme list not here yet: Home shows nothing for a moment instead of the plain
// page (2026-11-23: the plain page drawn in the meantime fetched all its code, Chart.js too, and the machine then
// refused the theme picture: 503, too many requests open). After 6 s without the list the plain page shows.
const listWaitOver = signal(false);
setTimeout(() => (listWaitOver.value = true), 6000);
// the picked theme on its own (customThemes.js fetchEarlyTheme) while the list is on its way
const earlyPick = () => (earlyTheme.value?.id === holidayModeSignal.value ? earlyTheme.value : null);
effect(() => {
  if (!PREVIEW && !customThemesLoaded.value && isCustomId(holidayModeSignal.value)) fetchEarlyTheme(holidayModeSignal.value);
});
export const themeWaiting = computed(
  () => !PREVIEW && !customThemesLoaded.value && isCustomId(holidayModeSignal.value) && !listWaitOver.value && !earlyPick(),
);
// Home's look not known yet: the machine's settings not here (at most 4 s), or its custom theme on its way
// (themeWaiting). Meanwhile Home and its menu show nothing (2026-11-23, the owner: "it shows backend for 0.2s").
const settingsWaitOver = signal(false);
setTimeout(() => (settingsWaitOver.value = true), 4000);
export const themeUndecided = computed(
  () => !PREVIEW && ((!machineSettingsKnown.value && !settingsWaitOver.value) || themeWaiting.value),
);

export const panelTheme = computed(() => {
  const id = activeHoliday.value;
  const t = isCustomId(id) ? customThemes.value.find(c => c.id === id) : null;
  // Until the machine's list has come: the remembered one, if it is still this device's pick
  // (holidayModeSignal starts from this browser's last pick), so a V1 pick or a deleted theme
  // doesn't bring the panel back. The preview gets its theme by message.
  const waiting = !PREVIEW && !customThemesLoaded.value;
  const early = waiting ? earlyPick() || (last.value?.id === holidayModeSignal.value ? last.value : null) : null;
  const shown = t || early;
  return landscape.value && isPanelTheme(shown) ? shown : null;
});

// Kept when it changes. Compared as text: the list is read again every minute (themeManager.js)
// and comes as new objects each time, which would write the same theme again and again.
let lastText = JSON.stringify(last.value);
effect(() => {
  const t = panelTheme.value;
  const text = JSON.stringify(t);
  if (PREVIEW || !t || text === lastText) return;
  lastText = text;
  last.value = t;
  try {
    localStorage.setItem(LAST_KEY, text);
  } catch {
    // not kept in this browser: the panel waits for the list after a reload, as V1 does
  }
});

// <html data-panel> while it is on: style.css lifts the safety alert above the panel with it.
effect(() => document.documentElement.toggleAttribute('data-panel', !!panelTheme.value));
