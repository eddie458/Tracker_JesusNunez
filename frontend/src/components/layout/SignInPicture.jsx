import { projectColor } from '../../utils/chartData.js';
import { PROJECT_PRESETS } from '../../utils/projectColours.js';
import RouteLine from '../ui/RouteLine.jsx';

const hexOf = name => PROJECT_PRESETS.find(preset => preset.name === name).hex;

// Four lines in the project presets: [preset, height on the left, in the middle, on the right].
// They come in apart, run together through the middle of the day and part again.
const LINES = [['Sky', 150, 344, 120], ['Gold', 260, 368, 240], ['Raspberry', 500, 392, 520], ['Violet', 610, 416, 640]];
// The day's first and last stations sit near the picture's edges and the middle two on the shared
// stretch; each time names its station.
const STATIONS = [[80, 260], [80, 500], [600, 240], [600, 520]];
const TIMES = [[80, 238, '08:30', 'end'], [270, 318, '10:30'], [390, 318, '13:45'], [600, 552, '17:15', 'end']];
const pathOf = ([, left, middle, right]) => `M-30 ${left}H${210 - Math.abs(middle - left)}L210 ${middle}H450L${450 + Math.abs(right - middle)} ${right}H700`;

// A made-up day for the card, never an account's.
const SAMPLE_DAY = [[510, 630, 'Sky'], [630, 675, 'Gold'], [675, 750, 'Sky'], [795, 825, 'Raspberry'], [825, 930, 'Violet'], [930, 1035, 'Gold']]
  .map(([start, end, preset], key) => ({ key, start, end, project: preset, name: preset, minutes: end - start, color: projectColor(hexOf(preset)) }));

// Sign in's picture: a working day drawn as a transit map in the palette's colour. The lines draw
// in once as the page opens, then the stations and the card appear; with reduced motion it is
// still from the start. On desktop a card shows what Tracker gives back; on phones the picture is a
// band above the form, without the times or the card. It is decoration, hidden from screen readers.
export default function SignInPicture({ className = '' }) {
  return (
    <div aria-hidden="true" className={`sign-in-picture ${className}`}>
      <svg viewBox="0 0 660 760" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        {Array.from({ length: 10 }, (_, index) => 33 + index * 66).map(x => <line key={x} className="sign-in-grid" x1={x} x2={x} y1="0" y2="760" />)}
        <g>
          {LINES.map((line, index) => (
            <path key={line[0]} className="sign-in-line" pathLength="1" d={pathOf(line)}
              style={{ stroke: `color-mix(in oklab, ${hexOf(line[0])}, #fff 32%)`, animationDelay: `${index * 0.1}s` }} />
          ))}
        </g>
        {[270, 390].map(x => <rect key={x} className="sign-in-station" x={x - 12} y="331" width="24" height="98" rx="12" />)}
        {STATIONS.map(([x, y]) => <circle key={`${x} ${y}`} className="sign-in-station sign-in-end" cx={x} cy={y} r="8" />)}
        {TIMES.map(([x, y, time, end]) => (
          <text key={time} className={end ? 'sign-in-time sign-in-end' : 'sign-in-time'} x={x} y={y}>{time}</text>
        ))}
      </svg>
      <div className="sign-in-card max-lg:hidden">
        <p className="text-[13px] text-ink-3">Today</p>
        <p className="mb-3.5 mt-0.5 font-figures text-[40px] font-semibold leading-none tabular-nums text-ink">8h</p>
        <RouteLine entries={SAMPLE_DAY} hours={{ from: 8, to: 18 }} />
        <p className="mt-3 text-[12.5px] text-ink-3">6 entries, last ended 17:15</p>
      </div>
    </div>
  );
}
