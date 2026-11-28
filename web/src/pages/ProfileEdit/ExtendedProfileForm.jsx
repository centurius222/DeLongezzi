import Card from '../../components/Card.jsx';
import { Spinner } from '../../components/Spinner.jsx';
import { ExtendedProfileChart } from '../../components/ExtendedProfileChart.jsx';
import { useEffect, useState } from 'preact/hooks';
import { ExtendedPhase } from './ExtendedPhase.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons/faChevronLeft';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons/faChevronRight';
import { faPlus } from '@fortawesome/free-solid-svg-icons/faPlus';
import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan';
import { getProfilePhases, removePhaseAt, updatePhaseAt } from './profilePhases.js';
import { prepareForSave } from '../../utils/stopBy.js';
import { parseBinaryIndex } from '../ShotHistory/parseBinaryIndex.js';
import { fetchWhenNotBusy } from '../../utils/busyFetch.js';

export function ExtendedProfileForm(props) {
  const { data, onChange, onSave, saving = true, pressureAvailable = false } = props;
  const phases = getProfilePhases(data);
  const [currentPhaseIndex, setCurrentPhaseIndex] = useState(0);
  // #223: the last shot with this profile, so the chart draws a Weight phase as long as it took
  const [lastShotS, setLastShotS] = useState(null);
  useEffect(() => {
    if (!data?.id) return undefined;
    let alive = true;
    fetchWhenNotBusy('/api/history/index.bin', { tries: 5, delay: 600 })
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(buf => {
        if (!alive || !buf) return;
        const mine = parseBinaryIndex(buf).entries.filter(e => !e.deleted && e.profileId === data.id);
        mine.sort((a, b) => b.id - a.id);
        if (mine[0]?.duration > 0) setLastShotS(mine[0].duration / 1000);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data?.id]);

  const onFieldChange = (field, value) => {
    onChange({
      ...data,
      [field]: value,
    });
  };

  const onPhaseChange = (index, value) => {
    onChange({
      ...data,
      phases: updatePhaseAt(phases, index, value),
    });
  };

  const onPhaseAdd = () => {
    onChange({
      ...data,
      phases: [
        ...phases,
        {
          phase: 'brew',
          name: 'New Phase',
          pump: 100,
          valve: 1,
          duration: 0,
          transition: {
            type: 'instant',
            duration: 0,
            adaptive: true,
          },
          targets: [],
        },
      ],
    });
    setCurrentPhaseIndex(phases.length);
  };

  const onPhaseRemove = index => {
    onChange({
      ...data,
      phases: removePhaseAt(phases, index),
    });
    setCurrentPhaseIndex(0);
  };

  const currentPhase = phases[currentPhaseIndex];

  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        onSave(prepareForSave(data)); // #223
      }}
    >
      <div className='grid grid-cols-1 gap-4 lg:grid-cols-10'>
        <Card sm={10} title='Profile Information'>
          <div className='form-control'>
            <label htmlFor='label' className='mb-2 block text-sm font-medium'>
              Title
            </label>
            <input
              id='label'
              name='label'
              className='input input-bordered w-full'
              value={data?.label}
              onChange={e => onFieldChange('label', e.target.value)}
              aria-label='Enter a name for this profile'
              required
            />
          </div>
          <div className='form-control'>
            <label htmlFor='description' className='mb-2 block text-sm font-medium'>
              Description
            </label>
            <input
              id='description'
              name='description'
              className='input input-bordered w-full'
              value={data?.description}
              onChange={e => onFieldChange('description', e.target.value)}
              aria-label='Optional description for this profile'
            />
          </div>
        </Card>
        <Card sm={10}>
          <ExtendedProfileChart
            data={{ ...data, phases }}
            weightPhaseSeconds={lastShotS}
            selectedPhase={currentPhaseIndex}
            className='max-h-72 w-full'
            onPhaseClick={setCurrentPhaseIndex}
          />
        </Card>
        <Card sm={10}>
          <div className='card-header flex items-center gap-4'>
            <h2 className='card-title flex-grow text-lg sm:text-xl'>Phases</h2>
            <h5 className='card-subtitle text-sm sm:text-base'>
              {phases.length > 0 ? `${currentPhaseIndex + 1} / ${phases.length}` : '0 / 0'}
            </h5>
            <div>
              <div className='join' role='group' aria-label='Phase navigation'>
                <button
                  type='button'
                  className={`join-item btn btn-outline max-sm:btn-sm`}
                  aria-label='Previous'
                  disabled={currentPhaseIndex === 0}
                  onClick={() => setCurrentPhaseIndex(currentPhaseIndex - 1)}
                >
                  <FontAwesomeIcon icon={faChevronLeft} />
                </button>
                <button
                  type='button'
                  className={`join-item btn btn-outline max-sm:btn-sm`}
                  aria-label='Next'
                  disabled={phases.length === 0 || currentPhaseIndex === phases.length - 1}
                  onClick={() => setCurrentPhaseIndex(currentPhaseIndex + 1)}
                >
                  <FontAwesomeIcon icon={faChevronRight} />
                </button>
              </div>
            </div>
            <button
              type='button'
              className={`join-item btn btn-outline max-sm:btn-sm`}
              aria-label='Add phase'
              onClick={() => onPhaseAdd()}
            >
              <FontAwesomeIcon icon={faPlus} />
            </button>
            <button
              type='button'
              className={`join-item btn btn-outline text-error max-sm:btn-sm`}
              aria-label='Remove phase'
              disabled={phases.length === 0}
              onClick={() => onPhaseRemove(currentPhaseIndex)}
            >
              <FontAwesomeIcon icon={faTrashCan} />
            </button>
          </div>
          <div className='space-y-4' role='group' aria-label='Brew phases configuration'>
            {currentPhase ? (
              <ExtendedPhase
                phase={currentPhase}
                index={currentPhaseIndex}
                onChange={phase => onPhaseChange(currentPhaseIndex, phase)}
                onRemove={() => onPhaseRemove(currentPhaseIndex)}
                pressureAvailable={pressureAvailable}
                profileTemperature={data?.temperature}
                profileType='pro'
              />
            ) : (
              <p className='text-base-content/60 text-sm'>
                No phases yet. Add a phase to configure brewing.
              </p>
            )}
          </div>
        </Card>
      </div>

      <div className='pt-4 lg:col-span-10'>
        <div className='flex flex-col gap-2 sm:flex-row'>
          <a href='/profiles' className='btn btn-outline'>
            Back
          </a>
          <button
            type='submit'
            className='btn btn-primary gap-2'
            disabled={saving}
            aria-label={saving ? 'Saving profile...' : 'Save profile'}
          >
            <span>Save</span>
            {saving && <Spinner size={4} />}
          </button>
        </div>
      </div>
    </form>
  );
}
