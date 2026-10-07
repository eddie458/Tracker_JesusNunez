import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { homePathForRole } from '../utils/workspaceNavigation.js';

// Wraps a route: requires a session, and optionally one of requiredRoles.
export default function ProtectedRoute({ children, requiredRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="relative flex h-screen items-center justify-center">
        <div className="flex items-center gap-3 text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
          <span className="font-medium">Loading…</span>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;

  if (requiredRoles && !requiredRoles.includes(user.role)) {
    if (user.role === 'viewer') return <Navigate to={homePathForRole(user.role)} replace />;
    return (
      <div className="relative flex h-screen flex-col items-center justify-center gap-2">
        <div className="surface-card px-8 py-6 text-center">
          <p className="font-display text-3xl font-bold text-slate-700">403</p>
          <p className="mt-1 text-sm text-slate-500">You don't have access to this page.</p>
        </div>
      </div>
    );
  }
  return children;
}
