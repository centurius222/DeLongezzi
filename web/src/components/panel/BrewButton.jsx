import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { EffectCanvas } from '../EffectCanvas.jsx';
import { useBrewArt } from '../../pages/Home/cards/ManualCard.jsx';
import { brewNumStyle, brewVideoOnce } from '../../utils/brewArt.js';
import { LiveTime } from '../../utils/liveElapsed.js';
import { usePanel } from './PanelStage.jsx';
import { usePressed } from './PanelButton.jsx';
import { carve, paintWords, place, wordsBox, wordsOf } from './draw.js';

// Template V2's BREW (TEMPLATE_V2_972_UPDATED.md, point 9): the brew button's video, still and
// time, as today's cup button (useBrewArt, shared with CupButton). With no video: the picture's
// own button with the time, and its carved words, or nothing when the theme picks None (`face`
// 'blank'; the owner, 2026-11-02). V2 has no Original cup (V1's cup button, a component of its
// own; "lets just removed it from v2"): a V2 theme still set to it, or Settings' Original cup,
// shows the words. data-slot='brew' with a button inside: today's pulse while a tap waits for the
// machine (style.css) works on it. No ring on or round it (the owner, 2026-11-02: "why so we need
// light ring around mai button"; 2026-11-03, of the cup button's white heat ring and its spinning
// comet: "who told you to put circle on main knob it looks terrible"): its video and time say
// enough. The time counts on between statuses while `live` (a shot runs, per the status;
// utils/liveElapsed.js, BREW_TIMER_974_PLAN.md).

export function BrewButton({ spot, face = 'words', running, elapsed, live, onPress }) {
  const { k, picture, fontReady, letters, dead, carveColour } = usePanel();
  const { art, animUrl, videoRef } = useBrewArt(running);
  // #209: an effect that can't be drawn here shows its still picture; tried again at the next shot
  const [fxFailed, setFxFailed] = useState(false);
  useEffect(() => setFxFailed(false), [art]);
  useEffect(() => {
    if (running) setFxFailed(false);
  }, [running]);
  const showTime = running || elapsed > 0;
  const [held, press] = usePressed(); // the pushed-in look by our own mark, not :active (PanelButton.jsx)
  const { x, y, r } = spot;
  const list = useMemo(() => wordsOf(spot, letters.size), [spot, letters.size]);
  const wbox = useMemo(() => wordsBox(list, 6), [list]);
  const ink = useRef(null);
  useEffect(() => {
    if (face === 'blank' || !picture || !fontReady) return;
    carve(ink.current, wbox, k, paintWords(list, null, letters), carveColour, letters.emboss);
  }, [face, list, wbox, k, picture, fontReady, letters, carveColour]);

  return (
    <div data-slot='brew' className='panel-part' style={place([x - r, y - r, x + r, y + r])}>
      <button
        type='button'
        className={`panel-btn panel-brew ${held && !dead ? 'panel-held' : ''}`}
        style={{
          left: 0,
          top: 0,
          width: 2 * r,
          height: 2 * r,
          backgroundPosition: `${r - x}px ${r - y}px`,
        }}
        disabled={dead}
        onClick={dead ? undefined : onPress}
        {...(dead ? {} : press)}
        aria-label={running ? 'Stop' : 'Start'}
      >
        {art &&
          (art.effect && !fxFailed ? (
            // #209: the effect, idle too (a ready canvas when a shot starts), its still underneath
            <>
              <img src={art.still} alt='' className='panel-brew-art' />
              <EffectCanvas
                spec={art.effect}
                running={running}
                hold={showTime}
                onFail={() => setFxFailed(true)}
                className='panel-brew-art'
              />
            </>
          ) : art.video && showTime ? (
            <video
              ref={videoRef}
              src={art.videoUrl}
              muted
              playsInline
              loop={!brewVideoOnce.value}
              className='panel-brew-art'
            />
          ) : (
            <img
              src={!art.video && running && animUrl ? animUrl : art.still}
              alt=''
              className='panel-brew-art'
            />
          ))}
        <canvas
          ref={ink}
          className='panel-canvas panel-ink'
          style={{
            ...place([wbox[0] - (x - r), wbox[1] - (y - r), wbox[2] - (x - r), wbox[3] - (y - r)]),
            visibility: art || showTime || face === 'blank' ? 'hidden' : 'visible',
          }}
        />
        {showTime && (
          <span
            className='panel-brew-time'
            style={
              art
                ? {
                    color: art.numColor,
                    opacity: art.numOpacity,
                    transform: `scale(${art.numSize})`,
                  }
                : brewNumStyle.value
            }
          >
            <LiveTime elapsed={elapsed} live={live} />
          </span>
        )}
      </button>
    </div>
  );
}
