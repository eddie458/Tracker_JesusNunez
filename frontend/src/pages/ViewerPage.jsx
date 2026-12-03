import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { myTargets } from '../api/users.js';
import { initials } from '../utils/roleStyles.js';
import Icon from '../components/Icon.jsx';
import Alert from '../components/ui/Alert.jsx';

// Landing page for viewers: the users they're allowed to see.
export default function ViewerPage() {
  const [targets, setTargets] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    myTargets().then(setTargets).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">People you can view</h1>
        <p className="page-description">Read-only dashboards for the users assigned to you.</p>
      </div>
      {error && <Alert>{error}</Alert>}

      {!targets.length ? (
        <div className="surface-card p-10 text-center">
          <span className="empty-icon"><Icon name="users" /></span>
          <p className="mt-2 text-sm font-medium text-ink-3">You haven't been assigned to anyone yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {targets.map((t, i) => (
            <Link
              key={t.target_user_id}
              to={`/users/${t.target_user_id}`}
              className="surface-card group p-5 transition-all duration-300 hover:border-ink-3"
            >
              <div
                className="grid h-12 w-12 place-items-center rounded-full bg-signal-soft text-lg font-semibold text-signal-ink"
              >
                {initials(t.target_name)}
              </div>
              <p className="mt-3 font-semibold text-ink-2">{t.target_name}</p>
              <p className="break-all text-sm text-ink-3">{t.target_email}</p>
              <p className="mt-3 text-xs font-bold text-signal-ink transition group-hover:translate-x-0.5">
                <span className="flex items-center gap-2">View dashboard <Icon name="arrow" className="h-4 w-4" /></span>
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
