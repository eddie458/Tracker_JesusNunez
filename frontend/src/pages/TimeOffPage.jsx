import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTimeOffCalendar, getTimeOffSummary } from '../api/timeOff.js';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import MonthCalendar from '../components/timeOff/MonthCalendar.jsx';
import RestDaysList from '../components/timeOff/RestDaysList.jsx';
import TimeOffFigures from '../components/timeOff/TimeOffFigures.jsx';
import VacationPanel from '../components/timeOff/VacationPanel.jsx';
import SectionHead from '../components/dashboard/SectionHead.jsx';
import Alert from '../components/ui/Alert.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { shiftDays, weekStart } from '../utils/dateRange.js';
import { dateText, serviceText, workDaysText } from '../utils/timeOff.js';

const ADMIN_TAB = '/admin?tab=time-off';

// The line under the title: when the person started, their service and the days they work.
function meta(summary) {
  const { employment, today } = summary;
  if (!employment) return 'Vacation days, counted from your start date, and Mexico’s official rest days';
  const started = employment.start_date > today ? `Starts ${dateText(employment.start_date)}` : `Started ${dateText(employment.start_date)}`;
  const service = employment.start_date > today ? null : `${serviceText(employment.service)} of service`;
  return [started, service, workDaysText(employment.work_days)].filter(Boolean).join(' · ');
}

// Before an administrator adds a start date there is nothing to count yet.
function NoStartDate({ admin, className = '' }) {
  return (
    <section aria-labelledby="no-start-date" className={className}>
      <SectionHead id="no-start-date" title="Vacation days" />
      <p className="text-sm leading-relaxed text-ink-2">
        Your start date isn’t in Tracker yet. Once an administrator adds it, in Administration under Time off, this page counts
        your vacation days from it, as article 76 of the Ley Federal del Trabajo sets out.
      </p>
      {admin && <Link to={ADMIN_TAB} className="btn-outline mt-4">Add your start date</Link>}
    </section>
  );
}

// Your vacation days, counted from your start date by the API, and a calendar of the month with
// Mexico's official rest days, your anniversaries and when the days you have left are due.
export default function TimeOffPage() {
  const { user } = useAuth();
  const admin = user.role === 'admin';
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [month, setMonth] = useState(null);
  const [calendar, setCalendar] = useState({ restDays: [], events: [], error: '' });
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await getTimeOffSummary();
      setSummary(data);
      setMonth(current => current ?? data.today.slice(0, 7));
    } catch (err) { setError(err.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // The calendar holds the shown month's whole year, and the days of the next and last years its
  // grid reaches into, so moving month by month only asks again at a year's end.
  const year = month?.slice(0, 4);
  useEffect(() => {
    if (!year) return undefined;
    let live = true;
    getTimeOffCalendar({ from: weekStart(`${year}-01-01`), to: shiftDays(weekStart(`${year}-12-31`), 6) })
      .then(data => { if (live) setCalendar({ restDays: data.rest_days, events: data.events, error: '' }); })
      .catch(err => { if (live) setCalendar(current => ({ ...current, error: err.message })); });
    return () => { live = false; };
  }, [year, attempt]);

  const action = admin && (
    <Link to={ADMIN_TAB} className="btn-band"><Icon name="settings" className="h-4 w-4" />Manage time off</Link>
  );

  return (
    <>
      <PageBand className="space-y-5">
        <PageHeader title="Time off" meta={summary ? meta(summary) : 'Loading…'} actions={action} />
        {summary?.employment && <TimeOffFigures summary={summary} />}
      </PageBand>
      <PageBody>
        {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={load}>Try again</button>}>{error}</Alert>}
        {!summary ? (
          !error && <p role="status" className="panel py-16 text-center text-sm text-ink-3">Loading your time off…</p>
        ) : (
          <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <MonthCalendar className="panel" month={month} today={summary.today} workDays={summary.employment?.work_days}
              restDays={calendar.restDays} events={calendar.events} error={calendar.error}
              onRetry={() => setAttempt(value => value + 1)} onMonth={setMonth} />
            <div className="grid gap-4 sm:gap-5">
              {summary.employment ? <VacationPanel className="panel" summary={summary} /> : <NoStartDate className="panel" admin={admin} />}
              <RestDaysList className="panel" year={year} restDays={calendar.restDays} today={summary.today} />
            </div>
          </div>
        )}
      </PageBody>
    </>
  );
}
