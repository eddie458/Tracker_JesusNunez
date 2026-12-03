import { useId } from 'react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { MODES, PAIRINGS, THEMES } from '../../utils/themes.js';
import Icon from '../Icon.jsx';

const MODE_ICONS = { system: 'monitor', day: 'sun', night: 'moon' };
const LEGEND = 'mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3';

// A radio button drawn as a tile. The input stays in the page, so arrow keys move between options
// and screen readers announce the group, and the tile shows its focus ring.
function Choice({ name, checked, onSelect, className, children, ...props }) {
  return (
    <label {...props} className={`relative cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal ${className}`}>
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="peer sr-only" />
      {children}
    </label>
  );
}

// Mode, fonts and palette. Each choice applies at once and is saved for this browser.
export default function AppearanceOptions() {
  const id = useId();
  const { mode, selectMode, pairingId, selectPairing, themeId, selectTheme } = useTheme();
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className={LEGEND}>Mode</legend>
        <div className="grid grid-cols-3 gap-0.5 rounded-control bg-surface-2 p-[3px]">
          {MODES.map(option => (
            <Choice key={option.id} name={`${id}-mode`} checked={mode === option.id} onSelect={() => selectMode(option.id)}
              className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[6px] px-1 text-[11px] font-semibold text-ink-2 transition-colors hover:text-ink has-[:checked]:bg-canvas has-[:checked]:text-ink has-[:checked]:ring-1 has-[:checked]:ring-rule-2">
              <Icon name={MODE_ICONS[option.id]} className="h-4 w-4" />{option.name}
            </Choice>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={LEGEND}>Fonts</legend>
        <div className="space-y-1.5">
          {PAIRINGS.map(pairing => (
            // data-pairing sets the font roles for this row only, so each one previews its own pairing.
            // The longest name and sample just fit the sidebar, so the padding stays tight.
            <Choice key={pairing.id} data-pairing={pairing.id} title={pairing.fonts} name={`${id}-fonts`} checked={pairingId === pairing.id}
              onSelect={() => selectPairing(pairing.id)}
              className="flex min-h-11 items-center justify-between gap-2 rounded-control border border-rule px-2.5 py-1.5 font-text transition-colors hover:border-ink-3 has-[:checked]:border-signal has-[:checked]:bg-signal-soft">
              <span className="min-w-0 truncate text-[13px] font-semibold text-ink">
                {pairing.name}<span className="sr-only">: {pairing.fonts}</span>
              </span>
              <span aria-hidden="true" className="shrink-0 whitespace-nowrap font-figures text-[15px] font-semibold tabular-nums text-ink">1h 45m</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={LEGEND}>Palette</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {THEMES.map(theme => (
            <Choice key={theme.id} title={theme.description} name={`${id}-palette`} checked={themeId === theme.id}
              onSelect={() => selectTheme(theme.id)}
              className="block min-h-11 rounded-control border border-rule px-2.5 py-2 transition-colors hover:border-ink-3 has-[:checked]:border-signal has-[:checked]:bg-signal-soft">
              <span aria-hidden="true" className="flex items-center gap-1">
                {[theme.accent[700], theme.accent[300], theme.neutral[200]].map(color => <span key={color} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />)}
              </span>
              <span className="mt-1.5 block truncate text-xs font-semibold text-ink">{theme.name}</span>
              <Icon name="check" className="absolute right-1.5 top-1.5 hidden h-3.5 w-3.5 text-signal-ink peer-checked:block" />
            </Choice>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
