import { useState, useEffect, useCallback, useRef } from 'preact/hooks';
import { dbg } from '../../../utils/pageLog.js';
import { useQuery } from 'preact-fetching';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faScaleBalanced } from '@fortawesome/free-solid-svg-icons/faScaleBalanced';
import { machine } from '../../../services/ApiService.js';
import { Spinner } from '../../../components/Spinner.jsx';
import Section from '../../../components/Card.jsx';
import { faSignal } from '@fortawesome/free-solid-svg-icons/faSignal';
import { faNetworkWired } from '@fortawesome/free-solid-svg-icons/faNetworkWired';
import { faBatteryFull } from '@fortawesome/free-solid-svg-icons/faBatteryFull';
import { faBatteryThreeQuarters } from '@fortawesome/free-solid-svg-icons/faBatteryThreeQuarters';
import { faBatteryHalf } from '@fortawesome/free-solid-svg-icons/faBatteryHalf';
import { faBatteryQuarter } from '@fortawesome/free-solid-svg-icons/faBatteryQuarter';
import { faBatteryEmpty } from '@fortawesome/free-solid-svg-icons/faBatteryEmpty';
import { BluetoothTabSkeleton } from '../../../components/skeletons/SettingsSkeletons.jsx';

function batteryIcon(pct) {
  if (pct >= 87) return faBatteryFull;
  if (pct >= 62) return faBatteryThreeQuarters;
  if (pct >= 37) return faBatteryHalf;
  if (pct >= 12) return faBatteryQuarter;
  return faBatteryEmpty;
}

function batteryColorClass(pct) {
  if (pct <= 9) return 'text-error';
  if (pct <= 29) return 'text-warning';
  return 'text-base-content/60';
}

export function BluetoothTab() {
  const [key, setKey] = useState(0);
  const [scaleData, setScaleData] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  // Connect (PLAN_979.md #162, the owner: "nothing happens it looks like itss frozen"): the
  // machine connects a few seconds after it is asked, so the scale shows "Connecting..." and the
  // page asks every second until it is connected, up to 20 s; then "Couldn't connect".
  const [connecting, setConnecting] = useState(null); // that scale's uuid
  const [failed, setFailed] = useState(null); // that scale's uuid
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const mode = machine.value.status.mode;

  useEffect(() => {
    const intervalHandle = setInterval(() => {
      setKey(Date.now().valueOf());
    }, 10000);

    return () => clearInterval(intervalHandle);
  }, []);

  const {
    isLoading,
    isError,
    data: fetchedScales = [],
  } = useQuery(`scales-${key}`, async () => {
    const response = await fetch(`/api/scales/list`);
    const data = await response.json();
    return data;
  });

  // Aliased, not renamed: useQuery returns isLoading/isError. Destructuring
  // isInfoLoading/isInfoError left both permanently undefined, so this query's
  // loading and error states were never observed — the error branch below could
  // not fire for it at all.
  const {
    isLoading: isInfoLoading,
    isError: isInfoError,
    data: connectedScale = [],
  } = useQuery(`scale-info-${key}`, async () => {
    const response = await fetch(`/api/scales/info`);
    const data = await response.json();
    return data;
  });

  useEffect(() => {
    // A refresh still on its way, or one that failed, keeps what is shown; once both are in, the
    // list follows them, an empty one too (REVIEW_980.md R5-16: with an empty scan list it never
    // changed, so a scale that was turned off stayed "Connected").
    if (isLoading || isInfoLoading || isError || isInfoError) return;
    setScaleData(connectedScale?.connected ? [connectedScale] : Array.isArray(fetchedScales) ? fetchedScales : []);
  }, [connectedScale, fetchedScales, isLoading, isInfoLoading, isError, isInfoError]);

  const onScan = useCallback(async () => {
    setIsScanning(true);
    try {
      await fetch('/api/scales/scan', {
        method: 'post',
      });
      setKey(Date.now().valueOf());
    } catch (error) {
      console.error('Scan failed:', error);
    } finally {
      setIsScanning(false);
    }
  }, [setIsScanning]);

  const onConnect = useCallback(async uuid => {
    setConnecting(uuid);
    setFailed(null);
    let connected = false;
    try {
      const data = new FormData();
      data.append('uuid', uuid);
      await fetch('/api/scales/connect', {
        method: 'post',
        body: data,
      });
      const until = Date.now() + 20000;
      while (alive.current && Date.now() < until) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        try {
          const info = await (await fetch('/api/scales/info')).json();
          if (info?.connected) {
            connected = true;
            if (alive.current) setScaleData([info]); // at once, not at the next refresh
            break;
          }
        } catch {
          // the machine busy for a moment: ask again next second
        }
      }
    } catch (error) {
      console.error('Connection failed:', error);
    }
    dbg(`scale connect ${uuid}: ${connected ? 'connected' : "couldn't connect in 20 s"}`); // #164
    if (!alive.current) return;
    setConnecting(null);
    if (!connected) setFailed(uuid);
    setKey(Date.now().valueOf());
  }, []);

  // Refreshing every 10s works by changing the QUERY KEY, so useQuery treats
  // each refresh as a brand-new query and reports isLoading: true. Rendering
  // that as a first load tore the whole list down for a skeleton twice a minute
  // — the flicker — and relabelled the button "Scanning..." while nothing was
  // scanning. Keep what is on screen and revalidate underneath it: the skeleton
  // is for having nothing to show, not for having something slightly stale.
  const hasData = scaleData.length > 0;
  const loading = (isLoading || isInfoLoading) && !hasData;
  // A real scan, as opposed to a background refresh. Only this drives the button.
  const scanning = isScanning;

  return (
    <div className='space-y-4 sm:space-y-6'>
      <Section title='Bluetooth Devices'>
        <div className='flex flex-col gap-4'>
          <div className='border-base-content/5 flex flex-row items-center justify-between gap-4 border-b pb-4'>
            {/* the owner's words (2026-11-02) */}
            <span className='text-base-content/75 text-sm'>
              Scan for nearby Bluetooth scales to connect them to Delongezzi. SCALE TURNS OFF IN
              STAND BY AND AUTORECONNECT IN BREW/PROFILE
            </span>
            <button
              type='button'
              className='btn btn-primary btn-sm shrink-0'
              onClick={onScan}
              disabled={loading || scanning || mode === 0}
            >
              {mode > 0 && scanning ? 'Scanning...' : 'Scan for Devices'}
              {mode > 0 && scanning && <Spinner size={4} className='ml-2' />}
            </button>
          </div>

          <div className='w-full'>
            {mode === 0 && (
              <div className='border-base-content/8 bg-base-200/40 rounded-xl border py-12 text-center'>
                <div className='flex flex-col items-center space-y-4'>
                  <div>
                    <h3 className='text-base-content text-lg font-medium'>System in Standby</h3>
                    <p className='text-base-content/70 text-sm'>
                      Please put Delongezzi in any mode but Standby to use Bluetooth scales.
                    </p>
                  </div>
                </div>
              </div>
            )}
            {mode > 0 &&
              (loading ? (
                <BluetoothTabSkeleton />
              ) : (
                <ScaleList
                  isError={isError && !hasData}
                  isInfoError={isInfoError && !hasData}
                  scaleData={scaleData}
                  onConnect={onConnect}
                  connecting={connecting}
                  failed={failed}
                />
              ))}
            <div className='mt-4'>
              <div className='alert alert-warning text-xs'>
                <span>
                  Scales are automatically refreshed every 10 seconds. Use the scan button to
                  discover new devices.
                </span>
              </div>
            </div>
          </div>
          <BtStandbySwitch />
        </div>
      </Section>
    </div>
  );
}

// Bluetooth standby between shots (2026-10-19): while a scale is connected, the machine's one
// radio gives Wi-Fi more time between shots. Off by default; saved the moment it's flipped.
function BtStandbySwitch() {
  const [on, setOn] = useState(null);
  useEffect(() => {
    fetch('/api/settings', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && setOn(!!d.btStandby))
      .catch(() => {});
  }, []);
  return (
    <div className='border-base-content/5 border-t pt-4'>
      <label className='flex cursor-pointer items-center justify-between gap-3'>
        <span className='font-semibold'>Bluetooth standby between shots</span>
        <input
          type='checkbox'
          className='toggle'
          checked={!!on}
          disabled={on === null}
          onChange={() => {
            const next = !on;
            setOn(next);
            fetch('/api/settings', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: `btStandby=${next ? 1 : 0}`,
            })
              .then(r => {
                if (!r.ok) setOn(!next);
              })
              .catch(() => setOn(!next));
          }}
        />
      </label>
      <p className='text-base-content/70 mt-1 text-sm'>
        Turn on only if pages load slowly while your scale is connected. If your scale disconnects,
        turn it off.
      </p>
    </div>
  );
}

function ScaleList(props) {
  // No loading props: the caller only renders this once there is something to
  // show, and keeps it mounted through refreshes rather than swapping in a
  // skeleton. The branch that used to be here could never be reached.
  const { isError, isInfoError, scaleData, onConnect, connecting, failed } = props;
  if (isError || isInfoError) {
    return (
      <div className='alert alert-error'>
        <span>Error loading devices. Please try again.</span>
      </div>
    );
  }
  return (
    <>
      {scaleData.length > 0 ? (
        <div className='space-y-4'>
          {scaleData.map(scale => (
            <div
              key={scale.uuid}
              className='border-base-content/10 bg-base-100 flex flex-col space-y-4 rounded-xl border p-4 shadow-sm md:flex-row md:items-center md:justify-between md:space-y-0'
            >
              <div className='flex items-center space-x-4'>
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${
                    scale.connected
                      ? 'bg-success/20 text-success'
                      : 'bg-base-200 text-base-content/50'
                  }`}
                >
                  <FontAwesomeIcon icon={faScaleBalanced} size='lg' />
                </div>
                <div>
                  <h4 className='text-base-content font-bold'>
                    {scale.name || 'Unknown Scale'}
                    <span
                      className={`ml-2 inline-block h-2 w-2 rounded-full ${
                        scale.connected ? 'bg-success' : 'bg-base-content/20'
                      }`}
                    ></span>
                  </h4>
                  <p className='text-base-content/70 flex items-center space-x-2 text-sm'>
                    <span className='font-mono text-xs'>{scale.uuid}</span>
                    {scale.connected && scale.hasBattery && typeof scale.battery === 'number' && (
                      <span
                        className={`flex items-center gap-1 ${batteryColorClass(scale.battery)}`}
                      >
                        <FontAwesomeIcon icon={batteryIcon(scale.battery)} /> {scale.battery}%
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className='flex items-center space-x-3'>
                {scale.connected ? (
                  <div className='badge badge-success gap-2'>Connected</div>
                ) : (
                  <>
                    {failed === scale.uuid && (
                      <span className='text-error text-sm'>Couldn&apos;t connect</span>
                    )}
                    <button
                      type='button'
                      className='btn btn-primary btn-sm'
                      disabled={!!connecting}
                      onClick={() => onConnect(scale.uuid)}
                    >
                      {connecting === scale.uuid ? 'Connecting...' : 'Connect'}
                      {connecting === scale.uuid && <Spinner size={4} className='ml-2' />}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className='border-base-content/8 bg-base-200/40 rounded-xl border py-12 text-center'>
          <div className='flex flex-col items-center space-y-4'>
            <div className='text-base-content/30 text-6xl'>
              <FontAwesomeIcon icon={faScaleBalanced} />
            </div>
            <div>
              <h3 className='text-base-content text-lg font-medium'>No scales found</h3>
              <p className='text-base-content/70 text-sm'>
                Click "Scan" to discover Bluetooth scales nearby
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
