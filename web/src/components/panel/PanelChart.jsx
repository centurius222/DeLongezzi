import { useEffect, useState } from 'preact/hooks';
import { chartTimer } from '../../utils/chartTimer.js';
import { LiveTime } from '../../utils/liveElapsed.js';
import { usePanel } from './PanelStage.jsx';

// Template V2's chart (TEMPLATE_V2_972_UPDATED.md, point 9): today's chart in the picture's chart
// glass, exactly as on a V1 theme. Its box is sized in screen px (scale(1 / s) undoes the stage's
// scaling), so Chart.js draws at the screen's own size, and inside it V1's rule sizes the text
// (panel.css --cz). A tap enlarges it, the next shrinks it, as the Manual screen does. Small it has
// no legend; enlarged its legend is larger, and a tap on it stays with it (the owner, 2026-11-02:
// "remove description/legend from top on first screen ... also enlarge legend when is in full
// size"). Enlarged it covers the panel from below the top buttons (y 205,
// under STANDBY's ring) to the slider (y 878, just above the knob's grip), BREW too, as a V1
// theme's chart covers everything below its mode buttons (the owner: "chart like now").

const BIG = [0, 205, 1586, 878];

export function PanelChart({ spot, running, elapsed, live }) {
  const { s, afterPicture } = usePanel();
  // The chart's code (Chart.js, 80 KB) loads after the panel's picture is up, or 3 s (PanelStage afterPicture), as
  // the fonts and knob (the owner's order, 2026-11-23: background, numbers and button names first, then everything
  // else; a picture that never comes no longer leaves the chart out); until then its glass shows empty
  const [OverviewChart, setChart] = useState(null);
  useEffect(() => {
    if (!afterPicture || OverviewChart) return undefined;
    let alive = true;
    import('../OverviewChart.jsx')
      .then(m => alive && setChart(() => m.OverviewChart))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [afterPicture]);
  const [big, setBig] = useState(false); // starts small on every visit, as today
  const [x0, y0, x1, y1] = big ? BIG : spot.glass;
  const onClick = e => {
    const r = e.currentTarget.getBoundingClientRect();
    // enlarged, a tap on the legend stays with it (Chart.js hides that line); small, it has none
    if (big && e.clientY - r.top < Math.min(110, r.height / 4)) return;
    setBig(b => !b);
  };
  const timer = chartTimer.value;
  return (
    <div
      className={`panel-chart ${big ? 'panel-chart-big' : ''}`}
      style={{
        left: x0,
        top: y0,
        width: (x1 - x0) * s,
        height: (y1 - y0) * s,
        transform: `scale(${1 / s})`,
      }}
      onClick={onClick}
      title='Tap to enlarge or shrink'
    >
      {OverviewChart && <OverviewChart className='h-full min-h-0 w-full' legend={big} legendSize={big ? 20 : null} />}
      {/* The shot timer, big, over the middle of the chart (Settings), as on the Manual screen;
          it counts on between statuses while `live`, as BREW's (utils/liveElapsed.js) */}
      {timer.on && (running || elapsed > 0) && (
        <div
          data-part='chart-timer'
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 flex items-center justify-center font-extrabold tabular-nums'
          style={{
            opacity: timer.opacity,
            fontSize: `calc(min(26vh, 13vw) * ${timer.size})`,
            lineHeight: 1,
            color: 'var(--skin-led, var(--color-base-content))',
            WebkitTextStroke: '2px var(--skin-led-edge, transparent)',
            paintOrder: 'stroke fill',
            textShadow: 'var(--skin-led-glow, none)',
          }}
        >
          <LiveTime elapsed={elapsed} live={live} />
        </div>
      )}
    </div>
  );
}
