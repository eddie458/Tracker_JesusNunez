import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import BackgroundBlobs from '../BackgroundBlobs.jsx';
import { ROLE_STYLES, initials } from '../../utils/roleStyles.js';

function NavItem({ to, label, icon }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
          isActive
            ? 'bg-white/20 text-white shadow-lg shadow-black/10 backdrop-blur'
            : 'text-white/70 hover:bg-white/10 hover:text-white'
        }`
      }
    >
      <span className="grid h-6 w-6 place-items-center text-base">{icon}</span>
      {label}
    </NavLink>
  );
}

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const isViewer = user?.role === 'viewer';
  const role = ROLE_STYLES[user?.role] || ROLE_STYLES.employee;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="min-h-screen lg:flex">
      <BackgroundBlobs />

      <header className="sticky top-0 z-30 flex items-center justify-between bg-gradient-to-r from-violet-700 via-fuchsia-700 to-orange-500 px-4 py-3 text-white shadow-lg lg:hidden">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/20 text-lg">⏱</span>
          <span className="font-display text-base font-bold">Time Tracker</span>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open navigation"
          aria-expanded={menuOpen}
          className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 text-xl transition hover:bg-white/25"
        >
          ☰
        </button>
      </header>

      {menuOpen && <button type="button" aria-label="Close navigation" onClick={closeMenu} className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" />}

      <aside className={`fixed inset-y-0 left-0 z-40 flex h-[100dvh] w-72 max-w-[85vw] shrink-0 flex-col justify-between overflow-hidden bg-gradient-to-b from-violet-700 via-fuchsia-700 to-orange-500 px-4 py-6 shadow-2xl transition-transform duration-300 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-64 lg:max-w-none lg:translate-x-0 lg:self-start lg:shadow-none ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute bottom-24 -left-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />

        <div className="relative">
          <div className="mb-9 flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20 text-xl shadow-inner backdrop-blur animate-floaty">
              ⏱
            </div>
            <div className="leading-tight">
              <p className="font-display text-lg font-bold text-white">Time Tracker</p>
              <p className="text-[11px] font-medium text-white/60">stay on the clock</p>
            </div>
            </div>
            <button type="button" onClick={closeMenu} aria-label="Close navigation" className="grid h-9 w-9 place-items-center rounded-xl text-lg text-white/80 hover:bg-white/10 lg:hidden">×</button>
          </div>

          <nav className="space-y-1.5">
            <div onClick={closeMenu}><NavItem to="/" label="Dashboard" icon="◈" /></div>
            {!isViewer && <div onClick={closeMenu}><NavItem to="/tasks" label="Tasks" icon="✎" /></div>}
            {user?.role === 'admin' && <div onClick={closeMenu}><NavItem to="/admin" label="Admin" icon="⚙" /></div>}
            {isViewer && <div onClick={closeMenu}><NavItem to="/viewer" label="People" icon="☺" /></div>}
          </nav>
        </div>

        <div className="relative space-y-3 rounded-2xl bg-white/10 p-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <div
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br ${role.gradient} text-xs font-bold text-white shadow-md`}
            >
              {initials(user?.name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
              <p className="text-[11px] font-medium capitalize text-white/60">{user?.role}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full rounded-lg bg-white/15 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/25"
          >
            Log out
          </button>
        </div>
      </aside>

      <main className="relative min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
