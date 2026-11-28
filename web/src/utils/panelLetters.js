// Template V2's carved words, per theme (PLAN_976.md, row #132; the editor's Panel (V2) options):
// the font, how deep they are cut, how big they are. `scale`: a font's height against Anton's, one
// figure for all its words, so they stay even with each other (#127: sized word by word they came
// out uneven); the wide fonts are lower so the words still fit the buttons. Fonts: panel.css.
export const PANEL_FONTS = {
  anton: { label: 'Anton', family: 'Anton', scale: 1 },
  // capitals and digits only: its words are drawn in capitals
  timecircuits: { label: 'Time Circuits', family: 'Time Circuits', scale: 0.85, upper: true },
  bungee: { label: 'Bungee', family: 'Bungee', scale: 0.68 },
  bangers: { label: 'Bangers', family: 'Bangers', scale: 1 },
  luckiestguy: { label: 'Luckiest Guy', family: 'Luckiest Guy', scale: 0.8 },
  blackopsone: { label: 'Black Ops One', family: 'Black Ops One', scale: 0.62 },
  titanone: { label: 'Titan One', family: 'Titan One', scale: 0.7 },
  orbitron: { label: 'Orbitron Black', family: 'Orbitron', scale: 0.6 },
  creepster: { label: 'Creepster', family: 'Creepster', scale: 1 },
  rye: { label: 'Rye', family: 'Rye', scale: 0.68 },
  pressstart2p: { label: 'Press Start 2P', family: 'Press Start 2P', scale: 0.6 },
  racingsansone: { label: 'Racing Sans One', family: 'Racing Sans One', scale: 0.7 },
  pacifico: { label: 'Pacifico', family: 'Pacifico', scale: 0.7 },
  wallpoet: { label: 'Wallpoet', family: 'Wallpoet', scale: 0.45 },
};

// Cut as the picture's + and -, measured on it: a flat floor, a soft shadow from the top and left
// walls (dx, dy, blur, strength), a bright lip below and right (lip, lipA), a faint dark one above
// and left (darkA). All in layout px.
export const PANEL_EMBOSS = {
  light: {
    label: 'Light',
    floor: 'rgb(112, 114, 118)',
    dx: 0.3,
    dy: 0.8,
    blur: 0.6,
    shade: 0.6,
    lip: 0.7,
    lipA: 0.7,
    darkA: 0.2,
  },
  medium: {
    label: 'Medium',
    floor: 'rgb(84, 86, 90)',
    dx: 0.5,
    dy: 1.3,
    blur: 0.9,
    shade: 0.85,
    lip: 1,
    lipA: 0.95,
    darkA: 0.35,
  },
  deep: {
    label: 'Deep',
    floor: 'rgb(96, 98, 102)',
    dx: 0.8,
    dy: 1.9,
    blur: 1,
    shade: 1,
    lip: 1.3,
    lipA: 1,
    darkA: 0.5,
  },
};

// Percent. STANDBY nearly fills its button at 100, so 110 is as far as the words still fit.
export const PANEL_SIZES = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110];

// The displays' numbers (the owner, 2026-11-04): any of the fonts as it is, or Dots, our own small
// font made from the panel's first 5 x 9 dot patterns. Percent; they never leave their window.
export const PANEL_NUMBER_FONTS = {
  dots: { label: 'Dots', family: 'DeLongezzi Dots' },
  ...PANEL_FONTS,
};
export const PANEL_NUMBER_SIZES = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120];

// A theme's numbers, with the defaults for a theme that has never set them; colour: none, the
// theme's text colour.
export function panelNumbers(theme) {
  const font = PANEL_NUMBER_FONTS[theme?.panelNumFont] || PANEL_NUMBER_FONTS.dots;
  const colour = theme?.panelNumColour || '';
  return {
    name: font.family,
    family: `"${font.family}", system-ui, sans-serif`,
    size: (PANEL_NUMBER_SIZES.includes(theme?.panelNumSize) ? theme.panelNumSize : 100) / 100,
    colour: /^#[0-9a-f]{6}$/i.test(colour) ? colour : null,
  };
}

// The panel's engraved words a theme can hide (meta panelHide; the owner, 2026-11-04: "if i chage
// my mind i want them back"): only the word goes, its icon, meter or buttons stay.
export const PANEL_WORDS = ['Scale', 'TANK', 'STOP AT', 'TEMP'];

// A theme's letters, with today's defaults for a theme that has never set them.
export function panelLetters(theme) {
  const font = PANEL_FONTS[theme?.panelFont] || PANEL_FONTS.anton;
  return {
    name: font.family,
    family: `"${font.family}", system-ui, sans-serif`,
    scale: font.scale,
    upper: !!font.upper,
    emboss: PANEL_EMBOSS[theme?.panelEmboss] || PANEL_EMBOSS.deep,
    size: (PANEL_SIZES.includes(theme?.panelSize) ? theme.panelSize : 100) / 100,
  };
}

// The lit rings' effects (the editor's Ring effect, PLAN_977.md #148-#153): '' plain, in the theme's
// colour; the button's words always stay in the theme's colour. Drawn in components/panel/draw.js,
// moved by panel.css.
export const RING_EFFECTS = {
  '': 'Plain',
  rainbow: 'Rainbow',
  fizzy: 'Fizzy',
  pulse: 'Neon pulse',
  liquid: 'Liquid',
  dots: 'Dots',
  sonar: 'Sonar',
  electric: 'Electric',
  comet: 'Comet',
  fire: 'Fire',
  band: 'Brew band',
};
export const ringEffectOf = theme =>
  theme?.ringEffect && RING_EFFECTS[theme.ringEffect] ? theme.ringEffect : '';
