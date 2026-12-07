# Time Tracker

A web app to track hours worked, with admin-managed accounts, task tracking, a
filterable dashboard, read-only viewers, and weekly TXT reports.

**Stack:** React + Tailwind + Recharts (frontend) · pure PHP + MySQL, PDO (backend) · REST-style JSON API.

See [`time-tracker-architecture.md`](time-tracker-architecture.md) for the full design.

## Layout

```
api/               PHP backend (front controller + PDO, no framework)
  index.php        routes every /api request
  schema.sql       MySQL schema (no seed data)
  seed_admin.php   creates/updates the admin account from api/.env
frontend/          React + Vite app
```

## Roles

| Role | Can do |
|------|--------|
| **admin** | Create/deactivate users, assign viewers, manage projects, view everyone's data |
| **employee** | CRUD their own tasks & projects, see their own dashboard and reports |
| **viewer** | Read-only. See the dashboard/tasks/reports of the user(s) they're assigned to |

There is no self-registration — accounts are created only by an admin.

## User administration and login history

Sign-in uses **email and password**, not the display name. A **Viewer** role is
read-only but does not itself grant access to other accounts. **Viewer access**
assigns one or more specific users whose dashboards, tasks, reports, and evidence
that viewer can read. Those users need not be the administrator making the grant.

**Administration** has four tabs, each a plain table:

- **People** lists everyone with their role, status and last sign-in, with a
  search and filters for role and status. Choose someone to see their details
  beside the table (below it on phones): their role, status, sign-in count, who
  can view their work (or, for a viewer, whose work they can view), and their
  recent sign-ins. **Add person** opens a side panel for a new account.
- **Projects** lists each project's badge, colour and creator, and flags a
  colour that looks like another project's or is hard to see. See
  [Project colours](#project-colours).
- **Viewer access** lists each viewer and the people whose work they can read.
  **Change access** chooses them in a side panel; **Add viewer** adds a viewer
  account.
- **Time off** lists the requests and overtime waiting for approval (the tab
  shows how many), everyone's start date, working days, rule, vacation days and
  banked time left, the payroll export for a pay period, work logged on official
  rest days, the company's days off, the kinds of permission, the company's
  rules for vacation, overtime and the vacation premium, and the law's overtime
  limits. See [Time off](#time-off).

In **People**, use **Edit** to change someone's name, email, role, active
status, or password. Leave the new-password fields blank to keep the existing
password. For viewer accounts, select the allowed accounts in the same panel.
Settings and permissions save atomically; incompatible assignments are removed
when roles change. Administrators cannot deactivate themselves or remove their
own admin role. Password resets invalidate other sessions; the current session
is retained when an administrator changes their own password. Sessions from
before credential tracking was installed must sign in again once.

Sign-in history is admin-only, records successful sign-ins (not page refreshes or
failed attempts), and starts when this feature is installed—earlier login times
cannot be recovered. The database stores UTC timestamps; the UI displays them in
the device's local time zone. History loads in pages of 50 with older entries
available. This feature does not record IP addresses or user-agent strings.

For an **existing database**, add the history table before deploying the updated
API (fresh databases include it in `api/schema.sql`):

```bash
php api/migrate_user_logins.php
```

The migration is repeatable and does not change existing accounts, passwords, or
tasks. Isolated user-administration tests use disposable accounts and a temporary
SQLite database, never the configured app database:

```bash
php api/tests/users.php
```

## Backend setup

1. **Create the database** (MySQL 5.7+ / 8):

   ```bash
   mysql -u root -p < api/schema.sql
   ```

   This creates the `time_tracker` database and all tables. No admin account
   exists yet — that's step 3.

2. **Configure credentials**:

   ```bash
   cp api/.env.example api/.env
   ```

   Edit `api/.env`: set `DB_USER` / `DB_PASS` for your MySQL, and set
   `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` to whatever you want the
   first admin account to be (password must be 8+ characters).

3. **Create the admin account** from those `.env` values:

   ```bash
   php api/seed_admin.php
   ```

   The password is hashed at runtime — it's never written anywhere in
   plaintext. Re-running this script is safe: if `ADMIN_EMAIL` already exists
   it just syncs the name/password/role to match `.env` instead of erroring,
   so it also doubles as a "reset the admin password" command if you ever
   change `ADMIN_PASSWORD` and re-run it.

4. **Run the API** (any PHP 8.0+ with PDO MySQL). For local dev:

   ```bash
   php -d upload_max_filesize=10M -d post_max_size=12M -S localhost:8000 -t api api/index.php
   ```

   > The built-in server needs the router script (`api/index.php`) as the last
   > argument so every path is dispatched through the front controller. In
   > production, Apache uses `api/.htaccess`; on Nginx, rewrite `/api` to
   > `index.php`.

## Frontend setup

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api -> localhost:8000
```

Build for production:

```bash
npm run build      # outputs frontend/dist
```

To work on the interface without PHP or a database, run it against the mock API
in `frontend/mock/api.js`. It serves fictional sample data and saves no changes.
Sign in with any password as `alex.rivera@example.com` (admin),
`marta.okafor@example.com` (employee) or `sam.chen@example.com` (viewer).

```bash
npm run dev:mock   # http://localhost:5173, /api answered by frontend/mock/api.js
```

Screenshot tests open every page against the mock API, on port 5179 in your
installed Google Chrome, at desktop and phone sizes in day and night. They also
open the entry panel (new, editing and read-only), quick add, search, compact
density, the weekly report, the charts as tables, a confirmation, the undo
toast, custom dates, the time off panels and team view and, on phones, the More and Filters
sheets, and compare each screen with the saved screenshots in
`frontend/e2e/__screenshots__`. The same run checks the dashboards, Tasks, Time
off, Appearance and the panels and dialogs they open with axe, against the WCAG
2.1 A and AA rules:

```bash
npm run test:visual          # compare every page with the saved screenshots
npm run test:visual:update   # save new screenshots after an intended visual change
npx playwright test e2e/accessibility.spec.js   # only the accessibility checks
```

An update keeps any screenshot whose differences stay within the comparison's
tolerance. To rewrite every screenshot, run
`npx playwright test --update-snapshots=all`.

## Getting around

On a desktop, the dark rail on the left lists your pages, with your name and
**Log out** at the bottom. On phones and tablets a bar along the bottom holds
**Today** (your dashboard), **Tasks**, **Log**, **Notes** and **More**. **Log**
opens a new entry from any page. **More** holds **Time off**,
**Administration** (admins only), **Account** and **Log out**. Viewers have **People** and **More**.

**Dashboard** and **Tasks** share one filter bar: a date range (**Today**,
**This week**, **This month**, **Last 30 days** or **Custom dates**), a project
and, on the dashboard, grouping by day or week. Tasks adds a search: an entry
matches when every word typed appears in its title, notes or project. Tasks
also shows the total for what's listed. The filters and the search live in the
page address, so a reload or a shared link opens the same view. On phones the
project and grouping sit behind **Filters**, and the search behind its button.

## Dashboard

Along the top, the dashboard shows today's total, this week's (with the last
seven weeks as small bars), this month's and the total for the chosen dates.
Today, this week and this month count every project, whatever the filters.
Below them:

- **Today** draws the day's entries as a route line, with a stop at each start
  and end, each stretch in its project's colour, and the current time marked.
- **This week** gives each day so far its own line on a shared clock, with the
  day's total.
- **Last 30 days by project** (or **By project**, for other dates) ranks the
  projects by time, with each one's share.
- **Hours per day** (or per week) and **Weekly totals** chart the chosen dates
  and the weeks before them. Hover a bar or point, or focus the chart and use
  the arrow keys, to read its value. **Table** shows the same figures as a
  table.
- **Entries** lists the chosen dates as a timetable, as on Tasks.

**Weekly report** downloads a text file for one of the last 26 weeks, with the
week's entries day by day and totals by day and by project. A person's
dashboard, opened from **Administration** or **People**, has the same sections
for that person.

Stats tests check the dashboard's totals, including the project filter, using a
disposable local HTTP server and SQLite database only:

```bash
php api/tests/stats.php
```

## Tasks

Tasks lists the chosen dates as a timetable, newest day first. Each day shows
its total and a route line, then its entries in the order they happened, each
with its times, project badge, title, notes, attachments and duration. Open an
entry to edit or delete it in a side panel, a sheet on phones. **Log time**
opens the same panel for a new entry. As you set the times, the panel shows the
duration, warns when the entry overlaps another, and draws it on the day's
route line. Viewers see entries read-only.

From tablet width up, the quick add line on Tasks logs time today without
opening the panel. Until you change them, its times run from where today's last
entry ended up to now, and its project is that entry's. On phones, **Log** in
the bottom bar opens the panel instead.

Durations read as hours and minutes, such as 1h 45m, and screen readers say
"1 hour 45 minutes". The weekly report keeps decimal hours, such as 1.75h.

## Project colours

A project's colour marks its badge and its stretches of the route line. Choose
one of seven presets, **Raspberry**, **Gold**, **Olive**, **Sky**, **Cobalt**,
**Violet** and **Plum**, which stay distinct from one another for full colour
vision and for red-green colour blindness, by day and at night. A custom colour
works too, by picker or hex code.

The project panel previews the badge and line by day and at night. It warns
when a colour looks like another project's, for everyone or only with red-green
colour blindness, and when its line would be hard to see on the day or night
page. Badges pick white or black text for contrast, and night mode lightens dark
colours so they still show. A project added from **Tasks** or the dashboard gets
the preset that stands furthest from the colours already in use.

Colour tests check every preset against each palette's canvas in day and night,
and every pair of presets for each kind of colour vision:

```bash
cd frontend && npm test
```

## Time off

**Time off**, for administrators and employees, counts your vacation days from
your start date as the Ley Federal del Trabajo sets them out, keeps your
overtime and banked time, and shows a calendar of the month or the year with
Mexico's official rest days. Administrators prepare payroll from it and print
each person's yearly statement.

- **Vacation days (article 76).** 12 days for the first year of service and 2
  more for each year after, up to 20 in the fifth. From then on, 2 more every
  five years: 22 from the sixth year, 24 from the eleventh, and so on.
- **When they start.** By default, as the law says: each year's days arrive when
  that year is complete, so the first 12 come on the first anniversary. Instead,
  they can come a year ahead, from the first day: 12 on the start date, 14 on the
  first anniversary, and so on. Administration sets the company's rule, and
  anyone can have their own.
- **Use by (article 81).** Each year's days are due within six months of the
  anniversary that completes that year. Days left over are kept, not lost; the
  page warns as the date nears and once it has passed.
- **Official rest days (article 74).** January 1, the first Monday of February,
  the third Monday of March, May 1, September 16, the third Monday of November,
  December 25, and October 1 every six years when a president takes office
  (next in 2030). Election days, which electoral law sets each time, are added
  by an administrator as days off, as are the company's own.

The page shows the days you have left, when the oldest are due, when the next
ones arrive and your next time off. A statement lists each year's days as they
arrived, each adjustment with its reason and each request that holds days, with
a running total; **Yearly statement** under it opens the one article 81 asks
for (see [Payroll and yearly statements](#payroll-and-yearly-statements)). The
calendar marks official rest days, the company's days off, the days you don't
work, your time off, overtime, anniversaries and use-by dates. **Month** shows a
month, as a grid from tablet widths and on phones as a list of the days that
have something on them; **Year** shows twelve small months, with a dot for
overtime, the day vacation days arrive and a use-by date, and a month's name
opens it. Dates are counted in Mexico City time.

**Request time off** asks for vacation, in whole days (article 78), or a
permission of a kind the administrators keep, in whole days or part of a day.
Before you send it, the panel counts the working days it uses, leaving out your
rest days, official rest days and the company's days off, or the hours for part
of a day, and what it leaves of your vacation. It says why a request can't be
sent: dates you've already asked for, or more days than you have. A request
waits for an administrator; waiting or approved, it holds its days, and you can
cancel it until it starts. The reason is optional, and only you and
administrators see it. **Requests** lists yours from the last year with where
each stands. Days are always counted from the dates, so a day off added later
inside approved vacation gives that day back.

**Team** shows who's away in the month: a row for each administrator and
employee from tablet widths, and a list of the time off on phones. It shows
vacation, banked time or permission, never the reason, and the kind of
permission only to administrators and to the person it belongs to.

A person's page, opened from **Administration** or, for viewers, from
**People**, has their time off on a **Time off** tab beside the dashboard: their
figures, calendar, vacation days, banked time, requests and overtime.
Viewers read it without the reasons or the kinds of permission and change
nothing. Administrators can also cancel the person's time off until it ends and
their overtime while it waits or once approved, and open their yearly
statement.

### Overtime and banked time

**Log overtime** records hours past your working day, which an administrator
approves (you can cancel them while they wait). Tracker looks at your logged
tasks from the last two weeks and suggests the days you went past your working
day, from the end of the day's last task back, less any overtime you've already
logged; on a day you don't work, all of it. As you fill in the panel, it says
how the hours are paid and where they go past the law's limits.

- **Double and triple pay.** The decree of May 1, 2026 cuts the ordinary week
  from 48 hours to 40 by 2030 (46 in 2027, 44 in 2028, 42 in 2029). Overtime is
  paid double up to the week's double-pay hours, 9 in 2026 and 2027, 10 in
  2028, 11 in 2029 and 12 from 2030 (article 66), and up to 4 more hours a week
  are paid triple (article 68). Weeks run Monday to Sunday and use the limits in
  force on their Monday; each week's overtime splits in date order, so its first
  hours are the double ones. The split is worked out every time, never stored,
  so it follows the limits as administrators change them.
- **Warnings.** Tracker warns, without refusing, past 4 hours of overtime a day,
  on more than 4 days a week, past the week's double and triple hours, and past
  12 hours of work in a day counting the working day.
- **Banked time.** Overtime can be saved as time off instead of paid, if the
  company allows it: at the pay rate, 2 hours off for each double-rate hour and
  3 for each triple-rate one, or hour for hour. Each entry keeps the rate it was
  saved at. The Ley Federal del Trabajo provides for pay, not time off, so this
  is a company arrangement. Saved overtime counts once it's approved; requests
  for banked time come off as soon as they're sent. **Request time off → Banked
  time** spends it in hours, or a working day's length for each whole day.
- **Work on official rest days (article 75)** is paid double on top of the
  day's pay. Tracker finds it in the logged tasks and lists it rather than
  suggesting it as overtime. Election days count as official rest days.

**Overtime** on the page lists yours week by week, with each week's double and
triple hours, and **Banked time** adds up what's saved, used and requested.

### Administration

In **Administration → Time off**, administrators set each person's start date
(their fecha de ingreso), working days and rule, and the company's rule.
**Adjust** changes vacation days or banked time: it adds some, takes some away,
or sets what's left (Tracker records the difference). Banked time is adjusted in
hours, by the quarter hour. Each adjustment has a date and a reason the person
sees; use one, for example, for days taken or overtime banked before Tracker.
Adjustments can't be changed or removed; to undo one, add the opposite. A
person's name opens their page at its **Time off** tab, and **Statement** opens
their yearly statement.

The same tab holds the rest:

- **Waiting for approval** lists requests and overtime, soonest first. A request
  shows its reason, what it leaves of the person's vacation or banked time, and
  a warning when a permission runs longer than its kind usually does. Overtime
  shows its rate, what it adds to banked time and where it goes past the law's
  limits. **Approve** keeps a request's days or counts the overtime; **Decline**
  asks first.
- **People** shows each person's vacation days and banked time left. **Edit**
  sets the length of their working day too (8 hours unless changed), which
  overtime is counted from and a whole day of banked time spends.
- **Payroll** adds up a pay period for each person; see
  [Payroll and yearly statements](#payroll-and-yearly-statements).
- **Work on official rest days** lists the days in the last year anyone logged
  time on an official rest day, for payroll.
- **Days off** adds the company's own days off and election days, one or up to
  31 in a row, for everyone. Removing one asks first, since vacation on it then
  uses a day again.
- **Kinds of permission** sets whether each is paid, whether it uses vacation
  days, its usual length and a note people see when they choose it. A kind is
  retired rather than deleted, so earlier requests keep its name, and what it
  uses can't change once someone has asked for it. Tracker starts with Personal
  (unpaid), Medical appointment, Bereavement, Paternity (5 working days, article
  132), Maternity (84 days, article 170) and Sick leave (unpaid, with an IMSS
  certificate).
- **Policy** sets when vacation days start, whether overtime can be saved as
  time off (at the pay rate, the default, hour for hour, or not at all), when
  the vacation premium is paid, and the employer's name the yearly statements
  show.
- **Overtime limits** keeps the law's limits by the date each set starts,
  seeded with the decree's from May 1, 2026. **Add limits** or **Edit** when the
  law changes; overtime already logged splits again at once.

### Payroll and yearly statements

**Payroll**, in **Administration → Time off**, adds up a pay period so payroll
can be prepared without retyping anything: a fortnight (the 1st to the 15th, or
the 16th to the month's end), a week (Monday to Sunday), a month, or any dates up
to a year. For each active administrator and employee, and anyone deactivated
since who has something in it (marked as deactivated), it shows:

- overtime paid at double and at triple, with the days it fell on, as each week
  splits at the limits in force (see [Overtime and banked time](#overtime-and-banked-time));
- overtime saved as time off, and the banked time it adds;
- work on official rest days, paid double on top of the day's pay (article 75);
- vacation days taken, and the vacation premium's days;
- paid and unpaid permissions, in whole days and in hours on part days, a kind
  that uses vacation days counting as vacation;
- banked time taken, in hours and whole days.

Only what's approved counts; the section says how many requests and entries of
overtime in the period still wait for approval. **Download summary** saves a row
for each person and **Download each item** a row for each overtime entry, day of
work on a rest day, request and premium, as CSV files: UTF-8 with a byte order
mark and Windows line ends, hours as decimals (1.50 is an hour and a half), so a
spreadsheet or payroll software opens them as they are.

**The vacation premium (article 80)** is at least 25% of the wages for the
vacation days. **Policy** says when the company pays it, which decides the
premium days payroll counts: **When the days are taken** (the default) counts
each vacation day taken in the period; **On each anniversary** counts a year's
days on the date they arrive, for people still active.

**The yearly statement (article 81)** states a person's service and, by it,
their vacation days for a year of service, when they arrive and the date to take
them by, with the days still left from that year and earlier ones and when the
premium is paid. It has the Spanish and the English side by side, opens on its
own page to print and sign, and leaves the employer's name blank until an
administrator adds it in **Policy**. Each person opens their own from **Yearly
statement** on **Time off**; administrators open anyone's from **Statement** in
**Administration → Time off** or from their page. It shows the latest year whose
days have arrived, and **Year of service** chooses another, up to the next one,
so it can be printed ahead of the anniversary.

### Updating an existing database

For an **existing database**, back it up, then add the tables before deploying
the updated API (fresh databases include them in `api/schema.sql`). This applies
[migration 005](api/migrations/005_time_off.sql), then
[migration 006](api/migrations/006_time_off_requests.sql) for requests, kinds of
permission and days off, then [migration 007](api/migrations/007_overtime.sql)
for overtime, banked time, the overtime limits and the working day's length,
then [migration 008](api/migrations/008_payroll.sql) for banked time adjusted by
hand and room for the integration permissions for time off:

```bash
php api/migrate_time_off.php
```

On Hostinger, import the files in phpMyAdmin instead; see the
[Time off update instructions](deployment/hostinger/README.md#time-off-update).
The migrations are repeatable and change no existing data; 007 seeds the
overtime limits only while there are none. Tests of the rules and the API use a
temporary SQLite database, never the app's:

```bash
php api/tests/time_off.php
php api/tests/overtime.php
php api/tests/payroll.php
```

## Account

**Account** has tabs for **Profile**, **Appearance** and, for employees and
administrators, **Integrations**. On a phone or tablet, **Account** is under
**More**. Viewers can open it too.

**Profile** changes your name and the email you sign in with, and your
password. Changing the password asks for the current one and signs you out
everywhere else. Only an administrator can change your role.

## Appearance

Open **Account → Appearance**.

- **Mode:** **System** follows the device's light or dark setting; **Day** and
  **Night** fix it.
- **Palette:** **Sage**, **Ocean**, **Iris**, **Terracotta**, **Rosewood**,
  **Amber**, **Pine**, or **Graphite**. Each sets the signal colour for actions
  and selection, and tints the greys around it.
- **Type:** **Timetable** (Barlow), **Hyperlegible** (Atkinson Hyperlegible
  Next), **Editorial** (Source Serif 4 and Source Sans 3), or **Technical**
  (IBM Plex Sans and Plex Mono). Each pairing sets body text, headings and the
  figures used for times and totals. A font chosen from the old font menu
  carries over to the closest pairing.
- **Density:** **Comfortable** or **Compact** sets the row height in lists and
  tables.

Every choice applies throughout the app as soon as you select it, and the
**Preview** below the settings shows a timetable entry with them.

Each account's selections are saved in the current browser and sync between its
tabs. The sign-in page and accounts without saved preferences use the most recent
selections in that browser. If browser storage is unavailable, the selections
work for the current session.

## Production deployment (same origin)

Serve the React build and the API from the same domain so the session cookie
"just works" and there's no CORS:

```
/            → frontend/dist (index.html + assets)
/api/*       → api/index.php
```

Put `api/.env` (and ideally all of `api/config`) outside the public web root or
protect it, serve over HTTPS, and set `APP_DEBUG=false`.

## Key behaviours

- **Midnight-spanning tasks.** A task is stored once with full start/end
  datetimes. On every save the server splits it at midnight into `task_day_hours`
  (one row per day it touches), so a 23:00→01:00 shift counts one hour on each
  day. All dashboard and report totals aggregate `task_day_hours`.
- **Next-day end.** In the task form, if the end time is ≤ the start time the
  backend treats the end as the following day.
- **Authorization is server-side on every endpoint.** Employees are locked to
  their own `user_id`; viewers to their assigned targets; admins to anyone. The
  frontend only decides what to *show*.
- **Security.** PHP sessions with an `HttpOnly` cookie, bcrypt password hashing,
  a CSRF token required on POST/PUT/DELETE, and PDO prepared statements
  everywhere.
- **Paged task lists.** The Dashboard and Tasks lists show up to 20 tasks per
  page without splitting a day, so each day's totals stay accurate. A single day
  with more than 20 tasks gets a page to itself.

## Task import and export

On **Tasks**, use **Import**, or **Export** and choose JSON or CSV (JSON is
selected by default). Export includes all entries in the current date/project filters (and
the user's permitted scope), not just the visible page. JSON is recommended for
portable task backups; CSV is recommended for editing in Excel or Google Sheets.
Weekly TXT reports remain separate.

Import accepts UTF-8 comma-separated CSV (quoted cells, multiline notes, and a BOM
are supported) or JSON exported by this app. A plain JSON array of task objects is
also accepted. Download the JSON or CSV template in the import dialog for an
editable example. The JSON template includes the versioned `time-tracker-tasks`
envelope and a sample task with every supported field; add entries to its `tasks`
array as needed. Leave `user_email` blank to import for your own account.

| Field | Format |
|-------|--------|
| `name` | Required, 1–200 characters |
| `date` | Required, `YYYY-MM-DD`, the task's start date |
| `start_time`, `end_time` | Required, 24-hour `HH:MM`; end ≤ start means next day |
| `project` | Optional project name, max 120 characters |
| `notes` | Optional text, max 5000 characters |
| `user_email` | Optional; blank uses your account. Admins may specify another active employee/admin |
| `project_color` | Optional `#RRGGBB`; used for new projects, defaults to teal |
| `project_owner_email` | Optional; blank uses the task owner. Admin exports preserve shared/cross-owner projects |

There is **no task-count limit**; files must be **5 MB or smaller** per import.
Large imports can take longer to validate and save. Preview validates every row
on the server; nothing is saved until confirmation. Any invalid row blocks the
entire batch. Saves are transactional, including projects and daily-hour totals.
Existing matching entries and repeated rows are skipped, not updated. Matching
compares the owner, task name, start/end, project, and notes. Project names are
matched within the project owner's account (the task owner by default); missing projects are listed in the
preview and created on confirmation. Existing project colors are not changed.
Database IDs and account credentials are never included in exports.

CSV exports prefix formula-like values and leading apostrophes with an apostrophe
for spreadsheet safety; importing those exports reverses this escaping. JSON
does not need spreadsheet escaping. Do not remove CSV safety prefixes or enable
formulas on untrusted files. Imports are additive task transfers, not a full
database/account backup. Tasks outside the current filters may be hidden after
import; adjust the dates/project to view them.

Verification (backend tests use an isolated in-memory SQLite database):

```bash
cd frontend
npm test
npm run test:visual
npm run build
cd ..
php api/tests/task_import.php
```

## AI integrations and Notes

Open **Account → Integrations**, choose **New token** and name the client. Choose
**Read notes**, **Save notes**, **Read tasks**, **Log tasks**, **Edit tasks**,
**List projects**, **Read time off** or **Log overtime** as needed. Set the token’s lifetime and project access, then copy the secret
from the panel into the client’s credential settings; it is shown only once.
Each token shows its status, permissions and projects, when it expires and when
it was last used, and **Revoke** ends its access. Tokens act on behalf of the
account that issued them, including administrator accounts. The project list
contains active projects owned by that account.

A signed-in employee or administrator can use **Notes → New note** to save a
work date, title, text, and optional project. Notes also shows summaries from
connected clients with the name of the integration that sent them. The list
sits beside the note you're reading, or before it on phones; search it, or
show only the notes from one source, such as **Manual** or a client. **Copy**
puts a note's text on the clipboard. For
confirmed hours, the client can log a time entry on **Tasks**, including its
own notes, and correct an entry later. Tasks count toward dashboard and report
totals.

For an existing database, apply [migration 003](api/migrations/003_agent_integrations.sql)
to add integrations, then [migration 004](api/migrations/004_manual_work_notes.sql)
to enable direct note creation. With a locally configured database, run
`php api/migrate_agent_integrations.php`. For Hostinger, use the
[Hostinger update instructions](deployment/hostinger/README.md#ai-integrations-update).

### Connect a client

Send `Authorization: Bearer <token>` with agent requests over HTTPS in production.

| Method and path | Purpose |
| --- | --- |
| `GET /api/v1/openapi.json` | Public OpenAPI schema for client configuration |
| `GET /api/v1/projects` | List projects available to this token |
| `GET /api/v1/notes` | Read notes, including those saved by other integrations |
| `POST /api/v1/notes` | Save a dated note |
| `GET /api/v1/tasks` | Read existing time entries and their notes |
| `POST /api/v1/tasks` | Log a timed task |
| `PATCH /api/v1/tasks/{task_id}` | Change an existing task |
| `GET /api/v1/time-off` | Read your vacation days, banked time, time off and overtime |
| `POST /api/v1/overtime` | Log overtime for an administrator to approve |
| `POST /api/mcp` | Discover and call authorized tools through Streamable HTTP |

A token with **Read notes** (`notes:read`) can use `GET /api/v1/notes` or the
MCP `list_notes` tool. It can read manual notes and notes saved by any
integration under the account that issued it. A token with **Read tasks**
(`tasks:read`) can use `GET /api/v1/tasks` or MCP `list_tasks` to read manual
and integration-created tasks under that account. It returns the task name,
project, start and end times, duration in minutes, and task notes.

Read tokens limited to selected projects see only entries assigned to those
projects. The **Any of my projects or unassigned work** setting covers entries
in the account’s own projects and unassigned entries. Each page contains up to
25 entries, newest saved first. Pass `next_cursor` as `before` to fetch the next
page. A `null` cursor marks the last page.

```sh
curl --fail-with-body https://tracker.jesusnunez.top/api/v1/notes \
  -H "Authorization: Bearer $TRACKER_TOKEN"

curl --fail-with-body https://tracker.jesusnunez.top/api/v1/tasks \
  -H "Authorization: Bearer $TRACKER_TOKEN"
```

To save a note with **Save notes** (`notes:create`), use a unique `request_id`
for each write. Include `project_id` when the token is limited to selected
projects.

```sh
curl --fail-with-body https://tracker.jesusnunez.top/api/v1/notes \
  -H "Authorization: Bearer $TRACKER_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"request_id":"summary-2026-11-24-01","date":"2026-11-24","title":"Import review","body":"Checked the import and documented the results."}'
```

A token with **Edit tasks** (`tasks:update`) can change a task with
`PATCH /api/v1/tasks/{task_id}` or the MCP `update_task` tool, which takes
`task_id` as an argument. Send a new `request_id` and only the fields to
change: `name`, `date`, `start_time`, `end_time`, `project_id`, or `notes`. The
others keep their saved values. A new date keeps the task's times and new times
keep its date; an end time at or before the start still means the next day.
`"project_id": null` removes the project and `"notes": null` clears the notes.
A token can edit the tasks **Read tasks** would list for it, and can move a task
only to an active project it could log time on. A token limited to selected
projects keeps the task in one of them. The reply contains the task as saved.
Editing is a separate permission, so tokens without **Edit tasks**, including
those made before it existed, can't change tasks.

```sh
curl --fail-with-body -X PATCH https://tracker.jesusnunez.top/api/v1/tasks/42 \
  -H "Authorization: Bearer $TRACKER_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"request_id":"edit-2026-12-04-01","end_time":"17:30","notes":"Finished the import review."}'
```

A token with **Read time off** (`time-off:read`) can use `GET /api/v1/time-off`
or the MCP `get_time_off` tool to read the account's own time off: the vacation
days left, the days due and their use-by dates and the next to arrive (or
`null` before a start date is added), the banked time left, waiting and
requested, the requests waiting or approved that haven't ended, the overtime
from the last 30 days with its rate and what it adds to banked time, and the
next official rest day. It never returns the reasons given for requests.

A token with **Log overtime** (`overtime:create`) can use `POST /api/v1/overtime`
or the MCP `log_overtime` tool. Send a `request_id`, the `date` (from 30 days ago
to 30 days ahead), `start_time`, `end_time` and `compensation`: `paid`, or
`saved` as time off when the company allows it. `task_id` links one of the
tasks **Read tasks** would list for the token. The overtime waits for an
administrator's approval, as when it's logged in Tracker, and the reply says
how it splits at double and triple pay and any of the law's limits it goes past.

```sh
curl --fail-with-body https://tracker.jesusnunez.top/api/v1/overtime \
  -H "Authorization: Bearer $TRACKER_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"request_id":"overtime-2026-12-04-01","date":"2026-12-04","start_time":"18:00","end_time":"20:00","compensation":"paid"}'
```

Use the same `request_id` and payload when retrying any write. A new note,
task or entry of overtime returns HTTP 201 with the saved `id`, and an edit
returns HTTP 200. A
replay returns HTTP 200 with the same `id` and `replayed: true` and saves
nothing again, so a retried edit never overwrites later changes. Reusing the ID
with different content returns HTTP 409. Tokens can complete up to 60 requests
per minute.

- **Codex** can call REST directly or add the MCP URL with a token environment
  variable. `codex mcp add tracker --url https://tracker.jesusnunez.top/api/mcp --bearer-token-env-var TRACKER_TOKEN`
  [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
- **Claude Code** can use the MCP URL with an `Authorization` header containing
  `Bearer ${TRACKER_TOKEN}` in its HTTP MCP configuration. **Claude web** and
  **Cowork** can add the same URL as a custom connector with the bearer token in
  its request-header settings.
  [Claude Code MCP](https://code.claude.com/docs/en/mcp) ·
  [Claude custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- **ChatGPT** can use a private GPT Action where your workspace allows Actions.
  Import the OpenAPI URL and set its API key authentication to Bearer.
  [GPT Actions setup](https://developers.openai.com/api/docs/actions/getting-started)

Run `php api/tests/integrations.php` to verify token ownership, note and task
reads, task edits, time off reads, logged overtime, project access, revocation,
and write retries using a disposable SQLite database.

## Task evidence attachments

Use **Add evidence files** in the New/Edit task form, or expand **Evidence** on a
task card. Select multiple files and save the task (or use **Upload files** on the
card). Uploads run one file at a time; successful files remain saved if a later
upload fails, and remaining files can be retried without creating a duplicate
task. Removing an existing file takes effect immediately after confirmation.

- Photos: JPG/JPEG, PNG, GIF, WebP (up to 40 megapixels).
- Documents: PDF, TXT/CSV/MD (UTF-8), RTF, DOC/DOCX, XLS/XLSX, PPT/PPTX,
  ODT/ODS/ODP. Executables, SVG/HTML files, arbitrary ZIP archives, and
  macro-enabled OOXML documents are not accepted.
- Limits: **10 MB per file**, **100 MB total per task**, no attachment-count cap.
  The UI reports the effective PHP limit if the server is configured lower.
- Photos have thumbnails and an in-app viewer: click a thumbnail to view the
  entire photo without downloading or leaving the task. Browse using the
  previous/next buttons or arrow keys; Escape closes the viewer. Download is
  optional. The viewer also works inside the Edit task form on mobile.
  Documents remain download-only.
  Owners and admins can add/remove evidence. Assigned viewers can view/download
  but cannot change it. Deleting a task deletes all of its evidence as well.

Files are stored as private database BLOBs, not in a public uploads folder.
List, download, and photo-preview endpoints check task permissions every time;
upload/removal endpoints also require CSRF. Original names are sanitized and
file contents inspected on the server. Downloads use `nosniff`, a sandbox CSP,
and no-store caching, following [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
These checks are **not antivirus scanning**: only open documents from trusted
sources, do not enable macros, and add a malware scanner before accepting files
from untrusted/public users.

For an existing installation, add the table without changing any existing tasks:

```bash
php api/migrate_attachments.php
```

New installations already include the table in `api/schema.sql`. PHP requires
Fileinfo, Mbstring, and ZIP (for Office packages). Configure PHP
`upload_max_filesize=10M` and `post_max_size=12M`; for local development use the
updated server command above. MySQL `max_allowed_packet` must be at least 16 MB.
Database backups now include the evidence bytes and can be much larger. CSV/JSON
task exports/imports do **not** transfer attachment files.

Attachment tests use a disposable local HTTP server and SQLite database only:

```bash
php api/tests/attachments.php
```

## API reference (summary)

| Method | Path | Who |
|--------|------|-----|
| POST | `/api/auth/login` · `/logout` · GET `/me` | auth |
| GET/POST | `/api/users` | admin |
| GET | `/api/users/{id}` | admin / self / assigned viewer |
| PUT | `/api/users/{id}` | admin; self for name/email only |
| PUT | `/api/users/{id}/password` | admin / self (current password required for non-admins) |
| DELETE | `/api/users/{id}` (deactivate) | admin |
| GET | `/api/users/{id}/logins?before=` · `/api/users/{id}/viewer-targets` | admin |
| GET | `/api/users/{id}/viewers` · POST/DELETE `/api/viewer-assignments` | admin |
| GET/POST/PUT/DELETE | `/api/projects` | owner / admin |
| GET/POST/PUT/DELETE | `/api/tasks` | employee(own) / viewer(assigned) / admin |
| POST | `/api/tasks/import/preview` · `/api/tasks/import` with `{ "tasks": [...] }` | employee(own) / admin |
| GET/POST | `/api/tasks/{id}/attachments` (`file` in multipart form for POST) | task-scoped / owner or admin |
| GET | `/api/attachments/limits` · `/{id}/download` · `/{id}/preview` | authenticated / task-scoped |
| DELETE | `/api/attachments/{id}` | owner / admin |
| GET | `/api/stats/summary?user_id=&from=&to=&project_id=&group_by=day\|week\|project` | scoped |
| GET | `/api/reports/weekly?user_id=&week_start=YYYY-MM-DD` | scoped, streams .txt |
| GET | `/api/time-off/summary?user_id=` | self / admin / assigned viewer (no reasons) |
| GET | `/api/time-off/calendar?from=&to=&user_id=` | rest days: authenticated; someone's dates: self / admin / assigned viewer |
| GET | `/api/time-off/people` | admin |
| PUT | `/api/time-off/people/{id}` (start date, working days and day length, rule) · `/api/time-off/policy` (`vacation_rule`, `overtime_saving`, `vacation_premium`, `employer`) · POST `/api/time-off/people/{id}/adjustments` · `/bank-adjustments` | admin |
| GET | `/api/time-off/payroll?from=&to=` (up to a year) | admin |
| GET | `/api/time-off/statement?user_id=&year=` | admin / employee, own |
| GET | `/api/time-off/team?from=&to=` (up to three months) | authenticated; viewers see assigned people |
| GET | `/api/time-off/requests/preview?type=&kind_id=&start_date=&end_date=&start_time=&end_time=` · POST `/api/time-off/requests` | admin / employee, own |
| POST | `/api/time-off/requests/{id}/cancel` | own before it starts / admin |
| GET | `/api/time-off/requests` (requests and overtime waiting) · POST `/api/time-off/requests/{id}/approve` · `/decline` | admin |
| GET | `/api/time-off/overtime/preview?date=&start_time=&end_time=&compensation=&task_id=` · POST `/api/time-off/overtime` | admin / employee, own |
| POST | `/api/time-off/overtime/{id}/cancel` | own while it waits / admin |
| POST | `/api/time-off/overtime/{id}/approve` · `/decline` · `/api/time-off/overtime-limits` · PUT `/api/time-off/overtime-limits/{id}` | admin |
| GET | `/api/time-off/kinds` (on offer; `?all=1` adds retired, admin) · `/api/time-off/days-off?year=` | authenticated |
| POST/PUT | `/api/time-off/kinds` · `/api/time-off/kinds/{id}` · POST/DELETE `/api/time-off/days-off` · `/days-off/{id}` | admin |
