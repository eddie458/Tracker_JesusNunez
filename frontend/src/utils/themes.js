const shades = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const palette = (colors) => Object.fromEntries(shades.map((shade, i) => [shade, colors[i]]));

export const THEMES = [
  {
    id: 'sage', name: 'Sage', description: 'Fresh greens & soft neutrals',
    accent: palette(['#f0faf7', '#dff3eb', '#bee5d6', '#8dceba', '#56b397', '#29947d', '#167d6b', '#0f6b5c', '#105549', '#10463d', '#072a24']),
    neutral: palette(['#f8faf9', '#eff3f1', '#dfe6e2', '#c0ccc6', '#87978f', '#64766c', '#4e6057', '#374b40', '#24372d', '#182a21', '#0e1a14']),
    companions: ['#4373a6', '#7764a1', '#a67a33'],
  },
  {
    id: 'ocean', name: 'Ocean', description: 'Calm blues & cool slate',
    accent: palette(['#eff7ff', '#deedfd', '#bddafb', '#8ac0f5', '#519ee8', '#2c7bcb', '#2164ad', '#1e528f', '#1e4576', '#1d3b62', '#12263f']),
    neutral: palette(['#f8fafc', '#eef3f8', '#dce5ef', '#becddb', '#8498ae', '#5e7289', '#495e75', '#35495f', '#25364a', '#18283a', '#0e1926']),
    companions: ['#27847c', '#7b69aa', '#a1793e'],
  },
  {
    id: 'iris', name: 'Iris', description: 'Muted violet & lavender',
    accent: palette(['#f7f4ff', '#eee7fb', '#ded1f5', '#c5afeb', '#a68bdc', '#8968c6', '#7351ac', '#60418f', '#503775', '#432f61', '#291b3e']),
    neutral: palette(['#faf9fc', '#f2eff7', '#e5e0ee', '#cdc4db', '#9b8fab', '#766887', '#5f526f', '#493d58', '#352b42', '#251d31', '#17121f']),
    companions: ['#447b9b', '#498576', '#ad7950'],
  },
  {
    id: 'terracotta', name: 'Terracotta', description: 'Warm clay & sandy tones',
    accent: palette(['#fff6f1', '#fbe9df', '#f3d0be', '#e8ae92', '#d98665', '#c26645', '#a84e32', '#8e3e29', '#733526', '#602e23', '#35180f']),
    neutral: palette(['#fcfaf8', '#f5f0eb', '#e9e0d7', '#d3c5b8', '#a89788', '#7d6c5e', '#655548', '#4e4035', '#392e25', '#281f19', '#19130f']),
    companions: ['#5b8568', '#4e7e9b', '#9b7a3c'],
  },
  {
    id: 'rosewood', name: 'Rosewood', description: 'Berry pink & warm mauve',
    accent: palette(['#fff4f7', '#fce7ef', '#f7ccdc', '#eda5c0', '#dc739b', '#c34f7d', '#a93b64', '#8e2e52', '#742744', '#5c2037', '#3a1222']),
    neutral: palette(['#fcf9fa', '#f5eff2', '#eadfe4', '#d3c3cb', '#a28d98', '#74616d', '#63515c', '#503e49', '#3c2c36', '#2a1e26', '#1b1318']),
    companions: ['#536da2', '#508275', '#9a692f'],
  },
  {
    id: 'amber', name: 'Amber', description: 'Golden honey & soft wheat',
    accent: palette(['#fffaed', '#fff1d0', '#f9df9f', '#efc76d', '#dfa840', '#c58925', '#a86d17', '#86530d', '#704511', '#5b3711', '#352009']),
    neutral: palette(['#fcfaf5', '#f5f1e8', '#e8e0d0', '#cfc3ac', '#9f927a', '#726855', '#5e5544', '#494031', '#373023', '#282218', '#17140e']),
    companions: ['#46778a', '#6b7f47', '#926081'],
  },
  {
    id: 'pine', name: 'Pine', description: 'Forest greens & misty neutrals',
    accent: palette(['#f0f8ef', '#e1efdf', '#c5dec0', '#9cc698', '#76ab73', '#57924f', '#42783c', '#356135', '#2d502d', '#244024', '#142a14']),
    neutral: palette(['#f8faf7', '#f0f3ed', '#e0e7dc', '#c2ccbd', '#8d9b88', '#63725e', '#51614d', '#3b4c38', '#293927', '#1d2b1b', '#101c0f']),
    companions: ['#467ba2', '#8166a0', '#a07a42'],
  },
  {
    id: 'graphite', name: 'Graphite', description: 'Charcoal & cool greys',
    accent: palette(['#f5f6f8', '#e8ebef', '#d5dbe2', '#b1bbc8', '#8d99aa', '#6e7b8d', '#526074', '#414d60', '#343e4e', '#28313f', '#171e29']),
    neutral: palette(['#f9fafb', '#f0f2f4', '#e1e4e8', '#c4c9d0', '#919aa5', '#626d79', '#505b66', '#3d4751', '#29333d', '#1c252e', '#111920']),
    companions: ['#53759b', '#84628a', '#9b754e'],
  },
];

// Family names are the self-hosted ones from src/fonts.js.
export const FONTS = [
  { id: 'inter', name: 'Inter', family: "'Inter Variable', ui-sans-serif, system-ui, sans-serif" },
  { id: 'source-sans', name: 'Source Sans 3', family: "'Source Sans 3 Variable', 'Trebuchet MS', ui-sans-serif, sans-serif" },
  { id: 'lora', name: 'Lora', family: "'Lora Variable', Georgia, ui-serif, serif" },
  { id: 'plex-mono', name: 'IBM Plex Mono', family: "'IBM Plex Mono', ui-monospace, Menlo, Consolas, monospace" },
  { id: 'bricolage', name: 'Bricolage Grotesque', family: "'Bricolage Grotesque Variable', 'Trebuchet MS', ui-sans-serif, sans-serif" },
  { id: 'dm-sans', name: 'DM Sans', family: "'DM Sans Variable', ui-sans-serif, system-ui, sans-serif" },
  { id: 'fraunces', name: 'Fraunces', family: "'Fraunces Variable', Georgia, ui-serif, serif" },
  { id: 'nunito', name: 'Nunito', family: "'Nunito Variable', ui-rounded, 'Trebuchet MS', ui-sans-serif, sans-serif" },
  { id: 'playfair', name: 'Playfair Display', family: "'Playfair Display Variable', Georgia, ui-serif, serif" },
];

// Appearance settings of the redesign. Their roles are in src/tokens.css; until stage 2 moves the
// shared styles onto those roles, these settings are stored and applied but change nothing visible.
export const MODES = [
  { id: 'system', name: 'System' },
  { id: 'day', name: 'Day' },
  { id: 'night', name: 'Night' },
];

export const PAIRINGS = [
  { id: 'timetable', name: 'Timetable', fonts: 'Barlow' },
  { id: 'hyperlegible', name: 'Hyperlegible', fonts: 'Atkinson Hyperlegible Next' },
  { id: 'editorial', name: 'Editorial', fonts: 'Source Serif 4 and Source Sans 3' },
  { id: 'technical', name: 'Technical', fonts: 'IBM Plex Sans and Plex Mono' },
];

export const DENSITIES = [
  { id: 'comfortable', name: 'Comfortable' },
  { id: 'compact', name: 'Compact' },
];

// The pairing closest to each font in the current menu, so a saved font carries over when the
// pairings replace that menu.
export const PAIRING_FOR_FONT = {
  inter: 'timetable', 'dm-sans': 'timetable', bricolage: 'timetable',
  nunito: 'hyperlegible',
  'source-sans': 'editorial', lora: 'editorial', fraunces: 'editorial', playfair: 'editorial',
  'plex-mono': 'technical',
};

export const DEFAULT_THEME = 'sage';
export const DEFAULT_FONT = 'inter';
export const DEFAULT_MODE = 'system';
export const DEFAULT_PAIRING = 'timetable';
export const DEFAULT_DENSITY = 'comfortable';
export const DEFAULT_APPEARANCE = {
  themeId: DEFAULT_THEME, fontId: DEFAULT_FONT, mode: DEFAULT_MODE, pairingId: DEFAULT_PAIRING, density: DEFAULT_DENSITY,
};

// Each setting is saved per account and as the last choice made in this browser, which applies
// before anyone signs in.
export const LAST_THEME_KEY = 'tracker:appearance:last';
export const themeStorageKey = (userId) => userId == null ? LAST_THEME_KEY : `tracker:appearance:user:${userId}`;
const storageKeys = (setting) => {
  const last = `tracker:appearance:${setting}:last`;
  return [last, (userId) => userId == null ? last : `tracker:appearance:${setting}:user:${userId}`];
};
export const [LAST_FONT_KEY, fontStorageKey] = storageKeys('font');
export const [LAST_MODE_KEY, modeStorageKey] = storageKeys('mode');
export const [LAST_PAIRING_KEY, pairingStorageKey] = storageKeys('pairing');
export const [LAST_DENSITY_KEY, densityStorageKey] = storageKeys('density');

// Every key that holds an Appearance choice for this account, for syncing between tabs.
export const appearanceStorageKeys = (userId) => [
  themeStorageKey(userId), LAST_THEME_KEY, fontStorageKey(userId), LAST_FONT_KEY, modeStorageKey(userId), LAST_MODE_KEY,
  pairingStorageKey(userId), LAST_PAIRING_KEY, densityStorageKey(userId), LAST_DENSITY_KEY,
];

export const getTheme = (id) => THEMES.find(theme => theme.id === id) || THEMES[0];
export const isTheme = (id) => THEMES.some(theme => theme.id === id);
export const getFont = (id) => FONTS.find(font => font.id === id) || FONTS[0];
export const isFont = (id) => FONTS.some(font => font.id === id);
export const isMode = (id) => MODES.some(mode => mode.id === id);
export const getPairing = (id) => PAIRINGS.find(pairing => pairing.id === id) || PAIRINGS[0];
export const isPairing = (id) => PAIRINGS.some(pairing => pairing.id === id);
export const isDensity = (id) => DENSITIES.some(density => density.id === id);

function readSelection(storage, key, lastKey, isValid, fallback) {
  try {
    const personal = storage.getItem(key);
    if (isValid(personal)) return personal;
    const last = storage.getItem(lastKey);
    return isValid(last) ? last : fallback;
  } catch { return fallback; }
}

function saveSelection(storage, key, lastKey, isValid, id) {
  if (!isValid(id)) return false;
  try {
    storage.setItem(key, id);
    if (key !== lastKey) storage.setItem(lastKey, id);
    return true;
  } catch { return false; }
}

export function readTheme(storage, userId) {
  return readSelection(storage, themeStorageKey(userId), LAST_THEME_KEY, isTheme, DEFAULT_THEME);
}

export function saveTheme(storage, userId, id) {
  return saveSelection(storage, themeStorageKey(userId), LAST_THEME_KEY, isTheme, id);
}

export function readFont(storage, userId) {
  return readSelection(storage, fontStorageKey(userId), LAST_FONT_KEY, isFont, DEFAULT_FONT);
}

export function saveFont(storage, userId, id) {
  return saveSelection(storage, fontStorageKey(userId), LAST_FONT_KEY, isFont, id);
}

export function readMode(storage, userId) {
  return readSelection(storage, modeStorageKey(userId), LAST_MODE_KEY, isMode, DEFAULT_MODE);
}

export function saveMode(storage, userId, id) {
  return saveSelection(storage, modeStorageKey(userId), LAST_MODE_KEY, isMode, id);
}

// Until a pairing is chosen, it follows the font chosen from the current menu: the account's own
// choices first, then the last ones made in this browser.
export function readPairing(storage, userId) {
  try {
    for (const [pairingKey, fontKey] of [[pairingStorageKey(userId), fontStorageKey(userId)], [LAST_PAIRING_KEY, LAST_FONT_KEY]]) {
      const pairing = storage.getItem(pairingKey);
      if (isPairing(pairing)) return pairing;
      const font = storage.getItem(fontKey);
      if (isFont(font)) return PAIRING_FOR_FONT[font];
    }
  } catch { /* Storage may be unavailable. */ }
  return DEFAULT_PAIRING;
}

export function savePairing(storage, userId, id) {
  return saveSelection(storage, pairingStorageKey(userId), LAST_PAIRING_KEY, isPairing, id);
}

export function readDensity(storage, userId) {
  return readSelection(storage, densityStorageKey(userId), LAST_DENSITY_KEY, isDensity, DEFAULT_DENSITY);
}

export function saveDensity(storage, userId, id) {
  return saveSelection(storage, densityStorageKey(userId), LAST_DENSITY_KEY, isDensity, id);
}

export function readAppearance(storage, userId) {
  return {
    themeId: readTheme(storage, userId),
    fontId: readFont(storage, userId),
    mode: readMode(storage, userId),
    pairingId: readPairing(storage, userId),
    density: readDensity(storage, userId),
  };
}

// The mode to draw. System, the default, follows the device between day and night.
export function resolveMode(mode, prefersDark) {
  if (mode === 'day' || mode === 'night') return mode;
  return prefersDark ? 'night' : 'day';
}

export function hexRgb(hex) {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
}

export function themeVariables(id) {
  const theme = getTheme(id);
  const vars = {};
  for (const [group, colors] of [['accent', theme.accent], ['neutral', theme.neutral]]) {
    for (const [shade, color] of Object.entries(colors)) vars[`--${group}-${shade}`] = hexRgb(color).join(' ');
  }
  // Comma-separated tokens also work with rgba() in the decorative gradients.
  [theme.accent[700], ...theme.companions].forEach((color, i) => {
    vars[`--tone-${i}`] = hexRgb(color).join(', ');
    vars[`--chart-${i}`] = color;
  });
  return vars;
}

export function applyTheme(element, id) {
  element.dataset.theme = getTheme(id).id;
  for (const [name, value] of Object.entries(themeVariables(id))) element.style.setProperty(name, value);
}

export function applyFont(element, id) {
  const font = getFont(id);
  element.dataset.font = font.id;
  element.style.setProperty('--app-font', font.family);
}

// tokens.css picks the colour, type and row roles from these attributes.
export function applyAppearance(element, appearance, prefersDark) {
  applyTheme(element, appearance.themeId);
  applyFont(element, appearance.fontId);
  element.dataset.mode = resolveMode(appearance.mode, prefersDark);
  element.dataset.pairing = getPairing(appearance.pairingId).id;
  element.dataset.density = isDensity(appearance.density) ? appearance.density : DEFAULT_DENSITY;
}
