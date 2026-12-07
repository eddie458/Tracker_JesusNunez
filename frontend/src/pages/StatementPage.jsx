import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { getStatement } from '../api/timeOff.js';
import Icon from '../components/Icon.jsx';
import Alert from '../components/ui/Alert.jsx';
import { Select } from '../components/ui/Controls.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { LANGUAGES, statementText } from '../utils/statement.js';
import { ordinal } from '../utils/timeOff.js';

// One language's statement: its title, the law, what it states and its rows. From tablet widths,
// and on paper, the two sit side by side with their rows lined up.
function Version({ language, statement }) {
  const text = statementText(statement, language.id);
  return (
    <section lang={language.locale} aria-label={language.name} className="statement-version" style={{ '--rows': text.rows.length + 2, '--fields': text.rows.length }}>
      <header>
        <h2 className="font-heading text-lg font-semibold leading-snug text-ink">{text.title}</h2>
        <p className="mt-0.5 text-[13px] text-ink-2">{text.law}</p>
      </header>
      <p className="text-[13px] leading-snug text-ink-2">{text.intro}</p>
      <dl>
        {text.rows.map(row => (
          <div key={row.label} className="border-t border-rule pt-2">
            <dt className="text-xs font-medium text-ink-2">{row.label}</dt>
            <dd className="mt-0.5 text-sm font-semibold leading-snug text-ink">
              {row.value ?? <span className="block h-5 border-b border-ink-3"><span className="sr-only">{text.blank}</span></span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// A line to sign on, saying who signs in both languages.
function Signature({ es, en, name }) {
  return (
    <div className="min-w-0 break-inside-avoid border-t border-ink pt-2 text-center text-xs leading-relaxed text-ink-2">
      {name && <p className="text-sm font-semibold text-ink">{name}</p>}
      <p lang="es-MX">{es}</p>
      <p lang="en-US">{en}</p>
    </div>
  );
}

// The yearly statement of service and vacation days that article 81 asks employers to give each
// person, in Spanish and English side by side, to print and sign. It opens on its own, without
// the app's navigation: a person's own, or anyone's for an administrator (?user=), for their latest
// year of service or another (?year=).
export default function StatementPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const userId = params.get('user');
  const year = params.get('year');
  const [statement, setStatement] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError('');
    getStatement({ userId: userId ?? undefined, year: year ?? undefined })
      .then(data => { if (live) setStatement(data); })
      .catch(err => { if (live) { setStatement(null); setError(err.message); } });
    return () => { live = false; };
  }, [userId, year, attempt]);

  // Back to where the statement was opened from, or, when it was opened on its own, to the page
  // it belongs to.
  const own = !userId || Number(userId) === user.id;
  const back = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate(own ? '/time-off' : `/users/${userId}?tab=time-off`);
  };
  const chooseYear = (value) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('year', value);
    return next;
  }, { replace: true });

  const [es, en] = LANGUAGES.map(language => statement && statementText(statement, language.id));
  return (
    <div className="min-h-[100dvh] bg-surface print:bg-white">
      <div className="sticky top-0 z-10 border-b border-rule bg-canvas print:hidden">
        <div className="mx-auto flex max-w-[52rem] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
          <button type="button" className="btn-quiet -ml-2 px-2.5" onClick={back}>
            <Icon name="chevronLeft" className="h-4 w-4" />Back
          </button>
          {statement && (
            <Select label="Year of service" icon="calendar" value={String(statement.year)} onChange={chooseYear} className="w-60 max-sm:order-last max-sm:w-full">
              {Array.from({ length: statement.years }, (_, index) => index + 1).map(number => (
                <option key={number} value={number}>{ordinal(number)} year of service</option>
              ))}
            </Select>
          )}
          <button type="button" className="btn-primary ml-auto" disabled={!statement} onClick={() => window.print()}>
            <Icon name="document" className="h-4 w-4" />Print
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-[52rem] px-4 py-6 sm:px-6 sm:py-10 print:max-w-none print:p-0">
        {error && (
          <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={() => setAttempt(value => value + 1)}>Try again</button>}>
            {error}
          </Alert>
        )}
        {!statement ? (
          !error && <p role="status" className="py-16 text-center text-sm text-ink-3">Loading the statement…</p>
        ) : (
          <article data-mode="day" aria-labelledby="statement-title"
            className="rounded-[10px] border border-rule bg-canvas px-5 py-7 text-ink shadow-[var(--panel-shadow)] sm:px-10 sm:py-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
            <h1 id="statement-title" className="sr-only">
              Yearly statement for {statement.person.name}, {ordinal(statement.year)} year of service
            </h1>
            <div className="statement-versions">
              <Version language={LANGUAGES[0]} statement={statement} />
              <Version language={LANGUAGES[1]} statement={statement} />
            </div>
            <div className="mt-16 grid gap-12 sm:grid-cols-2 sm:gap-10 print:mt-20 print:grid-cols-2">
              <Signature es={es.signatures.employer} en={en.signatures.employer} />
              <Signature name={statement.person.name} es={es.signatures.employee} en={en.signatures.employee} />
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
