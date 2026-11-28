import { useEffect, useState } from 'preact/hooks';
import { EffectCanvas } from './EffectCanvas.jsx';
import { dropBrewArt } from '../utils/brewArt.js';
import {
  CODE_TEMPLATE, FAMILIES, addEffect, deleteEffect, effectLibrary, effectStill, freeName, loadEffects, nameTaken, paramsOf,
  randomEffect, renameEffect, updateEffect,
} from '../utils/brewEffects.js';

const GLOW = 'bg-green-500/35 shadow-[0_0_18px_rgba(74,222,128,0.85)] ring-4 ring-green-400';
// These editors sit inside Settings' <form>: Enter in a name field would save the whole Settings page (review B30).
const noEnter = e => e.key === 'Enter' && e.preventDefault();

function useStill(fx) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    effectStill(fx).then(url => alive && setSrc(url));
    return () => (alive = false);
  }, [fx]);
  return src;
}

function Slider({ label, min, max, step, value, onInput }) {
  return (
    <label className='flex items-center gap-2'>
      <span className='w-20'>{label}</span>
      <input type='range' className='range range-xs flex-1' min={min} max={max} step={step} value={value}
        onInput={e => onInput(Number(e.currentTarget.value))} />
      <span className='w-10 text-right tabular-nums'>{value}</span>
    </label>
  );
}

// The generator (#209): a family, three colours, speed, its count (symmetry), zoom, glow; Randomize;
// a round live preview the size of the dashboard's BREW button.
function EffectGenerator({ initial, onSave, onCancel }) {
  const [fx, setFx] = useState(initial);
  const fam = FAMILIES[fx.family] || FAMILIES.wormhole;
  const p = paramsOf(fx);
  const set = q => setFx(f => ({ ...f, params: { ...paramsOf(f), ...q } }));
  return (
    <div className='bg-base-300/40 mt-3 flex flex-wrap gap-4 rounded-lg p-3 text-sm'>
      <div className='h-36 w-36 shrink-0 overflow-hidden rounded-full'>
        <EffectCanvas spec={fx} running className='h-full w-full' />
      </div>
      <div className='flex min-w-56 flex-1 flex-col gap-2'>
        <select className='select select-bordered select-sm' value={fx.family}
          onChange={e => setFx({ ...fx, family: e.currentTarget.value, params: {} })}>
          {Object.entries(FAMILIES).map(([k, f]) => <option key={k} value={k}>{f.name}</option>)}
        </select>
        {!fam.fixed && (
        <div className='flex items-center gap-2'>
          Colours
          {['c1', 'c2', 'c3'].map(k => (
            <input key={k} type='color' value={p[k]} onInput={e => set({ [k]: e.currentTarget.value })} />
          ))}
        </div>
        )}
        <Slider label='Speed' min={0.3} max={2} step={0.05} value={p.speed} onInput={v => set({ speed: v })} />
        {fam.sym && <Slider label='Count' min={fam.sym[0]} max={fam.sym[1]} step={1} value={p.sym} onInput={v => set({ sym: v })} />}
        {fam.grain && (
          <Slider label='Grain' min={0.3} max={1.6} step={0.05} value={p.grain} onInput={v => set({ grain: v })} />
        )}
        {!fam.canvas2d && (
        <Slider label='Zoom' min={0.7} max={1.4} step={0.01} value={p.zoom} onInput={v => set({ zoom: v })} />
        )}
        <Slider label='Glow' min={0.5} max={1.6} step={0.01} value={p.glow} onInput={v => set({ glow: v })} />
        <div className='flex flex-wrap items-center gap-2'>
          <button type='button' className='btn btn-sm' onClick={() => setFx({ ...randomEffect(), id: fx.id, name: fx.name })}>Randomize</button>
          <input className='input input-bordered input-sm w-40' maxLength={32} placeholder={fam.name} value={fx.name}
            onKeyDown={noEnter} onInput={e => setFx({ ...fx, name: e.currentTarget.value })} />
          <button type='button' className='btn btn-primary btn-sm' onClick={() => onSave({ ...fx, params: p, name: fx.name.trim() }, fam.name)}>Save</button>
          <button type='button' className='btn btn-sm' onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// Paste code (#209): one function, vec3 effect(vec2 uv, float t), tried in the preview before it is saved.
function EffectCodeEditor({ initial, onSave, onCancel }) {
  const [code, setCode] = useState(initial.code || CODE_TEMPLATE);
  const [name, setName] = useState(initial.name || '');
  const [tried, setTried] = useState({ ...initial, kind: 'code', code: initial.code || CODE_TEMPLATE });
  const [error, setError] = useState('');
  const changed = code !== tried.code;
  return (
    <div className='bg-base-300/40 mt-3 flex flex-col gap-2 rounded-lg p-3 text-sm'>
      <div className='flex flex-wrap gap-4'>
        <div className='bg-base-300 h-36 w-36 shrink-0 overflow-hidden rounded-full'>
          {!error && <EffectCanvas spec={tried} running className='h-full w-full' onFail={setError} />}
        </div>
        <textarea className='textarea textarea-bordered min-h-36 min-w-56 flex-1 font-mono text-xs' spellcheck={false}
          maxLength={8000} value={code} onInput={e => setCode(e.currentTarget.value)} />
      </div>
      {error && <span className='text-error'>Does not run: {error}</span>}
      <div className='flex flex-wrap items-center gap-2'>
        <button type='button' className='btn btn-sm' onClick={() => {
          // a whole shader pasted: said plainly (review B8), not the compiler's "main already has a body"
          if (/\bvoid\s+main\s*\(/.test(code)) return setError('paste only the effect function (no main)');
          // a Shadertoy shader, or no effect function at all: said plainly (review B23)
          if (/\bmainImage\s*\(/.test(code)) return setError('this is a Shadertoy shader: ask for vec3 effect(vec2 uv, float t)');
          // a WebGL 2 shader (review B31)
          if (/#version\s+300/.test(code)) return setError('this is a WebGL 2 shader: ask for GLSL ES 1.0');
          // `in`, `const` or a precision before a parameter is fine (review B33)
          const q = '(?:(?:in|const|highp|mediump|lowp)\\s+)*';
          if (!new RegExp(`\\bvec3\\s+effect\\s*\\(\\s*${q}vec2\\s+\\w+\\s*,\\s*${q}float\\s+\\w+\\s*\\)`).test(code))
            return setError('no vec3 effect(vec2 uv, float t) function found');
          setError('');
          setTried({ ...tried, code });
        }}>Try it</button>
        <input className='input input-bordered input-sm w-40' maxLength={32} placeholder='Pasted effect' value={name}
          onKeyDown={noEnter} onInput={e => setName(e.currentTarget.value)} />
        <button type='button' className='btn btn-primary btn-sm' disabled={!!error || changed}
          title={changed ? 'Try it first' : ''} onClick={() => onSave({ ...tried, name: name.trim() }, 'Pasted effect')}>Save</button>
        <button type='button' className='btn btn-sm' onClick={onCancel}>Cancel</button>
      </div>
      <p className='text-base-content/60 text-xs'>
        Ask any AI for: "a GLSL ES 1.0 function vec3 effect(vec2 uv, float t) for a round 230 x 230 button: uv is
        -0.5 to 0.5 from the centre, t is seconds; it can use hash, noise, fbm, rot2, ang and the colours u_c1, u_c2,
        u_c3; no main, no uniforms; for every phone and tablet: no pow() of a negative number, smoothstep edges low to
        high". Paste just that function.
      </p>
    </div>
  );
}

function EffectTile({ fx, chosen, showing, onUse, onEdit, onDeleted }) {
  const [playing, setPlaying] = useState(false);
  const still = useStill(fx);
  const remove = async () => {
    if (!confirm(`Delete the effect "${fx.name}"?${chosen ? '\n\nSettings plays it: that goes back to the default.' : ''}`)) return;
    try {
      await deleteEffect(fx.id);
    } catch (err) {
      alert(`Not deleted: ${err.message}`);
      return;
    }
    onDeleted(fx.id);
  };
  const rename = async () => {
    const name = prompt('Name of this effect', fx.name);
    if (!name || !name.trim() || name.trim() === fx.name) return;
    if (nameTaken(name.trim().slice(0, 32), fx.id)) {
      alert('Not renamed: that name is already used.');
      return;
    }
    try {
      await renameEffect(fx.id, name.trim().slice(0, 32));
    } catch (err) {
      alert(`Not renamed: ${err.message}`);
    }
  };
  return (
    <div className={`border-base-content/10 relative rounded-lg border-2 p-2 ${showing ? GLOW : ''}`}>
      <button type='button' className='bg-base-300 relative block aspect-square w-full overflow-hidden rounded-md'
        onClick={() => still && setPlaying(v => !v)} title={playing ? 'Stop' : 'Play'}>
        {playing ? (
          <EffectCanvas spec={fx} running className='h-full w-full' onFail={() => setPlaying(false)} />
        ) : still ? (
          <img src={still} alt='' className='h-full w-full object-cover' />
        ) : (
          <span className='text-error absolute inset-0 flex items-center justify-center text-xs'>does not run here</span>
        )}
        {!playing && still && (
          <span className='absolute inset-0 flex items-center justify-center text-3xl text-white/80 drop-shadow'>▶</span>
        )}
      </button>
      <button type='button' className='mt-1 block w-full truncate text-left text-sm font-medium' onClick={rename}>{fx.name}</button>
      <div className='text-base-content/60 text-xs'>{fx.kind === 'code' ? 'pasted code' : FAMILIES[fx.family]?.name || 'effect'}</div>
      <div className='mt-1 flex flex-wrap items-center gap-2'>
        <button type='button' className={`btn btn-xs ${chosen ? 'btn-primary' : ''}`} onClick={() => onUse(fx.id)}>{chosen ? 'In use' : 'Use'}</button>
        <button type='button' className='btn btn-xs' onClick={() => onEdit(fx)}>Edit</button>
      </div>
      <button type='button' className='btn btn-circle btn-xs btn-error absolute top-1 right-1'
        aria-label={`Delete ${fx.name}`} title='Delete' onClick={remove}>✕</button>
    </div>
  );
}

// Settings > Pictures, under the videos (#209, the owner: "brew vid").
export function EffectsPart({ chosen, showingId, onChange }) {
  const [editing, setEditingNow] = useState(null);
  // a fresh editor each time one is opened (review B18: a second "+ New effect" kept the open one)
  const [editKey, setEditKey] = useState(0);
  const setEditing = fx => {
    setEditingNow(fx);
    setEditKey(k => k + 1);
  };
  const [message, setMessage] = useState('');
  useEffect(() => {
    loadEffects();
  }, []);
  const { effects } = effectLibrary.value;
  // defaultName: what an empty name becomes, numbered when taken
  const save = async (made, defaultName) => {
    setMessage('');
    const fx = { ...made, name: made.name || freeName(defaultName, made.id) };
    const before = effects.find(e => e.id === fx.id)?.name;
    if (fx.name !== before && nameTaken(fx.name, fx.id)) {
      setMessage('Not saved: that name is already used. Give it another name.');
      return;
    }
    try {
      if (fx.id) {
        await updateEffect(fx);
        dropBrewArt(fx.id); // only this effect drawn again (review B19: resetBrewArt fetched every video again)
      } else await addEffect(fx);
      setEditing(null);
    } catch (err) {
      setMessage(`Not saved: ${err.message}`);
    }
  };
  return (
    <div className='mt-6'>
      <div className='font-medium'>Effects</div>
      <div className='text-base-content/70 mt-1 mb-3 text-sm'>
        Drawn live by your phone or tablet while brewing, sharp on any screen. About 200 bytes each (pasted code
        about 2 KB), all in one small file on the machine.
      </div>
      <div className='flex flex-wrap gap-2'>
        <button type='button' className='btn btn-primary btn-sm' onClick={() => setEditing({ ...randomEffect(), name: '' })}>+ New effect</button>
        <button type='button' className='btn btn-sm' onClick={() => setEditing({ kind: 'code', name: '', code: CODE_TEMPLATE })}>Paste code</button>
      </div>
      {message && <p className='text-error mt-2 text-sm'>{message}</p>}
      {editing &&
        (editing.kind === 'code' ? (
          <EffectCodeEditor key={editKey} initial={editing} onSave={save} onCancel={() => setEditing(null)} />
        ) : (
          <EffectGenerator key={editKey} initial={editing} onSave={save} onCancel={() => setEditing(null)} />
        ))}
      <div className='mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5'>
        {effects.map(fx => (
          <EffectTile key={fx.id} fx={fx} chosen={chosen === fx.id} showing={showingId === fx.id}
            onUse={id => {
              onChange('brewVideo', id);
              onChange('brewVideoMode', 'fixed');
            }}
            onEdit={f => setEditing(f)}
            onDeleted={id => {
              if (chosen === id) onChange('brewVideo', '');
              dropBrewArt(id);
            }}
          />
        ))}
      </div>
    </div>
  );
}
