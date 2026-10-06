import { Link } from 'react-router-dom';
import { ROLE_STYLES, initials } from '../../utils/roleStyles.js';

export default function UserTable({ users, onDeactivate }) {
  return (
    <div className="space-y-2.5">
      {users.map((u) => {
        const role = ROLE_STYLES[u.role] || ROLE_STYLES.employee;
        const active = Number(u.is_active);
        return (
          <div key={u.id} className="glass-card flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3.5 transition hover:-translate-y-0.5 hover:shadow-glow sm:gap-4 sm:px-5">
            <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br ${role.gradient} text-sm font-bold text-white shadow-md`}>
              {initials(u.name)}
            </div>
            <div className="min-w-0 flex-1">
              <Link to={`/users/${u.id}`} className="break-words text-sm font-semibold text-slate-700 hover:text-violet-600">
                {u.name}
              </Link>
              <p className="break-all text-xs text-slate-400">{u.email}</p>
            </div>
            <span className={`badge ${role.badge}`}>{u.role}</span>
            {active ? (
              <span className="badge bg-emerald-100 text-emerald-700">● Active</span>
            ) : (
              <span className="badge bg-slate-100 text-slate-400">Inactive</span>
            )}
            <div className="ml-auto shrink-0">
              {active === 1 && (
                <button onClick={() => onDeactivate(u)} className="btn-danger-ghost">
                  Deactivate
                </button>
              )}
            </div>
          </div>
        );
      })}
      {!users.length && (
        <div className="glass-card p-8 text-center text-sm font-medium text-slate-400">No users yet.</div>
      )}
    </div>
  );
}
