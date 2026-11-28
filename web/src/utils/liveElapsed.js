import { useEffect, useRef, useState } from 'preact/hooks';
import { fmtElapsed } from '../pages/Home/utils.js';

// The shot time between two statuses (BREW_TIMER_974_PLAN.md): the machine sends it every ~500 ms
// (WebUIPlugin STATUS_PERIOD) and sometimes skips one, so showing it as it came made whole seconds
// skip or hold (3, 4, 4, 6). While `live` (a shot runs, per the status), count on from the last
// time sent by this page's clock, LAG_MS behind it; each new status sets the base again. Never
// more than MAX_AHEAD past the last status (a longer stall holds), never backwards while live.
const MAX_AHEAD = 3000; // the Wi-Fi gaps while the scale is connected reached 2.4 s (plan #128-129)
// The page only learns that a shot ended from the next status, one status period (~500 ms) later:
// counting level with the machine showed the next second, then dropped back to the final time
// (demo: 0:19, then 0:18). This far behind, the final time is never below the time shown (the
// owner, 2026-11-03: "Go with counting 0.5 s behind the machine's time").
const LAG_MS = 500;
const TICK_MS = 100;

export function useLiveElapsed(elapsed, live) {
  const base = useRef({ e: elapsed, at: performance.now(), live });
  const shown = useRef(elapsed);
  const [, tick] = useState(0);

  // a new time from the machine, or the run just confirmed: the base for counting on (a first
  // status equal to the last time shown would otherwise count from long ago, up to MAX_AHEAD)
  if (elapsed !== base.current.e || live !== base.current.live)
    base.current = { e: elapsed, at: performance.now(), live };

  useEffect(() => {
    if (!live) return undefined;
    const id = setInterval(() => tick(n => n + 1), TICK_MS);
    return () => clearInterval(id);
  }, [live]);

  if (!live) {
    shown.current = elapsed; // finished, stopped or idle: the machine's own time
    return elapsed;
  }
  const ahead = Math.min(performance.now() - base.current.at, MAX_AHEAD);
  const now = Math.max(0, base.current.e + ahead - LAG_MS); // a shot's first status can be < LAG_MS
  // a new shot starts near 0, or was first seen later on (its end and start fell in a gap): a
  // status within a shot is never more than MAX_AHEAD behind the count, so go down then;
  // otherwise never backwards
  if (now >= shown.current || now < 2000 || shown.current - now > MAX_AHEAD + 500)
    shown.current = now;
  return shown.current;
}

// Only this text re-renders 10 times a second, not the button or the panel around it.
export function LiveTime({ elapsed, live }) {
  return fmtElapsed(useLiveElapsed(elapsed, live));
}
