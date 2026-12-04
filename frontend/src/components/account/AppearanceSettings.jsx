import { useTheme } from '../../context/ThemeContext.jsx';
import { DENSITIES, MODES, PAIRINGS, THEMES } from '../../utils/themes.js';
import Icon from '../Icon.jsx';
import Choice, { SEGMENT, Segments } from '../ui/Choice.jsx';
import TimetableRow from '../ui/TimetableRow.jsx';
import useNow from '../ui/useNow.js';
import SettingRow from './SettingRow.jsx';

const MODE_ICONS = { system: 'monitor', day: 'sun', night: 'moon' };

// A sample entry for the preview, in the shape the timetable draws, on the Cobalt preset.
const sampleEntry = (today) => ({
  id: 'preview', name: 'Accessibility pass on forms', notes: null, project_name: 'Client portal', project_color: '#0021b9',
  start_datetime: `${today} 12:00:00`, end_datetime: `${today} 13:45:00`, duration_minutes: 105, attachment_count: 0,
});

// Mode, palette, type pairing and density. Each choice applies at once and is saved in this
// browser, for the signed-in account; the preview shows a timetable row with them.
export default function AppearanceSettings() {
  const now = useNow();
  const { mode, selectMode, resolvedMode, pairingId, selectPairing, themeId, selectTheme, density, selectDensity } = useTheme();
  const signalStep = resolvedMode === 'night' ? 300 : 700;

  return (
    <div>
      <p className="text-sm text-ink-3">Changes apply at once and are saved in this browser.</p>
      <div className="mt-2 divide-y divide-rule border-b border-rule">
        <SettingRow title="Mode" description="Follow your device, or choose one" radiogroup>
          <Segments>
            {MODES.map(option => (
              <Choice key={option.id} name="appearance-mode" checked={mode === option.id} onSelect={() => selectMode(option.id)} className={SEGMENT}>
                <Icon name={MODE_ICONS[option.id]} className="h-4 w-4" />{option.name}
              </Choice>
            ))}
          </Segments>
        </SettingRow>

        <SettingRow title="Palette" description="The signal colour for actions and selection, and the greys around it" radiogroup>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-y-3">
            {THEMES.map(theme => (
              <Choice key={theme.id} title={theme.description} name="appearance-palette" checked={themeId === theme.id}
                onSelect={() => selectTheme(theme.id)}
                className="flex min-w-0 flex-col items-center gap-1.5 rounded-control px-0.5 pt-1 text-xs text-ink-2 has-[:checked]:font-semibold has-[:checked]:text-ink">
                <span aria-hidden="true" className="h-[30px] w-[30px] rounded-full peer-checked:ring-2 peer-checked:ring-ink peer-checked:ring-offset-2 peer-checked:ring-offset-canvas"
                  style={{ backgroundColor: theme.accent[signalStep] }} />
                {theme.name}
              </Choice>
            ))}
          </div>
        </SettingRow>

        <SettingRow title="Type" description="Every pairing keeps times and totals aligned" radiogroup>
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
            {PAIRINGS.map(pairing => (
              // data-pairing sets the font roles inside the tile, so each one shows its own pairing.
              <Choice key={pairing.id} data-pairing={pairing.id} name="appearance-type" checked={pairingId === pairing.id}
                onSelect={() => selectPairing(pairing.id)}
                className="flex min-w-0 flex-col gap-0.5 rounded-control px-3 pb-2.5 pt-3 ring-1 ring-inset ring-rule-2 transition-shadow hover:ring-ink-3 has-[:checked]:ring-2 has-[:checked]:ring-ink">
                <span aria-hidden="true" className={`whitespace-nowrap font-figures font-semibold leading-[1.1] tabular-nums text-ink ${pairing.id === 'technical' ? 'text-[23px]' : 'text-[26px]'}`}>1h 45m</span>
                <span className="font-text text-sm font-semibold text-ink">{pairing.name}</span>
                <span className="font-text text-xs leading-snug text-ink-3">{pairing.fonts}</span>
              </Choice>
            ))}
          </div>
        </SettingRow>

        <SettingRow title="Density" description="Row height in lists and tables" radiogroup>
          <Segments>
            {DENSITIES.map(option => (
              <Choice key={option.id} name="appearance-density" checked={density === option.id} onSelect={() => selectDensity(option.id)} className={SEGMENT}>
                {option.name}
              </Choice>
            ))}
          </Segments>
        </SettingRow>
      </div>

      <section aria-labelledby="appearance-preview" className="mt-8">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="appearance-preview" className="font-heading text-[21px] font-semibold leading-tight text-ink">Preview</h2>
          <p className="text-[13px] text-ink-3">How an entry looks with these settings</p>
        </div>
        {/* A picture of a row, not a working one: hidden from screen readers and out of the tab order. */}
        <ul inert="" aria-hidden="true" className="border-t-2 border-ink">
          <TimetableRow task={sampleEntry(now.today)} onOpen={() => {}} />
        </ul>
      </section>
    </div>
  );
}
