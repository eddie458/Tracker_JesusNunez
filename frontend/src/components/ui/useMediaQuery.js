import { useEffect, useState } from 'react';

// Whether a media query matches, kept up to date as the window changes.
export default function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return undefined;
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

// The width at which the rail replaces the phone bar, and pages show lists and details side by side.
export const WIDE = '(min-width: 1024px)';
