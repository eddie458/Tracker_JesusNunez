import { useEffect, useId, useRef, useState } from 'react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { getMode } from '../../utils/themes.js';
import Icon from '../Icon.jsx';
import AppearanceOptions from './AppearanceOptions.jsx';

// The Appearance button and its options. It stays open while choices are made, and closes with
// Escape, the button, or a click elsewhere.
export default function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const { theme, mode } = useTheme();

  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return (
    <div ref={containerRef} onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    }}>
      <button ref={buttonRef} type="button" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(value => !value)}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-control border border-rule px-3 py-2 text-left text-xs text-ink-2 transition-colors hover:bg-surface aria-expanded:bg-surface">
        <Icon name="palette" className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">Appearance</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-3">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-signal" />
            <span className="truncate">{theme.name} · {getMode(mode).name}</span>
          </span>
        </span>
        <Icon name="chevronRight" className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div id={panelId} role="region" aria-label="Appearance options" className="mt-2 rounded-control border border-rule bg-canvas p-3">
          <AppearanceOptions />
          <p className="mt-4 text-[11px] leading-relaxed text-ink-3">Saved in this browser.</p>
        </div>
      )}
    </div>
  );
}
