import { ExtendedProfileChart } from './ExtendedProfileChart.jsx';

/**
 * ProcessProfileChart extends ExtendedProfileChart to support highlighting the currently active phase
 * during brewing. It automatically determines which phase is currently active based on the process info.
 */
export function ProcessProfileChart({
  data,
  processInfo = null,
  className = 'max-h-36 w-full',
  style,
}) {
  // Determine which phase is currently active based on the process info
  const getActivePhaseIndex = () => {
    if (!processInfo || !processInfo.a || !processInfo.l || !data?.phases) {
      return null;
    }

    // Find the phase that matches the current phase label
    const currentPhaseLabel = processInfo.l;

    // Handle the case where processInfo.l might be "Finished"
    if (currentPhaseLabel === 'Finished') {
      return null;
    }

    // the step's index from the machine (REVIEW_980.md R6-10: by name, the first of two steps of one
    // name was lit); by name only from a machine that doesn't send it
    if (typeof processInfo.pi === 'number' && data.phases[processInfo.pi]?.name === currentPhaseLabel) {
      return processInfo.pi;
    }
    const activePhaseIndex = data.phases.findIndex(phase => phase.name === currentPhaseLabel);

    return activePhaseIndex >= 0 ? activePhaseIndex : null;
  };

  const activePhaseIndex = getActivePhaseIndex();

  return (
    <ExtendedProfileChart
      data={data}
      weightPhaseSeconds={processInfo?.a ? Math.max(30, (processInfo.e || 0) / 1000) : null}
      className={className}
      style={style}
      selectedPhase={activePhaseIndex}
      showPhaseLabels={false}
    />
  );
}
