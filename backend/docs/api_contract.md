# API Contract - Frontend

Endpoints relevant to frontend map, alerts, telemetry, geofences, and maintenance cards.

Alerts
- GET /alerts/?limit=100
  - Response: list of alerts with fields: id, title, message, severity, truck_id, driver_id, route_id, metadata_json, created_at, acknowledged
- POST /alerts/{id}/ack
  - Body: { acknowledged_by_user_id: int }
  - Response: 200 on success
- GET /alerts/summary
  - Response: { total: int, by_severity: {critical: int, warning: int, info: int} }

Telemetry
- POST /telemetry/trucks/{truck_id}/heartbeat
  - Body: { device_id?: string, latitude: float, longitude: float, speed_kph: float, heading_degrees: float, odometer_km: float, ignition_on: bool, recorded_at?: ISO8601 }
  - `recorded_at` is required with `device_id`; timestamps without a timezone are interpreted as UTC. Without either field the server uses receipt time.
  - Packet identity is device ID and timestamp within a company or individual account. Legacy packets without a device ID use truck ID and timestamp. Duplicate packets return 409; a late or equal-time packet from a different device is retained in history without updating vehicle state or generating alerts.
  - A newer packet updates location and movement; its odometer only advances the truck's mileage. The API does not validate the plausibility of an otherwise newer odometer reading.
  - These ordering and deduplication guarantees apply to this heartbeat endpoint, not ELD provider synchronization.
  - Response: TelemetryEvent object persisted, status 201.
  - Deploy migration `0011_telemetry_packet_identity` before running the updated API on PostgreSQL. SQLite startup applies the schema and indexes automatically. Existing historical events remain intact.
- GET /telemetry/trucks/{truck_id}/history?limit=100
  - Response: list of TelemetryEvent objects (for map playback)

Fleet reporting
- `GET /eld/vehicles` returns vehicle snapshots and their latest inspection; `GET /eld/ifta?quarter=YYYY-QN` includes monthly mileage and available quarters.
- `GET /reports/overview` returns fleet and document-compliance summaries grouped by active depot, plus accessible vehicle/driver links and depot-filtered report links. Owners/admins and users assigned the Executive compliance role see workspace depots; external auditors and depot users see only active depots assigned to them.
- Deploy migration `0013_fleet_reporting_indexes` on PostgreSQL before using the updated API. SQLite startup creates these indexes automatically.
- `GET /reports/{compliance|vehicle-exceptions|driver-compliance|maintenance}` returns `report`, `generated_at`, `period`, applied `filters`, `data_sources`, `notes`, `summary` and `records`. Optional `from_date`, `to_date`, `depot_id`, `vehicle_id`, `driver_id` and `status` filter the data; `export=true` returns a CSV from the same authorized query. The UI offers browser Print / Save as PDF, not a server-generated PDF.
- Owners and admins have workspace access; all other roles, including managers and compliance officers, require an assigned active depot. The selected depot, vehicle and driver must themselves be accessible. Alert rows linked to an inaccessible driver are excluded. Depot names never include inaccessible depots.
- Owners/admins can assign an Executive read-only compliance/reporting role or a depot-scoped External Auditor role using `PUT /compliance-access/users/{user_id}`. Auditors must have at least one active depot and a future timezone-aware `expires_at`; their compliance/reporting access and depot-scoped fleet reads stop at expiry. Executive/auditor roles cannot edit compliance requirements, upload or alter compliance documents, verify reviews, or correct audit events. This does not make other fleet modules read-only; see the frontend permission notice and assess their write APIs separately.
- Read-only role assignment expiration uses migration `0020_readonly_compliance_roles`; SQLite startup adds the column automatically. Workspace owner/admin accounts cannot be assigned these roles because their existing privileged access cannot be downgraded by compliance-role assignment.
- Compliance is a current snapshot of required documents, with one row per requirement and separate vehicle/driver counts; Not Configured has one row per unconfigured record. Date filters apply to document expiry, so missing, undated and unconfigured rows are excluded. Vehicle exceptions add alerts to non-compliant vehicle requirements; expiring-soon verified documents remain compliant.
- Dates on alerts use creation time, services use service date and schedules use next due date. Fleet and maintenance depot filters use current assignments. Vehicle/driver cross-filters use the driver's current assigned vehicle; service records do not identify their historical driver. Schedule status compares due date to the server's current date and due mileage to current recorded mileage, which may be stale or a default.
- Audit counts use event timestamps and event-time depot scope but intersect the currently selected records; they do not follow the status filter and exclude legacy unattributed reviews. Maintenance cost totals are raw values without recorded currency. CSV and PDF exports regenerate the report, so they can differ from a previously displayed snapshot.

ELD provider integrations
- `GET /integrations/providers` returns supported providers and data coverage; authenticated workspace operators can list connections with `GET /integrations/`.
- `POST /integrations/` connects a provider using API credentials; `POST /integrations/terminal/link` and `/terminal/exchange` handle Terminal-backed providers. `POST /integrations/{id}/sync` syncs supported data, `POST /integrations/{id}/test` checks connectivity, `PATCH /integrations/{id}` updates credentials or labels, and `DELETE /integrations/{id}` disconnects and removes that connection's imported ELD data.
- `GET /integrations/{id}/vehicles` returns provider vehicle IDs and possible fleet-record matches without returning credentials. `PUT /integrations/{id}/map` accepts `{ external_vehicle_id, truck_id }` to map a provider vehicle onto an existing fleet vehicle. Mapping verifies that the provider ID is unique in the connected account and the target record is accessible in the caller's workspace. If mapping replaces an auto-imported record's provider identity, that former record is retired rather than removed.
- Integration management requires workspace access (individual owners; company owners, admins, managers, and compliance officers). Provider secrets are encrypted at rest; API responses expose only a masked token hint. Sync upserts by provider vehicle identity and matches existing unlinked vehicles by plate or an unambiguous VIN, preventing repeated syncs from creating another vehicle.
- Connection responses and the integrations page expose status, last successful sync time, and provider or partial-data errors. Sandbox connections use simulated data and are not live-provider verification.

Geofences
- GET /geofences/
- POST /geofences/
  - Body: { name, center_latitude, center_longitude, radius_meters, truck_id?, is_active }
- POST /geofences/evaluate?truck_id={truck_id}
  - Response: { truck_id, breaches: [{ geofence_id, distance_meters, radius_meters }] }

Maintenance Schedules
- GET /maintenance-schedules/?truck_id={truck_id}
- POST /maintenance-schedules/
  - Body: { truck_id, service_type, interval_days?, interval_km?, last_service_date?, last_service_km? }
- POST /maintenance-schedules/check-due
  - Response: { due_alerts_created: int }

Routes and Hazards
- POST /routes/ (create route)
  - Response includes `hazard_score` and `hazard_details` produced by `assess_route_hazards`
- GET /routes/{route_id}/hazards
  - Response: HazardAssessmentRead { risk_level, summary, hazards, provider_details }

Legal
- GET /legal/privacy-policy
  - Response: { title: string, effective_date: string (YYYY-MM-DD), last_updated: string (YYYY-MM-DD) }

Contact inquiries
- POST /contact-inquiries
  - Public; validates fleet size, contact fields, and help request, then saves a new inquiry.
  - Body: { fleet_size, name, role, phone?, email, company, help }
  - Response: { id, created_at } with status 201.
- GET /admin/contact-inquiries?limit=50&offset=0
  - Requires an administrator bearer token; returns newest inquiries first, including fleet size and submission time.
  - Inquiries are stored in the `contact_inquiries` database table with status `new`.
  - No email notification is sent by this flow; the team retrieves new inquiries from this endpoint for same-day follow-up.

Platform administration
- GET /admin/companies returns each company, owner login/status, company-account count, and counts for trucks, drivers, trips, maintenance, IFTA, geofences, and receipts.
- GET /admin/companies/{company_id}/accounts returns linked account emails, roles, status, verification state, and expiration. It never returns password hashes, reset codes, or plaintext passwords.
- GET /admin/companies/{company_id}/receipts?limit=100 returns receipt metadata and review details; limit is capped at 500. GET /admin/companies/{company_id}/receipts/{receipt_id}/photo returns the image only when that receipt belongs to the selected company.
- These endpoints require an administrator bearer token and scope receipt access to the selected company.
- Company billing, subscriptions, invoices, and payment records are not implemented or stored by this application.

Notes
- Use `GET` polling or WebSocket for real-time alerts and telemetry map updates.
- For map display, use `telemetry_history` for playback and `alerts` for annotations.
- Respect `company_id` scoping: API returns company-scoped results for authenticated users.
- Truck, driver, and trip records are accessible to members of their company. Personal records require both the owning user and a null company ID; inaccessible detail records return 404.

Google Sign-In
- Set the same Google OAuth Web client ID as `VITE_GOOGLE_CLIENT_ID` in the frontend and `GOOGLE_CLIENT_ID` in the backend.
- In Google Cloud Console, open APIs & Services > Credentials, edit the OAuth 2.0 Web client, and add these Authorized JavaScript origins:
  - `http://localhost:5173`
  - `http://127.0.0.1:5173`
  - `https://atondafleet.com`
  - `https://www.atondafleet.com`
- Do not add the login page path (`/login`) or API URL to Authorized JavaScript origins; only the origin scheme, host, and port are required.
- In OAuth consent screen testing mode, add each tester email under Test users. `origin_mismatch` is a Google Console configuration error and cannot be resolved by backend code.
- `POST /auth/google-login` verifies the ID token audience, then emails a one-time code; `POST /auth/verify-login-code` completes sign-in.
- Configure SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM`) or `NOTIFIER_WEBHOOK_URL` for code delivery. Store provider credentials in deployment secrets, not source files.

Driver dashboard
- Company owners and admins (or an individual fleet owner) create a driver profile, then open its details to set or reset a username and password with `PUT /drivers/{id}/access`. `GET` returns only the username; `DELETE` revokes access. Share credentials securely outside the application.
- Drivers sign in at `/driver-login` using `POST /driver-portal/login`. Their separate bearer token can access their dashboard and their own document downloads, not fleet management endpoints. Resetting or revoking credentials invalidates existing driver sessions.
- The dashboard shows the signed-in driver's profile and only their currently assigned vehicle, alerts for that vehicle or driver-only alerts without a vehicle, open vehicle ELD faults, driver HOS, fuel, and service records. Alerts tied to other vehicles are excluded. Missing data is shown as unavailable. HOS data depends on an ELD sync matching a unique driver name within the fleet; ambiguous names are withheld.
- Fleet users can create and update trips and upload PDF documents in a driver's profile. The driver sees only trips assigned to them, including completed trips, and their own document metadata and downloads. Trip instructions are visible to the driver. Document downloads require authentication; legacy `/uploads/...` URLs now require a fleet bearer token.
- A vehicle or driver can have only one scheduled or in-progress trip, regardless of departure date: trips do not have a planned end time. Creating or reactivating a conflicting trip returns 409. Completing or cancelling a trip releases the assignment.
- Deploy migration `0012_active_trip_assignments` before running the updated API on PostgreSQL; SQLite startup creates the indexes automatically. Existing duplicate active assignments must be resolved before migration or startup; no trips are automatically changed.
- Vehicle positions and ELD values are last-reported data, not a guarantee of current location or HOS compliance. Connect and sync an ELD provider to populate these fields.

User sessions
- User tokens are checked against the account's server-side session version on every request.
- Changing a user's password, active or suspended status, expiration, role, administrator status, company, or account type revokes existing user tokens. Inactive, suspended, or expired users cannot sign in or use existing tokens.
- `users.account_expires_at` is an optional UTC timestamp; a null value means no account expiration. An account expires at the specified instant. Updating it revokes old tokens, including when extending an expired account.
- Deploy migrations through `0010_account_expiry_revocation` before running the updated API on PostgreSQL. Existing user tokens without a session version are rejected, so users must sign in again. Existing inactive accounts are treated as suspended and require administrator reactivation, including accounts awaiting verification. SQLite startup applies the corresponding schema and trigger automatically.

Document compliance
- `/compliance/dashboard` reports accessible vehicles, drivers, document requirements, expiry and verification status. Vehicles and drivers are assessed independently; an assigned driver's documents do not determine vehicle status.
- Owners and admins configure requirements separately for each vehicle or driver and can create, edit, and apply reusable templates. A record without requirements is `not_configured`. Applying a template replaces that record's requirements.
- Each requirement specifies a document type, warning period in days, and whether expiry is required. Existing optional documents use a 30-day warning. A document expiring today is not yet expired. Verified documents in the warning period remain compliant until their expiry date. Summary counts can overlap: a document can be expiring and awaiting verification.
- Uploads and replacements start pending verification. Changing an expiry date resets verification. A required document with a missing expiry date is not compliant when expiry is required. Previously uploaded driver documents have no implicit verification and appear pending until reviewed.
- Driver document upload and list responses include `verification_status`. When legacy records contain multiple documents of the same type, the most recently uploaded document determines compliance.
- Reviews require the dashboard row's `revision`; a stale revision returns 409 and must be refreshed. Reviews record the reviewer user ID and UTC review time; rejections require a non-blank reason in `note`. Current details appear in the dashboard. New review events are available at `GET /compliance/documents/{kind}/{record_id}/history` under the same event-time depot rules as the audit centre; it returns 404 when no accessible reviews exist.
- `GET /compliance/audit/events` lists immutable application-level events for uploads, replacements, reviews, corrections, expiry corrections, requirement changes, and document removals. Filters are `vehicle_id`, `driver_id`, `depot_id`, `from_date`, `to_date`, and free-text `q`; dates are inclusive UTC dates. Results are ordered newest first, with `limit` (maximum 200) and `offset`. Corrections are appended using `POST /compliance/audit/events/{id}/corrections` with non-blank `reason` and `correction`; they do not alter the original event or the document's compliance status. Existing review-history rows lack trustworthy workspace and historical depot attribution and are not exposed in the new history; previously overwritten events and deleted files cannot be recovered.
- Owners and admins can view all audit events in their workspace. Other users, including managers and officers, can view an event only while assigned to one of the active depots recorded for that event. A driver assigned to multiple depots records all of them. Unassigned events are visible only to owners and admins. `GET /compliance/audit/depots` returns filterable depots, and `GET /compliance/audit/events/{id}/file` applies the same event-time scope. Event and evidence snapshots remain after record deletion or reassignment; `evidence_preserved` denotes a pre-existing file captured at the time of a later action, not an original upload event.
- Owners and admins can review workspace records. Managers, Compliance Officers, and Depot Supervisors can review only records in their assigned active depots; dashboard document rows expose `can_review` for the current user. Managers and Compliance Officers retain workspace-wide document management access. Ordinary users can view and upload documents for records in assigned active depots, but cannot review or edit existing metadata. Drivers can upload and view their own documents using their separate driver session.
- Owners and admins manage depots, user memberships, compliance roles, and record assignments through `/compliance-access`. Vehicles have at most one depot; drivers and users may belong to multiple depots. Managers and Compliance Officers have workspace-wide compliance access; Depot Supervisors and ordinary users are restricted to assigned active depots. Users without depot membership cannot access depot-scoped compliance records until assigned.
- Document access checks also apply to existing fleet-user driver document endpoints and legacy upload URLs. Existing fleet modules outside document compliance retain their existing permissions; these compliance roles do not make those modules read-only.
- Driver and vehicle uploads accept PDF files up to 10 MB. Replaced and deleted documents referenced by audit events are retained in the upload directory. Set `DOCUMENT_UPLOADS_DIR` to a private, persistent, writable directory; existing files must be copied there before switching. Without it, uploads use the backend's `uploads` directory. Fly config uses `/data/uploads` on its `/data` volume; Render's free service has no configured persistent disk. File signature checks are not malware scanning.
- Driver license profile dates and compliance document expiry dates are separate; setting one does not update the other. The dashboard does not automatically create alerts when compliance status changes.
- Deploy migrations through `0019_compliance_audit` before using the feature on PostgreSQL. SQLite startup creates the new tables and adds revision columns automatically. Existing records are not automatically assigned to depots or given document requirements.
- Run Alembic from the project root with the backend directory on `PYTHONPATH`, using `backend/alembic.ini`. Before migration, confirm the PostgreSQL driver and configured database, take a verified backup, and schedule downtime or coordinate concurrent writes.
