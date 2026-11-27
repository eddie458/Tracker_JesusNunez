import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEMES, DEFAULT_THEME, LAST_THEME_KEY, themeStorageKey, getTheme, readTheme, saveTheme, themeVariables, hexRgb, applyTheme,
  FONTS, DEFAULT_FONT, fontStorageKey, readFont, saveFont, applyFont,
} from './themes.js';

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

const luminance = (hex) => hexRgb(hex).map(n => n / 255).map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4).reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

test('unique color schemes supply complete accent and neutral palettes', () => {
  assert.equal(new Set(THEMES.map(theme => theme.id)).size, THEMES.length);
  for (const theme of THEMES) {
    for (const colors of [theme.accent, theme.neutral]) {
      assert.equal(Object.keys(colors).length, 11);
      for (const color of Object.values(colors)) assert.match(color, /^#[0-9a-f]{6}$/);
    }
    assert.equal(themeVariables(theme.id)['--chart-0'], theme.accent[700]);
  }
  assert.equal(getTheme('invalid').id, DEFAULT_THEME);
});

test('all schemes meet normal-text contrast for primary buttons, labels, and body text', () => {
  for (const theme of THEMES) {
    assert.ok(contrast(theme.accent[700], '#ffffff') >= 4.5, `${theme.name} primary button`);
    assert.ok(contrast(theme.accent[700], theme.accent[50]) >= 4.5, `${theme.name} accent label`);
    assert.ok(contrast(theme.neutral[800], theme.neutral[100]) >= 4.5, `${theme.name} body text`);
    assert.ok(contrast(theme.neutral[500], '#ffffff') >= 4.5, `${theme.name} muted label`);
  }
});

test('preferences survive refresh and remain separate for each account', () => {
  const storage = memoryStorage();
  assert.equal(readTheme(storage), DEFAULT_THEME);
  assert.equal(saveTheme(storage, 1, 'ocean'), true);
  assert.equal(readTheme(storage, 1), 'ocean');
  assert.equal(readTheme(storage), 'ocean');
  assert.equal(saveTheme(storage, 2, 'iris'), true);
  assert.equal(readTheme(storage, 1), 'ocean');
  assert.equal(readTheme(storage, 2), 'iris');
  assert.equal(readTheme(storage), 'iris');
  assert.equal(readTheme(storage, 3), 'iris');
});

test('corrupt or inaccessible storage falls back safely and invalid choices are never saved', () => {
  const storage = memoryStorage();
  storage.setItem(LAST_THEME_KEY, 'broken');
  storage.setItem(themeStorageKey(1), '{}');
  assert.equal(readTheme(storage, 1), DEFAULT_THEME);
  assert.equal(saveTheme(storage, 1, 'arbitrary'), false);
  assert.equal(storage.getItem(themeStorageKey(1)), '{}');
  storage.setItem(LAST_THEME_KEY, 'terracotta');
  assert.equal(readTheme(storage, 1), 'terracotta');
  const blocked = { getItem() { throw new Error('Unavailable'); }, setItem() { throw new Error('Unavailable'); } };
  assert.equal(readTheme(blocked, 1), DEFAULT_THEME);
  assert.equal(saveTheme(blocked, 1, 'iris'), false);
});

test('applying a scheme updates root tokens for components and portal dialogs', () => {
  const values = new Map();
  const root = { dataset: {}, style: { setProperty: (name, value) => values.set(name, value) } };
  for (const theme of THEMES) {
    applyTheme(root, theme.id);
    assert.equal(root.dataset.theme, theme.id);
    assert.equal(values.get('--accent-700'), hexRgb(theme.accent[700]).join(' '));
    assert.equal(values.get('--neutral-800'), hexRgb(theme.neutral[800]).join(' '));
    assert.equal(values.get('--tone-0'), hexRgb(theme.accent[700]).join(', '));
    assert.equal(values.size, 30);
  }
});

test('font preferences are scoped by account and can be saved independently of color palettes', () => {
  const storage = memoryStorage();
  assert.equal(readFont(storage, 1), DEFAULT_FONT);
  saveTheme(storage, 1, 'rosewood');
  assert.equal(saveFont(storage, 1, 'lora'), true);
  assert.equal(saveFont(storage, 2, 'plex-mono'), true);
  assert.equal(readFont(storage, 1), 'lora');
  assert.equal(readFont(storage, 2), 'plex-mono');
  assert.equal(readFont(storage), 'plex-mono');
  assert.equal(readTheme(storage, 1), 'rosewood');
  assert.equal(saveFont(storage, 1, 'unknown'), false);
  assert.equal(storage.getItem(fontStorageKey(1)), 'lora');
});

test('each font applies globally and unknown saved fonts fall back to Inter', () => {
  const storage = memoryStorage();
  storage.setItem(fontStorageKey(1), 'invalid');
  assert.equal(readFont(storage, 1), DEFAULT_FONT);

  const values = new Map();
  const root = { dataset: {}, style: { setProperty: (name, value) => values.set(name, value) } };
  applyTheme(root, 'amber');
  for (const font of FONTS) {
    applyFont(root, font.id);
    assert.equal(root.dataset.font, font.id);
    assert.equal(values.get('--app-font'), font.family);
  }
  applyFont(root, 'invalid');
  assert.equal(root.dataset.font, DEFAULT_FONT);
  assert.equal(root.dataset.theme, 'amber');
});
