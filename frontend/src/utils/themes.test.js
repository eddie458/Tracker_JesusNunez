import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEMES, DEFAULT_THEME, LAST_THEME_KEY, themeStorageKey, getTheme, readTheme, saveTheme, themeVariables, hexRgb, applyTheme,
  FONTS, DEFAULT_FONT, fontStorageKey, readFont, saveFont, applyFont,
  DEFAULT_APPEARANCE, DEFAULT_DENSITY, DEFAULT_PAIRING, PAIRING_FOR_FONT, appearanceStorageKeys, applyAppearance, isPairing,
  modeStorageKey, pairingStorageKey, densityStorageKey, readAppearance, readMode, readPairing, readDensity, resolveMode,
  saveMode, savePairing, saveDensity,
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

test('mode, type pairing and density are saved for each account and invalid choices are never saved', () => {
  const storage = memoryStorage();
  assert.deepEqual(readAppearance(storage, 1), DEFAULT_APPEARANCE);
  assert.equal(saveMode(storage, 1, 'night'), true);
  assert.equal(savePairing(storage, 1, 'editorial'), true);
  assert.equal(saveDensity(storage, 1, 'compact'), true);
  assert.equal(saveMode(storage, 2, 'day'), true);
  assert.deepEqual(readAppearance(storage, 1), { ...DEFAULT_APPEARANCE, mode: 'night', pairingId: 'editorial', density: 'compact' });
  assert.equal(readMode(storage, 2), 'day');
  assert.equal(readMode(storage), 'day');
  assert.equal(readDensity(storage, 3), 'compact');

  assert.equal(saveMode(storage, 1, 'dusk'), false);
  assert.equal(savePairing(storage, 1, 'comic'), false);
  assert.equal(saveDensity(storage, 1, 'roomy'), false);
  assert.equal(storage.getItem(modeStorageKey(1)), 'night');
  assert.equal(storage.getItem(pairingStorageKey(1)), 'editorial');
  assert.equal(storage.getItem(densityStorageKey(1)), 'compact');

  storage.setItem(densityStorageKey(4), 'broken');
  storage.setItem(densityStorageKey(), 'broken');
  assert.equal(readDensity(storage, 4), DEFAULT_DENSITY);
  const blocked = { getItem() { throw new Error('Unavailable'); }, setItem() { throw new Error('Unavailable'); } };
  assert.deepEqual(readAppearance(blocked, 1), DEFAULT_APPEARANCE);
  assert.equal(savePairing(blocked, 1, 'technical'), false);
});

test('fonts saved before the redesign carry over to the closest type pairing until one is chosen', () => {
  // Choices saved before the redesign keep their keys.
  assert.equal(themeStorageKey(7), 'tracker:appearance:user:7');
  assert.equal(fontStorageKey(7), 'tracker:appearance:font:user:7');
  assert.deepEqual(Object.keys(PAIRING_FOR_FONT).sort(), FONTS.map(font => font.id).sort());
  for (const pairing of Object.values(PAIRING_FOR_FONT)) assert.ok(isPairing(pairing));

  const storage = memoryStorage();
  assert.equal(readPairing(storage, 1), DEFAULT_PAIRING);
  saveFont(storage, 1, 'lora');
  saveFont(storage, 2, 'plex-mono');
  assert.equal(readPairing(storage, 1), 'editorial');
  assert.equal(readPairing(storage, 2), 'technical');
  assert.equal(readPairing(storage), 'technical');
  assert.equal(readPairing(storage, 3), 'technical');

  savePairing(storage, 1, 'hyperlegible');
  assert.equal(readPairing(storage, 1), 'hyperlegible', 'a chosen pairing wins over the font');
  assert.equal(readPairing(storage, 2), 'technical', "the account's own font wins over the last pairing chosen in this browser");
  assert.equal(readPairing(storage, 3), 'hyperlegible', 'the last pairing wins over the last font');

  storage.setItem(pairingStorageKey(5), 'broken');
  saveFont(storage, 5, 'nunito');
  assert.equal(readPairing(storage, 5), 'hyperlegible');
});

test('the keys other tabs watch include every key a choice is saved under', () => {
  const written = new Set();
  const storage = { getItem: () => null, setItem: key => written.add(key) };
  for (const [save, id] of [[saveTheme, 'iris'], [saveFont, 'lora'], [saveMode, 'night'], [savePairing, 'editorial'], [saveDensity, 'compact']]) {
    assert.equal(save(storage, 1, id), true);
  }
  assert.deepEqual([...written].sort(), [...appearanceStorageKeys(1)].sort());
});

test('System mode follows the device, while Day and Night ignore it', () => {
  assert.equal(resolveMode('system', false), 'day');
  assert.equal(resolveMode('system', true), 'night');
  assert.equal(resolveMode('unknown', true), 'night');
  for (const dark of [false, true]) {
    assert.equal(resolveMode('day', dark), 'day');
    assert.equal(resolveMode('night', dark), 'night');
  }
});

test('applying the appearance sets the attributes tokens.css reads, and keeps the scheme and font tokens', () => {
  const values = new Map();
  const root = { dataset: {}, style: { setProperty: (name, value) => values.set(name, value) } };
  applyAppearance(root, { themeId: 'iris', fontId: 'lora', mode: 'system', pairingId: 'technical', density: 'compact' }, true);
  assert.deepEqual({ ...root.dataset }, { theme: 'iris', font: 'lora', mode: 'night', pairing: 'technical', density: 'compact' });
  assert.equal(values.get('--accent-700'), hexRgb(getTheme('iris').accent[700]).join(' '));
  assert.equal(values.get('--app-font'), FONTS.find(font => font.id === 'lora').family);
  assert.equal(values.size, 31);

  applyAppearance(root, { themeId: 'x', fontId: 'x', mode: 'day', pairingId: 'x', density: 'x' }, true);
  assert.deepEqual({ ...root.dataset }, { theme: DEFAULT_THEME, font: DEFAULT_FONT, mode: 'day', pairing: DEFAULT_PAIRING, density: DEFAULT_DENSITY });
});
