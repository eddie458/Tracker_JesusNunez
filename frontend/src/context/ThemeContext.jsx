import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import {
  applyAppearance, appearanceStorageKeys, DEFAULT_APPEARANCE, getPairing, getTheme, isDensity, isFont, isMode, isPairing,
  isTheme, readAppearance, resolveMode, saveDensity, saveFont, saveMode, savePairing, saveTheme,
} from '../utils/themes.js';

const ThemeContext = createContext(null);
const DARK_QUERY = '(prefers-color-scheme: dark)';

// How each Appearance setting is checked and saved.
const SETTINGS = {
  themeId: [isTheme, saveTheme],
  fontId: [isFont, saveFont],
  mode: [isMode, saveMode],
  pairingId: [isPairing, savePairing],
  density: [isDensity, saveDensity],
};

// The account's saved choices, or the last ones made in this browser before signing in. Null when
// storage is unavailable, so the current choices stay.
function storedAppearance(userId) {
  try { return readAppearance(window.localStorage, userId); } catch { return null; }
}

const deviceIsDark = () => window.matchMedia?.(DARK_QUERY).matches ?? false;

// Runs before the first render, so the page never shows the default appearance first.
export function restoreAppearance() {
  const appearance = storedAppearance() ?? DEFAULT_APPEARANCE;
  applyAppearance(document.documentElement, appearance, deviceIsDark());
  return appearance;
}

export function ThemeProvider({ children }) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [appearance, setAppearance] = useState(() => storedAppearance() ?? DEFAULT_APPEARANCE);
  const [dark, setDark] = useState(deviceIsDark);

  const restoreForUser = useCallback(() => {
    const stored = storedAppearance(userId);
    if (stored) setAppearance(stored);
  }, [userId]);

  useLayoutEffect(() => {
    if (!loading) restoreForUser();
  }, [loading, restoreForUser]);

  useLayoutEffect(() => { applyAppearance(document.documentElement, appearance, dark); }, [appearance, dark]);

  // The System mode follows the device when it switches between light and dark.
  useEffect(() => {
    const query = window.matchMedia?.(DARK_QUERY);
    if (!query) return undefined;
    const update = () => setDark(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const keys = appearanceStorageKeys(userId);
    const sync = (event) => {
      if (event.key === null || keys.includes(event.key)) restoreForUser();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [restoreForUser, userId]);

  const select = useCallback((setting, id) => {
    const [isValid, save] = SETTINGS[setting];
    if (!isValid(id)) return;
    let saved = false;
    try { saved = save(window.localStorage, userId, id); } catch { /* The choice still applies in this tab. */ }
    // Reading the saved choices back keeps the pairing following the font until a pairing is chosen.
    if (saved) restoreForUser();
    else setAppearance(current => ({ ...current, [setting]: id }));
  }, [userId, restoreForUser]);

  const actions = useMemo(() => ({
    selectTheme: id => select('themeId', id),
    selectFont: id => select('fontId', id),
    selectMode: id => select('mode', id),
    selectPairing: id => select('pairingId', id),
    selectDensity: id => select('density', id),
  }), [select]);

  const { themeId, fontId, mode, pairingId, density } = appearance;
  const value = {
    ...actions, themeId, theme: getTheme(themeId), fontId, mode, resolvedMode: resolveMode(mode, dark),
    pairingId, pairing: getPairing(pairingId), density,
  };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
