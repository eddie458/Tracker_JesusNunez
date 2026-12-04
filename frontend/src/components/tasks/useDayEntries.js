import { useEffect, useState } from 'react';
import { listTasks } from '../../api/tasks.js';
import { isIsoDate } from '../../utils/dateRange.js';
import { addDays } from '../../utils/format.js';
import { useTaskChanges } from './taskLogContext.js';

// One person's entries on a day and the days either side of it, for overlap checks, suggested
// times and the day's route line. Reloads when an entry is logged anywhere in the app.
export default function useDayEntries(userId, date) {
  const [entries, setEntries] = useState([]);
  const [revision, setRevision] = useState(0);
  useTaskChanges(() => setRevision(value => value + 1));
  useEffect(() => {
    if (!isIsoDate(date)) return undefined;
    let active = true;
    listTasks({ user_id: userId, from: addDays(date, -1), to: addDays(date, 1) })
      .then(rows => { if (active) setEntries(rows); })
      .catch(() => { if (active) setEntries([]); });
    return () => { active = false; };
  }, [userId, date, revision]);
  return entries;
}
