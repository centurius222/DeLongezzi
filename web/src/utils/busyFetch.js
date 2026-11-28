// Asks again while the machine answers "busy" (503): every `delay` ms, up to `tries` more times;
// a fetch error (Wi-Fi) is tried again up to `errors` more times, counted apart from the busy
// answers (REVIEW_980.md R5-4); an abort is never tried again. One helper for what was written out
// separately (R5-9: the backup, the video list, the brew button's files).
export async function fetchWhenNotBusy(url, { tries = 15, delay = 1000, errors = 0, init } = {}) {
  let busy = 0;
  let failed = 0;
  for (;;) {
    try {
      const r = await fetch(url, init);
      if (r.status !== 503 || busy++ >= tries) return r;
    } catch (e) {
      if (e?.name === 'AbortError' || failed++ >= errors) throw e;
    }
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}
