# SpendWise

Turn receipt photos into validated, categorized expense data.

[![CI](https://github.com/enrico01-ui/SpendWise/actions/workflows/ci.yml/badge.svg)](https://github.com/enrico01-ui/SpendWise/actions/workflows/ci.yml)
![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Python 3.11](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)

<!-- Demo GIF placeholder: add a short recording of the receipt review flow. -->

## Features

- Upload JPG and PNG receipts for asynchronous OCR processing.
- Review extracted merchant, date, total, and line items; correct fields before confirmation.
- Validate receipt fields and flag likely duplicates for a user decision.
- Categorize spending with built-in rules and user-managed categories.
- Explore spending analytics, manage monthly budgets, and export confirmed receipts as CSV.
- Use Tesseract by default, with optional PaddleOCR and model-based category strategies.

## Architecture

```mermaid
flowchart LR
    User[User] --> Web[React web app]
    Web -->|Same-origin /api/v1| API[Express API]
    API -->|Persist users, receipts, and analytics| DB[(PostgreSQL)]
    API -->|Save receipt images| Images[(Docker uploads volume)]
    API -->|Queue UPLOADED receipt| Worker[Async OCR worker in Express]
    Worker -->|Internal HTTP| OCR[FastAPI OCR service]
    OCR -->|Recognized fields and items| Worker
    Worker -->|Validate, check duplicates, update status| DB
    Web -->|Poll, correct, confirm| API
    API -->|Read confirmed receipts| DB
```

Uploads are acknowledged before OCR completes. The worker processes them
asynchronously; receipts move through `UPLOADED`, `PROCESSING`, and
`NEEDS_REVIEW` (or `FAILED`). After corrections and validation, the user confirms
a receipt as `CONFIRMED`.

## Tech stack

| Area | Technologies |
| --- | --- |
| Web | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Recharts, TanStack Query |
| API | Node.js 22, Express 5, TypeScript, Zod |
| Persistence | PostgreSQL 16, Prisma |
| Authentication | JWT access and refresh tokens, bcrypt |
| OCR and categorization | Python 3.11, FastAPI, OpenCV, Tesseract; optional PaddleOCR, scikit-learn, joblib |
| Tests | Vitest, Supertest, pytest |
| Local services | Docker Compose |
| Security and logging | Helmet, same-origin proxy, CSRF/origin checks, express-rate-limit, Pino |

## Quick start

### Prerequisites

- Git
- Docker Desktop with Docker Compose v2
- Node.js 22 and npm (for local API/web checks)
- Python 3.11 (for OCR tests)

### Start the app

```powershell
git clone https://github.com/enrico01-ui/SpendWise.git
cd SpendWise
Copy-Item .env.example .env
docker compose up --build -d
docker compose ps
```

On macOS, Linux, or Git Bash, use `cp .env.example .env` instead of
`Copy-Item`. The API is at <http://localhost:3000>, and the web app is at
<http://localhost:5173>. OCR is internal to the Compose network; check it with:

```sh
docker compose exec -T ocr python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health').read()"
```

Seed the built-in categories:

```sh
docker compose exec -T api npx prisma migrate deploy
docker compose exec -T api npm run seed
```

The API also applies migrations on startup; running this command explicitly
ensures the schema is ready before the seed runs.
This seeds categories only; no demo account or receipt images are included.
Register through the web app and upload a receipt to try the workflow.

### Run tests

API checks and the isolated end-to-end flow:

```sh
cd api
npm ci --include=optional
npx prisma generate
npm run check
npm run build
npm run test:e2e
cd ..
```

Web tests and build:

```sh
cd web
npm ci --include=optional
# Linux only; this matches CI's workaround for the lockfile's missing optional dependency.
npm install --no-save @rollup/rollup-linux-x64-gnu@4.68.3
npm test
npm run build
cd ..
```

Skip the Rollup install line on Windows and macOS.

OCR tests (PowerShell):

```powershell
cd ocr
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest
cd ..
```

On macOS/Linux, replace the `.venv\Scripts\python.exe` path with
`.venv/bin/python`.

### Run an evaluation

The checked-in JSON files are development reports, not a fresh OCR run. To
render a local preview from those reports without replacing the final
`docs/EVALUATION.md`, create a marked preview file and pass the report labels:

```sh
python -c "from pathlib import Path; Path('eval-results/quickstart-preview.md').write_text('# Evaluation preview\n\n<!-- BEGIN:tables -->\n<!-- END:tables -->\n', encoding='utf-8')"
python ocr/eval/report.py none p1-resize p2-grayscale p3-denoise p4-crop p5-deskew p6-threshold x2-p6-no-deskew x3-p6-no-crop x5-no-resize-no-crop parser-total parser-total-2 parser-date parser-merchant --document eval-results/quickstart-preview.md
```

The preview file is ignored by Git. A new OCR measurement requires the
separately supplied `data/ground_truth.csv` and `data/receipts/`; these local
evaluation assets are intentionally not included in a clean clone.

## Evaluation summary

The final Tesseract comparison reports `none` and `x5-no-resize-no-crop` side
by side:

| Preset | Engine | Dev report | Test report | Total dev | Total test | Date dev | Date test | Merchant dev | Merchant test |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | tesseract | tesseract-none | final-test-none | 36.7% | 20.0% | 40.0% | 30.0% | 46.2% | 20.0% |
| x5-no-resize-no-crop | tesseract | tesseract-x5 | final-test-x5 | 40.0% | 35.0% | 40.0% | 60.0% | 38.5% | 30.0% |

See [docs/EVALUATION.md](docs/EVALUATION.md) for the full metrics, methodology,
error analysis, and limitations.

## Decisions and trade-offs

- **Decision:** Run OCR as a separate FastAPI service. **Alternative:** Put OCR
  inside the Express API. **Reason:** The Python OCR stack can evolve and run
  independently from the TypeScript API. **Cost:** Another service to operate,
  plus an internal HTTP call and a dependency the API must handle being
  unavailable.
- **Decision:** Have the API worker poll the database for uploaded receipts
  without Redis. **Alternative:** Add Redis and a dedicated queue. **Reason:**
  Keep local setup and deployment simpler while still processing uploads
  asynchronously. **Cost:** Polling adds database work, and queue throughput
  and delivery controls are less capable than a dedicated broker.
- **Decision:** Flag likely duplicates rather than blocking them. **Alternative:**
  Reject suspected duplicates automatically. **Reason:** Legitimate purchases
  can look alike, so the user can keep or discard a flagged receipt. **Cost:**
  Users must review the warning, and an ignored warning can leave a duplicate
  in the records.
- **Decision:** Require review before a receipt can be confirmed. **Alternative:**
  Automatically confirm OCR results. **Reason:** Users can correct OCR and
  validation issues before receipts affect confirmed-spending views. **Cost:**
  Every receipt requires a manual review step.
- **Decision:** Require `--confirm-test` when running an evaluation on the test
  split. **Alternative:** Allow test runs with only `--split test`. **Reason:**
  Make evaluation on the held-out split an explicit choice and reduce
  accidental test runs. **Cost:** One extra CLI flag; this guard does not prove
  the split has never been used during development, as noted in
  [docs/EVALUATION.md](docs/EVALUATION.md).

## What failed or changed

During Quick Start verification against a fresh database, running the category
seed immediately after `docker compose up -d` failed because the API container
had not finished applying its migrations. I added an explicit
`npx prisma migrate deploy` step before the seed command and verified both
commands against an isolated Compose database.

## Project structure

```text
.
├── api/
│   ├── prisma/              # Schema, migrations, and category seed
│   ├── scripts/             # API utilities and e2e runner
│   ├── src/
│   │   └── modules/         # Auth, receipts, OCR worker, analytics, etc.
│   └── tests/e2e/           # Isolated receipt workflow test
├── web/
│   └── src/                 # React application
├── ocr/
│   ├── app/                 # FastAPI service, OCR, parsing, preprocessing
│   ├── configs/             # Preprocessing presets
│   ├── eval/                # Evaluation and report generation
│   ├── ml/                  # Optional category model training
│   └── tests/               # pytest suite
├── docs/                    # Specification, dataset, and evaluation docs
├── data/                    # Local-only receipt images and labels (gitignored)
├── eval-results/            # Saved evaluation reports
├── scripts/                 # Repository-level helper scripts
├── docker-compose.yml
└── docker-compose.override.yml
```

## Limitations and future work

- A clean clone contains no demo user or receipt data. The local evaluation
  dataset is intentionally kept outside version control.
- PaddleOCR is optional and is not installed in the default OCR image; enable
  the `paddle` Compose profile to use it.
- The `model` and `hybrid` category strategies are opt-in. The default is
  `rules`, and a trained category model is not bundled.
- The current evaluation uses a small test split; see the caveats in
  [docs/EVALUATION.md](docs/EVALUATION.md).
- The project has no `LICENSE` file yet. CORD's CC BY 4.0 terms apply to that
  dataset only, not to the SpendWise source code.

## License

No license for the SpendWise source code has been specified.
