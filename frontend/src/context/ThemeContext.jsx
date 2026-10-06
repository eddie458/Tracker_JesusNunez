import { createContext, useContext, useLayoutEffect, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext.jsx';
import { applyTheme, DEFAULT_THEME, getTheme, isTheme, readTheme, saveTheme, themeStorageKey } from '../utils/themes.js';

const ThemeContext = createContext(null);

export function restoreAppearance() {
  let id = DEFAULT_THEME;
  try { id = readTheme(window.localStorage); } catch { /* Storage may be disabled. */ }
  applyTheme(document.documentElement, id);
  return id;
}

export function ThemeProvider({ children }) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [themeId, setThemeId] = useState(() => document.documentElement.dataset.theme || DEFAULT_THEME);

  useLayoutEffect(() => {
    if (loading) return;
    try { setThemeId(readTheme(window.localStorage, userId)); } catch { /* Keep the current palette. */ }
  }, [userId, loading]);

  useLayoutEffect(() => { applyTheme(document.documentElement, themeId); }, [themeId]);

  useEffect(() => {
    const sync = (event) => {
      if (event.key !== null && event.key !== themeStorageKey(userId)) return;
      try { setThemeId(readTheme(window.localStorage, userId)); } catch { /* Keep the current palette. */ }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [userId]);

  const selectTheme = useCallback((id) => {
    if (!isTheme(id)) return;
    setThemeId(id);
    try { saveTheme(window.localStorage, userId, id); } catch { /* Selection still works for this session. */ }
  }, [userId]);

  return <ThemeContext.Provider value={{ themeId, theme: getTheme(themeId), selectTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
