import { useId } from 'react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { projectColor } from '../../utils/chartData.js';
import { PROJECT_PRESETS, faintIn, inkOn, isHexColour, lookAlikes, nightShade } from '../../utils/projectColours.js';
import Icon from '../Icon.jsx';
import Choice from '../ui/Choice.jsx';
import LineBadge from '../ui/LineBadge.jsx';

// The project's badge and a stretch of its line on a day and a night canvas. data-mode sets the
// roles inside each tile, and the badge is told which mode it is in.
function Preview({ name, color }) {
  return (
    <div className="grid grid-cols-2 gap-2" aria-hidden="true">
      {['day', 'night'].map(mode => (
        <div key={mode} data-mode={mode} className="min-w-0 rounded-control bg-canvas px-3 pb-3 pt-2 text-ink ring-1 ring-inset ring-rule-2">
          <span className="text-[11.5px] font-semibold text-ink-3">{mode === 'day' ? 'Day' : 'Night'}</span>
          <span className="mt-1.5 flex min-w-0 items-center gap-2">
            <LineBadge name={name || 'New project'} color={color} mode={mode} />
            <span className="truncate text-sm font-medium">{name || 'New project'}</span>
          </span>
          <span className="mt-2.5 block h-1.5 rounded-full" style={{ background: isHexColour(color) ? projectColor(color) : 'var(--no-project)' }} />
        </div>
      ))}
    </div>
  );
}

// Why a colour may not work: its line is hard to see, or it looks like another project's. The live
// region stays in the page, so advice that appears as a colour is chosen is announced.
function ColourAdvice({ color, others }) {
  return <div role="status" className="!mt-0">{color && <Advice color={color} others={others} />}</div>;
}

function Advice({ color, others }) {
  const faint = faintIn(color);
  const alike = lookAlikes(color, others);
  if (!faint.length && !alike.length) return null;
  const toEveryone = alike.filter(match => match.everyone);
  const toColourBlind = alike.filter(match => !match.everyone);
  const names = matches => matches.map(({ project }) => project.name).join(', ');
  return (
    <div className="mt-4 flex items-start gap-2.5 rounded-control border border-warn px-3 py-2.5 text-sm">
      <Icon name="alert" className="mt-px h-[18px] w-[18px] shrink-0 text-warn" />
      <div className="min-w-0 space-y-1 text-ink-2">
        {faint.includes('day') && <p><b className="font-semibold text-ink">Light for the day page.</b> Its line will be hard to see on white.</p>}
        {faint.includes('night') && <p><b className="font-semibold text-ink">Dark for night mode.</b> Its line will be hard to see.</p>}
        {!!toEveryone.length && <p><b className="font-semibold text-ink">Looks like {names(toEveryone)}.</b> Their lines will be hard to tell apart.</p>}
        {!!toColourBlind.length && <p><b className="font-semibold text-ink">Close to {names(toColourBlind)}</b> for people with red-green colour blindness.</p>}
        {!!alike.length && <p>The presets stay apart from each other, for every kind of colour vision.</p>}
      </div>
    </div>
  );
}

// A project's colour: one of the presets, or any colour by picker or hex code, with a preview by
// day and at night and advice when the colour is hard to see or looks like another project's.
// `others` are the other projects, whose colours this one is compared with.
export default function ProjectColorPicker({ value, onChange, name = '', others = [], disabled = false, label = 'Colour' }) {
  const id = useId();
  const night = useTheme().resolvedMode === 'night';
  const color = (value ?? '').toLowerCase();
  const valid = isHexColour(color);
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-4">
      <legend className="field-label">{label}</legend>
      <div role="radiogroup" aria-label={`${label} presets`} className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-y-2.5">
        {PROJECT_PRESETS.map(preset => (
          <Choice key={preset.hex} name={`${id}-preset`} checked={color === preset.hex} onSelect={() => onChange(preset.hex)}
            className="flex min-w-0 flex-col items-center gap-1 rounded-control pt-1 text-xs text-ink-2 has-[:checked]:font-semibold has-[:checked]:text-ink">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full peer-checked:ring-2 peer-checked:ring-ink peer-checked:ring-offset-2 peer-checked:ring-offset-canvas"
              style={{ background: projectColor(preset.hex), color: inkOn(night ? nightShade(preset.hex) : preset.hex) }}>
              {color === preset.hex && <Icon name="check" className="h-4 w-4" />}
            </span>
            {preset.name}
          </Choice>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-custom`} className="text-[13px] font-medium text-ink-2">Custom</label>
        <input id={`${id}-custom`} aria-label={`${label}, custom`} type="color" value={valid ? color : '#000000'} onChange={event => onChange(event.target.value)}
          className="h-10 w-12 cursor-pointer rounded-control border border-rule-2 bg-canvas p-1 disabled:cursor-not-allowed" />
        <input aria-label={`${label}, hex code`} value={value} onChange={event => onChange(event.target.value)}
          pattern="#[0-9a-fA-F]{6}" maxLength={7} required spellCheck={false} autoComplete="off"
          title="A six-digit hex colour, such as #0021b9" className="input-field w-28 font-mono text-[13px]" />
      </div>
      <Preview name={name} color={valid ? color : null} />
      <ColourAdvice color={valid ? color : null} others={others} />
    </fieldset>
  );
}
