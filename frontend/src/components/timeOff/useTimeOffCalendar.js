import { useEffect, useState } from 'react';
import { getTimeOffCalendar } from '../../api/timeOff.js';
import { shiftDays, weekStart } from '../../utils/dateRange.js';

const EMPTY = { restDays: [], events: [], daysOff: [], requests: [], overtime: [], worked: [], error: '' };

// A year of the calendar: the official rest days, the company's days off, and the dates, time off,
// overtime and work on official rest days of the person, yours unless `userId` names someone. It
// runs from the Monday of 1 January's week to the Sunday of 31 December's, so the month grids that
// reach into the next and last years have their days too, and moving month by month only asks
// again at a year's end. A new `attempt` asks again.
export default function useTimeOffCalendar(year, { userId, attempt = 0 } = {}) {
  const [calendar, setCalendar] = useState(EMPTY);
  useEffect(() => {
    if (!year) return undefined;
    let live = true;
    getTimeOffCalendar({ from: weekStart(`${year}-01-01`), to: shiftDays(weekStart(`${year}-12-31`), 6), userId })
      .then(data => {
        if (live) {
          setCalendar({
            restDays: data.rest_days, events: data.events, daysOff: data.days_off, requests: data.requests, overtime: data.overtime ?? [],
            worked: data.rest_day_work ?? [], error: '',
          });
        }
      })
      .catch(err => { if (live) setCalendar(current => ({ ...current, error: err.message })); });
    return () => { live = false; };
  }, [year, userId, attempt]);
  return calendar;
}
