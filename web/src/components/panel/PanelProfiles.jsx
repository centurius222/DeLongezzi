import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { ApiServiceContext } from '../../services/ApiService.js';

// Template V2's profile window (TEMPLATE_V2_972_UPDATED.md, review #91; the owner, 2026-11-02:
// "black window needs to pop when i press profiles with their names then i can chose"): over the
// panel, every profile by name, extraction first, then utility, in the Profiles page's order, the
// picked one marked. A tap on a name picks it (req:profiles:select) and closes the window; a tap
// outside it, on × or Escape closes it. Editing stays on the Profiles page (the side menu).
export function PanelProfiles({ onClose }) {
  const apiService = useContext(ApiServiceContext);
  const [profiles, setProfiles] = useState(null); // null: still coming
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    apiService
      .request({ tp: 'req:profiles:list' })
      .then(r => alive && setProfiles(r.profiles || []))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [apiService]);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const esc = e => e.key === 'Escape' && close.current();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  const pick = id => {
    apiService.request({ tp: 'req:profiles:select', id }).catch(() => {}); // not connected: no change
    onClose();
  };
  const list = profiles && [
    ...profiles.filter(p => !p.utility),
    ...profiles.filter(p => p.utility),
  ];
  return (
    <div className='panel-sheet' onClick={onClose}>
      <div
        className='panel-sheet-box'
        role='dialog'
        aria-modal='true'
        aria-label='Profiles'
        onClick={e => e.stopPropagation()}
      >
        <div className='panel-sheet-head'>
          <span>Profiles</span>
          <button type='button' className='panel-sheet-close' aria-label='Close' onClick={onClose}>
            ×
          </button>
        </div>
        <div className='panel-sheet-list'>
          {failed && <p className='panel-sheet-msg'>Not connected to the machine.</p>}
          {!failed && !list && <p className='panel-sheet-msg'>Loading…</p>}
          {list?.length === 0 && <p className='panel-sheet-msg'>No profiles yet.</p>}
          {list?.map(p => (
            <button
              key={p.id}
              type='button'
              className={`panel-sheet-item ${p.selected ? 'panel-sheet-on' : ''}`}
              aria-current={p.selected ? 'true' : undefined}
              onClick={() => pick(p.id)}
            >
              <span className='panel-sheet-check'>{p.selected ? '✓' : ''}</span>
              <span className='panel-sheet-name'>{p.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
