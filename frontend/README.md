# React + Vite

## Fleet maps

The fleet map and route planner use OpenStreetMap tiles. The fleet map falls back
to Esri's dark basemap if the primary tiles fail to load. Google Street View is
separate: to embed it in Fleet Manager, set `VITE_GOOGLE_MAPS_EMBED_API_KEY` in
`frontend/.env` and restart Vite. Restrict the browser key to your site's
referrers and enable the Maps Embed API.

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
pixels) automatically scans it with Tesseract and fills the vendor, total,
receipt date, expense type and truck number when readable. Selecting another
photo replaces the previous receipt's fields. Missing values stay blank; review
and correct the extracted details before submitting. Scan receipt again reruns
extraction and replaces the current suggestions.

Numeric dates default to day/month/year. Select Month/day/year (US) for US
receipts; this rescans the selected photo. ISO and English month-name dates are
also supported. Common currency labels, grouped numbers and totals on the next
line are supported, including Turkish TOPLAM/TARIH and spaced TOTAL labels.
Item counts, subtotal, tax, change and discounts are excluded from the total.
Conflicting totals/dates are left blank for manual review.

The backend needs Tesseract and English trained data, plus the Python packages
in backend/requirements.txt. The Dockerfile installs the engine and English data.
On Windows, add the Tesseract-OCR installation directory to your user PATH and
restart VS Code for new terminals to inherit it. The backend also checks the
standard Windows installation folders and accepts TESSERACT_CMD in the server
process environment. Verify installation with:

```powershell
tesseract --version
tesseract --list-langs
```

From backend, run the receipt regression tests using an isolated test database:

```powershell
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:DATABASE_URL = 'sqlite:///receipt-verification.db'
.\.venv\Scripts\python.exe -m pytest tests/test_receipt_ocr.py -q
```

Real-engine tests scan generated JPEG and PDF receipts through the extraction
API. These skip when Tesseract is unavailable; parser and error-handling tests
still run. The PDF renderer is pypdfium2; single-page PDFs are rendered locally
to bounded PNGs and stored as images so receipt review continues to work.
Encrypted, damaged and multipage PDFs are rejected. No external OCR service is used.

OCR uses word confidence, block/sparse layout retries and a local illumination
correction fallback. Recognition has a 30-second budget. Photos with no
identifiable total or date ask for a clearer image rather than suggesting
background handwriting. Always review suggestions: faded, crumpled or blurred
receipts can still require a retake or manual entry.

Verification on 8 December 2026: 42 OCR tests passed; frontend build passed.
A local real receipt PDF was also uploaded in the browser: vendor CHINA
PAZARLAMA LTD, amount 4104.00, date 2026-11-09, expense Other, no truck number.
The private receipt is not included in the repository. One previously failing
faint photo now yields its visible 120000.00 total; a heavily crumpled/dark photo
still requires a retake. Broader backend tests previously had four failures
in Truck model/response fields outside the receipt feature.
