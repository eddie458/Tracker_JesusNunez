import DashboardView from '../components/DashboardView.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  // Employees & admins can edit their own tasks inline; viewers are read-only
  // and don't have an "own" dashboard, so they're redirected via nav to /viewer.
  const canEdit = user.role === 'admin' || user.role === 'employee';
  return <DashboardView userId={null} canEdit={canEdit} title="My dashboard" />;
}
