import { useEffect, useId, useRef, useState } from 'react';
import { useTheme } from '../../context/ThemeContext.jsx';
import Icon from '../Icon.jsx';
import ThemePicker from './ThemePicker.jsx';

export default function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const { theme } = useTheme();

  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  const closeAndFocus = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div ref={containerRef} onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeAndFocus();
      }
    }}>
      <button ref={buttonRef} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)} className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${open ? 'border-teal-200 bg-teal-50 text-teal-800' : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-slate-50'}`}>
        <Icon name="palette" className="h-4 w-4 shrink-0" />
        <span className="flex-1 font-medium">Appearance</span>
        <span className="flex items-center gap-1.5 text-[10px] text-slate-500"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: theme.accent[700] }} />{theme.name}</span>
        <Icon name="chevronRight" className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div id={panelId} role="region" aria-label="Appearance options" className="surface-card mt-2 p-3">
        <ThemePicker title="Color palettes" onSelect={closeAndFocus} />
      </div>}
    </div>
  );
}
