import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getUser } from '../api/users.js';
import { useAuth } from '../context/AuthContext.jsx';
import DashboardView from '../components/DashboardView.jsx';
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
  if (!target) return <div className="surface-card py-16 text-center text-sm font-medium text-ink-3">Loading…</div>;

  const canEdit = user.role === 'admin';

  return (
    <div className="space-y-4">
      <Link
        to={user.role === 'admin' ? '/admin' : '/viewer'}
        className="inline-flex items-center gap-1 text-sm font-semibold text-signal-ink hover:text-signal-ink"
      >
        ← Back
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
