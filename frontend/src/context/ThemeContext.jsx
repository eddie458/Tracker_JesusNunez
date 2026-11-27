import { createContext, useContext, useLayoutEffect, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext.jsx';
import {
  applyFont, applyTheme, DEFAULT_FONT, DEFAULT_THEME, fontStorageKey, getTheme, isFont, isTheme,
  LAST_FONT_KEY, LAST_THEME_KEY, readFont, readTheme, saveFont, saveTheme, themeStorageKey,
} from '../utils/themes.js';

const ThemeContext = createContext(null);

function readAppearance(userId) {
  const storage = window.localStorage;
  return { themeId: readTheme(storage, userId), fontId: readFont(storage, userId) };
}

export function restoreAppearance() {
  let appearance = { themeId: DEFAULT_THEME, fontId: DEFAULT_FONT };
  try { appearance = readAppearance(); } catch { /* Storage may be disabled. */ }
  applyTheme(document.documentElement, appearance.themeId);
  applyFont(document.documentElement, appearance.fontId);
  return appearance.themeId;
}

export function ThemeProvider({ children }) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [themeId, setThemeId] = useState(() => document.documentElement.dataset.theme || DEFAULT_THEME);
  const [fontId, setFontId] = useState(() => document.documentElement.dataset.font || DEFAULT_FONT);

  const restoreForUser = useCallback(() => {
    try {
      const appearance = readAppearance(userId);
      setThemeId(appearance.themeId);
      setFontId(appearance.fontId);
    } catch { /* Keep the current appearance if storage is disabled. */ }
  }, [userId]);

  useLayoutEffect(() => {
    if (!loading) restoreForUser();
  }, [loading, restoreForUser]);

  useLayoutEffect(() => { applyTheme(document.documentElement, themeId); }, [themeId]);
  useLayoutEffect(() => { applyFont(document.documentElement, fontId); }, [fontId]);

  useEffect(() => {
    const appearanceKeys = [themeStorageKey(userId), fontStorageKey(userId), LAST_THEME_KEY, LAST_FONT_KEY];
    const sync = (event) => {
      if (event.key === null || appearanceKeys.includes(event.key)) restoreForUser();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [restoreForUser, userId]);

  const selectTheme = useCallback((id) => {
    if (!isTheme(id)) return;
    setThemeId(id);
    try { saveTheme(window.localStorage, userId, id); } catch { /* Selection still works for this session. */ }
  }, [userId]);

  const selectFont = useCallback((id) => {
    if (!isFont(id)) return;
    setFontId(id);
    try { saveFont(window.localStorage, userId, id); } catch { /* Selection still works for this session. */ }
  }, [userId]);

  return (
    <ThemeContext.Provider value={{ themeId, theme: getTheme(themeId), selectTheme, fontId, selectFont }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
