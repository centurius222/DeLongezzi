// A page file (import()) that did not come, the link dropped or the machine restarting, is asked for again: 3 times, 1 s
// apart. The browser remembers a failed import by its address and answers it with the same failure for as long as the page
// is open (measured in Chrome, 2026-11-24), so each new try has an address of its own (?again=N; the machine ignores it).
const tries = new Map(); // address -> how many new addresses were made
const latest = new Map(); // address -> the newest import of it (one copy for everybody)
function importAgain(err) {
  const url = /https?:\/\/\S+?\.js/.exec(err?.message || '')?.[0];
  if (!url) throw err; // this browser doesn't say which file
  if (!latest.has(url)) {
    const n = (tries.get(url) || 0) + 1;
    tries.set(url, n);
    const load = import(/* @vite-ignore */ `${url}?again=${n}`);
    latest.set(url, load);
    load.catch(() => latest.delete(url));
  }
  return latest.get(url);
}

export const tryAgain = (load, left = 3) =>
  load().catch(err =>
    left > 1
      ? new Promise(resolve => setTimeout(resolve, 1000)).then(() => tryAgain(load, left - 1))
      : Promise.reject(err),
  );
export const loadFile = load => tryAgain(() => load().catch(importAgain));
