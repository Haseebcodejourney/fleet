# Fleet Management System

A web-based fleet operations app with a React frontend and a FastAPI backend. It provides company and driver portals for managing vehicles, drivers, trips, maintenance, compliance, and telematics integrations.

## What the app includes

- **Accounts and portals:** company registration and sign-in, a driver sign-in and dashboard, a platform-admin console, and a browser-based demo session.
- **Fleet operations:** vehicle and driver records, driver documents, trip records, route planning, and fleet history.
- **Safety and compliance:** alerts, hours-of-service data, vehicle diagnostics, geofences, hazard and weather information, and IFTA records.
- **Maintenance:** maintenance service history and scheduled maintenance.
- **ELD and telematics:** provider connections, vehicle-specific ELD connections, data sync, and vehicle telemetry.
- **Receipts:** driver receipt submission and review; optional OpenAI extraction can suggest receipt fields from an image.
- **Other pages:** contact form and privacy policy. The Cameras page is currently a placeholder, not a live camera integration.

The landing page's demo action opens a browser demo session; it is separate from a registered account. Real fleet data and authenticated operations use the backend.

## Architecture

```text
Browser
  React + Vite frontend (frontend/)
        | /api requests
        v
  FastAPI REST API (backend/)
        |
        +-- SQLAlchemy database (SQLite by default)
        +-- Local uploads directory for driver documents and receipt images
        +-- Optional external services (email, Google, OpenAI, ELD, weather)
```

In development, Vite serves the frontend on port `5173` and proxies `/api` requests to the backend on port `8000`. The proxy removes the `/api` prefix before forwarding requests. The API's interactive OpenAPI documentation is available at `/docs`.

## Repository layout

| Path | Purpose |
| --- | --- |
| `backend/app/` | FastAPI app, API routers, database models, schemas, and service code |
| `backend/alembic/` | Database migration configuration and revisions |
| `backend/tests/` | Backend automated tests |
| `backend/uploads/` | Local uploaded-file storage |
| `frontend/src/` | React pages, components, routing, and API client |
| `frontend/public/` | Static frontend assets |
| `deploy/` | Deployment-related configuration, including nginx |
| `render.yaml`, `fly.toml` | Backend deployment definitions |
| `ARCHITECTURE GUIDE.md` | Architecture and security assessment, findings, and recommendations |

## Requirements

- Python 3.12
- Node.js and npm

Commands below use PowerShell on Windows. Run the backend and frontend in separate terminals from the project directory (the directory containing this README).

## Run with Docker

Install Docker Desktop with Compose and start Docker. From the project directory:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
```

Skip the copy if `backend\.env` already exists. Edit it and set distinct,
random `SECRET_KEY` and `CREDENTIALS_ENCRYPTION_KEY` values as described below.
Then run:

```powershell
docker compose up --build -d
```

Open <http://127.0.0.1:8080/>. The frontend proxies `/api` to the backend;
the API is not exposed separately. Stop the containers with `docker compose down`.
The `fleet_data` Docker volume persists the SQLite database and uploads across
container restarts and rebuilds. It starts empty: existing local database and
uploads are not automatically imported. Back up the volume and encryption key;
`docker compose down -v` deletes the volume and its data.

The Compose setup uses its own SQLite database and uploads paths regardless of
those settings in `backend\.env`. To enable optional Google sign-in or Maps,
set `VITE_GOOGLE_CLIENT_ID` or `VITE_GOOGLE_MAPS_EMBED_API_KEY` in the shell
before building and rebuild the frontend. Google sign-in also requires the
matching `GOOGLE_CLIENT_ID` in `backend\.env`. Vite variables are public and
embedded in the frontend image; do not put secrets in them.

This configuration binds to localhost and is intended for local use, not as a
production deployment. See **Deployment and data** before hosting real data.

## Run locally

### 1. Configure and start the backend

```powershell
Set-Location .\backend
py -3.12 -m venv .venv
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Before starting the API, edit `backend\.env`. The API requires both `SECRET_KEY` and `CREDENTIALS_ENCRYPTION_KEY`. Generate a random value with this command; run it twice to get two different values:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
```

Set the first value as `SECRET_KEY` and the second as `CREDENTIALS_ENCRYPTION_KEY`. Keep both private. The encryption key must be at least 32 characters, must differ from the signing key, and must be backed up securely: losing it can make saved ELD credentials unrecoverable.

Start the API from the `backend` directory:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The API initializes its database tables at startup. By default, SQLite stores the database in `backend\truck_app.db`; uploaded files are stored under `backend\uploads`.

### 2. Install and start the frontend

In a second terminal, from the project directory:

```powershell
Set-Location .\frontend
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1
```

Open the app at <http://127.0.0.1:5173/fleet/>. Stop either development server with `Ctrl+C`.

## Configuration and integrations

Copy the example files and put secrets only in the backend `.env` unless a setting is explicitly a `VITE_` frontend variable:

- Backend: [`backend/.env.example`](backend/.env.example)
- Frontend: [`frontend/.env.example`](frontend/.env.example)

The app's own API and local SQLite database are enough for a basic local run. The following provider settings are optional and only needed for the corresponding feature:

| Setting(s) | Used for | Notes |
| --- | --- | --- |
| `SECRET_KEY` | Signing app authentication tokens | Set a long, random value; never commit it. |
| `CREDENTIALS_ENCRYPTION_KEY` | Encrypting saved ELD credentials | Required to start the API; use a distinct random value of at least 32 characters and keep a secure backup. |
| `DATABASE_URL` | Database connection | Defaults to `sqlite:///./truck_app.db` relative to the backend working directory. |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Google sign-in | Configure the same OAuth client ID for backend validation and frontend sign-in. |
| `VITE_GOOGLE_MAPS_EMBED_API_KEY` | Google Street View embeds | Optional; restrict the key to the appropriate browser origins and API. |
| `OPENAI_API_KEY` | Receipt field extraction | Optional; used server-side. Receipt suggestions should be reviewed before saving. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Verification and account email | Configure an SMTP provider if the app should send email. |
| `NOTIFIER_WEBHOOK_URL` | Notification fallback | Optional webhook for registration and login-code notifications. |
| `TERMINAL_PUBLISHABLE_KEY`, `TERMINAL_SECRET_KEY`, `TERMINAL_ENV` | Terminal-based ELD connections | Required for Rock ELD and other providers that use Terminal. Start with the sandbox environment. |
| `OPENWEATHER_API_KEY` | Weather-aware route information | Optional. |
| `VITE_API_BASE_URL` | Frontend API location | Optional; defaults to `/api`, which the local Vite server proxies to the backend. |

The fleet map uses OpenStreetMap tiles with a fallback basemap and does not require a Google Maps key. ELD providers may also require their own provider account and credentials. Do not put backend secrets such as OpenAI, SMTP, or ELD secret keys in frontend environment variables.

## Document compliance

Open **Fleet Compliance** from the company dashboard or the main navigation.
The Compliance page tracks vehicle and driver document requirements separately.
Owners and admins can configure requirements and warning periods per record or
apply reusable templates. Records without requirements are shown as **Not
Configured**. A verified, unexpired vehicle document can count toward compliance;
this is an assessment against configured requirements, not a legal determination.

Owners and admins manage depots and compliance permissions. Managers and
Compliance Officers have workspace-wide document access; Depot Supervisors and
ordinary users are limited to their assigned active depots. Drivers can upload
and view their own documents. Only owners and admins can review across the
workspace; other authorized reviewers must share an active depot with the record.
Existing records and users are not automatically
assigned to depots, and existing documents remain pending until reviewed.

Uploads and replacements require verification; editing an expiry date resets
verification. Rejections require a reason, and the dashboard shows the current
reviewer and review date. PDFs are limited to 10 MB. The document expiry date is independent
of the driver license date on the driver profile. See the
[API contract](backend/docs/api_contract.md) for permissions, status details,
storage requirements, and database migrations.

The compliance dashboard includes **Audit history and evidence**. Uploads,
replacements, reviews, requirement changes and corrections create read-only
events. Evidence and events are retained after records or documents are deleted.
Access for non-admin users follows their active depot memberships and the
depots recorded when each event occurred, not the record's current assignment.
Older review records lack historical depot and workspace data and are not
included in this history.

**Fleet reports and exports** on the compliance page provide compliance, vehicle
exceptions, driver compliance and maintenance reports. Owners and admins can
report across their workspace; other users, including managers and officers,
are restricted to their assigned active depots. CSV downloads and browser
Print / Save as PDF regenerate data under the same access checks. Exports can
therefore differ from a report displayed earlier.

Compliance rows are current required-document assessments, not historical
compliance or vehicle totals. Date filters use expiry dates, excluding missing,
undated and unconfigured records. Vehicle exceptions combine alerts with
non-compliant required vehicle documents; verified documents expiring soon
remain compliant. Alert dates are creation dates; maintenance uses service
dates and scheduled due dates. Driver/vehicle cross-filters and all fleet and
maintenance depot filters use current assignments, not historical attribution.
Audit counts use event dates and event-time depot access, but include only
currently selected records and ignore the status filter. Maintenance costs are
raw amounts with no currency recorded. Legacy review records without reliable
audit attribution are not included.

Set `DOCUMENT_UPLOADS_DIR` to a private persistent volume and copy existing
uploads there before switching. Provision the volume separately; Render's
free configuration does not provide one. To make a consistent backup, stop all
application writers, back up the database and upload directory together, and
store encrypted copies off the host. Test restoration into an isolated
environment before restarting production. For PostgreSQL use `pg_dump`; for
SQLite use its backup API or copy the closed database together with its files.
Schedule and monitor backups through your hosting infrastructure; this
application does not schedule them.

## API and developer commands

- **API health:** <http://127.0.0.1:8000/>
- **Interactive API docs:** <http://127.0.0.1:8000/docs>
- **OpenAPI schema:** <http://127.0.0.1:8000/openapi.json>

Run backend tests from `backend`:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Run frontend lint and production build from `frontend`:

```powershell
npm.cmd run lint
npm.cmd run build
```

The frontend build is written to `frontend/dist`.

## Deployment and data

`render.yaml` and `fly.toml` describe backend deployments. The frontend is a separate static build and must be hosted/configured to reach the deployed API. Vite's default production base path is `/fleet/`; set `VITE_BASE_PATH` at build time if the frontend is hosted under a different path.

The provided Render configuration uses SQLite. Before using it for real operational data, verify that the host provides durable storage and backups for **both** the database and uploaded files. The Fly configuration mounts a volume at `/data` for the database and uploads. Back up `CREDENTIALS_ENCRYPTION_KEY` separately from the database.

Do not treat a successful local run as production readiness. Review [`ARCHITECTURE GUIDE.md`](ARCHITECTURE%20GUIDE.md) for the documented security, authorization, tenant-isolation, and persistence findings before deploying for real companies or sensitive data. Store secrets in the hosting provider's secret/environment settings, not in source control.
