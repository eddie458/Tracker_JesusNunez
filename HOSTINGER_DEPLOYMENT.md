# How Tracker was deployed to Hostinger

Live app: https://tracker.jesusnunez.top

We deployed the built React frontend and PHP backend through Hostinger’s File
Manager. Production does **not** use the local Vite or PHP development servers.

## 1. Hosting and database

The subdomain’s document root is `public_html/tracker`. We used PHP 8 with MySQL
support and configured `upload_max_filesize=10M` and `post_max_size=12M` for evidence
uploads.

The existing Tracker data was exported and imported into the Hostinger database
`u560890700_tracker` through phpMyAdmin, using UTF-8. The import preserved users,
password hashes, tasks, projects, and stored evidence. A compatible SQL export
resolved the duplicate foreign-key constraint-name error encountered during the
first import. No new administrator was seeded.

## 2. Build and package

From the repository root, we ran:

```sh
npm --prefix frontend run build
node deployment/hostinger/package.mjs /absolute/path/to/new/output-directory
```

The packaging script creates `tracker-frontend.zip` and `tracker-backend.zip`,
checks PHP syntax, and excludes SQL backups, Git files, `node_modules`, tests, and
seed/migration scripts. Initial packages contain only a placeholder database
password—not the local credentials.

## 3. Upload layout

Existing files were backed up before replacement. We uploaded the archives with
File Manager and extracted them into named folders, then placed the files here:

```text
Website directory/
├── tracker_api/              Private PHP backend
│   ├── .env                  Production database credentials
│   ├── index.php
│   └── config/, controllers/, core/, helpers/, middleware/, models/
└── public_html/
    └── tracker/             tracker.jesusnunez.top document root
        ├── index.html
        ├── favicon.svg
        ├── assets/
        ├── .htaccess
        └── api/index.php    Public entry point to the private backend
```

Other websites/subdomains were left untouched. Uploaded ZIPs and staging folders
were moved outside `public_html` after deployment.

## 4. Private configuration and routing

On Hostinger, the backend’s private `tracker_api/.env` was configured as:

```ini
DB_HOST=localhost
DB_PORT=3306
DB_NAME=u560890700_tracker
DB_USER=u560890700_tracker
DB_PASS=YOUR_HOSTINGER_DATABASE_PASSWORD
APP_DEBUG=false
```

The actual password was entered privately, never committed or included in the
frontend. The public API entry point loads the backend from outside `public_html`.
The `.htaccess` routes `/api/*` to PHP and frontend routes such as `/tasks` and
`/admin` to React’s `index.html`. It also blocks directory listings and access to
hidden files, SQL backups, archives, and logs. HTTPS was retained; `.env` was given
restrictive permissions.

## 5. Verification and later updates

We checked the live app using an existing account, including authenticated
dashboard/task loading and the deployed frontend changes. A logged-out API 401
alone is not enough to verify the database connection.

For later updates, build again and package with **`--update`**:

```sh
npm --prefix frontend run build
node deployment/hostinger/package.mjs /absolute/path/to/new/update-directory --update
```

This excludes `.env`, preserving production credentials. Back up the current
frontend entry point and any backend files being changed, then merge the new code
into the same directories. For frontend-only changes, upload only the frontend
archive. Keep old hashed assets with the backed-up HTML for rollback, move ZIPs to
a private backup folder, and reload the live app to verify the update.

**Do not reimport the database, run `seed_admin.php`, or overwrite the production
`.env` during routine updates.** More detailed instructions are in
[`deployment/hostinger/README.md`](deployment/hostinger/README.md).
