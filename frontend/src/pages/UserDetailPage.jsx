import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getUser } from '../api/users.js';
import { useAuth } from '../context/AuthContext.jsx';
import DashboardView from '../components/DashboardView.jsx';
import Icon from '../components/Icon.jsx';
import { PageBand, PageBody } from '../components/layout/Page.jsx';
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

  // Back to the page the person was chosen from, at the top of the band.
  const back = (
    <Link to={user.role === 'admin' ? '/admin' : '/viewer'} className="-ml-1 mb-2 inline-flex min-h-10 items-center gap-1 rounded-control pr-2 text-sm font-semibold text-band-ink hover:underline">
      <Icon name="chevronLeft" className="h-4 w-4" />{user.role === 'admin' ? 'Administration' : 'People'}
    </Link>
  );

  if (error || !target) {
    return (
      <>
        <PageBand>{back}</PageBand>
        <PageBody>
          {error ? <Alert>{error}</Alert> : <p role="status" className="panel py-16 text-center text-sm font-medium text-ink-3">Loading…</p>}
        </PageBody>
      </>
    );
  }

  return (
    <DashboardView
      userId={Number(id)}
      canEdit={user.role === 'admin'}
      title={target.name}
      subtitle={target.email}
      back={back}
    />
  );
}
