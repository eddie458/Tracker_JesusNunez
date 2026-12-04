import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getUser } from '../api/users.js';
import { useAuth } from '../context/AuthContext.jsx';
import DashboardView from '../components/DashboardView.jsx';
import Icon from '../components/Icon.jsx';
import Alert from '../components/ui/Alert.jsx';

// Admins and assigned viewers view a specific user's read-only dashboard.
export default function UserDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [target, setTarget] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getUser(id).then(setTarget).catch((e) => setError(e.message));
  }, [id]);

  if (error) {
    return <Alert>{error}</Alert>;
  }
  if (!target) return <p role="status" className="py-16 text-center text-sm font-medium text-ink-3">Loading…</p>;

  const canEdit = user.role === 'admin';

  return (
    <div className="space-y-4">
      <Link to={user.role === 'admin' ? '/admin' : '/viewer'} className="-ml-1 inline-flex min-h-10 items-center gap-1 rounded-control pr-2 text-sm font-semibold text-signal-ink hover:underline">
        <Icon name="chevronLeft" className="h-4 w-4" />{user.role === 'admin' ? 'Administration' : 'People'}
      </Link>
      <DashboardView
        userId={Number(id)}
        canEdit={canEdit}
        title={target.name}
        subtitle={target.email}
      />
    </div>
  );
}
