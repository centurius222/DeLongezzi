import lazy from 'preact-iso/lazy';
import { shownMode } from './useDashboardState.js';
import { panelTheme, themeUndecided } from '../../utils/panelTheme.js';
import { loadFile } from '../../utils/loadFile.js';
import Card from '../../components/Card.jsx';
import { ScaleNote } from './ScaleNote.jsx';
import {
  DASHBOARD_LAYOUTS,
  DASHBOARD_CARD_MODES,
  dashboardLayoutSignal,
  dashboardCardModeSignal,
  showRecentShotsSignal,
} from '../../utils/dashboardManager.js';

// MODE_MANUAL (src/display/core/constants.h) gets its own full-screen page
// (ManualScreen.jsx, user 2026-09-23); every other mode keeps this dashboard.
// Only the mode is read here, so the page re-renders on a mode change, not on
// every status tick. shownMode: a tapped mode shows at once (useDashboardState).
const MODE_MANUAL = 5;

// Template V2: the one-page panel (PanelScreen.jsx) in every mode while a V2 theme is on in
// landscape (utils/panelTheme.js). Its own chunk, like every page in index.jsx, so a V1 device never
// downloads it; preact-iso's lazy works inside a page too (the load waits at the ErrorBoundary
// around the Router). lazy keeps a failed load for good, so the import is tried 3 times, 1 s apart (loadFile).
const PanelScreen = lazy(() => loadFile(() => import('./PanelScreen.jsx')).then(m => m.PanelScreen));
// The plain page's chart and Manual screen (V1): loaded only when that page shows (2026-11-23: as fixed imports,
// Chart.js and its date library had to arrive before Home could start, so the V2 panel waited for them)
const OverviewChart = lazy(() => loadFile(() => import('../../components/OverviewChart.jsx')).then(m => m.OverviewChart));
const ManualScreen = lazy(() => loadFile(() => import('./ManualScreen.jsx')).then(m => m.ManualScreen));
// the plain page's sidebar (its cards bring Chart.js in) and recent shots: only with that page, as above
const DashboardSidebar = lazy(() => loadFile(() => import('./DashboardSidebar.jsx')).then(m => m.DashboardSidebar));
const RecentShotsCard = lazy(() => loadFile(() => import('./cards/RecentShotsCard.jsx')).then(m => m.RecentShotsCard));

export function Home() {
  if (panelTheme.value) return <PanelScreen theme={panelTheme.value} />;
  if (themeUndecided.value) return null; // the machine's pick or its theme on its way (utils/panelTheme.js)
  return (
    <>
      <ScaleNote />
      {shownMode.value === MODE_MANUAL ? <ManualScreen /> : <Dashboard />}
    </>
  );
}

// The plain page in every mode but Manual
function Dashboard() {
  const isOrderFirst = dashboardLayoutSignal.value === DASHBOARD_LAYOUTS.ORDER_FIRST;
  const unified = dashboardCardModeSignal.value === DASHBOARD_CARD_MODES.SINGLE;

  return (
    <div
      data-slot='home'
      className='w-full lg:flex lg:h-full lg:flex-col landscape:max-lg:flex landscape:max-lg:h-full landscape:max-lg:flex-col'
    >
      <div className='grid grid-cols-1 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:items-stretch landscape:max-lg:min-h-0 landscape:max-lg:flex-1 landscape:max-lg:grid-cols-10'>
        {isOrderFirst ? (
          <>
            <div className='flex min-h-0 min-w-0 flex-col gap-2 lg:col-span-1 landscape:max-lg:col-span-5 landscape:max-lg:min-h-0'>
              <DashboardSidebar unified={unified} />
            </div>
            <Card
              lg={2}
              className='landscape:max-lg:col-span-5 landscape:max-lg:min-h-0'
              fullHeight={true}
            >
              <OverviewChart />
            </Card>
          </>
        ) : (
          <>
            <Card
              lg={2}
              className='landscape:max-lg:col-span-5 landscape:max-lg:min-h-0'
              fullHeight={true}
            >
              <OverviewChart />
            </Card>
            <div className='flex min-h-0 min-w-0 flex-col gap-2 lg:col-span-1 landscape:max-lg:col-span-5 landscape:max-lg:min-h-0'>
              <DashboardSidebar unified={unified} />
            </div>
          </>
        )}
      </div>

      {showRecentShotsSignal.value && (
        <div className='mt-4 hidden [@media(min-height:700px)]:block'>
          <RecentShotsCard />
        </div>
      )}
    </div>
  );
}
