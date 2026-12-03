import { useId } from 'react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { DENSITIES, MODES, PAIRINGS, THEMES } from '../../utils/themes.js';
import Icon from '../Icon.jsx';

const MODE_ICONS = { system: 'monitor', day: 'sun', night: 'moon' };
const FOCUS = 'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal';
// A segment of a two- or three-way switch, such as Mode or Density.
const SEGMENT = 'inline-flex h-9 items-center gap-[7px] rounded-[7px] px-3.5 text-sm font-medium text-ink-2 transition-colors hover:text-ink has-[:checked]:bg-canvas has-[:checked]:font-semibold has-[:checked]:text-ink has-[:checked]:ring-1 has-[:checked]:ring-rule-2 max-sm:h-10';

// A radio button drawn as a tile. The input stays in the page, so arrow keys move between the
// options and screen readers announce the group, and the tile shows the focus ring.
function Choice({ name, checked, onSelect, className, children, ...props }) {
  return (
    <label {...props} className={`relative cursor-pointer ${FOCUS} ${className}`}>
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="peer sr-only" />
      {children}
    </label>
  );
}

// One setting: what it is on the left, its choices on the right, stacked on narrow screens.
function Setting({ title, description, children }) {
  const id = useId();
  return (
    <div className="grid gap-3 py-4 md:grid-cols-[230px_minmax(0,1fr)] md:items-center md:gap-8">
      <div>
        <h3 id={`${id}-title`} className="font-text text-[15.5px] font-semibold leading-snug text-ink">{title}</h3>
        <p id={`${id}-description`} className="mt-0.5 text-[13px] text-ink-3">{description}</p>
      </div>
      <div role="radiogroup" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}>{children}</div>
    </div>
  );
}

// Mode, palette, type pairing and density. Each choice applies at once and is saved in this browser,
// for the signed-in account.
export default function AppearanceSettings() {
  const id = useId();
  const { mode, selectMode, resolvedMode, pairingId, selectPairing, themeId, selectTheme, density, selectDensity } = useTheme();
  const signalStep = resolvedMode === 'night' ? 300 : 700;

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="section-title">Appearance</h2>
      <p className="mt-1 text-sm text-ink-3">Changes apply at once and are saved in this browser.</p>
      <div className="mt-2 divide-y divide-rule border-b border-rule">
        <Setting title="Mode" description="Follow your device, or choose one">
          <div className="inline-flex gap-0.5 rounded-[9px] bg-surface-2 p-[3px]">
            {MODES.map(option => (
              <Choice key={option.id} name={`${id}-mode`} checked={mode === option.id} onSelect={() => selectMode(option.id)} className={SEGMENT}>
                <Icon name={MODE_ICONS[option.id]} className="h-4 w-4" />{option.name}
              </Choice>
            ))}
          </div>
        </Setting>

        <Setting title="Palette" description="The signal colour for actions and selection, and the greys around it">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-y-3">
            {THEMES.map(theme => (
              <Choice key={theme.id} title={theme.description} name={`${id}-palette`} checked={themeId === theme.id}
                onSelect={() => selectTheme(theme.id)}
                className="flex min-w-0 flex-col items-center gap-1.5 rounded-control px-0.5 pt-1 text-xs text-ink-2 has-[:checked]:font-semibold has-[:checked]:text-ink">
                <span aria-hidden="true" className="h-[30px] w-[30px] rounded-full peer-checked:ring-2 peer-checked:ring-ink peer-checked:ring-offset-2 peer-checked:ring-offset-canvas"
                  style={{ backgroundColor: theme.accent[signalStep] }} />
                {theme.name}
              </Choice>
            ))}
          </div>
        </Setting>

        <Setting title="Type" description="Every pairing keeps times and totals aligned">
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
            {PAIRINGS.map(pairing => (
              // data-pairing sets the font roles inside the tile, so each one shows its own pairing.
              <Choice key={pairing.id} data-pairing={pairing.id} name={`${id}-type`} checked={pairingId === pairing.id}
                onSelect={() => selectPairing(pairing.id)}
                className="flex min-w-0 flex-col gap-0.5 rounded-control px-3 pb-2.5 pt-3 ring-1 ring-inset ring-rule-2 transition-shadow hover:ring-ink-3 has-[:checked]:ring-2 has-[:checked]:ring-ink">
                <span aria-hidden="true" className={`whitespace-nowrap font-figures font-semibold leading-[1.1] tabular-nums text-ink ${pairing.id === 'technical' ? 'text-[23px]' : 'text-[26px]'}`}>1h 45m</span>
                <span className="font-text text-sm font-semibold text-ink">{pairing.name}</span>
                <span className="font-text text-xs leading-snug text-ink-3">{pairing.fonts}</span>
              </Choice>
            ))}
          </div>
        </Setting>

        <Setting title="Density" description="Row height in lists and tables">
          <div className="inline-flex gap-0.5 rounded-[9px] bg-surface-2 p-[3px]">
            {DENSITIES.map(option => (
              <Choice key={option.id} name={`${id}-density`} checked={density === option.id} onSelect={() => selectDensity(option.id)} className={SEGMENT}>
                {option.name}
              </Choice>
            ))}
          </div>
        </Setting>
      </div>
    </section>
  );
}
