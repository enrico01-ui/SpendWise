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

### Configure and start the demo

The production-style Compose stack builds a static web app, proxies `/api` on
the same origin, and seeds the demo account and synthetic receipts at API
startup. Copy the example environment file, then replace `JWT_SECRET` with a
fresh random value before using the stack outside a local demo:

```powershell
git clone https://github.com/enrico01-ui/SpendWise.git
cd SpendWise
Copy-Item .env.example .env
docker compose -f docker-compose.prod.yml up --build -d
docker compose -f docker-compose.prod.yml ps
```

On macOS, Linux, or Git Bash, use `cp .env.example .env` instead of
`Copy-Item`. The web app is at <http://localhost:8080>; API, OCR, and database
ports are not published to the host. Log in with:

- **Email:** `demo@spendwise.local`
- **Password:** `SpendWiseDemoOnly!` (demo only; never use for real receipts)

The seed creates 15 clearly synthetic confirmed receipts across the current and
previous two months, plus sample budgets. On API startup it upserts those
synthetic records without deleting other receipts or touching other users'
data. You can run it again manually:

```sh
docker compose -f docker-compose.prod.yml exec api npm run seed:demo
```

For an HTTPS deployment, terminate TLS in front of the web service, set
`APP_ORIGIN` to the exact public `https://` origin, and set
`COOKIE_SECURE=true`. The API rejects an HTTPS origin with insecure cookies.

### Environment variables

Every setting below is defined and commented in `.env.example`. The production
Compose file requires its configuration variables rather than supplying
Compose defaults.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER` | PostgreSQL account name. |
| `POSTGRES_PASSWORD` | PostgreSQL password; the example value is for local demo use only. |
| `POSTGRES_DB` | PostgreSQL database name. |
| `DATABASE_URL` | API connection URL; keep its credentials and database aligned with the three PostgreSQL values above. |
| `DEMO_PASSWORD` | Password for the public demo account; use only with synthetic demo data. |
| `JWT_SECRET` | Random signing key of at least 32 characters; generate a new value for every deployment. |
| `APP_ORIGIN` | Exact browser origin, without a path; use the public HTTPS origin in production. |
| `COOKIE_SECURE` | Set `true` behind HTTPS; the local HTTP demo uses `false`. |
| `WEB_PORT` | Host port that exposes the web app; API, OCR, and PostgreSQL are never published. |
| `NODE_ENV` | Must remain `production` for this Compose file. |
| `API_PORT` | Internal API port; keep at `3000` to match the healthcheck and Nginx proxy. |
| `UPLOAD_DIR` | API upload path; keep `uploads` to match the persistent named volume. |
| `OCR_PORT` | Internal OCR service port; keep it aligned with `OCR_URL`. |
| `OCR_URL` | API-to-OCR internal service URL, normally `http://ocr:8000`. |
| `OCR_DEFAULT_ENGINE` | Engine used for uploaded receipts; `tesseract` is the included default. |
| `OCR_PREPROCESS_CONFIG` | JSON object configuring OCR preprocessing; `{}` leaves the preset unchanged. |
| `WORKER_ENABLED` | Enables asynchronous receipt processing; must be `true` for the app. |
| `CATEGORY_STRATEGY` | Receipt categorization strategy: `rules`, `model`, or `hybrid`. |
| `WORKER_POLL_MS` | Delay between worker polls, in milliseconds. |
| `WORKER_RECOVERY_INTERVAL_MS` | Interval for recovering stuck jobs, in milliseconds. |
| `WORKER_STUCK_AFTER_MS` | Age after which a processing job is considered stuck, in milliseconds. |
| `WORKER_MAX_ATTEMPTS` | Maximum OCR attempts per receipt. |
| `WORKER_RETRY_BASE_MS` | Base delay before a failed OCR retry, in milliseconds. |
| `WORKER_RETRY_FACTOR` | Multiplier used to increase retry delays. |
| `AUTH_RATE_LIMIT_WINDOW_MS` | Authentication rate-limit window, in milliseconds. |
| `AUTH_LOGIN_REGISTER_LIMIT` | Maximum login and registration requests per window. |
| `AUTH_REFRESH_LIMIT` | Maximum refresh requests per window. |
| `LOG_LEVEL` | Pino log level, such as `info` or `warn`. |
| `API_HOST_PORT` | Development Compose API port only; the production Compose stack ignores it. |
| `VITE_API_URL` | Web API path; keep `/api/v1` so the browser uses the same origin. |
| `API_PROXY_TARGET` | Development Vite proxy target; production uses the web container's Nginx proxy. |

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

- Quick Start verification found that category seeding could run before Prisma
  migrations finished on a fresh database. The verification commands now apply
  migrations explicitly before seeding and are tested against an isolated
  Compose database.
- An OCR ablation initially attributed the preprocessing gain to adaptive
  thresholding. Re-running the experiment after a border-mode fix showed that
  the apparent gain was mostly compensating for a deskew bug; the final README
  reports the corrected experiment and keeps `none` as the default.
- The initial test split for the own receipts was contaminated after parser test
  cases were built from receipts in that split. The split was changed and the
  experiment history is documented rather than rewritten.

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

- A clean clone contains no evaluation dataset; the local receipt images and
  ground truth are intentionally outside version control. Startup creates
  synthetic demo records and a public demo account for local or production-style
  demo use.
- PaddleOCR is optional and is not installed in the default OCR image; enable
  the `paddle` Compose profile to use it.
- The `model` and `hybrid` category strategies are opt-in. The default is
  `rules`, and a trained category model is not bundled.
- The current evaluation uses a small test split; see the caveats in
  [docs/EVALUATION.md](docs/EVALUATION.md).
- CORD's CC BY 4.0 terms apply to that dataset only, not to the SpendWise source
  code.

## License

SpendWise source code is licensed under the [MIT License](LICENSE).
CORD remains subject to its separate CC BY 4.0 license.
