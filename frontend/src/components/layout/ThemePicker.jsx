import { useId } from 'react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { THEMES } from '../../utils/themes.js';

export default function ThemePicker({ title = 'Appearance', onSelect }) {
  const labelId = useId();
  const { themeId, selectTheme } = useTheme();
  return (
    <section aria-labelledby={labelId}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={labelId} className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">{title}</h2>
        <span className="text-[10px] text-slate-500">4 palettes</span>
      </div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Color scheme">
        {THEMES.map(theme => {
          const active = themeId === theme.id;
          return <button key={theme.id} type="button" aria-pressed={active} aria-label={`${theme.name} color scheme`} title={theme.description} onClick={() => { selectTheme(theme.id); onSelect?.(); }} className={`relative min-h-16 rounded-lg border px-2.5 py-2 text-left transition-colors ${active ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600/20' : 'border-slate-200 bg-white/70 hover:border-slate-400 hover:bg-white'}`}>
            <span className="mb-1.5 flex items-center gap-1" aria-hidden="true">
              {[theme.accent[700], theme.accent[300], theme.neutral[200]].map((color, i) => <span key={i} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />)}
            </span>
            <span className="block text-[11px] font-medium text-slate-700">{theme.name}</span>
            {active && <span aria-hidden="true" className="absolute right-2 top-2 text-[11px] text-teal-700">✓</span>}
          </button>;
        })}
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Saved in this browser.</p>
    </section>
  );
}
