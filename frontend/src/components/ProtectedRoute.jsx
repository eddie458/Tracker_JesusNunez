import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { homePathForRole } from '../utils/workspaceNavigation.js';

// Wraps a route: requires a session, and optionally one of requiredRoles.
export default function ProtectedRoute({ children, requiredRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="relative flex h-screen items-center justify-center">
        <div className="flex items-center gap-3 text-ink-3">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-signal border-t-transparent" />
          <span className="font-medium">Loading…</span>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;

  if (requiredRoles && !requiredRoles.includes(user.role)) {
    if (user.role === 'viewer') return <Navigate to={homePathForRole(user.role)} replace />;
    return (
      <main className="flex min-h-[100dvh] items-center justify-center p-6 text-center">
        <div>
          <p className="font-figures text-5xl font-semibold tabular-nums text-ink-3">403</p>
          <h1 className="mt-2 font-heading text-2xl font-semibold text-ink">You don’t have access to this page</h1>
          <Link to={homePathForRole(user.role)} className="btn-outline mt-6">Go to your home page</Link>
        </div>
      </main>
    );
  }
  return children;
}
