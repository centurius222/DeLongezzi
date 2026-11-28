import { machine } from '../services/ApiService.js';

// "● Health" at the right end of each menu page's title row (the owner, 2026-11-28; it replaces the red banner).
// Red when the board reports what Diagnostics shows red (status "hf", WebUIPlugin dlzHealthFaults)
// or a latched safety stop ("err"); grey with no link or while the board is starting; green otherwise.
// The pressure sensor counts only on machines that have one (capabilities.pressure).
export function HealthLight() {
  const { connected, status, capabilities } = machine.value;
  const hf = status?.healthFaults ?? -1;
  const err = status?.machineError || 0;
  const bad = err !== 0 || (hf > 0 && ((hf & 1) || (hf & 4) || ((hf & 2) && capabilities?.pressure)));
  const color = !connected || (hf < 0 && !err) ? '#9ca3af' : bad ? '#ef4444' : '#22c55e';
  return (
    <a
      href='/settings/diagnostics'
      className='text-base-content/80 inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold whitespace-nowrap'
    >
      <span aria-hidden='true' className='inline-block h-3 w-3 rounded-full' style={{ backgroundColor: color }} />
      Health
    </a>
  );
}
