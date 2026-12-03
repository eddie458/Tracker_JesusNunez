import { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import Icon from '../Icon.jsx';
import { initials } from '../../utils/roleStyles.js';
import ThemeMenu from './ThemeMenu.jsx';
import { useToast } from '../ui/Toast.jsx';
import { workspaceNavigation } from '../../utils/workspaceNavigation.js';

const sections = {
  '/tasks': 'Time entries',
  '/notes': 'Notes',
  '/account': 'Account',
  '/admin': 'Administration',
  '/viewer': 'People',
};

function NavItem({ to, label, icon, onClick }) {
  return (
    <NavLink to={to} end onClick={onClick} className={({ isActive }) => `flex items-center gap-3 rounded-control px-3 py-3 text-sm font-medium transition-colors ${isActive ? 'bg-signal-soft font-semibold text-signal-ink' : 'text-ink-2 hover:bg-surface hover:text-ink'}`}>
      <Icon name={icon} className="h-[18px] w-[18px]" />{label}
    </NavLink>
  );
}

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const { flush } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const section = pathname.startsWith('/users/') ? 'People' : sections[pathname] ?? 'Overview';
  // A delete still waiting for Undo is sent first, while the session can still authorise it.
  const handleLogout = async () => { await flush(); await logout(); navigate('/login'); };
  const brand = <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-control bg-signal text-on-signal"><Icon name="clock" /></span><div><p className="font-heading text-lg font-semibold leading-none text-ink">Time Tracker</p><p className="mt-0.5 text-[11px] text-ink-3">Your time, well spent.</p></div></div>;

  return (
    <div className="min-h-screen lg:flex">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-rule bg-canvas px-4 py-3 lg:hidden">
        {brand}
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open navigation" aria-expanded={menuOpen} className="grid h-10 w-10 place-items-center rounded-control text-ink-2 hover:bg-surface-2"><Icon name="menu" /></button>
      </header>
      {menuOpen && <button type="button" aria-label="Dismiss navigation" onClick={closeMenu} className="fixed inset-0 z-30 bg-scrim lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex h-[100dvh] w-72 max-w-[85vw] shrink-0 flex-col overflow-y-auto border-r border-rule bg-canvas px-5 py-6 transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:w-60 lg:max-w-none lg:translate-x-0 lg:self-start lg:visible ${menuOpen ? 'translate-x-0 visible' : '-translate-x-full invisible'}`}>
        <div className="mb-10 flex items-center justify-between gap-2">{brand}<button type="button" onClick={closeMenu} aria-label="Close navigation" className="grid h-8 w-8 place-items-center rounded-chip text-ink-3 lg:hidden"><Icon name="close" /></button></div>
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Workspace</p>
        <nav className="space-y-1" aria-label="Main navigation">
          {workspaceNavigation(user?.role).map(item => <NavItem key={item.to} {...item} onClick={closeMenu} />)}
        </nav>
        <div className="mt-auto pt-8">
          <div className="mb-5"><ThemeMenu /></div>
          <div className="border-t border-rule pt-5">
          <div className="mb-4 flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-ink-2">{initials(user?.name)}</span><div className="min-w-0"><p className="truncate text-sm font-medium text-ink">{user?.name}</p><p className="mt-0.5 text-xs capitalize text-ink-3">{user?.role}</p></div></div>
          <button type="button" onClick={handleLogout} className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-2.5 text-xs font-medium text-ink-2 hover:bg-surface hover:text-ink"><Icon name="logout" className="h-4 w-4" />Log out</button>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="hidden h-16 items-center justify-between border-b border-rule bg-canvas px-8 text-xs lg:flex"><span className="text-ink-3">Workspace <span aria-hidden="true" className="mx-3 text-rule-2">/</span><span className="font-medium text-ink-2">{section}</span></span><span className="flex items-center gap-2 text-ink-3"><span className="h-1.5 w-1.5 rounded-full bg-signal" />Time Tracker</span></div>
        <main id="main-content" tabIndex={-1} className="min-w-0 px-4 py-7 focus:outline-none sm:px-7 sm:py-9 lg:px-10"><div className="mx-auto max-w-6xl">{children}</div></main>
      </div>
    </div>
  );
}
