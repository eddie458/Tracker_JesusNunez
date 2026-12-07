# Hostinger deployment: tracker.jesusnunez.top

This package targets the observed subdomain document root `public_html/tracker`.
It does not alter the main website or other subdomains.

1. Build and package from the repository root:

   ```sh
   npm --prefix frontend run build
   node deployment/hostinger/package.mjs /absolute/path/to/new/output-directory
   ```

2. Back up the existing `public_html/tracker` contents before replacing any
   files. Do not delete existing backups or other website files.
3. Upload `tracker-backend.zip` in the File Manager root (the folder containing
   `public_html`). Extract into a new named staging folder, then move its inner
   `tracker_api` folder alongside `public_html`. Hostinger's File Manager rejects
   `.` as the extraction folder name; use a real new folder name instead.
   Do not put it inside `public_html`, even outside the `tracker` subfolder.
   If `tracker_api` already exists, preserve its credentials and back it up
   before replacing files. This first-deployment archive contains a placeholder
   `.env`, not the local development credentials.
4. Upload `tracker-frontend.zip` inside `public_html/tracker`. Extract into a new
   named staging folder. Move `index.html`, `.htaccess`, `assets`, and `api` from
   that staging folder directly into `public_html/tracker`. Replace only files
   that have been backed up. Preserve existing unrelated files or folders.
   Do not leave the production files nested in a `frontend` or `dist` directory.
5. Privately edit `tracker_api/.env` on Hostinger and replace the placeholder
   `DB_PASS` value with the database password (no surrounding quotes). Keep
   `APP_DEBUG=false`. Do not send the password in chat or put it in frontend code.
6. Retain normal restrictive permissions (directories 755, code 644; `.env`
   600 if supported). Never use 777 permissions. Move uploaded archives and
   empty staging folders to a private root-level backup folder after extraction;
   keep local copies. Do not leave archives in the public document root.
7. Keep HTTPS enabled. Before configuration is completed, API calls return
   HTTP 503 rather than attempting a database login with the placeholder.
8. Use the existing tracker account's email/password. Do not run seed scripts
   or import the database again. Check that dashboard totals and all imported
   records match the source, and test image evidence, reports, mobile layout,
   and refreshing `/tasks` and `/admin`. A logged-out `/api/auth/me` returning
   JSON with HTTP 401 proves API dispatch, not database connectivity; successful
   login and authenticated requests are required to verify the database.

The SQL backup, Git files, node_modules, backend tests, migration scripts, and
administrator seed script are intentionally excluded. Evidence is stored in
the imported database, so no uploads directory needs to be copied.

This is an initial manual deployment. Before accepting untrusted/public users,
add login rate limiting and review account/password security and backups.
For future updates, never overwrite the production `.env` with a placeholder.
Use `node deployment/hostinger/package.mjs /absolute/path/to/new/output-directory --update`
to build an update archive that excludes `.env` entirely. Merge code files into
the existing private `tracker_api` folder; retain the production credentials.
Copy the frontend's `favicon.svg` alongside `index.html`, and retain old hashed
assets with the backed-up HTML for rollback.

## AI integrations update

1. Back up the existing Tracker database and site files. In phpMyAdmin, select
   the Tracker database and import `api/migrations/003_agent_integrations.sql`
   if the integration tables are missing. Then import
   `api/migrations/004_manual_work_notes.sql` to enable **Notes → New note**.
   New deployments get the full schema from `api/schema.sql`.
2. Build React and create packages with `--update`. Install both packages, using
   the updated public `.htaccess` to forward `Authorization` to PHP. Keep the
   production `.env` and HTTPS settings in place.
3. Sign in, open **Account**, and create a short-lived test token with **List
   projects** and **Save notes**. From an external client, confirm `GET
   /api/v1/projects` returns JSON with that token, save a sample work note,
   and check that it appears in **Notes**. Revoke the token and confirm the next
   API request receives HTTP 401. The OpenAPI schema is at `/api/v1/openapi.json`
   and the MCP endpoint is `/api/mcp`.

## Time off update

1. Back up the existing Tracker database and site files. In phpMyAdmin, select
   the Tracker database and import `api/migrations/005_time_off.sql`, then
   `api/migrations/006_time_off_requests.sql`, then
   `api/migrations/007_overtime.sql`, then `api/migrations/008_payroll.sql`, in
   that order and before uploading the backend; a database that already has the
   earlier ones needs only the later ones. Each can run again safely: 006 adds
   the starting kinds of permission only while there are none, 007 adds the
   overtime limits from the May 1, 2026 decree only while there are none, and
   008 adds the table for banked time adjusted by hand and widens the column
   that holds an integration token's permissions. New deployments get the full
   schema from `api/schema.sql`.
2. Build React and create packages with `--update`. Install the backend before
   the frontend, keeping the production `.env` and HTTPS settings in place.
3. Sign in as an administrator. In **Administration → Time off**, add each
   person's start date and check the balances, add the company's days off for
   the year, and review the kinds of permission. To try a request, send one from
   your own account, approve it, check that the balance and the calendar follow,
   then cancel it.
4. For overtime, check **Policy** (overtime is saved as time off at the pay rate
   unless changed) and **Overtime limits** (five sets, from May 1, 2026 to
   January 1, 2030). To try overtime, log an hour from your own account, check
   that **Time off** shows it in its week and that it waits in **Waiting for
   approval** with its rate, then decline it.
5. For payroll and the yearly statements, add the employer's name and check when
   the vacation premium is paid in **Policy**. In **Payroll**, choose the last
   fortnight, compare the figures with what you know was approved, and open both
   downloads in a spreadsheet. Open one person's **Statement**, check the dates,
   and print a page to check it fits.
