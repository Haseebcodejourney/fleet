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
  - Body: { latitude: float, longitude: float, speed_kph: float, heading_degrees: float, odometer_km: float, ignition_on: bool, recorded_at: ISO8601 }
  - Response: TelemetryEvent object persisted
- GET /telemetry/trucks/{truck_id}/history?limit=100
  - Response: list of TelemetryEvent objects (for map playback)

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

Notes
- Use `GET` polling or WebSocket for real-time alerts and telemetry map updates.
- For map display, use `telemetry_history` for playback and `alerts` for annotations.
- Respect `company_id` scoping: API returns company-scoped results for authenticated users.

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
- Drivers sign in at `/driver-login` using `POST /driver-portal/login`. Their separate bearer token can only access `GET /driver-portal/dashboard`, not fleet management endpoints. Resetting or revoking credentials invalidates existing driver sessions.
- The dashboard shows only the assigned vehicle, driver-specific or vehicle-wide alerts, open vehicle ELD faults, driver HOS, fuel, and service records. Missing data is shown as unavailable. HOS data depends on an ELD sync matching a unique driver name within the fleet; ambiguous names are withheld.
- Vehicle positions and ELD values are last-reported data, not a guarantee of current location or HOS compliance. Connect and sync an ELD provider to populate these fields.
