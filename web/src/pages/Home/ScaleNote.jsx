import { useEffect, useRef, useState } from 'preact/hooks';
import { machine } from '../../services/ApiService.js';

// 985: the scale's notes on the plain page (upright phone, V1 theme), in the panel's words (PanelScreen.jsx):
// why a start was refused (the machine's own button too) or a by-weight shot stopped. Fixed over the page, so
// its layout doesn't move. Its own component: it reads every status, the page only a mode change.
const MODE_MANUAL = 5;
const NOTE_MS = 4000;

export function ScaleNote() {
  const s = machine.value.status;
  const [note, setNote] = useState('');
  const timer = useRef(0);
  const say = text => {
    setNote(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(''), NOTE_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  // The first status and a lower count after a restart only set the mark.
  const refusedSeen = useRef(null);
  const refused = s.brewRefused;
  useEffect(() => {
    if (typeof refused !== 'number') return;
    if (refusedSeen.current !== null && refused > refusedSeen.current)
      say(
        s.mode === MODE_MANUAL
          ? 'Scale not connected: STOP AT needs the scale'
          : `Scale not connected: ${s.selectedProfile || 'this profile'} stops by weight`,
      );
    refusedSeen.current = refused;
  }, [refused]);

  // A stop is said only after a run this page saw.
  const p = s.process;
  const sawRun = useRef(false);
  useEffect(() => {
    if (p?.a) {
      sawRun.current = true;
    } else if (sawRun.current) {
      sawRun.current = false;
      if (p?.r === 'scale') say('Scale lost, shot stopped');
      else if (p?.r === 'norise') say('No weight on the scale, shot stopped');
    }
  }, [p?.a, p?.r]);

  if (!note) return null;
  return (
    <div
      role='status'
      className='alert alert-warning pointer-events-none fixed top-3 left-1/2 z-[8000] w-[min(92vw,28rem)] -translate-x-1/2 justify-center text-center text-sm font-semibold shadow-lg'
    >
      {note}
    </div>
  );
}
