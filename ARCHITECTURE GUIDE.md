# Architecture and Security Guide

Assessment date: 10 December 2026

## Executive assessment

The system has a workable company-isolation foundation, but it should not yet be
considered ready for sensitive multi-company production use.

Company records, drivers and trucks have company IDs, and the main driver and
truck endpoints filter by the signed-in user's company. The driver portal also
identifies the driver from their login token rather than trusting a driver ID
supplied by the browser.

However, isolation relies heavily on checks implemented separately in each
endpoint. Important gaps remain in role permissions, login security, company
verification, database safeguards and the platform-admin interface.

This assessment reviewed the current code and ran **16 targeted tests**, all
passing, against an isolated temporary database. It is a code-based assessment,
not a penetration test or a guarantee about a deployed environment.

## 1. How company registration works today

```mermaid
flowchart TD
    A[Company enters registration details] --> B[Backend validates email and password]
    B --> C[Create user account]
    C --> D[Create company record]
    D --> E[Link user to company and set role: owner]
    E --> F{Verification email delivered?}
    F -->|Yes| G[User enters verification code]
    G --> H[Account becomes active]
    F -->|No| I[Account becomes active without verification]
    H --> J[Owner signs in]
    I --> J
```

### What is working

- Each company registration creates a separate company record and links the
  registering user to it as the owner.
- Passwords are hashed.
- Company logins have an account lockout after repeated failed attempts.
- The backend, rather than the browser, assigns the company ID to new fleet
  records.

Source: [company registration](backend/app/routers/auth.py).

### What needs attention

1. **Email verification can be bypassed by delivery failure.** If email and
   webhook delivery both fail, the application activates the account anyway. A
   test explicitly confirms this behavior. An email address is therefore not
   guaranteed to be owned by the registrant.
2. **Registration is not business verification.** The system creates a
   workspace from a company name; no process was found that verifies that the
   registrant represents that business.
3. **Company names are globally unique.** This may block legitimate businesses
   with similar names. A company's internal ID should remain its identity;
   business-registration identifiers and names need a deliberate policy.
4. **No complete team invitation workflow was found.** Roles exist in the
   model, but no normal application flow was found for an owner to invite
   company administrators or managers.

**Recommendation:** Keep accounts pending when verification delivery fails;
provide a retry/support process. Add expiring, single-use verification codes
with attempt limits. Decide separately whether businesses require manual or
automated verification.

## 2. How trucks and drivers are enrolled

```mermaid
flowchart TD
    A[Company owner signs in] --> B[Create truck]
    B --> C[Backend stores truck with owner's company ID]
    C --> D[Create driver profile]
    D --> E{Truck selected?}
    E -->|Yes| F[Backend checks truck belongs to same company]
    E -->|No| G[Driver remains unassigned]
    F --> H[Driver saved with company ID]
    G --> H
    H --> I[Owner or company admin creates driver login]
    I --> J[Driver signs in to driver portal]
```

### Current behavior

- Creating a truck saves the authenticated user's `company_id` on the truck.
  See [create truck](backend/app/routers/trucks.py).
- Creating a driver similarly saves that company ID. If a truck is selected,
  the backend checks that the truck belongs to the same company. See
  [create driver](backend/app/routers/drivers.py).
- Creating the driver profile does **not** automatically create a driver login.
  The owner or company admin must set a username and password separately. See
  [driver access](backend/app/routers/driver_portal.py).
- Driver email, licence number and truck plate are globally unique in the
  current data model, not unique per company. This prevents duplicates, but may
  complicate transfers, rehiring and legitimate plate overlaps across
  jurisdictions.

### Assignment problems

- The browser checks whether a truck is already assigned, but the backend
  assignment path does not enforce that same exclusivity. Direct API requests
  or concurrent requests can bypass the browser check.
- The browser updates the driver assignment and truck status in **separate
  requests**. One can succeed while the other fails, leaving inconsistent
  information. See the [assignment workflow](frontend/src/AppPagesDrivers.jsx).
- Assigning a truck changes its status to `on_trip` in the UI even though an
  assignment and an active trip are different business concepts.

**Recommendation:** Decide whether one truck may have multiple assigned drivers.
Enforce that rule on the server and, where appropriate, in the database. Make
assignment changes transactional and record assignment history. Keep
"assigned" separate from "on trip".

## 3. How drivers are connected to the correct company

```mermaid
flowchart LR
    A[Driver username + password] --> B[Find driver access record]
    B --> C[Issue driver-specific signed token]
    C --> D[Token identifies driver]
    D --> E[Load driver record from database]
    E --> F[Read driver's company ID]
    F --> G[Scope company data and assigned truck]
    G --> H[Show driver dashboard]
```

The driver's company connection comes from the **driver database record**, not
from a company name entered at login. The dashboard checks the assigned truck
against that company scope. Driver tokens are also separated from ordinary
fleet-user tokens.

Positive safeguards include:

- A driver token cannot normally be used as a fleet-user token.
- Disabling a driver or replacing/removing their credentials invalidates their
  existing driver session.
- Dashboard data is filtered to the driver and, where relevant, their assigned
  vehicle.

See [driver authentication and dashboard scoping](backend/app/routers/driver_portal.py).

**Important gap:** Driver login has no equivalent rate limit or account lockout
in the reviewed route. Driver passwords also have a weaker minimum policy than
company passwords. Add rate limiting, monitoring and a secure driver
activation/reset process; avoid having an administrator permanently know a
driver's password.

## 4. How company admins see their own drivers

For an ordinary company account:

1. The browser requests the drivers list.
2. The backend verifies the bearer token and loads the user.
3. The drivers query filters by that user's `company_id`.
4. Opening a driver by ID repeats the company check.
5. The driver profile displays that driver's access settings, documents, trips
   and receipts, subject to the relevant endpoint's checks.

See [driver listing](backend/app/routers/drivers.py) and the
[driver profile](frontend/src/AppPagesDrivers.jsx).

**For the paths reviewed, Company A should not retrieve Company B's driver
simply by changing the driver ID.** The targeted tests cover several
cross-company access cases. That is encouraging, but it does not prove that
every endpoint and every deployment is isolated.

### Role-control weakness

Company roles include owner, admin, manager and user. But the standard driver
and truck CRUD endpoints largely require only a logged-in fleet user, not a
specific role. A low-privilege company member could therefore perform operations
such as editing or deleting company driver records through those endpoints, even
though managing driver credentials is restricted to owner/admin.

Sources: [driver operations](backend/app/routers/drivers.py) and
[credential permissions](backend/app/routers/driver_portal.py).

**Recommendation:** Define and enforce a permissions matrix in the backend,
for example, owner, company admin, dispatcher, read-only user and driver. The
UI should reflect those permissions, but hiding buttons must never be the
security boundary.

## 5. Platform admin versus company admin

These are currently different concepts:

| Account | Intended scope | Current behavior |
|---|---|---|
| Company owner/admin | One company | Uses the company fleet portal; driver credential and receipt review operations check owner/admin role. |
| Company member | One company | Can access the company's fleet records; many CRUD operations do not enforce role restrictions. |
| Platform admin | Multiple companies | Uses a separate global admin console controlled by `is_admin`. |
| Driver | Own driver portal | Uses a separate driver login and token. |

The platform admin console lets an admin select a company and retrieve its
drivers, trucks and other records. Its backend filters the selected records by
company ID and checks references on edits. See
[platform admin routes](backend/app/routers/admin.py).

### Important admin-display risk

The platform console does not protect its company-record requests against
out-of-order responses. If an admin switches companies quickly, an earlier
request can finish later and overwrite the records for the newly selected
company. On a request failure, old records can also remain in state.

That means the screen **could display one company's records under another
company's heading**. This was identified from the code and was not reproduced
in the browser. The backend still checks company ownership when editing, so this
finding is about misleading display and operational decisions, not proof that
the edit endpoint bypasses tenant checks.

Source: [admin record loading](frontend/src/AppAdminConsole.jsx).

**Fix:** Clear records on selection change, cancel or disregard stale requests,
tie displayed results to the selected company and resource, and close or lock
editing when the selection changes. Add a test with deliberately delayed
responses.

The platform admin console lists driver records, but it is **not the same
interface** as the company driver-detail page with its receipt viewer. A
platform-wide receipt-review workflow would need explicit design and
authorization.

## 6. Receipts and driver/truck attribution

```mermaid
flowchart TD
    A[Driver uploads receipt] --> B[Driver token identifies driver]
    B --> C[GPT-4o extracts fields when configured]
    C --> D[Driver reviews and corrects fields]
    D --> E[Receipt saved against driver ID]
    E --> F[Assigned truck used if present]
    F --> G[Company owner/admin opens driver profile]
    G --> H[Backend verifies company access]
    H --> I[Review receipt data and image]
```

### Current behavior and limitations

- The server gets the driver from the authenticated driver session.
- If the driver has an assigned truck, that truck is used. Otherwise, a typed
  truck number is matched within the driver's scope; an unmatched number can
  remain as text with **no truck ID**.
- The UI requires a successful extraction before submission, but the **backend
  still accepts a direct receipt submission without an extraction token**.
- JPEG/PNG bytes are saved; uploaded PDFs are rendered to PNG before storage.
  Therefore, the original PDF file is **not** retained as originally uploaded.
- Receipts have a driver ID and optional truck ID, but no direct company ID in
  the receipt model. Company access is currently derived through the driver.
  This makes future driver transfers and historical ownership more difficult
  to reason about.
- GPT-4o is an extraction aid, not a source of guaranteed truth. Missing or
  incorrect fields still require review. The previous session reported that a
  real scan could not be tested because the API key was not configured; that
  configuration was not re-tested for this assessment.

Sources: [receipt submission](backend/app/routers/receipts.py) and
[receipt model](backend/app/models/receipt.py).

**Recommendation:** Store immutable company ownership on receipts, preserve the
original uploaded file if that is the requirement, and define what happens when
no truck can be confidently matched. If extraction is mandatory, enforce that
on the backend, while retaining the driver's ability to correct extracted
values.

## 7. Priority security findings

| Priority | Finding | Action |
|---|---|---|
| **Critical if deployed with default secret** | A known default signing secret exists in configuration. If used in a deployment, signed tokens can be forged. The Render configuration generates a secret, but actual deployed secrets were not verified. | Fail startup in production when the secret is missing/default; rotate any exposed or default key and invalidate sessions. See [configuration](backend/app/core/config.py). |
| **High** | Company email verification fails open when delivery fails. | Keep the account inactive until verified; monitor delivery failures. |
| **High** | Several company CRUD routes do not enforce company roles. | Centralize backend authorization and test every operation for each role. |
| **High** | Driver login lacks rate limiting; verification/reset code endpoints also need attempt limits and expiry controls checked consistently. | Add shared, persistent rate limits, secure code expiry and monitoring. Do not rely solely on per-process memory or untrusted forwarded IP headers. |
| **High** | Global admin console can show stale company records after selection changes. | Bind requests and displayed results to the active company; test races and failures. |
| **High** | Same-company relationships rely mainly on application checks, not tenant-aware database constraints. | Add database constraints and audit existing data before enforcing them. |
| **High** | Startup creates or reactivates a shared demo account in all environments in the reviewed code. | Disable demo seeding in production and review/remove any deployed demo account. See [startup](backend/app/main.py). |
| **Medium-high** | Google sign-in sets an existing user active. This may undo a deliberate account deactivation. | Separate "email verified" from administrative suspension; never reactivate a suspended account during login. |
| **Medium-high** | Company access tokens are stored in browser local/session storage. A successful script injection could expose them. | Reduce XSS risk, apply a strong content security policy, and evaluate secure HttpOnly cookie sessions with CSRF protection. |
| **Medium-high** | Driver document uploads read the entire file and accept PDF based on filename or content type; neither proves it is a safe PDF. | Add size limits, content validation, malware scanning where appropriate, private storage and retention controls. |
| **Medium** | Password resets do not appear to revoke already issued company JWTs immediately. | Introduce session/version revocation and revoke sessions on password reset or account suspension. |

The [Render deployment configuration](render.yaml) uses a local SQLite database.
Production persistence, backups and recovery must be verified for the actual
host; a local application filesystem should not be assumed durable. Driver
documents are also stored on the application filesystem, so database
persistence alone is not enough.

## 8. Recommended target architecture

```mermaid
flowchart TD
    A[Browser or driver app] --> B[Authentication]
    B --> C[Load active identity and membership]
    C --> D[Authorization: role + action + company]
    D --> E[Tenant-scoped service]
    E --> F[Database with tenant-aware constraints]
    E --> G[Private document storage]
    E --> H[Audit log]
    H --> I[Monitoring and security alerts]
```

### Required invariants

1. **Every company-owned record has an unambiguous company owner.**
2. **The server derives the company from trusted membership**, never merely
   from a browser-supplied company ID.
3. **Every related record belongs to the same company**, for example, driver,
   truck, trip and receipt.
4. **Every request checks both company and permission.**
5. **Driver transfers preserve historical ownership** rather than silently
   moving old records to a new company.
6. **Platform access is exceptional and auditable**, with a clear reason and
   visible company context.
7. **Security controls fail closed**, especially email delivery, token
   configuration and authorization.

For a production database, PostgreSQL, explicit migrations, tenant-aware
unique/foreign-key constraints and consideration of row-level security are
recommended as an additional layer, not a replacement for application
authorization.

## 9. Delivery plan

### Phase 1 - Before onboarding real companies

- Fix the platform-admin stale-record issue.
- Enforce role permissions on all driver, truck and related endpoints.
- Fail closed on verification delivery failure.
- Secure driver login and verification/reset attempts.
- Remove production demo-account creation and reject default secrets.
- Establish durable database and document storage, backups and restore tests.
- Audit existing records for missing company IDs and cross-company references
  before adding constraints.

### Phase 2 - Correct ownership and operational workflows

- Add company-aware database constraints and receipt ownership.
- Make driver/truck assignments transactional and historical.
- Implement secure company-member invitations and driver activation.
- Add an immutable audit trail for access, assignment, credential changes,
  receipt reviews and platform-admin actions.
- Define driver transfers, duplicate identity rules, deactivation and data
  retention.

### Phase 3 - Ongoing assurance

- Add automated cross-company tests for **every** list, detail, create, update,
  delete, download and review endpoint.
- Test Company A versus Company B, two drivers in one company, individuals,
  suspended users, all roles, guessed IDs and concurrent requests.
- Test admin company switching with delayed and failed responses.
- Perform an independent security assessment and restore/disaster-recovery
  exercise before production launch.

### Working-tree note at assessment time

The repository reported several files as **unmerged in Git's index**, even
though no conflict markers were found in the inspected source. This needs
careful resolution before relying on a clean commit or deployment; the
assessment did not alter it.
