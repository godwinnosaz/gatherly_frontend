# Gatherly Local XAMPP Setup

Verified on 2026-11-17. This setup uses the existing backend `public` directory; it does not copy the backend into `htdocs`.

## Installed services and URLs

| Component | Verified configuration |
|---|---|
| XAMPP | `C:\xampp`; Control Panel file version 3.3.0.0 (distribution version not separately recorded) |
| Apache | 2.4.65, listening on port 80 |
| PHP | 8.5.12, Apache module and CLI; PDO MySQL is available |
| MySQL-compatible server | MariaDB 10.11.16, listening on port 3306 |
| phpMyAdmin | 5.2.3, available at `http://localhost/phpmyadmin/` |
| Apache main document root | `C:\xampp\htdocs` |
| Gatherly virtual host document root | `C:\Users\User\Documents\New folder\gatherly_api\public` |
| Local API | `http://gatherly.local/api` |
| Vite frontend | `http://localhost:5173` |
| Database | `gatherly_local` |

Apache and MariaDB were already running when inspected. The virtual host is restricted to local clients. Apache's main document root and production API configuration were not changed.

## Apache virtual host and Windows hosts file

`C:\xampp\apache\conf\httpd.conf` already loads `conf/extra/httpd-vhosts.conf`, enables `mod_rewrite`, and permits `.htaccess` overrides. The existing `public/.htaccess` rewrites API paths to `index.php?url=...`; `Core` removes the `/api` prefix. The added virtual host is in:

`C:\xampp\apache\conf\extra\httpd-vhosts.conf`

It maps `gatherly.local` to the backend's existing `public` folder, grants access only to local clients, enables the existing rewrite rules, disables directory listings, and denies direct access to the existing `public/error_log` and `public/temp_run_sql.php`. The log contains old diagnostic material, so it must not be served as a public file.

The Windows hosts file now contains:

```text
127.0.0.1 gatherly.local
```

The hosts-file edit required and received Administrator/UAC approval after Apache's virtual-host configuration passed `httpd.exe -t` and `httpd.exe -S`. After future Apache configuration changes, validate with:

```powershell
C:\xampp\apache\bin\httpd.exe -t -f C:\xampp\apache\conf\httpd.conf
C:\xampp\apache\bin\httpd.exe -S -f C:\xampp\apache\conf\httpd.conf
```

Restart Apache from the XAMPP Control Panel after configuration changes. This XAMPP Apache instance is not installed as a Windows service, so `httpd.exe -k graceful` is not the applicable restart mechanism.

## Local database and backend configuration

The API reads environment values from `app/config/config.php`. That file loads `app/config/local.php` first; the latter is ignored by the backend `.gitignore`. The machine-local file now sets:

- `APP_ENV=local`
- `FRONTEND_URL=http://localhost:5173`
- `URLROOT=http://gatherly.local`
- `DB_HOST=127.0.0.1`
- `DB_NAME=gatherly_local`
- A dedicated database user, `gatherly_local_app` at `127.0.0.1`
- A generated local JWT secret

The database user has privileges only on `gatherly_local.*`. Passwords and the JWT secret are stored only in the ignored local configuration file and are intentionally not included here. XAMPP's root account was used only to create the new schema and scoped application account.

The database currently exists and the backend successfully connects to it, but it contains **zero tables**. No migrations have been applied. No dump has been imported.

### Dump and migration assessment

The historical reference export `C:\Users\User\Downloads\uxxogqnd_gatherly_db.sql` identifies database `uxxogqnd_gatherly_db` and MySQL 8.0.42. Its 56 table definitions do not represent the current application schema: five legacy-only tables are not used by current backend SQL, while current features add tables such as platform administration and authentication-session storage. It has no matching migration ledger and was not imported; row data was not read.

There are now 23 SQL migration files, including `008a_required_application_schema.sql` before 009. The runner at `scripts/run_schema_migrations.php` validates filenames/order and checksums, takes a database advisory lock, records a durable dirty state before each migration, and verifies postconditions. MariaDB DDL may still partially commit; dirty migrations stop the sequence and require explicit operator investigation/recovery. The full comparison, corrected schema, known risks, test outcomes, and execution checklist are in [LOCAL_DATABASE_MIGRATION_READINESS.md](./LOCAL_DATABASE_MIGRATION_READINESS.md). No migration command was run.

**Safe next step, only after approval:** keep the dedicated database empty; first validate the exact SQL against a disposable MariaDB 10.11.16 database, review the plan catalogue and recovery procedure, and confirm the local backup and platform-owner bootstrap plan. Only then run the local-only command documented in the readiness report. Do not import the older export as a baseline or use this corrected sequence against an existing 22-migration ledger without an explicit reconciliation.

## Frontend environment and startup

The ignored development-only file [`.env.development.local`](../../.env.development.local) currently selects the online API:

```dotenv
VITE_API_BASE_URL=https://apiv.gatherly.com.ng/api
```

Vite must be restarted after changing this value. This does not change the
production build configuration or API-client fallback.

It is ignored by the frontend `.gitignore` (`*.local`) and is loaded for Vite's development mode, not production builds. The existing `.env.example` and the API client's production fallback remain unchanged.

Start the frontend from `gatherly_frontend`:

```powershell
npm run dev -- --host localhost
```

The Vite server was started and left running at `http://localhost:5173`. Start or restart Apache and MariaDB through the XAMPP Control Panel as needed. phpMyAdmin remains available at `http://localhost/phpmyadmin/`.

### Switching API environments

- **Local API:** set `VITE_API_BASE_URL=http://gatherly.local/api` in `.env.development.local` and restart Vite.
- **Online API:** set `VITE_API_BASE_URL=https://apiv.gatherly.com.ng/api` in `.env.development.local` and restart Vite. Verify online account actions only with authorization; this task did not submit credentials or requests.
- **Production builds:** `.env.development.local` is not loaded. With no production override, the existing API-client fallback remains `https://apiv.gatherly.com.ng/api`. Use a mode-specific `.env.production` or the build environment to set an explicit production URL if required; never place the local URL in a production environment file.

The backend's `app/config/local.php` is also machine-local. Keep it configured only for `gatherly_local`; do not put production database credentials there.

## CORS, authentication, and uploads

The existing backend CORS helper already allows the exact origin `http://localhost:5173`, returns that origin (not `*`), allows credentials, and includes `Authorization` and `X-Branch-Id` among allowed headers. No CORS or authentication code was changed. The frontend keeps using its existing API client and bearer-token handling.

Authentication uses bearer JWTs and database-backed authentication sessions; it does not rely on PHP's native session storage for API login. Local `URLROOT` is set to the virtual-host origin so local JWT issuer checks use the same host. A request using an intentionally invalid token returned `401 Invalid or expired token`, confirming that the Authorization header reached the backend and authentication was not bypassed.

Existing storage locations:

- Finance receipts: `gatherly_api\app\storage\finance-receipts`, outside the public document root.
- Organization logos: `gatherly_api\public\assets\uploads\logos`.
- PHP upload limits: `upload_max_filesize=40M` and `post_max_size=40M`; backend validators cap logos at 5 MB and receipts at 10 MB.

Uploads were not exercised. The logo storage helper searches fixed Unix ImageMagick paths; logo uploads may need a Windows-compatible image-processor configuration before they can be validated locally.

## Connectivity checks performed

| Check | Result |
|---|---|
| Apache configuration syntax and virtual-host resolution | Passed; `gatherly.local` resolves to `127.0.0.1` |
| PHP under Apache | Passed; `GET /api/health` returned HTTP 200 and the API health JSON |
| API rewrite/router | Passed; `/api/health` reached the `Health` controller |
| Local database connection | Passed; PDO connected as the dedicated local account |
| Database tables | **Not available yet:** zero tables; migrations intentionally not run |
| phpMyAdmin | Passed; `http://localhost/phpmyadmin/` returned HTTP 200 |
| Frontend | Passed; Vite served `http://localhost:5173/` with HTTP 200 |
| Frontend API base URL | Passed; the Vite-loaded API client reported `http://gatherly.local/api` |
| CORS preflight | Passed; HTTP 204 with `Access-Control-Allow-Origin: http://localhost:5173`, credentials enabled, and Authorization allowed |
| Frontend-to-API request | Passed; the actual frontend API client reached local `/auth/login` and received the expected HTTP 422 for an empty test body |
| Authentication endpoint/header | Passed as a reachability check; an intentionally invalid bearer token received HTTP 401. No real credentials were used |
| Local-only public-file protections | Passed; `/error_log` and `/temp_run_sql.php` return HTTP 403 |

These are connectivity checks only. A successful health response confirms PHP routing and database connection initialization, not schema readiness or a successful authenticated workflow.

## Troubleshooting and remaining issues

- **`gatherly.local` does not resolve:** verify the hosts-file entry and run `ipconfig /flushdns`.
- **Apache does not start:** check port 80 conflicts in the XAMPP Control Panel and validate with `httpd.exe -t`. Do not change the main document root to work around a vhost error.
- **API routes return 404:** confirm the virtual host points to `gatherly_api\public`, `mod_rewrite` is loaded, and `AllowOverride All` applies to that directory.
- **API health works but data/auth operations fail:** the database is intentionally empty. Stop here until migrations are approved and applied.
- **CORS fails:** confirm the page origin is exactly `http://localhost:5173` and the preflight allows `Authorization`; do not use wildcard origins with credentials.
- **External integrations:** PHP CLI has cURL and PDO MySQL loaded. The previous Apache-SAPI inspection found cURL unavailable there, and Apache's startup log reported a cURL extension load warning plus an unrelated XAMPP SSL certificate-name warning. Local health, CORS, and auth-route checks passed, but Apache-hosted cURL-backed integrations were not tested.
- **Network exposure:** MariaDB was observed listening on all interfaces (`0.0.0.0:3306`). The Gatherly application user is restricted to `127.0.0.1`; consider a loopback-only MariaDB bind or firewall rule before using this machine on an untrusted network. The global XAMPP database binding was not changed because it could affect other local projects.

No production requests or writes, migrations, SQL imports, deployments, administrator creation, or seed writes were performed. Frontend tests/build/typecheck and migration static checks have been run; this is not full backend/database integration validation. Continue with migration execution and full integration testing only after explicit approval.
