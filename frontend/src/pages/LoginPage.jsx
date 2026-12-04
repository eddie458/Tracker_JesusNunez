import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from '../components/Icon.jsx';
import { Wordmark } from '../components/layout/Logo.jsx';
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
    <main className="flex min-h-[100dvh] justify-center px-5 py-10 sm:items-center sm:py-12">
      <div className="w-full max-w-[380px]">
        <Wordmark className="text-ink" />
        <h1 className="page-heading mt-12 sm:mt-14">Sign in</h1>
        <p className="mt-1 text-sm text-ink-3">Log your time and see where it goes.</p>

        <form onSubmit={submit} className="mt-7 space-y-4 border-t-2 border-ink pt-6">
          {error && <Alert>{error}</Alert>}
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
            />
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Signing in…' : 'Sign in'} <Icon name="arrow" className="h-4 w-4" />
          </button>
        </form>

        <p className="mt-6 border-t border-rule pt-4 text-[13px] text-ink-3">
          Accounts are created by an administrator. Ask yours if you can’t sign in.
        </p>
      </div>
    </main>
  );
}
