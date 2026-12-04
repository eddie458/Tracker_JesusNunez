import { useId } from 'react';
import { projectColor } from '../../utils/chartData.js';
import Duration from '../ui/Duration.jsx';
import LineBadge from '../ui/LineBadge.jsx';
import SectionHead from './SectionHead.jsx';

// Projects ranked by time in the chosen dates: each named beside its bar in the project's colour,
// with its time and share of the total in aligned columns. `shares` comes from projectShares().
export default function ProjectRanking({ shares, title, note, empty, className = '' }) {
  const id = useId();
  const peak = shares.rows[0]?.minutes || 1;
  return (
    <section aria-labelledby={id} className={className}>
      <SectionHead id={id} title={title} note={shares.rows.length ? note : null} />
      {shares.rows.length ? (
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">Time and share of the total for each project</caption>
          <colgroup><col /><col className="w-[76px]" /><col className="w-[46px]" /></colgroup>
          <tbody>
            {shares.rows.map(row => {
              const none = row.label === '(none)';
              const name = none ? 'No project' : row.label;
              return (
                <tr key={row.project_id ?? 'none'} className="h-10 border-b border-rule">
                  <th scope="row" className="text-left font-normal">
                    <span className="flex items-center gap-2.5">
                      <LineBadge name={none ? null : row.label} color={row.color} />
                      <span title={name} className="w-[104px] shrink-0 truncate text-sm font-medium text-ink">{name}</span>
                      <span aria-hidden="true" className="relative h-3 min-w-0 flex-1">
                        <span className="absolute inset-y-0 left-0 rounded-r"
                          style={{ width: `${(row.minutes / peak) * 100}%`, background: none ? 'var(--no-project)' : projectColor(row.color) }} />
                      </span>
                    </span>
                  </th>
                  <td className="text-right font-figures text-[17px] font-semibold leading-none tabular-nums text-ink">
                    <Duration minutes={row.minutes} />
                  </td>
                  <td className="text-right text-[13px] tabular-nums text-ink-3">{row.share}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="border-y border-rule py-8 text-center text-sm text-ink-3">{empty}</p>
      )}
    </section>
  );
}
