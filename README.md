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
   php -S localhost:8000 -t api api/index.php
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

## Task import and export

On **Tasks**, use **Import** or choose **CSV / JSON → Export**. Export includes
all entries in the current date/project filters (and the user's permitted scope),
not just a visible day. CSV is recommended for editing in Excel or Google Sheets;
JSON is recommended for portable task backups. Weekly TXT reports remain separate.

Import accepts UTF-8 comma-separated CSV (quoted cells, multiline notes, and a BOM
are supported) or JSON exported by this app. A plain JSON array of task objects is
also accepted. Download the CSV template in the import dialog for an example.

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

## API reference (summary)

| Method | Path | Who |
|--------|------|-----|
| POST | `/api/auth/login` · `/logout` · GET `/me` | auth |
| GET/POST | `/api/users` | admin |
| GET/PUT/DELETE | `/api/users/{id}` · PUT `/{id}/password` | admin / self / assigned viewer |
| GET | `/api/users/{id}/viewers` · POST/DELETE `/api/viewer-assignments` | admin |
| GET/POST/PUT/DELETE | `/api/projects` | owner / admin |
| GET/POST/PUT/DELETE | `/api/tasks` | employee(own) / viewer(assigned) / admin |
| POST | `/api/tasks/import/preview` · `/api/tasks/import` with `{ "tasks": [...] }` | employee(own) / admin |
| GET | `/api/stats/summary?user_id=&from=&to=&group_by=day\|week\|project` | scoped |
| GET | `/api/reports/weekly?user_id=&week_start=YYYY-MM-DD` | scoped, streams .txt |
