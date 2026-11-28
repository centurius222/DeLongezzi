// Chart.js's parts and its date adapter, set up once by the shared chart component (components/Chart.jsx).
// Moved out of pages/Home/index.jsx on 2026-11-23: as Home's fixed imports, Chart.js (80 KB) and the date library
// had to arrive before Home could start at all, so the V2 panel waited for them (the owner's load log: until 6.8 s).
import { Chart, LineController, TimeScale, LinearScale, PointElement, LineElement, Legend, Filler } from 'chart.js';
import 'chartjs-adapter-dayjs-4/dist/chartjs-adapter-dayjs-4.esm';

Chart.register(LineController, TimeScale, LinearScale, PointElement, LineElement, Filler, Legend);
