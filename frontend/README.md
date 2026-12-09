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
