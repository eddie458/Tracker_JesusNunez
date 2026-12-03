import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEMES, DEFAULT_THEME, LAST_THEME_KEY, themeStorageKey, getTheme, readTheme, saveTheme, themeVariables, hexRgb, applyTheme,
  fontStorageKey, LAST_FONT_KEY,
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
    const vars = themeVariables(theme.id);
    assert.equal(Object.keys(vars).length, 25);
    assert.deepEqual([1, 2, 3].map(i => vars[`--companion-${i}`]), theme.companions);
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
    assert.equal(values.get('--companion-1'), theme.companions[0]);
    assert.equal(values.size, 25);
  }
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

// The nine fonts the font menu offered before the redesign.
const OLD_FONTS = ['inter', 'dm-sans', 'bricolage', 'nunito', 'source-sans', 'lora', 'fraunces', 'playfair', 'plex-mono'];

test('fonts saved before the redesign carry over to the closest type pairing until one is chosen', () => {
  // Choices saved before the redesign keep their keys.
  assert.equal(themeStorageKey(7), 'tracker:appearance:user:7');
  assert.equal(fontStorageKey(7), 'tracker:appearance:font:user:7');
  assert.equal(LAST_FONT_KEY, 'tracker:appearance:font:last');
  assert.deepEqual(Object.keys(PAIRING_FOR_FONT).sort(), [...OLD_FONTS].sort());
  for (const pairing of Object.values(PAIRING_FOR_FONT)) assert.ok(isPairing(pairing));

  const storage = memoryStorage();
  assert.equal(readPairing(storage, 1), DEFAULT_PAIRING);
  // What the old font menu wrote: the account's choice and the last one in this browser.
  storage.setItem(fontStorageKey(1), 'lora');
  storage.setItem(fontStorageKey(2), 'plex-mono');
  storage.setItem(LAST_FONT_KEY, 'plex-mono');
  assert.equal(readPairing(storage, 1), 'editorial');
  assert.equal(readPairing(storage, 2), 'technical');
  assert.equal(readPairing(storage), 'technical');
  assert.equal(readPairing(storage, 3), 'technical');

  savePairing(storage, 1, 'hyperlegible');
  assert.equal(readPairing(storage, 1), 'hyperlegible', 'a chosen pairing wins over the font');
  assert.equal(readPairing(storage, 2), 'technical', "the account's own font wins over the last pairing chosen in this browser");
  assert.equal(readPairing(storage, 3), 'hyperlegible', 'the last pairing wins over the last font');

  storage.setItem(pairingStorageKey(5), 'broken');
  storage.setItem(fontStorageKey(5), 'nunito');
  assert.equal(readPairing(storage, 5), 'hyperlegible');
  storage.setItem(fontStorageKey(6), 'comic-sans');
  assert.equal(readPairing(storage, 6), 'hyperlegible', 'an unknown font falls through to the last pairing');
});

test('the keys other tabs watch include every key a choice is saved under, and the old font keys', () => {
  const written = new Set();
  const storage = { getItem: () => null, setItem: key => written.add(key) };
  for (const [save, id] of [[saveTheme, 'iris'], [saveMode, 'night'], [savePairing, 'editorial'], [saveDensity, 'compact']]) {
    assert.equal(save(storage, 1, id), true);
  }
  const watched = appearanceStorageKeys(1);
  for (const key of written) assert.ok(watched.includes(key), key);
  assert.ok(watched.includes(fontStorageKey(1)) && watched.includes(LAST_FONT_KEY));
  assert.equal(watched.length, written.size + 2);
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

test('applying the appearance sets the attributes tokens.css reads, and the palette ramps', () => {
  const values = new Map();
  const root = { dataset: {}, style: { setProperty: (name, value) => values.set(name, value) } };
  applyAppearance(root, { themeId: 'iris', mode: 'system', pairingId: 'technical', density: 'compact' }, true);
  assert.deepEqual({ ...root.dataset }, { theme: 'iris', mode: 'night', pairing: 'technical', density: 'compact' });
  assert.equal(values.get('--accent-700'), hexRgb(getTheme('iris').accent[700]).join(' '));
  assert.equal(values.size, 25);

  applyAppearance(root, { themeId: 'x', mode: 'day', pairingId: 'x', density: 'x' }, true);
  assert.deepEqual({ ...root.dataset }, { theme: DEFAULT_THEME, mode: 'day', pairing: DEFAULT_PAIRING, density: DEFAULT_DENSITY });
});
