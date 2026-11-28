// "Stop by" (#223, owner 2026-11-20): each phase stops by its Time, its Weight only (the time is then a safety limit
// and the shot never runs without the scale) or Whichever comes first. A phase saved before this gets today's
// behaviour, the same rule as the machine's deriveStopBy (src/display/models/profile.h).
export const SAFETY_DEFAULT = 180;
export const STOP_CHOICES = [
  ['time', 'Time'],
  ['weight', 'Weight'],
  ['first', 'Whichever first'],
];
const KINDS = ['time', 'weight', 'first'];
export const weightOf = ph =>
  (ph?.targets || []).find(t => t.type === 'volumetric' && Number(t.value) > 0)?.value || 0;
export const stopByOf = (ph, type) =>
  KINDS.includes(ph?.stopBy) ? ph.stopBy : !weightOf(ph) ? 'time' : type === 'standard' ? 'weight' : 'first';
export const countsWeight = (ph, type) => weightOf(ph) > 0 && stopByOf(ph, type) !== 'time';
export const needsScale = (ph, type) => weightOf(ph) > 0 && stopByOf(ph, type) === 'weight';
// a number as it should read: 8.900001 -> 8.9 (real decimals stay)
export const shown = v => (v !== '' && Number.isFinite(Number(v)) ? +Number(v).toFixed(3) : v);

const EXTRA = { pumped: ['water drawn', 'ml'], pressure: ['pressure', 'bar'], flow: ['flow', 'ml/s'] };
// The editors' blue line: when this phase stops, with the extra stops added with +.
export function stopSentence(ph, type) {
  const by = stopByOf(ph, type);
  const g = shown(weightOf(ph));
  const s = shown(ph?.duration || 0);
  const base =
    by === 'time'
      ? `Stops at ${s} s. The weight is not used, even with the scale on.`
      : by === 'weight'
        ? `Stops at ${g} g (safety limit ${s} s). BREW won't start without the scale.`
        : `Stops at ${g} g or ${s} s, whichever comes first.`;
  const extras = (ph?.targets || [])
    .filter(t => t.type !== 'volumetric' && EXTRA[t.type])
    .map(
      t =>
        `${EXTRA[t.type][0]}${t.type === 'pumped' ? '' : t.operator === 'lte' ? ' below' : ' above'} ${shown(t.value)} ${EXTRA[t.type][1]}`,
    );
  return extras.length ? `${base} Also stops if ${extras.join(' or ')}.` : base;
}

// On save: every phase's Stop by written (no weight: Time, review B11; a Time phase keeps no hidden weight, B18).
// Advanced: every phase its own temperature (0 -> the profile's) and the profile's = phase 1's (D1); Simple: the
// phases use the profile's one temperature (B8).
export function prepareForSave(data) {
  const type = data?.type;
  const top = Number(data?.temperature) || 93;
  const phases = (data?.phases || []).map(ph => {
    const stopBy = weightOf(ph) > 0 ? stopByOf(ph, type) : 'time';
    const targets =
      stopBy === 'time' ? (ph.targets || []).filter(t => t.type !== 'volumetric') : ph.targets || [];
    const temperature = type === 'pro' ? (Number(ph.temperature) > 0 ? Number(ph.temperature) : top) : 0;
    return { ...ph, stopBy, targets, temperature };
  });
  const temperature = type === 'pro' && phases[0] ? phases[0].temperature : top;
  return { ...data, phases, temperature };
}

// The charts: a Weight phase has no real length (its time is the safety limit), so it is drawn as long as the last
// shot with the profile took (minus the other phases), 30 s with none, and labelled "until X g".
export function drawnProfile(data, lastShotSeconds) {
  const phases = Array.isArray(data?.phases) ? data.phases : [];
  const type = data?.type;
  if (!phases.some(ph => needsScale(ph, type))) return data;
  const others = phases.reduce((s, ph) => s + (needsScale(ph, type) ? 0 : Number(ph.duration) || 0), 0);
  const len = lastShotSeconds > 0 ? Math.max(5, Math.round(lastShotSeconds - others)) : 30;
  return {
    ...data,
    phases: phases.map(ph =>
      needsScale(ph, type) ? { ...ph, duration: len, until: shown(weightOf(ph)) } : ph,
    ),
  };
}
