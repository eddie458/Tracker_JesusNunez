// In-memory stand-in for the Tracker PHP API, used for screenshot tests and for front-end work
// without the backend or a database. `npm run dev:mock` serves the app with it. Nothing is saved.
//
// Sign in with any password as alex.rivera@example.com (admin), marta.okafor@example.com
// (employee) or sam.chen@example.com (viewer). The role lives in a cookie, so parallel test runs
// never share a session. Every person, email and entry here is fictional.
//
// Entries cover the 100 days up to MOCK_TODAY (YYYY-MM-DD), or up to the real date when it is unset.

import { respondTimeOff, timeOffFixtures } from './timeOff.js';

export const ROLE_COOKIE = 'tracker_mock_role';
const CSRF_TOKEN = 'mock-csrf';

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (date) => date.toISOString().slice(0, 10);
const addDays = (day, n) => { const date = new Date(`${day}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + n); return isoDate(date); };
const mondayOf = (day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
const hours = (minutes) => Math.round((minutes / 60) * 100) / 100;
const timestamp = (day, time) => new Date(`${day}T${time}Z`).toISOString();
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// A busy Monday, Tuesday and Wednesday: "start end project title" per entry, with the project as
// its line badge code (NP is no project).
const BUSY_PROJECTS = { CP: 1, BR: 2, DP: 3, OA: 4, RE: 5, NP: null };
const BUSY_WEEK = [
  '04:40 05:15 RE Interview notes|05:15 05:30 OA Inbox|06:45 07:05 OA Standup prep|07:05 07:50 CP Checkout flow QA|07:50 08:05 RE Survey replies|08:05 08:50 CP Checkout flow QA|08:50 09:00 OA Inbox|09:00 09:40 DP ETL job monitoring|09:40 10:25 CP Sprint planning|10:25 10:40 BR Logo review|10:40 11:30 CP API pagination review|11:30 11:45 NP Email triage|12:30 13:15 DP Query tuning|13:15 13:30 OA Expenses|13:30 14:25 CP Accessibility pass|14:25 14:40 RE Interview synthesis|14:40 15:10 BR Landing page copy|15:10 15:55 CP Accessibility pass|16:40 17:05 DP Backfill check|17:05 17:20 OA Weekly report|19:30 20:05 RE Interview synthesis',
  '06:10 06:40 OA Inbox|06:40 07:30 DP ETL job monitoring|07:30 07:45 RE Survey replies|07:45 08:35 CP Sprint planning|08:35 08:50 BR Logo review|08:50 09:30 CP Checkout flow QA|09:30 09:45 OA Standup|09:45 10:40 DP Query tuning|10:40 10:55 NP Email triage|10:55 11:50 CP API pagination review|12:40 13:10 BR Landing page copy|13:10 13:30 RE Interview synthesis|13:30 14:20 CP Accessibility pass|14:20 14:35 OA Expenses|14:35 15:20 DP Backfill check|15:20 15:35 CP Code review|15:35 16:10 BR Brand guide|16:10 16:25 OA Weekly report|21:40 22:20 DP Nightly load check|22:20 23:10 DP Load fix',
  '07:00 07:20 OA Inbox|07:20 08:10 CP Checkout flow QA|08:10 08:25 RE Survey replies|08:25 09:05 CP Checkout flow QA|09:05 09:15 OA Standup|09:15 10:20 DP ETL job monitoring|10:20 10:35 BR Logo review|10:35 11:25 CP Sprint planning|11:25 11:40 NP Email triage|11:40 12:10 RE Interview synthesis|13:00 13:40 CP API pagination review|13:40 13:55 OA Expenses|13:55 14:45 DP Query tuning|14:45 15:00 CP Code review|15:00 15:40 BR Landing page copy|15:40 15:55 RE Survey replies|15:55 16:40 CP Accessibility pass|16:40 16:55 OA Weekly report|18:30 19:00 DP Backfill check',
];

export function createFixtures(today) {
  // A fixed seed keeps the generated entries identical from run to run.
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (list) => list[Math.floor(rand() * list.length)];

  const users = [
    { id: 1, name: 'Alex Rivera', email: 'alex.rivera@example.com', role: 'admin', is_active: 1, last_login_at: `${today} 08:02:11`, login_count: 214 },
    { id: 2, name: 'Marta Okafor', email: 'marta.okafor@example.com', role: 'employee', is_active: 1, last_login_at: `${addDays(today, -1)} 17:40:05`, login_count: 96 },
    { id: 3, name: 'Sam Chen', email: 'sam.chen@example.com', role: 'viewer', is_active: 1, last_login_at: `${addDays(today, -6)} 10:15:44`, login_count: 12 },
    { id: 4, name: 'Priya Natarajan', email: 'priya.n@example.com', role: 'employee', is_active: 0, last_login_at: null, login_count: 0 },
  ];
  const owner = users[0];

  const projects = [
    { id: 1, name: 'Client portal', color: '#0f766e', owner_name: owner.name, is_active: 1 },
    { id: 2, name: 'Brand refresh', color: '#c2410c', owner_name: owner.name, is_active: 1 },
    { id: 3, name: 'Data pipeline', color: '#4338ca', owner_name: owner.name, is_active: 1 },
    { id: 4, name: 'Ops & admin', color: '#a16207', owner_name: owner.name, is_active: 1 },
    { id: 5, name: 'Research', color: '#be185d', owner_name: owner.name, is_active: 1 },
  ];
  const taskNames = {
    1: ['Sprint planning', 'Checkout flow QA', 'API pagination review', 'Fix session timeout bug', 'Release prep', 'Accessibility pass on forms'],
    2: ['Logo concepts review', 'Landing page copy', 'Design review', 'Icon set cleanup'],
    3: ['ETL job monitoring', 'Schema migration', 'Backfill November data', 'Query performance tuning'],
    4: ['Weekly report', 'Inbox and planning', 'Invoice reconciliation', '1:1 with team lead'],
    5: ['Competitor teardown', 'Interview synthesis', 'Time-tracking UX reading'],
  };
  const taskNotes = ['Paired on edge cases; two follow-ups filed.', 'Blocked 20 min on the staging deploy.', 'Shared findings with the team.', '', '', '', ''];
  const projectWeights = [1, 1, 1, 1, 2, 2, 3, 3, 4, 5];

  const tasks = [];
  let nextId = 1;
  const addDay = (offset) => {
    const day = addDays(today, offset);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    if (weekend && rand() > 0.25) return;
    const count = offset === 0 ? 3 : weekend ? 1 : 3 + Math.floor(rand() * 3);
    let minute = (8 * 60 + 30) + (rand() > 0.5 ? 30 : 0);
    for (let i = 0; i < count && minute < 18 * 60; i++) {
      const projectId = rand() > 0.93 ? null : pick(projectWeights);
      const start = minute;
      const end = Math.min(start + 30 + Math.floor(rand() * 8) * 15, 19 * 60);
      const project = projects.find((p) => p.id === projectId);
      tasks.push({
        id: nextId++, user_id: owner.id, project_id: projectId,
        name: project ? pick(taskNames[projectId]) : 'Email triage',
        start_datetime: `${day} ${pad(Math.floor(start / 60))}:${pad(start % 60)}:00`,
        end_datetime: `${day} ${pad(Math.floor(end / 60))}:${pad(end % 60)}:00`,
        duration_minutes: end - start, notes: pick(taskNotes) || null,
        project_name: project?.name ?? null, project_color: project?.color ?? null,
        attachment_count: rand() > 0.8 ? 1 + Math.floor(rand() * 3) : 0, user_name: owner.name, user_email: owner.email,
      });
      minute = end + [0, 0, 15, 30][Math.floor(rand() * 4)];
    }
  };
  for (let offset = -45; offset <= 0; offset++) addDay(offset);
  // Older weeks, for the dashboard's weekly trend, from a seed of their own so the 45 days above
  // stay exactly as they were.
  seed = 29;
  for (let offset = -100; offset < -45; offset++) addDay(offset);

  // This week's weekdays before today are busy ones, so route lines are drawn with many short
  // entries, early starts and late finishes. They replace the generated entries for those days;
  // today keeps its own.
  const busyDays = BUSY_WEEK.map((entries, index) => [addDays(mondayOf(today), index), entries]).filter(([day]) => day < today);
  for (const [day] of busyDays) {
    for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].start_datetime.startsWith(day)) tasks.splice(i, 1);
  }
  const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  for (const [day, entries] of busyDays) {
    for (const line of entries.split('|')) {
      const [from, to, code, ...words] = line.split(' ');
      const project = projects.find((p) => p.id === BUSY_PROJECTS[code]);
      tasks.push({
        id: nextId++, user_id: owner.id, project_id: project?.id ?? null, name: words.join(' '),
        start_datetime: `${day} ${from}:00`, end_datetime: `${day} ${to}:00`, duration_minutes: minutesOf(to) - minutesOf(from),
        notes: null, project_name: project?.name ?? null, project_color: project?.color ?? null,
        attachment_count: 0, user_name: owner.name, user_email: owner.email,
      });
    }
  }
  tasks.sort((a, b) => b.start_datetime.localeCompare(a.start_datetime));

  const notes = [
    { id: 6, date: today, title: 'Checkout QA summary', body: 'Ran the checkout regression suite against staging.\n\n- 2 bugs filed (coupon rounding, address autofill)\n- Payment retries behave correctly\n- Ready for release review on Friday', project_name: 'Client portal', source: 'Claude Code' },
    { id: 5, date: addDays(today, -1), title: 'Pipeline incident follow-up', body: 'The nightly backfill stalled on a lock wait. Added a timeout and a retry with jitter; monitoring for two more nights before closing.', project_name: 'Data pipeline', source: 'Codex' },
    { id: 4, date: addDays(today, -2), title: 'Design review notes', body: 'Logo direction B is the favourite. Next: test the wordmark at small sizes and in dark mode.', project_name: 'Brand refresh', source: null },
    { id: 3, date: addDays(today, -6), title: 'Weekly planning', body: 'Focus this week: release prep, the November backfill, and interview synthesis.', project_name: null, source: null },
  ];

  const tokens = [
    { id: 3, label: 'Claude Code', scopes: ['notes:create', 'notes:read', 'tasks:read', 'time-off:read'], projects_restricted: false, projects: [], created_at: timestamp(addDays(today, -20), '10:00:00'), expires_at: timestamp(addDays(today, 70), '10:00:00'), last_used_at: timestamp(today, '09:12:00'), revoked_at: null, status: 'active' },
    { id: 2, label: 'Codex CLI', scopes: ['tasks:create', 'tasks:update', 'projects:read'], projects_restricted: true, projects: [{ id: 1, name: 'Client portal', is_archived: false }, { id: 3, name: 'Data pipeline', is_archived: false }], created_at: timestamp(addDays(today, -40), '10:00:00'), expires_at: timestamp(addDays(today, 50), '10:00:00'), last_used_at: timestamp(addDays(today, -1), '16:45:00'), revoked_at: null, status: 'active' },
    { id: 1, label: 'Old GPT action', scopes: ['notes:create'], projects_restricted: false, projects: [], created_at: timestamp(addDays(today, -90), '10:00:00'), expires_at: timestamp(addDays(today, -60), '10:00:00'), last_used_at: null, revoked_at: timestamp(addDays(today, -61), '10:00:00'), status: 'revoked' },
  ];

  // Recent sign-ins by person, newest first, for the details beside the people in Administration.
  const logins = {
    1: [{ id: 9, logged_in_at: `${today} 08:02:11` }, { id: 6, logged_in_at: `${addDays(today, -1)} 08:11:40` }],
    2: [{ id: 8, logged_in_at: `${addDays(today, -1)} 17:40:05` }, { id: 5, logged_in_at: `${addDays(today, -2)} 08:51:20` }, { id: 3, logged_in_at: `${addDays(today, -3)} 09:12:02` }],
    3: [{ id: 4, logged_in_at: `${addDays(today, -6)} 10:15:44` }],
  };

  // Sam, the viewer, can read Marta's dashboard.
  const assignments = [{ id: 1, viewer_id: 3, target_user_id: 2 }];

  return { today, users, projects, tasks, notes, tokens, logins, assignments, timeOff: timeOffFixtures(today, tasks) };
}

function tasksInRange(data, query) {
  const from = query.get('from') || '0000-00-00';
  const to = query.get('to') || '9999-12-31';
  const project = query.get('project_id');
  return data.tasks.filter((task) => {
    const day = task.start_datetime.slice(0, 10);
    return day >= from && day <= to && (!project || String(task.project_id) === project);
  });
}

function summary(data, query) {
  const groupBy = query.get('group_by') || 'day';
  const rows = tasksInRange(data, query);
  const totals = (keyOf) => {
    const sums = new Map();
    for (const task of rows) sums.set(keyOf(task), (sums.get(keyOf(task)) || 0) + task.duration_minutes);
    return sums;
  };
  const projectFor = (id) => data.projects.find((p) => p.id === id);

  let out;
  if (groupBy === 'project') {
    out = [...totals((t) => t.project_id ?? 0)].map(([id, minutes]) => {
      const project = projectFor(id);
      return { project_id: project?.id ?? null, label: project?.name ?? '(none)', color: project?.color ?? '#94a3b8', minutes, hours: hours(minutes) };
    }).sort((a, b) => b.minutes - a.minutes);
  } else if (groupBy === 'week') {
    const weeks = new Map();
    for (const task of rows) {
      const day = task.start_datetime.slice(0, 10);
      const week = weeks.get(mondayOf(day)) || { label: day, minutes: 0 };
      if (day < week.label) week.label = day;
      week.minutes += task.duration_minutes;
      weeks.set(mondayOf(day), week);
    }
    out = [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([bucket, week]) => ({ bucket, label: week.label, minutes: week.minutes, hours: hours(week.minutes) }));
  } else {
    out = [...totals((t) => t.start_datetime.slice(0, 10))].sort(([a], [b]) => a.localeCompare(b)).map(([label, minutes]) => ({ label, minutes, hours: hours(minutes) }));
  }

  const stacked = groupBy !== 'day' ? [] : [...totals((t) => `${t.start_datetime.slice(0, 10)}|${t.project_id ?? 0}`)].map(([key, minutes]) => {
    const [label, id] = key.split('|');
    const project = projectFor(Number(id));
    return { label, project: project?.name ?? '(none)', color: project?.color ?? '#94a3b8', minutes, hours: hours(minutes) };
  }).sort((a, b) => a.label.localeCompare(b.label));

  const minutesSince = (start) => data.tasks
    .filter((t) => t.start_datetime.slice(0, 10) >= start && t.start_datetime.slice(0, 10) <= data.today)
    .reduce((sum, t) => sum + t.duration_minutes, 0);
  const byProject = [...totals((t) => t.project_name ?? '(none)')].sort((a, b) => b[1] - a[1]);
  const cards = {
    today: hours(minutesSince(data.today)),
    week: hours(minutesSince(mondayOf(data.today))),
    month: hours(minutesSince(`${data.today.slice(0, 8)}01`)),
    top_project: byProject.length ? { name: byProject[0][0], hours: hours(byProject[0][1]) } : null,
  };
  return { group_by: groupBy, rows: out, stacked, cards };
}

const json = (status, body, cookie) => ({ status, body, cookie });

// Returns the response for one request: { status, body, cookie }.
export function respond(data, method, url, role, body) {
  const path = url.pathname;
  const query = url.searchParams;
  const signedIn = data.users.find((u) => u.role === role && u.is_active);

  if (path === '/api/auth/login' && method === 'POST') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const user = data.users.find((u) => u.email === email && u.is_active);
    if (!user) return json(401, { error: 'Invalid email or password.' });
    return json(200, { user, csrf_token: CSRF_TOKEN }, `${ROLE_COOKIE}=${user.role}; Path=/; SameSite=Lax`);
  }
  if (path === '/api/auth/logout') return json(204, null, `${ROLE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
  if (!signedIn) return json(401, { error: 'Not authenticated' });
  if (path === '/api/auth/me') return json(200, { user: signedIn, csrf_token: CSRF_TOKEN });
  if (method !== 'GET') return json(405, { error: 'The mock API is read-only, so changes are not saved.' });

  if (path === '/api/stats/summary') return json(200, summary(data, query));
  if (path === '/api/tasks') return json(200, { tasks: tasksInRange(data, query) });
  if (/^\/api\/tasks\/\d+\/attachments$/.test(path)) return json(200, { attachments: [] });
  if (path === '/api/attachments/limits') return json(200, { max_file_bytes: 10485760, max_task_bytes: 104857600 });
  if (path === '/api/projects') return json(200, { projects: data.projects });
  if (path === '/api/notes') return json(200, { notes: data.notes, next_cursor: null, projects: data.projects });
  if (path === '/api/integrations/tokens') return json(200, { tokens: data.tokens, projects: data.projects });
  if (path === '/api/users') return json(200, { users: data.users });
  const timeOff = respondTimeOff(data, path, query, signedIn);
  if (timeOff) return timeOff;
  const person = (id) => data.users.find((u) => u.id === id);
  const targetsOf = (viewerId) => data.assignments.filter((a) => a.viewer_id === viewerId)
    .map((a) => ({ id: a.id, target_user_id: a.target_user_id, target_name: person(a.target_user_id).name, target_email: person(a.target_user_id).email }));
  if (path === '/api/viewer-assignments/mine') return json(200, { targets: targetsOf(signedIn.id) });
  const userPath = /^\/api\/users\/(\d+)(?:\/(logins|viewers|viewer-targets))?$/.exec(path);
  if (userPath) {
    const user = data.users.find((u) => u.id === Number(userPath[1]));
    if (!user) return json(404, { error: 'User not found' });
    if (userPath[2] === 'logins') return json(200, { logins: data.logins[user.id] ?? [], next_cursor: null });
    if (userPath[2] === 'viewers') {
      const viewers = data.assignments.filter((a) => a.target_user_id === user.id)
        .map((a) => ({ id: a.id, viewer_id: a.viewer_id, viewer_name: person(a.viewer_id).name, viewer_email: person(a.viewer_id).email }));
      return json(200, { viewers });
    }
    if (userPath[2] === 'viewer-targets') return json(200, { targets: targetsOf(user.id) });
    return json(200, { user });
  }
  return json(404, { error: `Not in the mock API: ${method} ${path}` });
}

function readJson(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : null); } catch { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

// Vite plugin: answers every /api request itself, so nothing reaches a real backend.
export function mockApi({ today = process.env.MOCK_TODAY || localToday() } = {}) {
  const data = createFixtures(today);
  return {
    name: 'tracker-mock-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://mock.localhost');
        if (!url.pathname.startsWith('/api/')) return next();
        const role = new RegExp(`(?:^|;\\s*)${ROLE_COOKIE}=(admin|employee|viewer)(?:;|$)`).exec(req.headers.cookie ?? '')?.[1];
        const body = req.method === 'POST' || req.method === 'PUT' ? await readJson(req) : null;
        const result = respond(data, req.method, url, role, body);
        const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
        if (result.cookie) headers['Set-Cookie'] = result.cookie;
        res.writeHead(result.status, headers);
        res.end(result.status === 204 ? '' : JSON.stringify(result.body));
      });
    },
  };
}
