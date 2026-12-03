import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from '../components/Icon.jsx';
import ThemeMenu from '../components/layout/ThemeMenu.jsx';
import { homePathForRole } from '../utils/workspaceNavigation.js';
import Alert from '../components/ui/Alert.jsx';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homePathForRole(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const loggedIn = await login(email, password);
      navigate(homePathForRole(loggedIn.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-control bg-signal text-on-signal"><Icon name="clock" /></span>
          <span className="font-heading text-xl font-semibold text-ink">Time Tracker</span>
        </div>
        <div className="surface-card p-6 sm:p-9">
          <div className="mb-7">
            <h1 className="font-heading text-3xl font-semibold leading-tight text-ink">Welcome back</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">Sign in to manage your time and keep your work on track.</p>
          </div>
          {error && <Alert className="mb-4">{error}</Alert>}

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="field-label">Email address</label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
                placeholder="you@company.com"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="field-label">Password</label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field"
                placeholder="••••••••"
              />
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Signing in…' : 'Sign in'} <Icon name="arrow" className="h-4 w-4" />
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-ink-3">
          Accounts are created by an administrator.
        </p>
        <div className="mx-auto mt-6 max-w-[280px]"><ThemeMenu /></div>
      </div>
    </div>
  );
}
