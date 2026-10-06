import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { myTargets } from '../api/users.js';
import { initials, paletteColor } from '../utils/roleStyles.js';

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
          <h1 className="font-display text-xl font-bold text-slate-800 sm:text-2xl">People you can view</h1>
        <p className="text-sm text-slate-400">Read-only dashboards for the users assigned to you.</p>
      </div>
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {!targets.length ? (
        <div className="glass-card p-10 text-center">
          <p className="text-3xl">🔎</p>
          <p className="mt-2 text-sm font-medium text-slate-400">You haven't been assigned to anyone yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {targets.map((t, i) => (
            <Link
              key={t.target_user_id}
              to={`/users/${t.target_user_id}`}
              className="glass-card group p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-glow"
            >
              <div
                className="grid h-12 w-12 place-items-center rounded-2xl text-lg font-bold text-white shadow-md"
                style={{ background: `linear-gradient(135deg, ${paletteColor(i)}, ${paletteColor(i + 3)})` }}
              >
                {initials(t.target_name)}
              </div>
              <p className="mt-3 font-semibold text-slate-700">{t.target_name}</p>
              <p className="break-all text-sm text-slate-400">{t.target_email}</p>
              <p className="mt-3 text-xs font-bold text-violet-600 transition group-hover:translate-x-0.5">
                View dashboard →
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
