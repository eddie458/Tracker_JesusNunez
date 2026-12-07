import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cancelTimeOffRequest, getTimeOffCalendar, getTimeOffSummary, getTimeOffTeam } from '../api/timeOff.js';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import MonthCalendar from '../components/timeOff/MonthCalendar.jsx';
import RequestPanel from '../components/timeOff/RequestPanel.jsx';
import RequestsList from '../components/timeOff/RequestsList.jsx';
import RestDaysList from '../components/timeOff/RestDaysList.jsx';
import TimeOffFigures from '../components/timeOff/TimeOffFigures.jsx';
import VacationPanel from '../components/timeOff/VacationPanel.jsx';
import SectionHead from '../components/dashboard/SectionHead.jsx';
import Alert from '../components/ui/Alert.jsx';
import { useConfirm } from '../components/ui/ConfirmDialog.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { shiftDays, weekStart } from '../utils/dateRange.js';
import {
  dateText, dayCount, monthDays, requestKindText, requestWhen, serviceText, usesVacation, workDaysText,
} from '../utils/timeOff.js';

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
        your vacation days from it, as article 76 of the Ley Federal del Trabajo sets out. You can ask for permissions meanwhile.
      </p>
      {admin && <Link to={ADMIN_TAB} className="btn-outline mt-4">Add your start date</Link>}
    </section>
  );
}

// Your vacation days, counted from your start date by the API, your requests for time off, and a
// calendar of the month with Mexico's official rest days, the company's days off, your dates and
// your time off, or the team's.
export default function TimeOffPage() {
  const { user } = useAuth();
  const admin = user.role === 'admin';
  const { show } = useToast();
  const confirm = useConfirm();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [month, setMonth] = useState(null);
  const [view, setView] = useState('me');
  const [calendar, setCalendar] = useState({ restDays: [], events: [], daysOff: [], requests: [], error: '' });
  const [team, setTeam] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [requesting, setRequesting] = useState(false);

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
      .then(data => {
        if (live) setCalendar({ restDays: data.rest_days, events: data.events, daysOff: data.days_off, requests: data.requests, error: '' });
      })
      .catch(err => { if (live) setCalendar(current => ({ ...current, error: err.message })); });
    return () => { live = false; };
  }, [year, attempt]);

  // The team view asks for one month at a time.
  useEffect(() => {
    if (view !== 'team' || !month) return undefined;
    let live = true;
    const days = monthDays(month);
    getTimeOffTeam({ from: days[0], to: days.at(-1) })
      .then(data => { if (live) setTeam({ data, error: '' }); })
      .catch(err => { if (live) setTeam({ data: null, error: err.message }); });
    return () => { live = false; };
  }, [view, month, attempt]);

  // After a request is sent or cancelled: its days move in the balance, the list and the calendar.
  const refresh = async () => {
    setAttempt(value => value + 1);
    await load();
  };

  const cancel = async (request) => {
    const back = usesVacation(request) ? ` Its ${dayCount(request.days)} go back to your balance.` : '';
    if (!(await confirm({
      title: 'Cancel this request?',
      message: `${requestKindText(request)}, ${requestWhen(request)}.${back}`,
      confirmLabel: 'Cancel request',
      cancelLabel: 'Keep it',
    }))) return;
    try {
      await cancelTimeOffRequest(request.id);
      show('Request cancelled.');
      await refresh();
    } catch (err) { show(err.message, { tone: 'error' }); }
  };

  const actions = (
    <>
      {admin && <Link to={ADMIN_TAB} className="btn-band"><Icon name="settings" className="h-4 w-4" />Manage time off</Link>}
      <button type="button" className="btn-band-primary" disabled={!summary} onClick={() => setRequesting(true)}><Icon name="plus" className="h-4 w-4" />Request time off</button>
    </>
  );
  const wide = view === 'team';

  return (
    <>
      <PageBand className="space-y-5">
        <PageHeader title="Time off" meta={summary ? meta(summary) : 'Loading…'} actions={actions} />
        {summary?.employment && <TimeOffFigures summary={summary} />}
      </PageBand>
      <PageBody>
        {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={load}>Try again</button>}>{error}</Alert>}
        {!summary ? (
          !error && <p role="status" className="panel py-16 text-center text-sm text-ink-3">Loading your time off…</p>
        ) : (
          <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <MonthCalendar className={`panel ${wide ? 'lg:col-span-2' : ''}`} month={month} today={summary.today} workDays={summary.employment?.work_days}
              restDays={calendar.restDays} events={calendar.events} daysOff={calendar.daysOff} requests={calendar.requests} error={calendar.error}
              onRetry={() => setAttempt(value => value + 1)} onMonth={setMonth} view={view} onView={setView} team={team} />
            <div className={`grid items-start gap-4 sm:gap-5 ${wide ? 'lg:col-span-2 lg:grid-cols-2' : ''}`}>
              {summary.employment ? <VacationPanel className="panel" summary={summary} /> : <NoStartDate className="panel" admin={admin} />}
              <div className="grid gap-4 sm:gap-5">
                <RequestsList className="panel" requests={summary.requests} today={summary.today} onCancel={cancel} />
                <RestDaysList className="panel" year={year} restDays={calendar.restDays} today={summary.today} />
              </div>
            </div>
          </div>
        )}
      </PageBody>

      {requesting && (
        <RequestPanel today={summary.today} onClose={() => setRequesting(false)} onSent={async () => {
          setRequesting(false);
          show('Request sent. An administrator approves it.');
          await refresh();
        }} />
      )}
    </>
  );
}
