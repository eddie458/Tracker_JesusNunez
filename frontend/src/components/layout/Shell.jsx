import { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import Icon from '../Icon.jsx';
import { initials } from '../../utils/roleStyles.js';
import ThemePicker from './ThemePicker.jsx';

function NavItem({ to, label, icon, onClick }) {
  return (
    <NavLink to={to} end onClick={onClick} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors ${isActive ? 'nav-active text-teal-800' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>
      <Icon name={icon} className="h-[18px] w-[18px]" />{label}
    </NavLink>
  );
}

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isViewer = user?.role === 'viewer';
  const closeMenu = () => setMenuOpen(false);
  const section = pathname === '/tasks' ? 'Time entries' : pathname === '/admin' ? 'Administration' : pathname === '/viewer' || pathname.startsWith('/users/') ? 'People' : 'Overview';
  const handleLogout = async () => { await logout(); navigate('/login'); };
  const brand = <div className="flex items-center gap-3"><span className="brand-mark grid h-9 w-9 place-items-center rounded-lg text-white"><Icon name="clock" /></span><div><p className="text-sm font-semibold tracking-tight text-slate-900">Time Tracker</p><p className="mt-0.5 text-[11px] text-slate-500">Your time, well spent.</p></div></div>;

  return (
    <div className="min-h-screen lg:flex">
      <header className="workspace-header sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        {brand}
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open navigation" aria-expanded={menuOpen} className="grid h-10 w-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100"><Icon name="menu" /></button>
      </header>
      {menuOpen && <button type="button" aria-label="Dismiss navigation" onClick={closeMenu} className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" />}
      <aside className={`workspace-sidebar fixed inset-y-0 left-0 z-40 flex h-[100dvh] w-72 max-w-[85vw] shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white px-5 py-6 transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:w-60 lg:max-w-none lg:translate-x-0 lg:self-start lg:visible ${menuOpen ? 'translate-x-0 visible' : '-translate-x-full invisible'}`}>
        <div className="mb-10 flex items-center justify-between gap-2">{brand}<button type="button" onClick={closeMenu} aria-label="Close navigation" className="grid h-8 w-8 place-items-center rounded-md text-slate-500 lg:hidden"><Icon name="close" /></button></div>
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">Workspace</p>
        <nav className="space-y-1" aria-label="Main navigation">
          <NavItem to="/" label="Dashboard" icon="dashboard" onClick={closeMenu} />
          {!isViewer && <NavItem to="/tasks" label="Tasks" icon="tasks" onClick={closeMenu} />}
          {user?.role === 'admin' && <NavItem to="/admin" label="Administration" icon="settings" onClick={closeMenu} />}
          {isViewer && <NavItem to="/viewer" label="People" icon="users" onClick={closeMenu} />}
        </nav>
        <div className="mt-auto pt-8">
          <div className="mb-5"><ThemePicker /></div>
          <div className="border-t border-slate-200 pt-5">
          <div className="mb-4 flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{initials(user?.name)}</span><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800">{user?.name}</p><p className="mt-0.5 text-xs capitalize text-slate-500">{user?.role}</p></div></div>
          <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium text-slate-500 hover:bg-slate-50"><Icon name="logout" className="h-4 w-4" />Log out</button>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="workspace-header hidden h-16 items-center justify-between border-b border-slate-200 bg-white px-8 text-xs lg:flex"><span className="text-slate-500">Workspace <span className="mx-3 text-slate-300">/</span><span className="font-medium text-slate-700">{section}</span></span><span className="flex items-center gap-2 text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-teal-600" />Time Tracker</span></div>
        <main className="min-w-0 px-4 py-7 sm:px-7 sm:py-9 lg:px-10"><div className="mx-auto max-w-6xl">{children}</div></main>
      </div>
    </div>
  );
}
