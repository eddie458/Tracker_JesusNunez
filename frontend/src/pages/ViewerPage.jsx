import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { myTargets } from '../api/users.js';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
import Alert from '../components/ui/Alert.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { PersonName } from '../components/ui/Person.jsx';

// A viewer's home: the people whose work they can read, each opening that person's dashboard.
export default function ViewerPage() {
  const [targets, setTargets] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    myTargets().then(setTargets).catch(err => setError(err.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  let meta = 'Loading…';
  if (targets) meta = targets.length ? `${targets.length} ${targets.length === 1 ? 'person' : 'people'}, read-only` : 'Read-only dashboards';
  else if (error) meta = 'Read-only dashboards';

  return (
    <>
      <PageBand><PageHeader title="People" meta={meta} /></PageBand>
      <PageBody>
        {error && <Alert action={<button type="button" className="btn-outline min-h-9 px-3 py-1.5 text-xs" onClick={load}>Try again</button>}>{error}</Alert>}
        {targets === null && !error && <p role="status" className="panel py-16 text-center text-sm font-medium text-ink-3">Loading…</p>}
        {targets?.length === 0 && (
          <div className="panel py-10 text-center">
            <p className="font-medium text-ink-2">No one yet</p>
            <p className="mt-1 text-sm text-ink-3">An administrator chooses whose work you can read. They’ll appear here.</p>
          </div>
        )}
        {!!targets?.length && (
          <ul aria-label="People you can view" className="panel py-1.5 sm:py-2">
            {targets.map(target => (
              <li key={target.target_user_id} className="border-b border-rule last:border-b-0">
                <Link to={`/users/${target.target_user_id}`}
                  className="group flex min-h-[calc(var(--row)+14px)] items-center justify-between gap-4 rounded-control py-2.5 pl-1 pr-2 transition-colors hover:bg-surface">
                  <PersonName name={target.target_name} email={target.target_email} />
                  <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-signal-ink">
                    <span className="max-sm:sr-only">Open dashboard</span>
                    <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PageBody>
    </>
  );
}
