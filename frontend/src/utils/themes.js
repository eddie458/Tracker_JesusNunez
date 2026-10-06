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
];

export const DEFAULT_THEME = 'sage';
export const LAST_THEME_KEY = 'tracker:appearance:last';
export const themeStorageKey = (userId) => userId == null ? LAST_THEME_KEY : `tracker:appearance:user:${userId}`;
export const getTheme = (id) => THEMES.find(theme => theme.id === id) || THEMES[0];
export const isTheme = (id) => THEMES.some(theme => theme.id === id);

export function readTheme(storage, userId) {
  try {
    const personal = storage.getItem(themeStorageKey(userId));
    if (isTheme(personal)) return personal;
    const last = storage.getItem(LAST_THEME_KEY);
    return isTheme(last) ? last : DEFAULT_THEME;
  } catch { return DEFAULT_THEME; }
}

export function saveTheme(storage, userId, id) {
  if (!isTheme(id)) return false;
  try {
    storage.setItem(themeStorageKey(userId), id);
    storage.setItem(LAST_THEME_KEY, id);
    return true;
  } catch { return false; }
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
