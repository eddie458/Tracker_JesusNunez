import { useId } from 'react';

const presets = [
  ['Teal', '#0f766e'], ['Emerald', '#15803d'], ['Sky', '#0284c7'],
  ['Blue', '#2563eb'], ['Indigo', '#4f46e5'], ['Violet', '#7c3aed'],
  ['Purple', '#a21caf'], ['Rose', '#e11d48'], ['Orange', '#ea580c'],
  ['Amber', '#b45309'], ['Olive', '#657a24'], ['Slate', '#475569'],
];

export default function ProjectColorPicker({ value, onChange, disabled = false, label = 'Project color' }) {
  const id = useId();
  const validColor = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <legend className="px-1 text-xs font-semibold text-slate-600">{label}</legend>
      <div role="group" aria-label={`${label} presets`} className="flex flex-wrap gap-2">
        {presets.map(([name, hex]) => (
          <button key={hex} type="button" aria-label={`${name} ${hex}`} title={name}
            aria-pressed={value.toLowerCase() === hex} onClick={() => onChange(hex)}
            className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-white shadow-sm outline-offset-2 transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-700 disabled:opacity-50"
            style={{ backgroundColor: hex }}>
            {value.toLowerCase() === hex && <span aria-hidden="true" className="text-lg font-bold">✓</span>}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-custom`} className="text-xs font-medium text-slate-600">Custom color</label>
        <input id={`${id}-custom`} aria-label={`${label} custom picker`} type="color"
          value={validColor ? value : '#0f766e'} onChange={e => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 disabled:cursor-wait" />
        <input aria-label={`${label} hex code`} value={value} onChange={e => onChange(e.target.value)}
          pattern="#[0-9a-fA-F]{6}" maxLength={7} required spellCheck={false}
          title="Use a six-digit hex color, such as #0f766e" className="input-field w-28 min-w-0 font-mono text-xs" />
      </div>
    </fieldset>
  );
}
