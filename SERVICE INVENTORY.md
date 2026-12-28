# Platform Service Inventory

Assessment: 23 December 2026. Configuration and service availability can change.

## Verification

The local frontend and backend responded successfully. An isolated run of
61 backend tests produced **60 passes and one failure**: an unauthorized
contact-inquiry request returned HTTP 401 instead of the test's expected 403.

These checks do not prove that every screen, workflow, or external integration
works end to end.

## Fleet management

| Service | Description |
| --- | --- |
| Company accounts | Registration, login, password reset, and company workspaces. |
| Vehicle management | Add, edit, and view trucks, vehicle details, and assignments. |
| Driver management | Manage driver profiles, licenses, contact details, and truck assignments. |
| Driver documents | Upload, view, and download documents and track expiry dates. |
| Trips | Create and manage trips, assign vehicles and drivers, and provide instructions. |
| Maintenance | Record vehicle service and create schedules. Due checks can generate alerts. |
| Alerts | View and acknowledge fleet alerts, including geofence and maintenance alerts. |
| Geofences | Define geographical areas and evaluate vehicle breaches. |
| Telemetry | Receive position and movement updates and retrieve vehicle location history. |
| Fleet history and spending | View historical fleet information and vehicle spending summaries. |
| IFTA | Manage fuel-tax records and view available mileage reports. |
| Compliance | View driver license and document information alongside available fleet compliance data. |

Backend tests cover selected workflows involving drivers, trips, telemetry,
geofences, alerts, maintenance, company isolation, and reporting. They do not
verify every possible operation.

## Driver services

The separate driver portal provides:

- Driver login and profile.
- Assigned vehicle and trip information.
- Document viewing and downloads.
- Hours of service, alerts, fuel, and maintenance information when data is available.
- Receipt submission and company review.

Driver access, trip privacy, and receipt review have automated test coverage.
Receipt scanning requires OpenAI configuration, which was not set in the local
configuration at the time of this assessment.

## ELD, safety, and reporting

The platform implements connections for Samsara, Motive, RockELD, Geotab,
other compatible providers, and a sandbox feed. Depending on the provider and
data supplied, screens can display GPS, hours of service, diagnostics, fault
codes, inspections, safety events, and IFTA mileage.

Integration workflows have tests using mocked providers, but no live provider
connection was verified during this assessment. RockELD's Terminal credentials
were not set locally. The sandbox uses simulated data.

## Other services

- **Platform administration:** Company records, accounts, driver access, and
  receipts for authorized platform administrators.
- **Contact form:** Saves inquiries for an administrator to retrieve; it does
  not send an email notification.
- **Privacy policy:** Public page and policy metadata endpoint.
- **Website chatbot:** Answers predefined site and fleet-data questions; it is
  not a general-purpose AI assistant.
- **Language options:** English, French, and Spanish.
- **Map display:** OpenStreetMap-based fleet maps. Actual positions depend on
  received data.

## Limitations and services not yet verified

- **Route schedule:** Displays demo data, not the company's real route schedule.
- **Route planner:** The displayed optimization and estimates are illustrative;
  it does not calculate an optimized route.
- **Cameras:** Placeholder only; no live camera integration.
- **Google sign-in, email delivery, weather, and AI receipt scanning:** Local
  configuration was not set, so these could not be confirmed as operational.
- **Billing, subscriptions, invoices, and payments:** Not implemented.

See the [API contract](backend/docs/api_contract.md) for additional feature
details and limitations. The [architecture guide](ARCHITECTURE%20GUIDE.md)
records security and production-readiness concerns; some findings may need
rechecking against the current code.
