import { ExtendedPhaseTarget, TargetTypes } from './ExtendedPhaseTarget.jsx';
import { isNumber } from 'chart.js/helpers';
import { useCallback, useRef } from 'preact/hooks';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons/faPlus';
import { Tooltip } from '../../components/Tooltip.jsx';
import { onNumber, restoreNumber } from './numberField.js';
import { SAFETY_DEFAULT, STOP_CHOICES, shown, stopByOf, stopSentence } from '../../utils/stopBy.js';

export function ExtendedPhase({
  phase,
  index,
  onChange,
  onRemove,
  pressureAvailable,
  profileTemperature,
  profileType = 'pro',
}) {
  const onFieldChange = (field, value) => {
    onChange({
      ...phase,
      [field]: value,
    });
  };

  const onTargetChange = (index, value) => {
    // a new array, not a write into the shared one (#223, review B15)
    onChange({ ...phase, targets: (phase.targets || []).map((t, i) => (i === index ? value : t)) });
  };

  const onTargetRemove = index => {
    const newPhase = {
      ...phase,
      targets: [],
    };
    for (let i = 0; i < phase.targets.length; i++) {
      if (i !== index) {
        newPhase.targets.push(phase.targets[i]);
      }
    }
    onChange(newPhase);
  };

  const onTargetAdd = target => {
    onChange({
      ...phase,
      targets: [...(phase.targets || []), target],
    });
  };

  const targets = phase?.targets || [];

  const pumpPower = isNumber(phase.pump) ? phase.pump : 100;
  const pressure = !isNumber(phase.pump) ? phase.pump.pressure : 0;
  const flow = !isNumber(phase.pump) ? phase.pump.flow : 0;
  let mode = isNumber(phase.pump) ? (phase.pump === 0 ? 'off' : 'power') : phase.pump.target;
  if (mode === 'pressure' && phase.pump.pressure === -1) mode = 'hold-pressure';
  if (mode === 'flow' && phase.pump.flow === -1) mode = 'hold-flow';
  // the weight is not in "+" (#223): Stop by sets it
  const availableTargetTypes = TargetTypes.filter(
    t => t.type !== 'volumetric' && !targets.find(t2 => t2.type === t.type && t2.operator === t.operator),
  );

  // #223 Stop by (owner 2026-11-20). Kept per phase index (review B10): the time a phase had before Weight comes back
  // when it is switched away, and its weight comes back after Time, within this edit.
  const kept = useRef({});
  const by = stopByOf(phase, profileType);
  const weightIdx = targets.findIndex(t => t.type === 'volumetric');
  const pickStop = to => {
    if (to === by) return;
    const k = (kept.current[index] = kept.current[index] || {});
    const next = { ...phase, stopBy: to };
    if (to === 'weight') {
      k.time = phase.duration;
      if (!(Number(phase.duration) >= SAFETY_DEFAULT)) next.duration = SAFETY_DEFAULT;
      // a ramp with no time of its own runs over the phase's time: it keeps the old time, not the safety limit (B17)
      const tr = phase.transition;
      if (tr && tr.type !== 'instant' && !(Number(tr.duration) > 0) && Number(phase.duration) > 0)
        next.transition = { ...tr, duration: Number(phase.duration) };
    } else if (by === 'weight' && k.time !== undefined) {
      next.duration = k.time;
    }
    if (to === 'time') {
      if (weightIdx >= 0) k.weight = targets[weightIdx].value;
    } else if (weightIdx < 0) {
      next.targets = [...targets, { type: 'volumetric', operator: 'gte', value: k.weight || 36 }];
    }
    onChange(next);
  };

  return (
    <div
      className='grid grid-cols-1 gap-2 p-2'
      role='group'
      aria-label={`Phase ${index + 1} configuration`}
    >
      <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
        <div className='form-control'>
          <label htmlFor={`phase-${index}-type`} className='mb-2 block text-sm font-medium'>
            Phase Type
          </label>
          <select
            id={`phase-${index}-type`}
            className='select select-bordered w-full'
            onChange={e => onFieldChange('phase', e.target.value)}
            value={phase.phase}
            aria-label='Select the type of brew phase'
          >
            <option value='preinfusion'>Pre-Infusion</option>
            <option value='brew'>Brew</option>
          </select>
        </div>
        <div className='form-control'>
          <label htmlFor={`phase-${index}-name`} className='mb-2 block text-sm font-medium'>
            Phase Name
          </label>
          <div className='flex gap-2'>
            <input
              id={`phase-${index}-name`}
              className='input input-bordered flex-1'
              placeholder='Name...'
              value={phase.name}
              onChange={e => onFieldChange('name', e.target.value)}
              aria-label='Enter a name for this phase'
            />
          </div>
        </div>
      </div>

      <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
        <div className='form-control'>
          <label htmlFor={`phase-${index}-temperature`} className='mb-2 block text-sm font-medium'>
            Temperature
          </label>
          <div className='input-group'>
            <label htmlFor={`phase-${index}-temperature`} className='input w-full'>
              <input
                id={`phase-${index}-target`}
                className='grow'
                type='number'
                value={`${shown(Number(phase.temperature) > 0 ? phase.temperature : (profileTemperature ?? 0))}`}
                onChange={onNumber(v => onFieldChange('temperature', v))}
                onBlur={restoreNumber(Number(phase.temperature) > 0 ? phase.temperature : (profileTemperature ?? 0))}
                aria-label='Target temperature'
                min='0'
                step='0.1'
              />
              <span aria-label='celsius'>°C</span>
            </label>
          </div>
          {index === 0 && <p className='mt-1 text-xs opacity-70'>Phase 1: the machine also heats to this before the shot starts.</p>}
        </div>
      </div>

      <div className='form-control'>
        <fieldset>
          <legend className='mb-2 block text-sm font-medium'>Valve</legend>
          <div className='join' role='group' aria-label='Valve state selection'>
            <button
              type='button'
              className={`join-item btn btn-sm ${!phase.valve ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => onFieldChange('valve', 0)}
              aria-pressed={!phase.valve}
              aria-label='Valve closed'
            >
              Closed
            </button>
            <button
              type='button'
              className={`join-item btn btn-sm ${phase.valve ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => onFieldChange('valve', 1)}
              aria-pressed={phase.valve}
              aria-label='Valve open'
            >
              Open
            </button>
          </div>
        </fieldset>
      </div>

      <div className='form-control'>
        <fieldset>
          <legend className='mb-2 block text-sm font-medium'>Pump Mode</legend>
          <div
            className='join max-sm:join-vertical min-w-[50%]'
            role='group'
            aria-label='Pump mode selection'
          >
            <button
              type='button'
              className={`join-item btn btn-sm ${mode === 'off' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => onFieldChange('pump', 0)}
              aria-pressed={mode === 'off'}
              aria-label='Pump off'
            >
              Off
            </button>
            <button
              type='button'
              className={`join-item btn btn-sm ${mode === 'power' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => mode !== 'power' && onFieldChange('pump', 100)}
              aria-pressed={mode === 'power'}
              aria-label='Pump power mode'
            >
              Power
            </button>
            {pressureAvailable && (
              <>
                <button
                  type='button'
                  className={`join-item btn btn-sm ${mode === 'pressure' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() =>
                    mode !== 'pressure' &&
                    onFieldChange('pump', {
                      target: 'pressure',
                      pressure: Math.max(phase.pump.pressure || 0, 0),
                      flow: Math.max(phase.pump?.flow || 0, 0),
                    })
                  }
                  aria-pressed={mode === 'pressure'}
                  aria-label='Pump pressure mode'
                >
                  Pressure
                </button>
                <button
                  type='button'
                  className={`join-item btn btn-sm ${mode === 'flow' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() =>
                    mode !== 'flow' &&
                    onFieldChange('pump', {
                      target: 'flow',
                      pressure: Math.max(phase.pump.pressure || 0, 0),
                      flow: Math.max(phase.pump?.flow || 0, 0),
                    })
                  }
                  aria-pressed={mode === 'flow'}
                  aria-label='Pump flow mode'
                >
                  Flow
                </button>
                <button
                  type='button'
                  className={`join-item btn btn-sm ${mode === 'hold-pressure' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() =>
                    mode !== 'hold-pressure' &&
                    onFieldChange('pump', {
                      target: 'pressure',
                      pressure: -1,
                      flow: Math.max(phase.pump?.flow || 0, 0),
                    })
                  }
                  aria-pressed={mode === 'hold-pressure'}
                  aria-label='Pump Maintain pressure mode'
                >
                  Maintain Pressure
                </button>
                <button
                  type='button'
                  className={`join-item btn btn-sm ${mode === 'hold-flow' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() =>
                    mode !== 'hold-flow' &&
                    onFieldChange('pump', {
                      target: 'flow',
                      pressure: Math.max(phase.pump.pressure || 0, 0),
                      flow: -1,
                    })
                  }
                  aria-pressed={mode === 'hold-flow'}
                  aria-label='Pump Maintain flow mode'
                >
                  Maintain Flow
                </button>
              </>
            )}
          </div>
        </fieldset>
      </div>

      {mode === 'power' && (
        <div className='form-control'>
          <label htmlFor={`phase-${index}-power`} className='mb-2 block text-sm font-medium'>
            Pump Power
          </label>
          <div className='input-group'>
            <label htmlFor={`phase-${index}-power`} className='input w-full'>
              <input
                id={`phase-${index}-power`}
                className='grow'
                type='number'
                step='1'
                min={0}
                max={100}
                value={String(shown(pumpPower))}
                onChange={onNumber(v => onFieldChange('pump', v))}
                onBlur={restoreNumber(pumpPower)}
                aria-label='Pump power as percentage'
              />
              <span aria-label='percent'>%</span>
            </label>
          </div>
        </div>
      )}

      {(mode === 'pressure' ||
        mode === 'flow' ||
        mode === 'hold-pressure' ||
        mode === 'hold-flow') && (
        <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
          {mode !== 'hold-pressure' && (
            <div className='form-control'>
              <label htmlFor={`phase-${index}-pressure`} className='mb-2 block text-sm font-medium'>
                {mode === 'pressure' ? 'Target' : 'Maximum'} Pressure{' '}
                {mode === 'flow' && '(0 = Ignore)'}
              </label>
              <div className='input-group'>
                <label htmlFor={`phase-${index}-pressure`} className='input w-full'>
                  <input
                    id={`phase-${index}-pressure`}
                    className='grow'
                    type='number'
                    step='0.01'
                    min='0'
                    value={String(shown(pressure))}
                    onChange={onNumber(v => onFieldChange('pump', { ...phase.pump, pressure: v }))}
                    onBlur={restoreNumber(pressure)}
                    aria-label='Pressure in bar'
                  />
                  <span aria-label='bar'>bar</span>
                </label>
              </div>
            </div>
          )}
          {mode !== 'hold-flow' && (
            <div className='form-control'>
              <label htmlFor={`phase-${index}-flow`} className='mb-2 block text-sm font-medium'>
                {mode === 'flow' ? 'Target' : 'Maximum'} Flow{' '}
                {mode === 'pressure' && '(0 = Ignore)'}
              </label>
              <div className='input-group'>
                <label htmlFor={`phase-${index}-flow`} className='input w-full'>
                  <input
                    id={`phase-${index}-flow`}
                    className='grow'
                    type='number'
                    step='0.01'
                    value={String(shown(flow))}
                    onChange={onNumber(v => onFieldChange('pump', { ...phase.pump, flow: v }))}
                    onBlur={restoreNumber(flow)}
                    aria-label='Flow rate in grams per second'
                    min={mode === 'flow' ? '0.1' : '0'}
                  />
                  <span aria-label='grams per second'>g/s</span>
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      <div className='grid grid-cols-1 gap-4'>
        <div className='form-control'>
          <fieldset>
            <legend className='mb-2 block text-sm font-medium'>Ramp Style</legend>
            <div
              className='join max-sm:join-vertical min-w-[50%]'
              role='group'
              aria-label='Ramp style selection'
            >
              <button
                type='button'
                className={`join-item btn btn-sm ${(phase.transition?.type || 'instant') === 'instant' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() =>
                  onFieldChange('transition', { ...phase.transition, type: 'instant', duration: 0 })
                }
                aria-pressed={mode === 'off'}
                aria-label='Instant'
              >
                Instant
              </button>
              <button
                type='button'
                className={`join-item btn btn-sm ${phase.transition?.type === 'linear' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => onFieldChange('transition', { ...phase.transition, type: 'linear' })}
                aria-pressed={phase.transition?.type === 'linear'}
                aria-label='Linear'
              >
                Linear
              </button>
              <button
                type='button'
                className={`join-item btn btn-sm ${phase.transition?.type === 'ease-in' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() =>
                  onFieldChange('transition', { ...phase.transition, type: 'ease-in' })
                }
                aria-pressed={phase.transition?.type === 'ease-in'}
                aria-label='Ease In'
              >
                Ease In
              </button>
              <button
                type='button'
                className={`join-item btn btn-sm ${phase.transition?.type === 'ease-out' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() =>
                  onFieldChange('transition', { ...phase.transition, type: 'ease-out' })
                }
                aria-pressed={phase.transition?.type === 'ease-out'}
                aria-label='Ease Out'
              >
                Ease Out
              </button>
              <button
                type='button'
                className={`join-item btn btn-sm ${phase.transition?.type === 'ease-in-out' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() =>
                  onFieldChange('transition', { ...phase.transition, type: 'ease-in-out' })
                }
                aria-pressed={phase.transition?.type === 'ease-in-out'}
                aria-label='Ease In Out'
              >
                Ease In Out
              </button>
            </div>
          </fieldset>
        </div>
      </div>
      {phase.transition?.type !== 'instant' && (
        <div className='grid grid-cols-1 gap-4'>
          <div className='form-control'>
            <label
              htmlFor={`phase-${index}-transition-duration`}
              className='mb-2 block text-sm font-medium'
            >
              Ramp Duration
            </label>
            <div className='input-group'>
              <label htmlFor={`phase-${index}-transition-duration`} className='input w-full'>
                <input
                  id={`phase-${index}-transition-duration`}
                  className='grow'
                  type='number'
                  value={shown(phase.transition?.duration || 0)}
                  onChange={onNumber(v => onFieldChange('transition', { ...phase.transition, duration: v }))}
                  onBlur={restoreNumber(phase.transition?.duration || 0)}
                  aria-label='Transition duration in seconds'
                  min='0'
                  step='0.1'
                />
                <span aria-label='grams'>s</span>
              </label>
            </div>
          </div>
          <div className='form-control'>
            <fieldset>
              <legend className='mb-2 block text-sm font-medium'>Start Ramp from</legend>
              <div className='join' role='group' aria-label='Start Ramp from'>
                <button
                  type='button'
                  className={`join-item btn btn-sm ${!phase.transition?.adaptive ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() =>
                    onFieldChange('transition', { ...phase.transition, adaptive: false })
                  }
                  aria-pressed={!phase.transition?.adaptive}
                  aria-label='Start from previous setpoint'
                >
                  Previous target
                </button>
                <button
                  type='button'
                  className={`join-item btn btn-sm ${!!phase.transition?.adaptive ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() =>
                    onFieldChange('transition', { ...phase.transition, adaptive: true })
                  }
                  aria-pressed={!!phase.transition?.adaptive}
                  aria-label='Linear'
                >
                  Current value
                </button>
              </div>
            </fieldset>
          </div>
        </div>
      )}

      <div className='mt-2 flex flex-row gap-4'>
        <h3 className='text-lg font-medium'>Stop when</h3>
        <div className='dropdown'>
          <Tooltip content='Add stop condition'>
            <div
              tabIndex='0'
              role='button'
              className='join-item btn btn-sm btn-outline'
              aria-label='Add target'
            >
              <FontAwesomeIcon icon={faPlus} />
            </div>
          </Tooltip>
          <ul
            tabIndex='0'
            className='menu dropdown-content bg-base-100 rounded-box z-1 w-52 p-2 shadow-sm'
          >
            {availableTargetTypes.map(t => (
              <li key={`${t.type}-${t.operator}`}>
                <span
                  role='button'
                  onClick={e =>
                    onTargetAdd({
                      type: t.type,
                      operator: t.operator,
                      value: 0,
                    })
                  }
                >
                  {t.label}
                </span>
              </li>
            ))}
            {availableTargetTypes.length === 0 && (
              <li className='italic'>
                <a>No more types available</a>
              </li>
            )}
          </ul>
        </div>
      </div>
      {/* #223 Stop by (owner 2026-11-20): the seconds and the weight under it, the extra stops, and one sentence */}
      <div className='form-control'>
        <label className='mb-2 block text-sm font-medium'>Stop by</label>
        <div className='join' role='group' aria-label='Stop by'>
          {STOP_CHOICES.map(([v, l]) => (
            <button
              key={v}
              type='button'
              className={`join-item btn btn-sm ${by === v ? 'btn-primary' : 'btn-outline'}`}
              aria-pressed={by === v}
              onClick={() => pickStop(v)}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
        <div className='form-control'>
          <label htmlFor={`phase-${index}-duration`} className='mb-2 block text-sm font-medium'>
            {by === 'weight' ? 'Safety limit' : by === 'first' ? 'Or stop at' : 'Stop at'}
          </label>
          <div className='input-group'>
            <label htmlFor={`phase-${index}-duration`} className='input w-full'>
              <input
                id={`phase-${index}-duration`}
                className='grow'
                type='number'
                min='0.1'
                step='any'
                required
                value={phase.duration}
                onChange={e => onFieldChange('duration', e.target.value)}
                aria-label='Duration in seconds'
              />
              <span aria-label='seconds'>s</span>
            </label>
          </div>
        </div>
      </div>
      {by !== 'time' && weightIdx >= 0 && (
        <ExtendedPhaseTarget
          onChange={value => onTargetChange(weightIdx, value)}
          onRemove={() => pickStop('time')}
          target={targets[weightIdx]}
          index={weightIdx}
        />
      )}
      {targets.map((target, idx) =>
        target.type === 'volumetric' ? null : (
          <>
            <div key={`sep-${idx}`} className='divider'>
              OR
            </div>
            <ExtendedPhaseTarget
              onChange={value => onTargetChange(idx, value)}
              onRemove={() => onTargetRemove(idx)}
              key={`target-${idx}`}
              target={target}
              index={idx}
            />
          </>
        ),
      )}
      <div className='alert alert-info text-sm font-semibold'>{stopSentence(phase, profileType)}</div>
    </div>
  );
}
