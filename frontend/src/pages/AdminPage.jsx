import { useEffect, useState } from 'react';
import { listUsers, deactivateUser } from '../api/users.js';
import UserTable from '../components/admin/UserTable.jsx';
import CreateUserForm from '../components/admin/CreateUserForm.jsx';
import ViewerAssignments from '../components/admin/ViewerAssignments.jsx';
import ProjectManager from '../components/admin/ProjectManager.jsx';

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');

  const load = () => listUsers().then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const deactivate = async (u) => {
    if (!confirm(`Deactivate ${u.name}? They will no longer be able to sign in.`)) return;
    try { await deactivateUser(u.id); await load(); }
    catch (err) { setError(err.message); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800 sm:text-2xl">Administration</h1>
        <p className="text-sm text-slate-400">Manage accounts, projects, and viewer access.</p>
      </div>
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <CreateUserForm onCreated={load} />

      <div>
        <h2 className="mb-3 text-sm font-bold text-slate-700">Users</h2>
        <UserTable users={users} onDeactivate={deactivate} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <ViewerAssignments users={users} />
        <ProjectManager />
      </div>
    </div>
  );
}
