import { signal } from '@preact/signals';

// The splash's switch is the machine's (Settings > General, 2026-11-24: one switch for every browser and private
// window). It comes with the settings the page reads at its start; this browser's last one is used until then.
const SPLASH_ENABLED_KEY = 'gaggimate.splashEnabled';
const startedAt = performance.now();

export function rememberSplash(on) {
  try {
    window.localStorage.setItem(SPLASH_ENABLED_KEY, String(!!on));
  } catch {
    // not remembered in this browser; the machine still has it
  }
}

function remembered() {
  try {
    const stored = window.localStorage.getItem(SPLASH_ENABLED_KEY);
    return stored === null ? null : stored === 'true';
  } catch {
    return null;
  }
}

// true: the splash opens; null: not known yet (a new or private window, until the machine's settings come)
export const splashWanted = signal(remembered());

let known = false;
export function setSplashFromMachine(on) {
  rememberSplash(on);
  if (known) return; // later changes count at the next page load
  known = true;
  // came so late that the page is up (it waits 4 s, utils/panelTheme.js): not over it
  if (on && performance.now() - startedAt > 4000) return;
  splashWanted.value = on;
}
