import { useEffect, useRef, useState } from 'preact/hooks';
import { computed } from '@preact/signals';
import { machine } from '../../../services/ApiService.js';
import Section from '../../../components/Card.jsx';
import { Tooltip } from '../../../components/Tooltip.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCrosshairs } from '@fortawesome/free-solid-svg-icons/faCrosshairs';
import { InputGroupField, SettingsFormField } from '../../../components/SettingsFormField.jsx';

const ledControl = computed(() => machine.value.capabilities.ledControl);
const pressureAvailable = computed(() => machine.value.capabilities.pressure);
const tofDistance = computed(() => machine.value.status.tofDistance);

function SunriseColorField({ id, label, value, fallback, onChange }) {
  return (
    <SettingsFormField label={label} htmlFor={id} noMargin>
      <label className='input input-bordered w-full cursor-pointer p-1' htmlFor={id}>
        <div className='h-full w-full rounded-sm' style={{ backgroundColor: value || fallback }}>
          <input
            id={id}
            name={id}
            type='color'
            className='input input-bordered invisible w-full'
            value={value || fallback}
            onChange={onChange}
          />
        </div>
      </label>
    </SettingsFormField>
  );
}

function TankDistanceField({ id, label, value, onChange, onUseCurrent }) {
  return (
    <SettingsFormField label={label} htmlFor={id} noMargin>
      <div className='flex flex-row gap-2'>
        <div className='input-group flex-grow'>
          <label htmlFor={id} className='input w-full'>
            <input
              id={id}
              name={id}
              type='number'
              className='grow'
              placeholder='16'
              value={value}
              onChange={onChange}
            />
            <span aria-label='millimeter'>mm</span>
          </label>
        </div>
        <Tooltip content={`Set to current measurement: ${tofDistance}mm`}>
          <button type='button' className='btn btn-ghost' onClick={onUseCurrent}>
            <FontAwesomeIcon icon={faCrosshairs} />
          </button>
        </Tooltip>
      </div>
    </SettingsFormField>
  );
}

// Heat-up check (user 2026-10-09): the heater shuts down when 60 s at full power
// doesn't raise the reading by 5 C. On by default. Green = on, red = it tripped (what and when,
// until a restart clears it), plain = off. Saved the moment it's flipped.
// Shown in Machine and in Diagnostics; it reads the machine itself every 10 s, so a
// trip turns it red without reloading the page (the settings form is cached).
export function HeatUpCheckCell({ formData = {}, setField }) {
  const [live, setLive] = useState(null);
  // the owner, 2026-11-28: once the switch is moved to off, a "Restart now" button shows (clears a trip)
  const [offNow, setOffNow] = useState(false);
  const [restarting, setRestarting] = useState(false);
  useEffect(() => {
    const load = () =>
      fetch('/api/settings', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : null))
        .then(d => d && setLive({ on: !!d.heatUpCheck, trip: d.heatUpTrip || null }))
        .catch(() => {});
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);
  const on = live ? live.on : !!formData.heatUpCheck;
  const trip = live ? live.trip : formData.heatUpTrip;
  // the heat-up check itself tripped: the switch blinks (another stop isn't this switch's doing)
  const stopped = on && !!trip;
  // "Restart now" (the owner, 2026-11-28): after the restart the button goes by itself, once the machine
  // answers again (it went quiet, or its uptime started over); no page reload
  const restartWatch = useRef(0);
  useEffect(() => () => clearTimeout(restartWatch.current), []);
  const uptimeNow = () => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 2000); // a restarting machine doesn't answer: give up quickly
    return fetch('/api/diagnostics', { cache: 'no-store', signal: ac.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(d => (d && typeof d.uptime === 'number' ? d.uptime : null))
      .catch(() => null)
      .finally(() => clearTimeout(t));
  };
  const restartNow = async () => {
    setRestarting(true);
    const before = await uptimeNow();
    try {
      // the same restart as Save & Restart, nothing else sent (WebUIPlugin handleSettings)
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'restart=1',
      });
    } catch {
      setRestarting(false);
      return;
    }
    const started = Date.now();
    let wentDown = false;
    const check = async () => {
      const up = await uptimeNow();
      if (up === null) {
        wentDown = true;
      } else if (wentDown || (before !== null && up < before)) {
        // back after the restart: the button goes and the box shows the machine as it is now
        setRestarting(false);
        setOffNow(false);
        fetch('/api/settings', { cache: 'no-store' })
          .then(r => (r.ok ? r.json() : null))
          .then(d => {
            if (!d) return;
            setLive({ on: !!d.heatUpCheck, trip: d.heatUpTrip || null });
          })
          .catch(() => {});
        return;
      }
      // not back after a minute: the button can be pressed again
      if (Date.now() - started > 60000) {
        setRestarting(false);
        return;
      }
      restartWatch.current = setTimeout(check, 1000);
    };
    restartWatch.current = setTimeout(check, 1500);
  };
  const when = trip
    ? new Date(Date.now() - trip.ago * 1000).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';
  const tone = trip
    ? 'border-red-500 bg-red-500/20'
    : on
      ? 'border-green-500 bg-green-500/15'
      : 'border-base-content/15';
  return (
    <div className={`mt-4 rounded-lg border p-3 ${tone}`}>
      <label className='flex cursor-pointer items-center justify-between gap-3'>
        <span className='font-semibold'>Heat-up check - Safety feature</span>
        <input
          type='checkbox'
          className={`toggle${stopped ? ' dlz-blink' : ''}${on ? '' : ' dlz-toggle-off'}`}
          checked={on}
          onChange={() => {
            setField?.('heatUpCheck', !on);
            setLive(l => ({ trip: l?.trip ?? formData.heatUpTrip ?? null, on: !on }));
            setOffNow(on); // moved to off: "Restart now" shows; back on: it goes
            fetch('/api/settings', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: `heatUpCheck=${on ? 0 : 1}`,
            }).catch(() => {});
          }}
        />
      </label>
      {offNow && !on && (
        // under the switch, in Save & Restart's colour
        <div className='mt-2 flex justify-end'>
          <button type='button' className='btn btn-secondary btn-sm' disabled={restarting} onClick={restartNow}>
            {restarting ? 'Restarting…' : 'Restart now'}
          </button>
        </div>
      )}
      <p className='text-base-content/70 mt-1 text-sm'>
        If this box is red, the heater and pump are off. Restart the machine to heat again.
      </p>
      {/* the owner, 2026-11-28: after a trip its message shows here, above the line below, which always stays */}
      {trip && (
        <p className='text-base-content/70 mt-1 text-sm'>
          {`Tripped at ${when}: no rise in 60 seconds at full power, ${trip.from.toFixed(1)} → ${trip.to.toFixed(1)} °C, target ${Math.round(trip.target)} °C. Heater and pump are off until a restart.`}
        </p>
      )}
      <p className='text-base-content/70 mt-1 text-sm'>
        Turns the heater off if 60 seconds at full power does not raise the temperature by 5
        °C (stuck probe). Keep on.{' '}
        {/* the owner, 2026-11-28: while it's off, the red part says so and what to do; its underline blinks */}
        {on ? (
          <span className='font-semibold text-red-500'>Turn off only while troubleshooting.</span>
        ) : (
          <span className='dlz-blink-underline font-semibold text-red-500'>
            Heat-up check is OFF. Turn it back on when troubleshooting is done.
          </span>
        )}
      </p>
    </div>
  );
}

export function MachineTab({ formData, onChange, setField }) {
  const [steamPumpDraft, setSteamPumpDraft] = useState(null);

  return (
    <div className='space-y-4 sm:space-y-6'>
      {/* Temperature Settings */}
      <Section title='Temperature Settings'>
        <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
          <InputGroupField
            label='Default Steam Temperature'
            htmlFor='targetSteamTemp'
            unit='°C'
            unitAriaLabel='celsius'
            helpText='Recommended: 120–130 °C (140 at most)'
            defaultText='130 °C'
            noMargin
          >
            <input
              id='targetSteamTemp'
              name='targetSteamTemp'
              type='number'
              placeholder='130'
              max='140'
              value={formData.targetSteamTemp}
              onChange={onChange('targetSteamTemp')}
            />
          </InputGroupField>
          <InputGroupField
            label='Default Water Temperature'
            htmlFor='targetWaterTemp'
            unit='°C'
            unitAriaLabel='celsius'
            helpText='100 at most'
            defaultText='80 °C'
            noMargin
          >
            <input
              id='targetWaterTemp'
              name='targetWaterTemp'
              type='number'
              placeholder='80'
              max='100'
              value={formData.targetWaterTemp}
              onChange={onChange('targetWaterTemp')}
            />
          </InputGroupField>
          <InputGroupField
            label='Safety Feature: Shutdown Temperature'
            htmlFor='shutdownTemp'
            unit='°C'
            unitAriaLabel='celsius'
            helpText='Heater and pump turn off above this until a restart (150–170 °C)'
            defaultText='160 °C'
            noMargin
          >
            <input
              id='shutdownTemp'
              name='shutdownTemp'
              type='number'
              placeholder='160'
              min='150'
              max='170'
              value={formData.shutdownTemp}
              onChange={onChange('shutdownTemp')}
            />
          </InputGroupField>
        </div>
        <HeatUpCheckCell formData={formData} setField={setField} />
        <div className='mt-1 text-xs opacity-70'>Default = ON</div>
      </Section>

      {/* Machine Hardware Settings */}
      <Section title='Machine Settings'>
        <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
          <InputGroupField
            label='PID Values'
            htmlFor='pid'
            defaultText='58.397, 1.027, 249.055'
            unit={
              <>
                K<sub>p</sub>, K<sub>i</sub>, K<sub>d</sub>
              </>
            }
            noMargin
          >
            <input
              id='pid'
              name='pid'
              type='text'
              className='grow'
              placeholder='2.0, 0.1, 0.01'
              value={formData.pid}
              onChange={onChange('pid')}
            />
          </InputGroupField>
          <InputGroupField
            label='Thermal Feedforward Gain'
            htmlFor='kf'
            unit={
              <>
                K<sub>ff</sub>
              </>
            }
            helpText='Set to 0 to disable feedforward control.'
            defaultText='0'
            noteText='Recommended: 1 · steadier shot temperature'
            noMargin
          >
            <input
              id='kf'
              name='kf'
              type='number'
              step='0.001'
              className='grow'
              placeholder='0.600'
              value={formData.kf}
              onChange={onChange('kf')}
            />
          </InputGroupField>
          <SettingsFormField
            label='Pump Flow Coefficients'
            htmlFor='pumpModelCoeffs'
            helpText='Enter 2 values (flow at 1 bar, flow at 9 bar)'
            defaultText='10.205, 5.521'
            noteText='DeLonghi ECP, EC, Stilosa: 6.5, 1.1'
            noMargin
          >
            <input
              id='pumpModelCoeffs'
              name='pumpModelCoeffs'
              type='text'
              className='input input-bordered w-full'
              placeholder='10.205,5.521'
              value={formData.pumpModelCoeffs}
              onChange={onChange('pumpModelCoeffs')}
            />
          </SettingsFormField>
          <InputGroupField
            label='Temperature Offset (°C)'
            htmlFor='temperatureOffset'
            defaultText='0 °C'
            unit='°C'
            unitAriaLabel='celsius'
            noMargin
          >
            <input
              id='temperatureOffset'
              name='temperatureOffset'
              type='number'
              step='any'
              className='grow'
              placeholder='0'
              value={formData.temperatureOffset}
              onChange={onChange('temperatureOffset')}
            />
          </InputGroupField>
          {pressureAvailable.value && (
            <InputGroupField
              label='Pressure Sensor Rating'
              htmlFor='pressureScaling'
              unit='bar'
              helpText='Enter the bar rating of the pressure sensor being used'
              defaultText='16 bar'
              noMargin
            >
              <input
                id='pressureScaling'
                name='pressureScaling'
                type='number'
                step='any'
                className='grow'
                placeholder='0.0'
                value={formData.pressureScaling}
                onChange={onChange('pressureScaling')}
              />
            </InputGroupField>
          )}
          <InputGroupField
            label='Steam Pump Assist'
            htmlFor='steamPumpPercentage'
            defaultText={pressureAvailable.value ? '0.4 ml/s' : '4 %'}
            unit={pressureAvailable.value ? 'ml/s' : '%'}
            unitAriaLabel={pressureAvailable.value ? 'milliliter per second' : 'percent'}
            helpText={
              pressureAvailable.value
                ? 'How many ml/s to pump into the boiler during steaming'
                : 'What percentage to run the pump at during steaming'
            }
            noMargin
          >
            <input
              id='steamPumpPercentage'
              name='steamPumpPercentage'
              type='number'
              step='0.1'
              className='grow'
              placeholder={pressureAvailable.value ? '0.0' : '0.0 %'}
              value={
                steamPumpDraft ??
                String(formData.steamPumpPercentage / (pressureAvailable.value ? 10 : 1))
              }
              onChange={e => setSteamPumpDraft(e.target.value)}
              onBlur={e => {
                setSteamPumpDraft(null);
                // an emptied field keeps the value it had (REVIEW_980.md R5-19: it stored "NaN")
                const v = parseFloat(e.target.value);
                if (Number.isNaN(v)) return;
                setField('steamPumpPercentage', (v * (pressureAvailable.value ? 10 : 1)).toFixed(0));
              }}
            />
          </InputGroupField>
          {pressureAvailable.value && (
            <InputGroupField
              label='Pump Assist Cutoff'
              htmlFor='steamPumpCutoff'
              unit='bar'
              helpText='At how many bars should the pump assist stop. This makes it so the pump will only run when steam is flowing.'
              defaultText='2 bar'
              noMargin
            >
              <input
                id='steamPumpCutoff'
                name='steamPumpCutoff'
                type='number'
                step='any'
                className='grow'
                placeholder='0.0'
                value={formData.steamPumpCutoff}
                onChange={onChange('steamPumpCutoff')}
              />
            </InputGroupField>
          )}
          <SettingsFormField label='Alt Relay / SSR2 Function' htmlFor='altRelayFunction' defaultText='Grind' noMargin>
            <select
              id='altRelayFunction'
              name='altRelayFunction'
              className='select select-bordered w-full'
              value={formData.altRelayFunction ?? 1}
              onChange={onChange('altRelayFunction')}
            >
              <option value={0}>None</option>
              <option value={1}>Grind</option>
              <option value={2} disabled className='text-gray-400'>
                Steam Boiler (Coming Soon)
              </option>
            </select>
          </SettingsFormField>
        </div>
      </Section>

      {/* Alba Settings */}
      {ledControl.value && (
        <Section title='Alba Settings'>
          <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
            <SunriseColorField
              id='sunriseIdle'
              label='Idle Color'
              value={formData.sunriseIdle}
              fallback='#00ffff'
              onChange={onChange('sunriseIdle')}
            />
            <SunriseColorField
              id='sunriseActive'
              label='Brew Color'
              value={formData.sunriseActive}
              fallback='#0000ff'
              onChange={onChange('sunriseActive')}
            />
            <SunriseColorField
              id='sunriseFinished'
              label='Finished Color'
              value={formData.sunriseFinished}
              fallback='#00ff00'
              onChange={onChange('sunriseFinished')}
            />
            <SunriseColorField
              id='sunriseError'
              label='Error Color'
              value={formData.sunriseError}
              fallback='#ff0000'
              onChange={onChange('sunriseError')}
            />
          </div>
          <SettingsFormField
            label={`External LED (${((formData.sunriseExtBrightness / 255) * 100).toFixed(0)}%)`}
            htmlFor='sunriseExtBrightness'
            className='mt-4'
            noMargin
          >
            <input
              id='sunriseExtBrightness'
              name='sunriseExtBrightness'
              type='range'
              className='range w-full'
              min={0}
              max={255}
              step={1}
              value={formData.sunriseExtBrightness}
              onChange={onChange('sunriseExtBrightness')}
            />
          </SettingsFormField>
          <div className='border-base-content/5 mt-6 grid grid-cols-1 gap-4 border-t pt-6 md:grid-cols-2'>
            <TankDistanceField
              id='emptyTankDistance'
              label='Distance from sensor to bottom of the tank'
              value={formData.emptyTankDistance}
              onChange={onChange('emptyTankDistance')}
              onUseCurrent={() => setField('emptyTankDistance', tofDistance.value)}
            />
            <TankDistanceField
              id='fullTankDistance'
              label='Distance from sensor to the fill line'
              value={formData.fullTankDistance}
              onChange={onChange('fullTankDistance')}
              onUseCurrent={() => setField('fullTankDistance', tofDistance.value)}
            />
          </div>
        </Section>
      )}
    </div>
  );
}
