import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { initials } from '../../utils/people.js';
import { canLogTime, isInSection, phoneNavigation, workspaceNavigation } from '../../utils/workspaceNavigation.js';
import Icon from '../Icon.jsx';
import Dialog, { DialogBody } from '../ui/Dialog.jsx';
import { useToast } from '../ui/Toast.jsx';
import { TaskLogProvider, useTaskLog } from '../tasks/TaskLog.jsx';
import { Wordmark } from './Logo.jsx';

// A link to a page in the navigation. aria-current marks the page itself; a page in the item's
// section, such as a person's dashboard under Administration, shows the item as current too.
function PageLink({ item, pathname, className, children }) {
  const current = isInSection(item, pathname);
  return (
    <Link to={item.to} aria-current={pathname === item.to ? 'page' : undefined} className={className(current)}>
      {children}
    </Link>
  );
}

// The rail, on desktop, in the palette's deepest shade: the pages, then who is signed in and Log out.
function Rail({ user, pathname, onLogout }) {
  const quiet = 'font-medium text-rail-ink-2 hover:bg-rail-rule hover:text-rail-ink';
  // The column is dark the whole way down; the rail itself stays on screen as the page scrolls.
  return (
    <div className="hidden bg-rail lg:block">
      <header className="sticky top-0 flex h-[100dvh] flex-col gap-[26px] overflow-y-auto px-3.5 pb-[18px] pt-[22px] text-rail-ink">
        <Wordmark tone="rail" className="px-2 py-0.5" />
        <nav aria-label="Main navigation" className="grid gap-1">
          {workspaceNavigation(user.role).map(item => (
            <PageLink key={item.to} item={item} pathname={pathname}
              className={current => `flex h-[42px] items-center gap-3 rounded-control px-3 text-[15px] transition-colors focus-visible:outline-rail-signal ${current ? 'bg-rail-signal font-semibold text-rail-on-signal' : quiet}`}>
              <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />{item.label}
            </PageLink>
          ))}
        </nav>
        <div className="mt-auto grid gap-2 border-t border-rail-rule pt-3.5">
          <div className="flex items-center gap-2.5 px-2">
            <span aria-hidden="true" className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-rail-ink text-[12.5px] font-bold text-rail">{initials(user.name)}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">{user.name}</span>
              <span className="block text-[12.5px] capitalize text-rail-ink-2">{user.role}</span>
            </span>
          </div>
          <button type="button" onClick={onLogout} className={`flex h-10 items-center gap-3 rounded-control px-3 text-sm transition-colors focus-visible:outline-rail-signal ${quiet}`}>
            <Icon name="logout" className="h-[18px] w-[18px] shrink-0" />Log out
          </button>
        </div>
      </header>
    </div>
  );
}

const BAR_ITEM = 'flex min-w-0 flex-col items-center justify-end gap-1 rounded-control pb-2 text-[11.5px] leading-tight transition-colors focus-visible:outline-offset-[-2px] focus-visible:outline-rail-signal';
const barTone = current => current ? 'font-bold text-rail-ink' : 'font-medium text-rail-ink-2 hover:text-rail-ink';

// The bottom bar, on phones and tablets, in the rail's colours: the everyday pages, Log time in
// the middle, and More.
function PhoneBar({ user, pathname, moreOpen, onMore }) {
  const { before, after, more } = phoneNavigation(user.role);
  const taskLog = useTaskLog();
  const logs = canLogTime(user.role) && taskLog;
  const columns = before.length + after.length + (logs ? 2 : 1);
  const link = item => (
    <PageLink key={item.to} item={item} pathname={pathname} className={current => `${BAR_ITEM} ${barTone(current)}`}>
      <Icon name={item.icon} className="h-6 w-6 shrink-0" /><span className="max-w-full truncate">{item.phoneLabel ?? item.label}</span>
    </PageLink>
  );
  return (
    <nav aria-label="Main navigation" className="phone-bar fixed inset-x-0 bottom-0 z-30 bg-rail lg:hidden">
      <div className="mx-auto grid h-16 max-w-lg px-1" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {before.map(link)}
        {logs && (
          <button type="button" onClick={taskLog.openLog} aria-label="Log time" className={`${BAR_ITEM} font-semibold text-rail-ink`}>
            <span className="grid h-[34px] w-[54px] place-items-center rounded-[10px] bg-rail-signal text-rail-on-signal"><Icon name="plus" className="h-[22px] w-[22px]" /></span>Log
          </button>
        )}
        {after.map(link)}
        <button type="button" onClick={onMore} aria-haspopup="dialog" aria-expanded={moreOpen}
          className={`${BAR_ITEM} ${barTone(more.some(item => isInSection(item, pathname)))}`}>
          <Icon name="menu" className="h-6 w-6 shrink-0" />More
        </button>
      </div>
    </nav>
  );
}

// Under More on phones: who is signed in, the pages that don't fit the bar, and Log out.
function MoreSheet({ user, pathname, onClose, onLogout }) {
  const { more } = phoneNavigation(user.role);
  return (
    <Dialog title="More" onClose={onClose} size="sm" closeOnScrim closeLabel="Close menu">
      <DialogBody className="space-y-4">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-[13px] font-bold text-canvas">{initials(user.name)}</span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-ink">{user.name}</span>
            <span className="block truncate text-sm text-ink-3"><span className="capitalize">{user.role}</span> · {user.email}</span>
          </span>
        </div>
        <nav aria-label="More pages">
          <ul className="divide-y divide-rule border-y border-rule">
            {more.map(item => (
              <li key={item.to}>
                <PageLink item={item} pathname={pathname}
                  className={current => `flex min-h-[52px] items-center gap-3 px-1 text-[15px] text-ink ${current ? 'font-semibold' : 'font-medium'}`}>
                  <Icon name={item.icon} className="h-5 w-5 shrink-0 text-ink-2" />
                  <span className="flex-1">{item.label}</span>
                  <Icon name="chevronRight" className="h-4 w-4 shrink-0 text-ink-3" />
                </PageLink>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" onClick={onLogout} className="btn-outline w-full"><Icon name="logout" className="h-4 w-4" />Log out</button>
      </DialogBody>
    </Dialog>
  );
}

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const { flush } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  // A delete still waiting for Undo is sent first, while the session can still authorise it.
  const handleLogout = async () => { await flush(); await logout(); navigate('/login'); };

  // Following a link, or going back, closes the sheet.
  useEffect(() => { setMoreOpen(false); }, [pathname]);

  return (
    <TaskLogProvider>
      <a href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}
        className="btn-primary fixed left-3 top-3 z-[70] -translate-y-24 focus:translate-y-0">Skip to content</a>
      <div className="min-h-screen lg:grid lg:grid-cols-[216px_minmax(0,1fr)]">
        <Rail user={user} pathname={pathname} onLogout={handleLogout} />
        {/* Each page lays out its own band and panels: see Page.jsx. */}
        <main id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none">{children}</main>
        <PhoneBar user={user} pathname={pathname} moreOpen={moreOpen} onMore={() => setMoreOpen(true)} />
      </div>
      {moreOpen && <MoreSheet user={user} pathname={pathname} onClose={() => setMoreOpen(false)} onLogout={handleLogout} />}
    </TaskLogProvider>
  );
}
