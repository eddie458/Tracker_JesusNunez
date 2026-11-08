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

In **Administration → Users**, use **Edit** to change a user's name, email, role,
active status, or password. Leave the new-password fields blank to keep the
existing password. For viewer accounts, select the allowed accounts in the same
editor. Settings and permissions save atomically; incompatible assignments are
removed when roles change. Administrators cannot deactivate themselves or remove
their own admin role. Password resets invalidate other sessions; the current
session is retained when an administrator changes their own password.
Sessions from before credential tracking was installed must sign in again once.

The Users list shows each user's last recorded sign-in and a **Login history**
button. History is admin-only, records successful sign-ins (not page refreshes or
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

## Appearance

Choose **Sage**, **Ocean**, **Iris**, or **Terracotta** from the sidebar's
Appearance menu (on mobile, open the navigation menu first). Click Appearance
to reveal the four palettes; selecting one closes the menu. The same selector is
available on the sign-in page. Each palette applies to the whole app, including
background gradients, navigation, forms, dialogs, and charts. Custom project
colors and warning/error colors remain unchanged.

Selections are saved per account in this browser, persist across refreshes, and
sync between tabs. They are not synced across devices. The sign-in page uses the
last selected palette; a new account defaults to that palette until it chooses
its own. If browser storage is unavailable, selection still works for the
current session.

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

On **Tasks**, use **Import** or choose **JSON / CSV → Export** (JSON is selected
by default). Export includes all entries in the current date/project filters (and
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
npm run build
cd ..
php api/tests/task_import.php
```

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
| GET | `/api/stats/summary?user_id=&from=&to=&group_by=day\|week\|project` | scoped |
| GET | `/api/reports/weekly?user_id=&week_start=YYYY-MM-DD` | scoped, streams .txt |
