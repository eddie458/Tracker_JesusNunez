import { useEffect, useState } from 'react';
import { listUsers, deactivateUser } from '../api/users.js';
import UserTable from '../components/admin/UserTable.jsx';
import CreateUserForm from '../components/admin/CreateUserForm.jsx';
import ViewerAssignments from '../components/admin/ViewerAssignments.jsx';
import ProjectManager from '../components/admin/ProjectManager.jsx';
import EditUserDialog from '../components/admin/EditUserDialog.jsx';
import UserLoginHistory from '../components/admin/UserLoginHistory.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function AdminPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [history, setHistory] = useState(null);
  const [revision, setRevision] = useState(0);

  const load = async () => {
    setLoading(true); setError('');
    try { setUsers(await listUsers()); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const deactivate = async (u) => {
    if (!confirm(`Deactivate ${u.name}? They will no longer be able to sign in.`)) return;
    try { await deactivateUser(u.id); setNotice(`${u.name} was deactivated.`); setRevision(value => value + 1); await load(); }
    catch (err) { setError(err.message); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">Administration</h1>
        <p className="page-description">Manage your workspace, people, and permissions.</p>
      </div>
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && <p role="status" className="break-words rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm text-teal-800">{notice}</p>}

      <CreateUserForm onCreated={async account => { setNotice(`${account.name} was created.`); setRevision(value => value + 1); await load(); }} />

      <div>
        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-base font-semibold text-slate-800">Users <span className="ml-2 rounded-md bg-slate-200/60 px-2 py-0.5 text-xs font-medium text-slate-600">{users.length}</span></h2><button type="button" disabled={loading} onClick={load} className="btn-outline">{loading ? 'Refreshing…' : 'Refresh users'}</button></div>
        <p className="mb-3 text-xs leading-relaxed text-slate-500">Sign-in uses email and password. Login tracking starts with this update; earlier logins are unavailable.</p>
        <UserTable users={users} currentUserId={user.id} onDeactivate={deactivate} onEdit={setEditing} onHistory={setHistory} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <ViewerAssignments key={revision} users={users} />
        <ProjectManager />
      </div>
      {editing && <EditUserDialog account={editing} users={users} onClose={() => setEditing(null)} onSaved={async account => { setNotice(`Settings saved for ${account.name}.`); setRevision(value => value + 1); await load(); }} />}
      {history && <UserLoginHistory account={history} onClose={() => setHistory(null)} />}
    </div>
  );
}
