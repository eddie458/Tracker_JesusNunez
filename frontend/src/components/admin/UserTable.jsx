import { Link } from 'react-router-dom';
import { ROLE_STYLES, initials } from '../../utils/roleStyles.js';
import { formatLoginTime } from '../../utils/userSettings.js';

export default function UserTable({ users, currentUserId, onDeactivate, onEdit, onHistory }) {
  return (
    <div className="space-y-2.5">
      {users.map((u) => {
        const role = ROLE_STYLES[u.role] || ROLE_STYLES.employee;
        const active = Number(u.is_active);
        return (
          <div key={u.id} className="surface-card min-w-0 p-4 transition hover:border-ink-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-semibold text-ink-2">
                {initials(u.name)}
              </div>
              <div className="min-w-0 flex-1">
                <Link to={`/users/${u.id}`} className="break-words text-sm font-semibold leading-relaxed text-ink hover:text-signal-ink">
                  {u.name}
                </Link>
                <p className="mt-0.5 break-all text-xs text-ink-3">{u.email}</p>
              </div>
            </div>

            <div className="mt-3 flex min-w-0 flex-col gap-3 border-t border-rule pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-3">
                <span className={`badge ${role.badge}`}>{u.role}</span>
                {active ? (
                  <span className="badge bg-ok/10 text-ok"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ok" />Active</span>
                ) : (
                  <span className="badge bg-surface-2 text-ink-2">Inactive</span>
                )}
                <div className="w-full min-w-0 break-words text-xs text-ink-3 sm:w-auto">
                  <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide">Last sign-in</p>
                  <p className="text-ink-2">{formatLoginTime(u.last_login_at)}</p>
                  {!!Number(u.login_count) && <p className="mt-0.5 text-[10px]">{u.login_count} recorded sign-in{Number(u.login_count) === 1 ? '' : 's'}</p>}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1 self-end sm:self-auto">
                <button type="button" onClick={() => onHistory(u)} aria-label={`Login history for ${u.name} (${u.email})`} className="btn-text min-h-10">Login history</button>
                <button type="button" onClick={() => onEdit(u)} aria-label={`Edit user ${u.name} (${u.email})`} className="btn-text min-h-10">Edit</button>
                {active === 1 && Number(u.id) !== Number(currentUserId) && (
                  <button type="button" onClick={() => onDeactivate(u)} className="btn-danger-ghost min-h-10">
                    Deactivate
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {!users.length && (
        <div className="surface-card p-8 text-center text-sm font-medium text-ink-3">No users yet.</div>
      )}
    </div>
  );
}
