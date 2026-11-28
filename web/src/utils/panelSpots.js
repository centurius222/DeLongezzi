// Template V2 (TEMPLATE_V2_972_UPDATED.md, point 7): where every part of the one-page panel sits on
// its picture, in layout px (1586 x 992), copied from the mockup's LAYOUT (screenV2/new/
// test-chrome-3 (2).html, measured on chrome-6buttons.png). A theme's own small moves come from its
// meta (nudge) through nudgeSpots(); the picture itself is never changed.
export const STAGE = { w: 1586, h: 992 };

// Round buttons: the centre and radius of the part that moves; words: [text, width, height, dx,
// dy, turn in degrees]; ring: the button's LED ring (centre, radius), drawn by the app, centred on
// the button's metal edge (its centre sits lower and a little left of the face: the shadow) and
// 5.9 px out from it, as the mockup's STANDBY ring; measured on the picture 2026-11-02 (OFF's edge
// is too hidden to measure: its face plus the top buttons' offset). SETTINGS has none, nor TARE:
// it is the rounded end of the WEIGHT window's frame, not a round button. The six top rings are
// centred on their word instead (PLAN_977.md #146, the owner: "its not really centered with text"). show: only the part of the circle inside [x0, y0, x1, y1] is the button (TARE and OFF sit
// half under a display); OFF's stops 3 px above the TEMP display, so its ring goes under it.
const buttons = {
  standby: {
    x: 360.5,
    y: 116.0,
    r: 69.2,
    ring: [360.5, 118.0, 82.5], // centred on the word (was 359.7, 119.2: the metal edge)
    words: [['STANDBY', 119, 28, 0, 2]],
  },
  manual: {
    x: 583.1,
    y: 115.3,
    r: 69.9,
    ring: [583.1, 117.3, 83.0], // centred on the word (was 580.6, 119.3: the metal edge)
    words: [['MANUAL', 104, 29, 0, 2]],
  },
  profiles: {
    x: 802.8,
    y: 115.3,
    r: 69.4,
    ring: [802.8, 117.3, 82.3], // centred on the word (was 799.9, 119.1: the metal edge)
    words: [['PROFILES', 122, 29, 0, 2]],
  },
  steam: {
    x: 1018.2,
    y: 115.3,
    r: 69.3,
    ring: [1018.2, 117.3, 82.2], // centred on the word (was 1015.7, 118.8: the metal edge)
    words: [['STEAM', 91, 29, 0, 2]],
  },
  water: {
    x: 1231.4,
    y: 115.5,
    r: 67.5,
    ring: [1231.4, 117.5, 81.1], // centred on the word (was 1229.4, 119.4: the metal edge)
    words: [['WATER', 93, 28, 0, 2]],
  },
  flush: {
    x: 1444.0,
    y: 118.6,
    r: 67.5,
    ring: [1444.0, 120.6, 81.1], // centred on the word (was 1442.1, 122.7: the metal edge)
    words: [['FLUSH', 82, 29, 0, 2]],
  },
  brew: {
    x: 791.0,
    y: 400.7,
    r: 154, // no ring: BREW has none (components/panel/BrewButton.jsx)
    words: [
      ['BREW', 109, 38, 0, -17],
      ['BUTTON', 145, 39, 0, 30.5],
    ],
  },
  stopDown: { x: 587.4, y: 634.0, r: 42.2, ring: [586.8, 637.1, 54.1] },
  stopUp: { x: 990.0, y: 634.7, r: 42.4, ring: [988.3, 637.1, 53.9] },
  tempDown: { x: 588.4, y: 804.9, r: 43.0, ring: [587.8, 807.6, 54.5] },
  tempUp: { x: 990.1, y: 805.9, r: 42.7, ring: [987.9, 808.3, 54.3] },
  tare: {
    x: 1320,
    y: 338,
    r: 59,
    show: [1328, 0, 1586, 992],
    words: [['TARE', 75, 32, 25, -2, 90]],
  },
  off: {
    x: 792,
    y: 673,
    r: 73,
    ring: [790.0, 676.5, 86.2],
    show: [0, 693, 1586, 749],
    words: [['OFF', 48, 31, 0, 42]],
  },
  // show: its right half is past the picture, and a press drew that half on the bars beside it
  settings: {
    x: 1582,
    y: 502,
    r: 93,
    show: [1400, 0, 1586, 992],
    words: [['SETTINGS', 140, 27, -19, -5, -90]],
  },
};

// Engraved on the panel: [name, centre x, centre y, width, height], drawn in capitals. 'Scale', not
// 'Bluetooth' (the owner, 2026-11-01); the name is what a theme's moves and hide switches keep, so
// it stays 'Scale'. TANK and SCALE as tall as the top buttons' words (the owner, 2026-11-04).
const labels = [
  ['TANK', 49.8, 365.1, 70, 29],
  ['Scale', 112.0, 265.7, 84, 29],
  ['STOP AT', 447.6, 643.3, 146, 39],
  ['TEMP', 477.7, 808.4, 100, 38],
];

// The picture's glass, its inner window, where the digits centre, the dot pitch.
// group: the displays whose numbers are one size (components/panel/LedDisplay.jsx).
const displays = {
  flow: {
    group: 'main',
    glass: [252, 266, 515, 395],
    win: [273.0, 301.0, 463.0, 379.0],
    center: [374.7, 343.1],
    pitch: 7.06,
  },
  temp: {
    group: 'main',
    glass: [253, 457, 515, 591],
    win: [275.0, 494.0, 471.0, 574.0],
    center: [379.2, 536.7],
    pitch: 7.01,
  },
  weight: {
    group: 'main',
    glass: [1069, 263, 1327, 396],
    win: [1092.0, 300.0, 1308.0, 380.0],
    center: [1192.3, 340.4],
    pitch: 7.11,
  },
  pressure: {
    group: 'main',
    glass: [1069, 457, 1334, 589],
    win: [1107.0, 492.0, 1283.0, 568.0],
    center: [1190.0, 532.8],
    pitch: 6.99,
  },
  stopAt: {
    group: 'main',
    glass: [674, 577, 908, 693],
    win: [697.0, 585.0, 882.0, 680.0],
    center: [780.5, 632.5],
    pitch: 8.98,
  },
  tempSet: {
    group: 'main',
    glass: [674, 752, 908, 868],
    win: [698.0, 756.0, 882.0, 855.0],
    center: [781.3, 806.2],
    pitch: 9.25,
  },
  bar: {
    group: 'bar',
    glass: [1301, 886, 1466, 968],
    win: [1309.6, 895.6, 1429.1, 958.2],
    center: [1370.0, 927.3],
    pitch: 5.68,
  },
};

export const SPOTS = {
  buttons,
  labels,
  displays,
  // the real chart (OverviewChart) goes in this glass
  chart: { glass: [1070, 624, 1521, 851] },
  // the logo's glow: the theme's own logo spot (the glow masks come with the panel's parts). The
  // mockup's spot (10.1 to 305.9) sat 7.5 px right of the picture's groove: moved onto it, measured
  // on the picture 2026-11-02 (the owner: "delongezzi line around is little off to the right")
  logo: { area: [2.6, 12.4, 298.4, 100.0] },
  // the 31-segment VU meter: segments from segTop down, segX across, one every `pitch`
  tank: {
    housing: [29, 400, 72, 806],
    segX: [41.05, 59.95],
    segTop: 412.2,
    pitch: 12.44,
    segH: 8.71,
    count: 31,
  },
  // the scale's dot (Bluetooth): centre, radius, the rune's size
  bt: { x: 29, y: 265, r: 26, rune: 34.2 },
  // the pressure slider: its slot, the knob picture's box, the knob's grip, the knob's centre in
  // its picture (home), and the knob centre's travel for 0 to maxBar bar
  slider: {
    slot: [153.1, 914.5, 1278.7, 936.5],
    knobArea: [1256.8, 840.1, 1483.6, 996.3],
    grip: [1340.9, 879.1, 1456.8, 971.9],
    // the track's channel, its left end round (measured on the template, 2026-11-16): the knob's
    // trail shows only inside it and stops at its end (PLAN_978.md #159)
    track: [124, 886, 1330, 973],
    home: 1397.0,
    min: 201.9,
    max: 1195.8,
    maxBar: 12,
  },
};

// The knob picture's own colour as a tint (a theme's "Knob color", PanelSlider.jsx): this pink, laid
// over the knob made silver, gives back the knob as it is (fitted to the picture, 2026-11-02).
export const KNOB_PINK = '#ff0062';

// A theme's own V2 moves, in layout px (the editor's boxes view): each group's parts moved by its own
// pair of nudge keys, kept apart from V1's (utils/customThemeFit.js NUDGE_KEYS), so V1 and V2 moves
// never mix. A part is 'buttons.<id>', 'displays.<id>', 'labels.<text>', or a whole spot.
export const PANEL_GROUPS = {
  top: {
    keys: ['pTopX', 'pTopY'],
    name: 'Top buttons',
    parts: [
      'buttons.standby',
      'buttons.manual',
      'buttons.profiles',
      'buttons.steam',
      'buttons.water',
      'buttons.flush',
    ],
  },
  logo: { keys: ['pLogoX', 'pLogoY'], name: 'Logo', parts: ['logo'] },
  scale: {
    keys: ['pScaleX', 'pScaleY'],
    name: 'Scale (dot and word)',
    parts: ['bt', 'labels.Scale'],
  },
  tank: { keys: ['pTankX', 'pTankY'], name: 'Water tank', parts: ['tank', 'labels.TANK'] },
  left: {
    keys: ['pLeftX', 'pLeftY'],
    name: 'Flow and temp',
    parts: ['displays.flow', 'displays.temp'],
  },
  brew: { keys: ['pBrewX', 'pBrewY'], name: 'Brew button', parts: ['buttons.brew'] },
  right: {
    keys: ['pRightX', 'pRightY'],
    name: 'Weight and pressure',
    parts: ['displays.weight', 'buttons.tare', 'displays.pressure'],
  },
  stopAt: {
    keys: ['pStopX', 'pStopY'],
    name: 'Stop at row',
    parts: [
      'buttons.stopDown',
      'displays.stopAt',
      'buttons.stopUp',
      'buttons.off',
      'labels.STOP AT',
    ],
  },
  temp: {
    keys: ['pTempX', 'pTempY'],
    name: 'Temp row',
    parts: ['buttons.tempDown', 'displays.tempSet', 'buttons.tempUp', 'labels.TEMP'],
  },
  chart: { keys: ['pChartX', 'pChartY'], name: 'Chart', parts: ['chart'] },
  settings: { keys: ['pSettingsX', 'pSettingsY'], name: 'Settings', parts: ['buttons.settings'] },
  slider: { keys: ['pSliderX', 'pSliderY'], name: 'Slider', parts: ['slider', 'displays.bar'] },
};

const BOX_KEYS = ['show', 'glass', 'win', 'area', 'housing', 'slot', 'knobArea', 'grip', 'track'];
const moveBox = ([x0, y0, x1, y1], dx, dy) => [x0 + dx, y0 + dy, x1 + dx, y1 + dy];

// One spot moved: its points and boxes; sizes, radii and words stay as they are.
function movePart(part, dx, dy) {
  const out = { ...part };
  if ('x' in part) {
    out.x = part.x + dx;
    out.y = part.y + dy;
  }
  if (part.ring) out.ring = [part.ring[0] + dx, part.ring[1] + dy, part.ring[2]];
  for (const key of BOX_KEYS) if (part[key]) out[key] = moveBox(part[key], dx, dy);
  if (part.center) out.center = [part.center[0] + dx, part.center[1] + dy];
  if (part.segX) out.segX = part.segX.map(v => v + dx);
  if ('segTop' in part) out.segTop = part.segTop + dy;
  for (const key of ['home', 'min', 'max']) if (key in part) out[key] = part[key] + dx;
  return out;
}

// Every part on its own, for the editor's boxes view (the owner, 2026-11-02: "move each buttn
// separate also same for preasure weight windoes"): its own pair of nudge keys, added to its
// group's move. A part is 'buttons.<id>', 'displays.<id>', 'labels.<text>', or a whole spot.
export const PANEL_PARTS = [
  ...Object.keys(buttons).map(id => `buttons.${id}`),
  ...Object.keys(displays).map(id => `displays.${id}`),
  ...labels.map(([text]) => `labels.${text}`),
  'logo',
  'tank',
  'bt',
  'chart',
  'slider',
];
export const partKeys = path => [`pt.${path}.x`, `pt.${path}.y`];

// One part of `out` moved by dx, dy.
function moveOne(out, path, dx, dy) {
  const [kind, name] = path.split('.');
  if (kind === 'labels') {
    const label = out.labels.find(l => l[0] === name);
    if (label) {
      label[1] += dx;
      label[2] += dy;
    }
  } else if (name) {
    out[kind][name] = movePart(out[kind][name], dx, dy);
  } else {
    out[kind] = movePart(out[kind], dx, dy);
  }
}

// A copy of the spots with every group moved by the theme's nudge ({ pTopX: 3, pTopY: -2 } moves
// the six top buttons), then every part by its own. The moves are added to the numbers, not set as
// CSS variables like V1's: a button's piece of picture and its carved words (drawn on a canvas)
// come from where the button is, so they must move with it, and a canvas can't read a CSS
// variable.
export function nudgeSpots(spots, nudge = {}) {
  const out = {
    ...spots,
    buttons: { ...spots.buttons },
    displays: { ...spots.displays },
    labels: spots.labels.map(label => [...label]),
  };
  const by = ([kx, ky]) => [Number(nudge[kx]) || 0, Number(nudge[ky]) || 0];
  for (const { keys, parts } of Object.values(PANEL_GROUPS)) {
    const [dx, dy] = by(keys);
    if (dx || dy) for (const path of parts) moveOne(out, path, dx, dy);
  }
  for (const path of PANEL_PARTS) {
    const [dx, dy] = by(partKeys(path));
    if (dx || dy) moveOne(out, path, dx, dy);
  }
  return out;
}
