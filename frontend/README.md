# React + Vite

## Fleet maps

The fleet map and route planner use OpenStreetMap tiles. The fleet map falls back
to Esri's dark basemap if the primary tiles fail to load. Google Street View is
separate: to embed it in Fleet Manager, set `VITE_GOOGLE_MAPS_EMBED_API_KEY` in
`frontend/.env` and restart Vite. Restrict the browser key to your site's
referrers and enable the Maps Embed API.

## Vehicle ELD connections

On Vehicles, each truck card shows its ELD connection status and a **Connect
ELD** or **Manage ELD** button. Select the button or the truck's vehicle ID to
open its **ELD integration** section. Choose its provider and enter the provider's vehicle ID (not the
hardware serial number) and developer API credentials.
Rock ELD uses Terminal authorization instead of an API token. Each vehicle has
its own connection; existing fleet-wide integrations remain available. Sync
imports only records explicitly referencing that vehicle ID, so driver records
without a vehicle reference are excluded. The connection reports missing IDs
and partial-data warnings. To change providers, disconnect the current
connection first; this removes its imported ELD data. API credentials for the
current provider can be updated without disconnecting. Disconnect a vehicle's
ELD before deleting it.

The **Integrations** page (`/integrations`) lists fleet-level provider status,
last sync, errors, and supported data. Workspace operators can connect, test,
sync, or disconnect providers, and map provider vehicle IDs to existing fleet
records before syncing. Provider credentials remain server-side and encrypted;
the sandbox feed is for testing only and does not verify a live provider account.

## Organisation overview and read-only access

The **Organisation Overview** page (`/organisation`) summarizes fleet and
document-compliance status by active depot, links to accessible vehicle/driver
records, and opens depot-filtered compliance, exception, driver-compliance and
maintenance reports. Workspace owners/admins can assign Executive
(workspace-wide read-only compliance/reporting) or External Auditor
(read-only, assigned-depot scoped) permissions in Compliance administration.
Auditors require at least one assigned active depot and a future expiration
date; access ends automatically at that time. This role is scoped to compliance
and reporting, not every fleet module. Existing fleet-operation permissions
remain in effect outside the compliance/reporting APIs.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Receipt scanning

In Driver Dashboard > Receipts, choosing a JPEG, PNG or single-page PDF (up to 5 MB; images up to 16 million
pixels) automatically scans it with OpenAI GPT-4o Vision and fills the vendor, total,
receipt date, expense type and truck number when readable. Selecting another
photo replaces the previous receipt's fields. Missing values stay blank; review
and correct the extracted details before submitting. Scan receipt again reruns
extraction and replaces the current suggestions.

Numeric dates default to day/month/year. Select Month/day/year (US) for US
receipts; this rescans the selected photo. The model returns uncertain or
ambiguous values as blank for manual review.

Set `OPENAI_API_KEY` in `backend/.env` or the backend deployment environment
(Render environment settings, or `fly secrets set OPENAI_API_KEY=...`).
The key is only used server-side and must not be added to frontend environment
variables. Receipt images are sent to OpenAI for extraction; review the suggested
values before submitting.

From backend, run the receipt regression tests using an isolated test database:

```powershell
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:DATABASE_URL = 'sqlite:///receipt-verification.db'
.\.venv\Scripts\python.exe -m pytest tests/test_receipt_vision.py -q
```

Tests mock the OpenAI API and verify request formatting, response normalization,
and error handling without making paid API calls. The PDF renderer is pypdfium2;
single-page PDFs are rendered locally to bounded PNGs and stored as images so
receipt review continues to work.
Encrypted, damaged and multipage PDFs are rejected.

Vision requests have a 30-second timeout. Missing or uncertain fields are left
blank for manual review. Always verify extracted values before submitting.
