import { signal } from '@preact/signals';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { ApiServiceContext, machine } from '../../services/ApiService.js';
import { useDashboardState } from './useDashboardState.js';
import { useManualControls } from './cards/ManualCard.jsx';
import { SPOTS, nudgeSpots } from '../../utils/panelSpots.js';
import {
  BrewButton,
  LedDisplay,
  PanelBluetooth,
  PanelButton,
  PanelChart,
  PanelHotspot,
  PanelLabel,
  PanelLogo,
  PanelNote,
  PanelProfiles,
  PanelSlider,
  PanelStage,
  PanelTank,
} from '../../components/panel/index.js';
import { countsWeight, needsScale, weightOf } from '../../utils/stopBy.js';

/*
 * Template V2 (TEMPLATE_V2_972_UPDATED.md, point 8): the one-page panel, shown on Home in every
 * mode while a V2 theme is on in landscape (Home/index.jsx, utils/panelTheme.js). Its buttons are
 * the mode tabs; it runs on the same live data and controls as today's pages (useDashboardState,
 * useManualControls), so no machine logic is copied.
 */

// Module level, so they survive leaving the panel for another page and coming back:
// the button that woke the machine from Standby (it flashes until the temperature is reached) ...
const warming = signal(null); // 'water' | null
const WARM_MODE = { water: 3 };
// ... and a flush in STEAM that paused the machine's steam process (started again after the flush).
const steamAfterFlush = signal(false);
// ... and the mode STEAM's second tap goes back to.
const steamFrom = signal(null);

// A start waits this long for the machine to confirm its mode, as useDashboardState resends it.
const START_WAIT_MS = 6500;
// "Press MANUAL or PROFILES first" shows this long.
const NOTE_MS = 2500;

// The slider, Stop at and Tare send with apiService.send, which throws while the link is down:
// the panel hands useManualControls wrapped ones, so V1's stay as they are.
const safe =
  fn =>
  (...args) => {
    try {
      fn?.(...args);
    } catch {
      // not connected: dropped, and the panel is dimmed then
    }
  };

// The selected profile's own numbers, for Brew (PLAN_979.md #183, the owner: "it should display
// correct numbers"): its first step's pressure (null: a flow or power step) and its stop weight
// (a "Weight reached" target; null: none). Read once per selected profile.
function useBrewProfile(apiService, id) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    if (!apiService || !id) {
      setInfo(null);
      return undefined;
    }
    let cancelled = false;
    apiService
      .request({ tp: 'req:profiles:load', id })
      .then(res => {
        if (cancelled) return;
        const phases = res?.profile?.phases || [];
        const first = phases.find(ph => ph?.pump && typeof ph.pump === 'object');
        const firstPressure =
          first && first.pump.target === 'pressure' && first.pump.pressure > 0 ? first.pump.pressure : null;
        // #223: only a weight that stops the shot (Weight / Whichever first); scaleNeeded: weight only
        const type = res?.profile?.type;
        let stopWeight = null;
        for (const ph of phases) if (countsWeight(ph, type)) stopWeight = weightOf(ph);
        const scaleNeeded = phases.some(ph => needsScale(ph, type));
        setInfo({ firstPressure, stopWeight, scaleNeeded });
      })
      .catch(() => !cancelled && setInfo(null));
    return () => {
      cancelled = true;
    };
  }, [apiService, id]);
  return info;
}

export function PanelScreen({ theme }) {
  const { route } = useLocation();
  const ds = useDashboardState();
  const m = useManualControls({
    mode: ds.mode,
    isActive: ds.isActive,
    activate: ds.activate,
    deactivate: ds.deactivate,
    changeMode: ds.changeMode,
    currentWeight: ds.currentWeight ?? 0,
    currentPuckFlow: ds.currentPuckFlow ?? 0,
    bluetoothConnected: ds.bluetoothConnected ?? false,
    manualPressure: ds.manualPressure ?? 0,
    manualWeight: ds.manualWeight ?? 0,
    setManualPressure: safe(ds.setManualPressure),
    setManualWeight: safe(ds.setManualWeight),
    tare: safe(ds.tare),
    targetTemperature: ds.targetTemperature ?? 0,
    currentTemperature: ds.currentTemperature ?? 0,
    raiseTemp: ds.raiseTemp,
    lowerTemp: ds.lowerTemp,
    processInfo: ds.processInfo,
  });
  // The theme's own V2 moves added to the spots (utils/panelSpots.js)
  const nudgeKey = JSON.stringify(theme.nudge || {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const spots = useMemo(() => nudgeSpots(SPOTS, theme.nudge), [nudgeKey]);
  const b = spots.buttons;
  const d = spots.displays;
  // ds.mode shows a tapped mode at once; machineMode is the mode the machine has confirmed.
  const machineMode = machine.value.status.mode;

  // A mode change takes a moment (the machine confirms it in its status, useDashboardState resends
  // it for up to 6.5 s): a start waits for the confirmed mode, so it never runs in the old one, and
  // no resent mode change can stop it.
  const pendingStart = useRef(null); // { mode, start, at }
  // A start that waits runs what this page has when the mode is confirmed, not what it had at the
  // tap (REVIEW_980.md R5-17: from Grind, the tap's own start still sent a grind start).
  const dsNow = useRef(ds);
  dsNow.current = ds;
  const startIn = (mode, start) => {
    if (machineMode === mode) return start();
    pendingStart.current = { mode, start, at: Date.now() };
    ds.changeMode(mode);
  };
  useEffect(() => {
    const waiting = pendingStart.current;
    if (!waiting) return;
    if (Date.now() - waiting.at > START_WAIT_MS)
      pendingStart.current = null; // never came
    else if (machineMode === waiting.mode) {
      pendingStart.current = null;
      waiting.start();
    }
  }, [machineMode]);
  // Every mode button goes through toMode: it drops a start still waiting for another mode, which
  // would otherwise fire if that mode came back within 6.5 s. startIn sets its own.
  const toMode = mode => {
    pendingStart.current = null;
    ds.changeMode(mode);
  };

  // What runs, from the machine (the status' process.k: 'shot' | 'flush' | 'steam' | 'water' |
  // 'grind'), so a flush or the machine's own steam process is never taken for a shot, a flush
  // started on another device included. A Start just tapped shows before the status does: while
  // nothing runs yet, ds.isActive (the pending Start) counts, so BREW lights at once and a quick
  // second tap stops it.
  const p = ds.processInfo;
  const runKind = p?.a ? p.k : null;
  const shotRuns =
    runKind === 'shot' || (ds.isActive && !runKind && (ds.mode === 5 || ds.mode === 1));
  const waterRuns = runKind === 'water' || (ds.isActive && !runKind && ds.mode === 3);
  // FLUSH lit: the machine says a flush runs, or this page asked for one under 2 s ago and the
  // status hasn't shown it yet (it expires by itself, so a refused flush never stays lit).
  const flushing = runKind === 'flush' || ds.flushAsked;
  // No link: the panel dims and every button is off, except SETTINGS, which only opens a page, so
  // there is always a way off the panel. A safety stop no longer dims it (the owner, 2026-11-28: the
  // front page stays as if nothing happened); the machine itself refuses heater and pump commands
  // until a restart (GaggiMateController errorState).
  const offline = !machine.value.connected;
  const dead = offline;

  // From Standby the heater is off: WATER's first tap only wakes the machine into water mode, and
  // WATER flashes until the temperature is reached; the second tap starts (the owner, 2026-10-31).
  // Reached: within 5 °C of the target, today's rule (ActionCard's preheated).
  const ready = Math.abs((ds.targetTemperature ?? 0) - (ds.currentTemperature ?? 0)) < 5;
  const w = warming.value;
  useEffect(() => {
    // reached, or another mode was picked (STANDBY, MANUAL ...): the flash ends
    if (w && (ds.mode !== WARM_MODE[w] || (ready && machineMode === WARM_MODE[w])))
      warming.value = null;
  }, [w, ds.mode, machineMode, ready]);
  const wake = (button, mode) => {
    warming.value = button;
    toMode(mode);
  };
  // STEAM flashes while steam heats, from any mode, as today's "Preheating..." (ActionCard: once
  // reached it stays reached until the mode or the target changes).
  const [steamReady, setSteamReady] = useState(false);
  useEffect(() => setSteamReady(false), [ds.mode, ds.targetTemperature]);
  useEffect(() => {
    if (ready) setSteamReady(true);
  }, [ready, ds.mode, ds.targetTemperature]);

  // The note over BREW: a new one replaces the last.
  const [note, setNote] = useState('');
  const noteTimer = useRef(0);
  const say = text => {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(''), NOTE_MS);
  };
  useEffect(() => () => clearTimeout(noteTimer.current), []);
  // #223: why BREW didn't start (the machine's own BREW button too) or a weight-only shot (985: or a Manual shot with
  // STOP AT) stopped. The first status
  // and a lower count after a restart only set the mark; a stop is said only after a run this page saw (B2, B9).
  const refusedSeen = useRef(null);
  useEffect(() => {
    const br = ds.brewRefused;
    if (refusedSeen.current !== null && br > refusedSeen.current)
      say(
        ds.mode === 5
          ? 'Scale not connected: STOP AT needs the scale'
          : `Scale not connected: ${ds.selectedProfile || 'this profile'} stops by weight`,
      );
    refusedSeen.current = br;
  }, [ds.brewRefused]);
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

  // BREW brews only in the mode picked with MANUAL or PROFILES (the owner, 2026-11-01: "you must
  // press manual or profiles for brew button to work"): the manual shot, or the picked profile.
  // Elsewhere (Standby, steam, water) it only says so; MANUAL and PROFILES heat to their own
  // temperatures, and TEMP's colour shows when the boiler is off target.
  const onBrew = () => {
    if (ds.mode !== 1 && ds.mode !== 5) return say('Press MANUAL or PROFILES first');
    if (flushing) return; // a flush runs: leave it
    if (ds.mode === 1) {
      if (shotRuns) return ds.deactivate(); // Stop (the machine clears it at once: no Finish)
      // Finish, after a shot only: a flush left on screen (the page wasn't open for it, or it
      // came from another device) would take the tap; a start clears it by itself
      if (ds.isFinished && p?.k === 'shot') return ds.clear(); // profile mode stays
      // #223: weight only and no scale: the machine would refuse it, so it isn't sent
      if (brewProfile?.scaleNeeded && !ds.volumetricAvailable)
        return say(`Scale not connected: ${ds.selectedProfile || 'this profile'} stops by weight`);
      return startIn(1, () => dsNow.current.activate()); // the picked profile, in the confirmed mode
    }
    // 985: STOP AT on and no scale: the machine would refuse the start, so it isn't sent
    if (!(machineMode === 5 && m.running) && m.weightArmed && !ds.volumetricAvailable)
      return say('Scale not connected: STOP AT needs the scale');
    // Manual: start / stop, as the cup button. A tap while the machine is still switching (right
    // after MANUAL) waits for it like every start.
    return machineMode === 5 ? m.togglePump() : startIn(5, () => dsNow.current.activate());
  };

  // WATER: one tap switches to water and starts hot water, which WATER blinks for; a tap while it
  // runs stops it (the owner, 2026-11-03: "when i press water it should start pouring and flashing
  // when i ress it again it shoulld stop"). A tap while the start still waits for the machine to
  // confirm water mode drops the start (it used to start it again), so a quick second tap stops
  // too. While a flush runs it does nothing, like BREW.
  const onWater = () => {
    if (flushing) return;
    if (ds.mode === 0) return wake('water', 3); // Standby: warm up first
    warming.value = null;
    const waiting = pendingStart.current;
    if (waiting?.mode === 3 && Date.now() - waiting.at <= START_WAIT_MS) {
      pendingStart.current = null; // never sent: nothing pours, the machine stays in water mode
      return;
    }
    return ds.mode === 3 && waterRuns ? ds.deactivate() : startIn(3, () => dsNow.current.activate());
  };

  // FLUSH (the owner, 2026-10-31 and 2026-11-01: "flush is always momentary", "after flush goes to
  // button where it came from"): a tap runs the 5 s flush at once in every mode, Standby too; a
  // second tap stops it early; the mode never changes. Ignored while hot water runs. In STEAM the
  // machine's own steam process runs, and the machine refuses a flush while anything runs, so that
  // process is stopped first and started again after. Every stop here goes once (stopOnce): a
  // resent stop would end the flush that starts right after it.
  const onFlush = () => {
    if (flushing) {
      ds.stopOnce();
      return ds.clear(); // second tap: stop early
    }
    if (runKind && runKind !== 'steam') return; // hot water runs: leave it
    // a mode change still on its way: the flush waits for it, or a resend would stop the flush
    if (ds.mode !== machineMode) return startIn(ds.mode, () => dsNow.current.startFlush());
    // (WATER's warm-up flash stays: a flush doesn't change the mode)
    if (runKind === 'steam') {
      steamAfterFlush.value = true;
      ds.stopOnce();
    }
    ds.startFlush();
  };
  // A flush that ended by itself stays as the last process ('flush', not running): cleared, so it
  // never shows as a finished shot and FLUSH can run again. Once per flush: armed whenever a flush
  // is seen running, used up by its clear (every flush lasts about 5000 ms, so its time can't tell
  // two flushes apart).
  const flushToClear = useRef(false);
  useEffect(() => {
    if (p?.k !== 'flush') return;
    if (p.a) {
      flushToClear.current = true;
      return;
    }
    if (flushToClear.current) {
      flushToClear.current = false;
      ds.clear();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.k, p?.a]);
  // After the flush (ended, stopped, or refused), still in STEAM: the steam process again, as the
  // machine would start it. Any mode change drops this (the machine starts steam again itself when
  // STEAM is picked anew). Steam still running with no flush coming means the stop never reached
  // the machine: nothing to start again, or steam would come back after its 10-minute safety stop.
  useEffect(() => {
    if (!steamAfterFlush.value) return;
    if (ds.mode !== 2) {
      steamAfterFlush.value = false;
      return;
    }
    if (runKind === 'steam' && !flushing) {
      steamAfterFlush.value = false;
      return;
    }
    if (flushing || runKind) return;
    steamAfterFlush.value = false;
    ds.activate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ds.mode, flushing, runKind]);

  // STEAM: switches to steam, and the machine heats the boiler on its own; a second tap goes back
  // to where it came from (the owner, 2026-11-04: "if i press it again is shoud go to wherre it came
  // from profile standdby or manual"), never to Water ("it should not go back to water"): Standby
  // then, or if that isn't known (a reload, steam picked on another device). While a flush runs it
  // does nothing, like WATER and BREW.
  const onSteam = () => {
    if (flushing) return;
    warming.value = null;
    if (ds.mode === 2) return toMode(steamFrom.value ?? 0);
    steamFrom.value = ds.mode === 1 || ds.mode === 5 ? ds.mode : 0;
    toMode(2);
  };
  useEffect(() => {
    if (ds.mode !== 2) steamFrom.value = null;
  }, [ds.mode]);
  // PROFILES: into profile mode (the machine's Brew mode) and the profile window, a dark window over
  // the panel with the profile names to pick from (the owner, 2026-11-02: "black window needs to
  // pop when i press profiles with their names then i can chose"); the mode only when not in it
  // already (a mode change stops and clears). Profile mode stays after a shot, stopped or
  // finished, until MANUAL.
  const [profilesOpen, setProfilesOpen] = useState(false);
  const onProfiles = () => {
    warming.value = null;
    if (ds.mode !== 1) toMode(1);
    setProfilesOpen(true);
  };
  // MANUAL (the owner, 2026-11-01): back to Manual; BREW then pulls a manual shot. Not into the mode
  // it is in, which would stop and clear a finished shot's numbers.
  const onManual = () => {
    warming.value = null;
    if (ds.mode !== 5) toMode(5);
  };

  // TEMP's LEDs (the owner, 2026-10-31: "in temp window chnage color of leds to different color
  // saying its not corerct temp"): the theme colour within 5 °C of the target, red when hotter,
  // blue when colder, with a slow pulse. Red shows during a shot too; blue not while something
  // runs, where the temperature may dip. The theme colour in Standby (no target). Between 4 and 5 °C
  // the colour stays, so it doesn't flicker.
  const tone = useRef(null);
  const off = (ds.currentTemperature ?? 0) - (ds.targetTemperature ?? 0);
  let nextTone = off > 5 ? 'hot' : off < -5 ? 'cold' : Math.abs(off) < 4 ? null : tone.current;
  if (ds.mode === 0 || (nextTone === 'cold' && ds.isActive)) nextTone = null;
  tone.current = nextTone;
  // During a live shot (the owner: "disable flush water steam settings  buttons  during live
  // shot", and PROFILES too): MANUAL the same, a mode change would stop the shot.
  const shotLocked = shotRuns;
  // PROFILES turned off (a live shot, the panel off): its window goes too
  useEffect(() => {
    if (shotLocked || dead) setProfilesOpen(false);
  }, [shotLocked, dead]);
  // TEMP − / +: today's Temp tile rule (utils/metricDefinitions.js): not in Standby, where the
  // machine has no target and the setpoint shows ---, and not while a profile shot runs.
  const tempOff = ds.mode === 0 || (ds.mode === 1 && shotRuns);
  // The manual shot's settings: dimmed in profile mode, where the picked profile sets pressure and
  // weight; they still set the next manual shot.
  const manualDim = ds.mode === 1;
  // Brew (#183): the slider and BAR show the profile's pressure (the running step's target during
  // the shot, else its first step's), STOP AT its stop weight; you can't change them, the profile
  // decides. Manual keeps its own.
  const apiService = useContext(ApiServiceContext);
  const brewProfile = useBrewProfile(apiService, manualDim ? ds.selectedProfileId : null);
  const brewPressure = shotRuns ? ds.targetPressure ?? 0 : brewProfile?.firstPressure ?? 0;
  const shownBar = manualDim ? brewPressure : m.shownPressure;
  const brewStop = brewProfile?.stopWeight ? String(Math.round(brewProfile.stopWeight * 10) / 10) : '---';
  // a blank keeps the digits in place below 10 bar
  const pad = s => (s.length < 4 ? ` ${s}` : s);
  // TARE's letters light while TARE or the WEIGHT window is pressed, STOP AT's while its window is
  // (the owner, 2026-11-02: "tare letters should light up when pressed same for stop at"), by the
  // same CSS press as − and +'s rings, so as fast ("make stop at and tare same light speed as plus
  // minus buttons"): `lights` / `litBy`, panel.css
  // BREW and the chart's timer count shots only, never a flush
  const shotElapsed = p?.k === 'shot' ? m.elapsed : 0;
  // the status says a shot runs now: their time counts on between statuses (BREW_TIMER_974_PLAN.md)
  const shotLive = !!p?.a && p?.k === 'shot';

  // A control greyed out by the mode does nothing; a press says what to press instead (the owner,
  // 2026-11-02: "if in mode that greys out certain contolls , if still pressed or slided pressed
  // pop up switch mode")
  const stopFirst = () => say('Stop the shot first');
  const manualFirst = () => say('Press MANUAL first');
  const tempBlocked = () =>
    say(ds.mode === 0 ? 'Press MANUAL or PROFILES first' : 'Stop the shot first');
  const tareBlocked = shotRuns ? stopFirst : undefined; // no scale and no shot: just off

  return (
    <PanelStage
      theme={theme}
      data-slot='home'
      offline={offline}
      dead={dead}
      overlayOff={shotRuns || profilesOpen || ds.mode === 0} // #220: the face overlay stops during a shot; #221: off in standby (the owner)
    >
      <PanelLogo spot={spots.logo} />
      <PanelButton spot={b.standby} lit={ds.mode === 0} onPress={() => toMode(0)} />
      <PanelButton
        spot={b.manual}
        lit={ds.mode === 5}
        disabled={shotLocked}
        onPress={onManual}
        onBlocked={stopFirst}
      />
      <PanelButton
        spot={b.profiles}
        words={ds.selectedProfile || 'PROFILES'}
        lit={ds.mode === 1}
        disabled={shotLocked}
        onPress={onProfiles}
        onBlocked={stopFirst}
      />
      <PanelButton
        spot={b.steam}
        lit={ds.mode === 2}
        flash={ds.mode === 2 && !steamReady}
        disabled={shotLocked}
        onPress={onSteam}
        onBlocked={stopFirst}
      />
      {/* blinks while it warms up from Standby, and while hot water pours */}
      <PanelButton
        spot={b.water}
        lit={ds.mode === 3}
        flash={w === 'water' || waterRuns}
        disabled={shotLocked}
        onPress={onWater}
        onBlocked={stopFirst}
      />
      <PanelButton
        spot={b.flush}
        lit={flushing}
        disabled={shotLocked}
        onPress={onFlush}
        onBlocked={stopFirst}
      />
      {/* with no video: nothing for the theme's None ('blank'), else the carved words */}
      <BrewButton
        spot={b.brew}
        face={theme.brewVideo === 'blank' ? 'blank' : 'words'}
        running={shotRuns}
        elapsed={shotElapsed}
        live={shotLive}
        onPress={onBrew}
      />
      {note && <PanelNote spot={b.brew} text={note} />}
      <LedDisplay spot={d.flow} value={m.bluetoothConnected ? m.currentPuckFlow.toFixed(1) : '--'} />
      <LedDisplay
        spot={d.weight}
        value={m.bluetoothConnected ? m.currentWeight.toFixed(1) : '--'}
      />
      <PanelButton
        spot={b.tare}
        lights='tare'
        disabled={!m.canTare}
        onPress={m.tare}
        onBlocked={tareBlocked}
      />
      {/* the whole WEIGHT window tares too, the whole STOP AT window turns the stop on and off */}
      <PanelHotspot
        box={d.weight.glass}
        label='Tare'
        lights='tare'
        disabled={!m.canTare}
        onPress={m.tare}
        onBlocked={tareBlocked}
      />
      <LedDisplay
        spot={d.temp}
        value={(ds.currentTemperature ?? 0).toFixed(1)}
        tone={tone.current}
      />
      <LedDisplay spot={d.pressure} value={(ds.currentPressure ?? 0).toFixed(1)} />
      <PanelButton
        spot={b.stopDown}
        hold
        disabled={manualDim}
        onPress={() => m.changeWeight(-1)}
        onBlocked={manualFirst}
      />
      <LedDisplay
        spot={d.stopAt}
        dim={manualDim}
        value={manualDim ? brewStop : m.weightArmed ? String(m.weightShown) : '---'}
      />
      <PanelHotspot
        box={d.stopAt.glass}
        label='Stop at: on or off'
        lights='stop'
        disabled={manualDim}
        onPress={m.toggleWeightArmed}
        onBlocked={manualFirst}
      />
      <PanelButton
        spot={b.stopUp}
        hold
        disabled={manualDim}
        onPress={() => m.changeWeight(1)}
        onBlocked={manualFirst}
      />
      {/* says what a press does: ON while the stop is off (---), OFF while it is on (the owner) */}
      <PanelButton
        spot={b.off}
        words={m.weightArmed ? 'OFF' : 'ON'}
        fullRing
        disabled={manualDim}
        onPress={m.toggleWeightArmed}
        onBlocked={manualFirst}
      />
      <PanelButton
        spot={b.tempDown}
        hold
        disabled={tempOff}
        onPress={() => m.changeTemp(-1)}
        onBlocked={tempBlocked}
      />
      <LedDisplay spot={d.tempSet} value={ds.mode === 0 ? '---' : String(m.shownTemp)} />
      <PanelButton
        spot={b.tempUp}
        hold
        disabled={tempOff}
        onPress={() => m.changeTemp(1)}
        onBlocked={tempBlocked}
      />
      <PanelSlider
        spot={spots.slider}
        dim={manualDim}
        value={shownBar}
        onChange={m.changePressure}
        onBlocked={manualDim ? manualFirst : undefined}
      />
      <LedDisplay spot={d.bar} dim={manualDim} value={pad(shownBar.toFixed(1))} />
      <PanelChart spot={spots.chart} running={shotRuns} elapsed={shotElapsed} live={shotLive} />
      <PanelTank spot={spots.tank} percent={ds.waterLevelPercent} />
      <PanelBluetooth spot={spots.bt} on={ds.bluetoothConnected} />
      {spots.labels
        .filter(label => !theme.panelHide?.includes(label[0]))
        .map(label => (
          <PanelLabel
            key={label[0]}
            label={label}
            litBy={label[0] === 'STOP AT' ? 'stop' : undefined}
          />
        ))}
      <PanelButton
        spot={b.settings}
        live
        disabled={shotLocked}
        onPress={() => route('/settings')}
        onBlocked={stopFirst}
      />
      {profilesOpen && <PanelProfiles onClose={() => setProfilesOpen(false)} />}
    </PanelStage>
  );
}
