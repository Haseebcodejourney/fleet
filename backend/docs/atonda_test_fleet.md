# Atonda Test Logistics seed

This workflow creates the fictional **Atonda Test Workspace** using existing application models only. It does not add schema fields, contact provider APIs, or use real credentials. All seeded evidence and operational records are synthetic test fixtures.

## Local setup

Run from `fleet\backend` with the backend dependencies and database configured:

1. Provide `FLEET_TEST_PASSWORD` from a local secret manager or the current shell environment. It must contain at least 14 characters. It is shared by the generated test accounts and is never written to output.
2. Provide `CREDENTIALS_ENCRYPTION_KEY` using the API's normal dedicated encryption-key configuration. The script encrypts a simulation-only marker for provider connections; it does not store a provider token.
3. Optionally set `DOCUMENT_UPLOADS_DIR` if the test database should use a separate uploads directory. Use the same setting for the API so evidence downloads resolve to the same files.

PowerShell examples:

```powershell
$securePassword = Read-Host "Local test account password" -AsSecureString
$passwordPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:FLEET_TEST_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPtr)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPtr)
}
# Set CREDENTIALS_ENCRYPTION_KEY from your local secret manager before running the script.
python .\scripts\seed_atonda_test_fleet.py
python .\scripts\seed_atonda_test_fleet.py --validate
python .\scripts\seed_atonda_test_fleet.py --simulate-once
python .\scripts\seed_atonda_test_fleet.py --simulate --ticks 5 --interval-seconds 1
python .\scripts\seed_atonda_test_fleet.py --reset
```

`--simulate` is bounded to 1–1,440 one-minute ticks. Its default interval is 60 seconds. A normal seed is idempotent: if the named workspace already exists, it makes no changes. Reset deletes only rows belonging to that exact workspace and its synthetic evidence files; run the seed again after reset to recreate it.

If seeding fails, inspect the database and evidence directory before retrying. Some ingestion steps commit independently, so a failed run may leave partial test data; the seed does not automatically delete a workspace or existing evidence on failure.

The script prints counts and fixture status, but never prints the test password, encryption key, or provider credentials. Keep all test credentials local and do not use production account passwords.

## Generated test accounts

All accounts use the environment-provided test password:

- `owner@atonda-test.example.com`
- `admin-01@atonda-test.example.com`, `admin-02@atonda-test.example.com`
- `manager-01@atonda-test.example.com` through `manager-03@atonda-test.example.com`
- `officer-01@atonda-test.example.com` through `officer-03@atonda-test.example.com`
- `supervisor-01@atonda-test.example.com` through `supervisor-03@atonda-test.example.com`
- `executive-01@atonda-test.example.com` through `executive-03@atonda-test.example.com`
- `auditor-01@atonda-test.example.com`, `auditor-02@atonda-test.example.com`
- `auditor-manager@atonda-test.example.com` (Manager fleet role plus time-limited Auditor compliance role)
- Driver portal usernames `atonda-driver-001` through `atonda-driver-030`

Auditor access expires 30, 60, and 90 days after seeding. The account is fictional and the `.example.com` addresses are reserved examples, not mailboxes.

## Seed contents

The validation command reports source counts for the workspace. The initial fixture contains 3 depots; 25 vehicles; 30 drivers and driver-portal accounts; 40 trips and routes; simulated mappings for Samsara, Motive, RockELD, and Geotab; telemetry and ELD/HOS records; compliance requirements, evidence, and audit history; geofences; alerts; maintenance records and schedules; IFTA-shaped rows; and fuel receipts.

The vehicle compliance fixture categories are 10 compliant, 4 missing, 3 expired, 3 expiring soon, 3 awaiting review, and 2 not configured. Driver categories are 12, 5, 4, 4, 3, and 2 respectively. The dashboard/report engine computes displayed statuses from the seeded records. Its current record-level summary treats verified documents that are expiring soon as compliant while also counting them in the expiring-soon document metric, so those two displayed aggregates can overlap.

Compliance evidence files are small synthetic PDFs. Seeded `verified`/`rejected` values are explicitly marked as synthetic historical review fixtures in audit history; the seed does not call an upload or review endpoint. Documents uploaded later through the application retain the normal pending-review state. Receipt images are synthetic test payloads, not photographs.

Provider accounts appear connected only to exercise mapping, status, and ingestion screens. Their labels and auth method explicitly identify them as simulators; the encrypted value is a non-credential marker. Seed and simulation use the existing ELD normalization/upsert service but do not perform live provider sync. This is not live-provider verification.

The HOS profile defaults to `ZW_TEST_8_12_48`; `GENERIC_TEST_10_14_60` can be selected with `--hos-profile`. Both are simulation-only test profiles, not legal rules. The data does not claim Zimbabwe or another jurisdiction's operational/legal compliance.

## Existing-schema limitations

No schema changes were made. Current models cannot store dedicated company country/currency/timezone, depot code, vehicle inventory number/type/fuel, or trip distance. Depot coordinates are represented only by geofences. `FleetRoute.distance_miles` stores the route estimate (rounded to whole miles), but `Trip` has no distance field. The IFTA-shaped model uses miles, gallons, and per-gallon tax rates; the `ZW-TEST-*` rows are synthetic and not valid tax filings. These missing attributes are documented rather than encoded into unrelated fields.
