import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cancelOvertime, cancelTimeOffRequest, getTimeOffSummary } from '../../api/timeOff.js';
import SectionHead from '../dashboard/SectionHead.jsx';
import Icon from '../Icon.jsx';
import { PageBand, PageBody } from '../layout/Page.jsx';
import Alert from '../ui/Alert.jsx';
import { useConfirm } from '../ui/ConfirmDialog.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import { useToast } from '../ui/Toast.jsx';
import BankPanel from './BankPanel.jsx';
import MonthCalendar from './MonthCalendar.jsx';
import OvertimeList from './OvertimeList.jsx';
import RequestsList from './RequestsList.jsx';
import TimeOffFigures, { showsBank } from './TimeOffFigures.jsx';
import VacationPanel from './VacationPanel.jsx';
import useTimeOffCalendar from './useTimeOffCalendar.js';
import { fmtDuration } from '../../utils/format.js';
import {
  adminCanCancel, adminCanCancelOvertime, dateText, dayCount, employmentText, requestKindText, requestWhen, usesVacation,
} from '../../utils/timeOff.js';

// Before an administrator adds the person's start date there is nothing to count yet.
function NoStartDate({ name, admin, className = '' }) {
  return (
    <section aria-labelledby="no-start-date" className={className}>
      <SectionHead id="no-start-date" title="Vacation days" />
      <p className="text-sm leading-relaxed text-ink-2">
        {name}’s start date isn’t in Tracker yet. Once an administrator adds it, in Administration under Time off, their vacation
        days are counted from it.
      </p>
      {admin && <Link to="/admin?tab=time-off" className="btn-outline mt-4">Add the start date</Link>}
    </section>
  );
}

// What cancelling gives back: the vacation days or banked time a request holds, or the banked
// time approved overtime added.
function requestNote(request) {
  if (usesVacation(request) && request.days) return ` Its ${dayCount(request.days)} go back to their vacation days.`;
  return request.type === 'banked' ? ' Its time goes back to their banked time.' : '';
}

function overtimeNote(entry) {
  if (entry.status !== 'approved') return '';
  return entry.compensation === 'saved' && entry.banked ? ` The ${fmtDuration(entry.banked)} it added to their banked time come off.` : ' Payroll no longer counts it.';
}

// Someone's time off, read from their page in Administration or People: their figures, their
// calendar by month or year, their vacation days and banked time, their requests and overtime.
// Administrators can cancel time off until it ends and overtime that waits or is approved, and
// print the yearly statement; viewers only read, without the reasons. `tabs` sits under the
// name and `bodyProps` makes the body the tab's panel.
export default function PersonTimeOff({ person, admin, back, tabs, bodyProps }) {
  const { show } = useToast();
  const confirm = useConfirm();
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [month, setMonth] = useState(null);
  const [span, setSpan] = useState('month');
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await getTimeOffSummary(person.id);
      setSummary(data);
      setMonth(current => current ?? data.today.slice(0, 7));
    } catch (err) { setError(err.message); }
  }, [person.id]);
  useEffect(() => { load(); }, [load]);

  const year = month?.slice(0, 4);
  const calendar = useTimeOffCalendar(year, { userId: person.id, attempt });

  const refresh = async () => {
    setAttempt(value => value + 1);
    await load();
  };

  const cancel = async (request) => {
    if (!(await confirm({
      title: `Cancel ${person.name}’s request?`,
      message: `${requestKindText(request)}, ${requestWhen(request)}.${requestNote(request)}`,
      confirmLabel: 'Cancel request',
      cancelLabel: 'Keep it',
    }))) return;
    try {
      await cancelTimeOffRequest(request.id);
      show('Request cancelled.');
      await refresh();
    } catch (err) { show(err.message, { tone: 'error' }); }
  };

  const cancelEntry = async (entry) => {
    if (!(await confirm({
      title: `Cancel ${person.name}’s overtime?`,
      message: `${fmtDuration(entry.minutes)} on ${dateText(entry.date, { weekday: 'long', year: false })}, ${entry.start_time}–${entry.end_time}.${overtimeNote(entry)}`,
      confirmLabel: 'Cancel overtime',
      cancelLabel: 'Keep it',
    }))) return;
    try {
      await cancelOvertime(entry.id);
      show('Overtime cancelled.');
      await refresh();
    } catch (err) { show(err.message, { tone: 'error' }); }
  };

  const actions = admin && summary?.employment && (
    <Link to={`/time-off/statement?user=${person.id}`} className="btn-band"><Icon name="document" className="h-4 w-4" />Yearly statement</Link>
  );

  return (
    <>
      <PageBand className="space-y-5 sm:space-y-6">
        <PageHeader before={back} title={person.name} meta={summary ? employmentText(summary) ?? 'No start date yet' : 'Loading…'} actions={actions} />
        {tabs}
        {summary?.employment && <TimeOffFigures summary={summary} />}
      </PageBand>
      <PageBody {...bodyProps}>
        {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={load}>Try again</button>}>{error}</Alert>}
        {!summary ? (
          !error && <p role="status" className="panel py-16 text-center text-sm text-ink-3">Loading {person.name}’s time off…</p>
        ) : (
          <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="grid items-start gap-4 sm:gap-5">
              <MonthCalendar className="panel" month={month} today={summary.today} workDays={summary.employment?.work_days}
                restDays={calendar.restDays} events={calendar.events} daysOff={calendar.daysOff} requests={calendar.requests} overtime={calendar.overtime}
                worked={calendar.worked} error={calendar.error} onRetry={() => setAttempt(value => value + 1)} onMonth={setMonth} span={span} onSpan={setSpan} />
              <OvertimeList className="panel" overtime={summary.overtime ?? []} restDayWork={summary.rest_day_work ?? []} own={false}
                onCancel={admin ? cancelEntry : undefined} cancellable={adminCanCancelOvertime} />
            </div>
            <div className="grid items-start gap-4 sm:gap-5">
              {summary.employment
                ? <VacationPanel className="panel" summary={summary} own={false} />
                : <NoStartDate className="panel" name={person.name} admin={admin} />}
              {summary.bank && showsBank(summary) && <BankPanel className="panel" summary={summary} own={false} />}
              <RequestsList className="panel" requests={summary.requests} today={summary.today} own={false}
                onCancel={admin ? cancel : undefined} cancellable={adminCanCancel} />
            </div>
          </div>
        )}
      </PageBody>
    </>
  );
}
