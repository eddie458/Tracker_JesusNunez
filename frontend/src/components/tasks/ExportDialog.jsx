import { useState } from 'react';
import { downloadTasks, portableTasks } from '../../utils/taskTransfer.js';
import Dialog from '../ui/Dialog.jsx';

const FORMATS = [
  { id: 'json', name: 'JSON', hint: 'To import into Tracker again' },
  { id: 'csv', name: 'CSV', hint: 'For spreadsheets' },
];

// Downloads the entries on screen, with the current filters, as JSON or CSV.
export default function ExportDialog({ tasks, from, to, rangeText, onClose, onExported }) {
  const [format, setFormat] = useState('json');
  const download = () => {
    downloadTasks(portableTasks(tasks), format, `tasks-${from || 'all'}-to-${to || 'all'}.${format}`);
    onExported(format);
  };
  const count = `${tasks.length} ${tasks.length === 1 ? 'entry' : 'entries'}`;
  return (
    <Dialog title="Export entries" description={`${count}, ${rangeText}, with the current filters.`} onClose={onClose} size="sm"
      footer={<><button type="button" className="btn-outline" onClick={onClose}>Cancel</button><button type="button" className="btn-primary" onClick={download}>Download</button></>}>
      <fieldset>
        <legend className="field-label">Format</legend>
        <div className="divide-y divide-rule border-y border-rule">
          {FORMATS.map(option => (
            <label key={option.id} className="flex min-h-[52px] cursor-pointer items-center gap-3 px-1">
              <input type="radio" name="export-format" value={option.id} checked={format === option.id} onChange={() => setFormat(option.id)} className="h-4 w-4 accent-[var(--signal)]" />
              <span className="text-[15px] font-semibold text-ink">{option.name}</span>
              <span className="text-sm text-ink-3">{option.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </Dialog>
  );
}
