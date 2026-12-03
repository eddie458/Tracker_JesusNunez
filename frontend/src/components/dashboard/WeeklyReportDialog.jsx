import { useId, useState } from 'react';
import { downloadWeeklyReport } from '../../api/reports.js';
import { addDays, mondayOf } from '../../utils/format.js';
import { isoWeek, rangeLabel } from '../../utils/timetable.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';

const WEEKS = 26;

// Picks a week, from this one back half a year, and downloads its report: a text file with the
// week's entries day by day and totals by day and by project. Without userId, your own.
export default function WeeklyReportDialog({ userId, today, onClose }) {
  const id = useId();
  const mondays = Array.from({ length: WEEKS }, (_, index) => addDays(mondayOf(today), -7 * index));
  const [week, setWeek] = useState(mondays[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const name = (monday, index) => {
    const dates = rangeLabel(monday, addDays(monday, 6), { today });
    if (index === 0) return `This week, ${dates}`;
    if (index === 1) return `Last week, ${dates}`;
    return `Week ${isoWeek(monday).week}, ${dates}`;
  };

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      await downloadWeeklyReport({ user_id: userId || undefined, week_start: week });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not download the report');
      setBusy(false);
    }
  };

  return (
    <Dialog title="Weekly report" description="A text file with the week’s entries, day by day, and totals by day and by project."
      onClose={onClose} busy={busy} size="sm" closeLabel="Close weekly report">
      <DialogBody className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <div>
          <label htmlFor={id} className="field-label">Week</label>
          <select id={id} value={week} onChange={event => setWeek(event.target.value)} className="input-field" data-autofocus>
            {mondays.map((monday, index) => <option key={monday} value={monday}>{name(monday, index)}</option>)}
          </select>
        </div>
      </DialogBody>
      <DialogFooter>
        <button type="button" className="btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="btn-primary" onClick={download} disabled={busy}>
          <Icon name="download" className="h-4 w-4" />{busy ? 'Downloading…' : 'Download'}
        </button>
      </DialogFooter>
    </Dialog>
  );
}
