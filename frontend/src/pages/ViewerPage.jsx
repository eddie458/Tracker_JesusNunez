import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { myTargets } from '../api/users.js';
import { initials } from '../utils/roleStyles.js';
import Icon from '../components/Icon.jsx';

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
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {!targets.length ? (
        <div className="surface-card p-10 text-center">
          <span className="empty-icon"><Icon name="users" /></span>
          <p className="mt-2 text-sm font-medium text-slate-500">You haven't been assigned to anyone yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {targets.map((t, i) => (
            <Link
              key={t.target_user_id}
              to={`/users/${t.target_user_id}`}
              className="surface-card group p-5 transition-all duration-300 hover:border-slate-300"
            >
              <div
                className="grid h-12 w-12 place-items-center rounded-full bg-teal-50 text-lg font-semibold text-teal-700"
              >
                {initials(t.target_name)}
              </div>
              <p className="mt-3 font-semibold text-slate-700">{t.target_name}</p>
              <p className="break-all text-sm text-slate-500">{t.target_email}</p>
              <p className="mt-3 text-xs font-bold text-teal-600 transition group-hover:translate-x-0.5">
                <span className="flex items-center gap-2">View dashboard <Icon name="arrow" className="h-4 w-4" /></span>
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
