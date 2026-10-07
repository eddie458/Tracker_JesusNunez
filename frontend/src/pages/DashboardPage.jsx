import DashboardView from '../components/DashboardView.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  // The route only admits admins/employees; viewers land on People instead.
  const canEdit = user.role === 'admin' || user.role === 'employee';
  return <DashboardView userId={null} canEdit={canEdit} title="My dashboard" />;
}
