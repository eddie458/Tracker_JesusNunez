const paths = {
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  tasks: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h3" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 21v-2a6 6 0 0112 0v2M16 5a3 3 0 010 6M21 21v-2a6 6 0 00-3-5" /></>,
  settings: <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" fill="currentColor" /><circle cx="15" cy="17" r="2" fill="currentColor" /></>,
  palette: <><path d="M12 3a9 9 0 100 18h1a2 2 0 001.4-3.4 1.5 1.5 0 011.1-2.6H18a3 3 0 003-3 9 9 0 00-9-9z" /><circle cx="7.5" cy="10" r=".8" /><circle cx="10" cy="6.5" r=".8" /><circle cx="14" cy="6.5" r=".8" /><circle cx="17" cy="10" r=".8" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  logout: <><path d="M9 4H5v16h4M10 12h11M17 8l4 4-4 4" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  download: <><path d="M12 3v12M8 11l4 4 4-4M4 16v5h16v-5" /></>,
  upload: <><path d="M12 15V3M8 7l4-4 4 4M4 16v5h16v-5" /></>,
  paperclip: <path d="M8 12l7-7a4 4 0 016 6L10 22a6 6 0 01-8-8L13 3M6 14l8-8a2 2 0 013 3l-8 8" />,
  document: <><path d="M14 2H5v20h14V7zM14 2v6h5M8 12h8M8 16h8" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8" cy="8" r="1.5" /><path d="M21 15l-5-5-7 8-3-3-3 3" /></>,
  chevronLeft: <path d="M15 5l-7 7 7 7" />,
  chevronRight: <path d="M9 5l7 7-7 7" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 11h18" /></>,
  folder: <path d="M3 7V5a2 2 0 012-2h5l2 3h7a2 2 0 012 2v11a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />,
  arrow: <path d="M5 12h14M14 7l5 5-5 5" />,
  shield: <><path d="M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3z" /><path d="M8 12l3 3 5-6" /></>,
};
export default function Icon({ name = 'clock', className = 'h-5 w-5' }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.clock}</svg>;
}
