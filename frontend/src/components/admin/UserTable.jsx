import { Link } from 'react-router-dom';
import { ROLE_STYLES, initials } from '../../utils/roleStyles.js';

export default function UserTable({ users, onDeactivate }) {
  return (
    <div className="space-y-2.5">
      {users.map((u) => {
        const role = ROLE_STYLES[u.role] || ROLE_STYLES.employee;
        const active = Number(u.is_active);
        return (
          <div key={u.id} className="surface-card flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3.5 transition hover:border-slate-300 sm:gap-4 sm:px-5">
            <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:min-w-[12rem] sm:flex-1">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
              {initials(u.name)}
            </div>
            <div className="min-w-0 flex-1">
              <Link to={`/users/${u.id}`} className="break-words text-sm font-semibold text-slate-700 hover:text-teal-600">
                {u.name}
              </Link>
              <p className="break-all text-xs text-slate-500">{u.email}</p>
            </div>
            </div>
            <span className={`badge ${role.badge}`}>{u.role}</span>
            {active ? (
              <span className="badge bg-emerald-50 text-emerald-700">● Active</span>
            ) : (
              <span className="badge bg-slate-100 text-slate-500">Inactive</span>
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
        <div className="surface-card p-8 text-center text-sm font-medium text-slate-500">No users yet.</div>
      )}
    </div>
  );
}
