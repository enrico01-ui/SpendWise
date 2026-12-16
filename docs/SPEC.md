# SpendWise Specification

## Architecture

SpendWise turns receipt photos into validated, categorized expense data.

Flow:

1. Upload a receipt image.
2. Express saves the image and creates a `Receipt` with status `UPLOADED`.
3. A worker calls the internal FastAPI OCR service.
4. Express validates the OCR result and checks for duplicates.
5. A receipt enters `NEEDS_REVIEW` for user correction.
6. The user confirms the receipt as `CONFIRMED`.
7. Confirmed receipts are available to analytics.

Services communicate as follows:

- React and Express use the public `/api/v1` HTTP contract.
- Browser requests use same-origin proxies: Vite proxies `/api` in development and the web container proxies API traffic in Docker. CORS is disabled.
- Express is the only public application API and manages authentication, receipts, categories, analytics, budgets, and exports.
- Express calls FastAPI only over the internal Docker network.
- PostgreSQL is the persistent database.
- Receipt images are stored in a Docker volume.
- An upload is acknowledged immediately and processed asynchronously through receipt status polling.

## Architecture (api)

The Express API uses a module-based layout under `api/src`:

```text
src/
  app.ts
  server.ts
  config/env.ts
  database/prisma.ts
  common/
  modules/
    auth/
    receipts/
    duplicates/
    categories/
    analytics/
    budgets/
    export/
    validation/
    ocr-worker/
    health/
```

- `app.ts` exports `createApp()` and has no listen call or import-time side effects.
- `server.ts` creates the app, listens on the configured port, and shuts down gracefully.
- `config/env.ts` is the only file that reads `process.env`. It validates startup configuration with Zod and exports a typed readonly environment object.
- `database/prisma.ts` owns the Prisma client.
- `common/` contains shared errors, middleware, logging, and Express types.
- Each module owns its routes, controller, service, schemas, tests, and constants.

Rules:

- Routes only wire paths, middleware, and controller methods.
- Controllers read already-validated input, call exactly one service method, and set status and body.
- Controllers contain no Prisma calls, business logic, validation, or `try/catch`.
- Services hold business logic and Prisma access. They never import Express types or receive `req` or `res`; they receive plain values such as `userId` and DTOs.
- Zod schemas live in `<module>.schemas.ts`. Schemas infer and export DTO types. Normalization belongs in schemas, not routes or controllers.
- Configuration is read only through `config/env.ts`.
- Application errors use `AppError` subclasses and a global error handler.
- Express 5 forwards rejected promises, so routes and controllers must not use `asyncHandler`.

## Tech stack

| Component | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind, ShadCN, Recharts, TanStack Query |
| Public API | Node.js, Express, TypeScript, Prisma |
| Database | PostgreSQL |
| Authentication | JWT access and refresh tokens, bcrypt |
| OCR service | Python 3.11, FastAPI, OpenCV, Tesseract, PaddleOCR, scikit-learn, joblib |
| Infrastructure | Docker Compose |
| HTTP security | Helmet, same-origin proxy design, CSRF header and origin checks, express-rate-limit |
| Logging | Pino and pino-http |
| API tests | Vitest and Supertest |
| OCR tests | pytest |

Money is stored and returned as integer rupiah. API dates use ISO strings.

## Database schema

The Prisma schema is the source of truth. It currently defines eight models:

- `User`
- `RefreshToken`
- `Category`
- `Receipt`
- `ReceiptItem`
- `OcrRun`
- `Correction`
- `Budget`

The following schema must match `api/prisma/schema.prisma` exactly:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  USER
  ADMIN
}

enum ReceiptStatus {
  UPLOADED
  PROCESSING
  NEEDS_REVIEW
  CONFIRMED
  FAILED
}

model User {
  id           String     @id @default(uuid())
  email        String     @unique
  passwordHash String
  name         String
  role         Role       @default(USER)
  createdAt    DateTime   @default(now())
  receipts     Receipt[]
  categories   Category[]
  budgets      Budget[]
  refreshTokens RefreshToken[]
}

model RefreshToken {
  id        String    @id @default(uuid())
  userId    String
  tokenHash String    @unique
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime  @default(now())
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}

model Category {
  id       Int           @id @default(autoincrement())
  userId   String?
  name     String
  keywords String[]
  user     User?         @relation(fields: [userId], references: [id])
  receipts Receipt[]
  items    ReceiptItem[]
  budgets  Budget[]
  @@unique([userId, name])
}

model Receipt {
  id            String        @id @default(uuid())
  userId        String
  imagePath     String
  imageHash     String?
  status        ReceiptStatus @default(UPLOADED)
  processingAttempts Int       @default(0)
  nextAttemptAt DateTime?
  lastError     String?
  processingOverride Json?
  merchantName  String?
  purchaseDate  DateTime?     @db.Date
  totalAmount   Int?
  categoryId    Int?
  ocrConfidence Float?
  rawText       String?
  duplicateOfId String?
  duplicateReviewedAt DateTime?
  confirmedAt   DateTime?
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
  user          User          @relation(fields: [userId], references: [id])
  category      Category?     @relation(fields: [categoryId], references: [id])
  duplicateOf   Receipt?      @relation("Duplicate", fields: [duplicateOfId], references: [id])
  duplicates    Receipt[]     @relation("Duplicate")
  items         ReceiptItem[]
  ocrRuns       OcrRun[]
  corrections   Correction[]
  @@index([userId, purchaseDate(sort: Desc)])
  @@index([userId, status])
  @@index([imageHash])
}

model ReceiptItem {
  id         String    @id @default(uuid())
  receiptId  String
  name       String
  qty        Float     @default(1)
  unitPrice  Int?
  lineTotal  Int
  categoryId Int?
  receipt    Receipt   @relation(fields: [receiptId], references: [id], onDelete: Cascade)
  category   Category? @relation(fields: [categoryId], references: [id])
  @@index([receiptId])
}

model OcrRun {
  id               String   @id @default(uuid())
  receiptId        String
  engine           String
  preprocessConfig Json
  rawText          String
  fields           Json
  durationMs       Int
  createdAt        DateTime @default(now())
  receipt          Receipt  @relation(fields: [receiptId], references: [id], onDelete: Cascade)
  @@index([receiptId])
}

model Correction {
  id             String   @id @default(uuid())
  receiptId      String
  field          String
  ocrValue       String?
  correctedValue String
  createdAt      DateTime @default(now())
  receipt        Receipt  @relation(fields: [receiptId], references: [id], onDelete: Cascade)
  @@index([receiptId])
}

model Budget {
  id          String   @id @default(uuid())
  userId      String
  categoryId  Int
  month       DateTime @db.Date
  limitAmount Int
  user        User     @relation(fields: [userId], references: [id])
  category    Category @relation(fields: [categoryId], references: [id])
  @@unique([userId, categoryId, month])
}
```

PostgreSQL additionally requires:

- The `pg_trgm` extension.
- A GIN trigram index on `Receipt.merchantName` for fuzzy matching.
- No unique constraint for visually or textually similar receipts.

Duplicates are indicated through `duplicateOfId`; two valid purchases on the same day remain separate receipts.
Duplicate reasons are computed when a receipt is read and are not persisted.
`duplicateReviewedAt` records when a user keeps a suspected duplicate. Matching
thresholds live in `api/src/modules/duplicates/duplicates.config.ts`; the rule
and its evaluation are documented in `docs/DUPLICATE_DECISION.md`.

## Express API

Express routes use the `/api/v1` prefix. `/health` is a root-level health endpoint. Routes listed below are relative to `/api/v1` unless otherwise noted.

| Method | Path | Function | Success response |
| --- | --- | --- | --- |
| POST | `/auth/register` | Register an account | `201` |
| POST | `/auth/login` | Log in and return tokens | `200` |
| POST | `/auth/refresh` | Rotate a refresh token | `200` |
| GET | `/auth/me` | Get the authenticated profile | `200` |
| POST | `/receipts` | Upload a JPG or PNG, maximum 10 MB | `202 {id,status}` |
| GET | `/receipts` | List receipts with filters and pagination | `200` |
| GET | `/receipts/:id` | Get receipt fields, items, warnings, and duplicate information | `200` |
| GET | `/receipts/:id/image` | Get the original image; `?processed=true` gets the processed image | `200` |
| PATCH | `/receipts/:id` | Correct receipt fields and record corrections | `200` |
| PUT | `/receipts/:id/items` | Replace the full item list | `200` |
| POST | `/receipts/:id/confirm` | Confirm a receipt if validation passes | `200` |
| POST | `/receipts/:id/reprocess` | Re-run OCR with an engine or preprocessing options | `202` |
| POST | `/receipts/:id/resolve-duplicate` | Apply `{action:"keep"\|"discard"}` | `200` |
| DELETE | `/receipts/:id` | Delete a receipt and its image files | `204` |
| GET | `/categories` | List default and user categories | `200` |
| POST | `/categories` | Create a category with keywords | `201` |
| PATCH | `/categories/:id` | Update category name or keywords | `200` |
| DELETE | `/categories/:id` | Delete a user category | `204` |
| GET | `/analytics/summary` | Return totals and monthly averages | `200` |
| GET | `/analytics/by-category` | Return spending per category for a date range | `200` |
| GET | `/analytics/trend` | Return a weekly or monthly time series | `200` |
| GET | `/analytics/top-merchants` | Return merchants with the highest spending | `200` |
| GET | `/budgets` | Return budgets and realized spending for a month | `200` |
| PUT | `/budgets` | Set a category budget | `200` |
| GET | `/export/receipts.csv` | Export confirmed receipts | `200` |
| GET | `/health` | Health check | `200 {status:"ok"}` |
| GET | `/health/ready` | Database readiness check | `200 {status:"ready"}` or `503` |

### Analytics

All analytics endpoints require authentication and include only the current
user's `CONFIRMED` receipts with a `purchaseDate`. Date ranges are inclusive,
and dates/months are interpreted in UTC.

- `GET /analytics/summary?month=YYYY-MM` defaults to the current UTC month.
  Returns `{month,totalAmount,receiptCount,averageAmount,change}`, where
  `change` is `{amount,percentage}` compared with the previous month.
  Amounts and averages are integer rupiah; the average is rounded to the
  nearest rupiah. `percentage` is `null` when the previous month's total is 0.
- `GET /analytics/by-category?from=YYYY-MM-DD&to=YYYY-MM-DD` returns
  `{categoryId,categoryName,totalAmount,receiptCount}` rows, ordered by spending
  descending. Both dates are required; uncategorized receipts use null category
  fields.
- `GET /analytics/trend?granularity=week|month&from=YYYY-MM-DD&to=YYYY-MM-DD`
  returns `{granularity,periods}`, with each period shaped as
  `{period,totalAmount,receiptCount}`. Periods without receipts are included
  with zero totals; weekly periods start on Monday.
- `GET /analytics/top-merchants?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=10`
  returns `{merchantName,totalAmount,receiptCount}` rows ordered by spending
  descending. `limit` defaults to 10.

Invalid analytics query parameters and reversed date ranges return HTTP `422`
in the standard error format.

### Receipt CSV export

`GET /export/receipts.csv?from=YYYY-MM-DD&to=YYYY-MM-DD` requires
authentication and a valid inclusive UTC date range. It streams the current
user's `CONFIRMED` receipts as one row per item, with columns for receipt ID,
date, merchant, item category (falling back to the receipt category), item,
quantity, unit price, line total, and receipt total. Receipts without items
produce no data rows. The CSV uses CRLF row endings, RFC-style quoting, and a
UTF-8 BOM. Cells beginning with `=`, `+`, `-`, or `@` are prefixed with an
apostrophe to prevent spreadsheet formula execution.

The receipts list's Export CSV button uses the active date range, or defaults
to the current UTC month-to-date when no range is selected.

### Budgets

Both budget endpoints require authentication. Month values use UTC calendar
months.

- `GET /budgets?month=YYYY-MM` returns an array with one row per budget saved
  for the authenticated user and month:
  `{categoryId,categoryName,month,limitAmount,spent,remaining}`.
- `spent` is the sum of `totalAmount` for that user's `CONFIRMED` receipts with
  the same receipt-level category and a `purchaseDate` inside the month.
  `remaining` is `limitAmount - spent` and may be negative.
- `PUT /budgets` accepts
  `{"budgets":[{"categoryId","month","limitAmount"}]}` and returns the
  upserted rows as `{categoryId,categoryName,month,limitAmount}`. Amounts are
  non-negative integer rupiah. Categories must be defaults or owned by the
  authenticated user. Each user/category/month pair is upserted; omitted
  budgets are not deleted.
- Invalid months return HTTP `422`. Invalid request bodies return HTTP `400`.

The dashboard displays each budget's spent amount and remaining limit. Usage
below 80% is neutral, from 80% through 100% is warning, and above 100% is
critical. The edit dialog saves limits for the selected dashboard month.

Receipt review request bodies:

- `PATCH /receipts/:id` accepts only `merchantName`, `purchaseDate`,
  `totalAmount`, and `categoryId`. Each changed field records a `Correction`,
  using the latest OCR field value when present or the previous receipt value
  otherwise. Only `NEEDS_REVIEW` and `FAILED` receipts can be edited.
- `PUT /receipts/:id/items` accepts
  `{"items":[{"name","qty","unitPrice","lineTotal","categoryId"}]}` and replaces
  the complete item list atomically. `lineTotal` must be a non-negative integer.
- `POST /receipts/:id/confirm` has no body. Validation errors block confirmation
  with HTTP `422` and are returned in `error.details.warnings`.
- `POST /receipts/:id/reprocess` accepts optional `engine` and `preprocess`
  overrides. It resets the receipt to `UPLOADED`; the worker uses these
  overrides on its next successful processing run and preserves prior
  `OcrRun` records.
- `GET /receipts/:id` includes the latest OCR run as
  `latestOcr: {engine, fields, durationMs}` or `null`; `duplicateOf` is
  `null` or `{id, merchantName, purchaseDate, totalAmount, reason}`.
- `POST /receipts/:id/resolve-duplicate` accepts `{"action":"keep"}` to clear
  the duplicate link and mark the receipt reviewed, or
  `{"action":"discard"}` to delete the receipt and its image files. Both
  actions are scoped to the authenticated user and return `200`.

Auth request bodies:

- Register: `{"email","password","name"}`
- Login: `{"email","password"}`

Category request and behavior:

- `GET /categories` returns an array containing default categories
  (`userId: null`) and only the authenticated user's categories.
- `POST /categories` accepts `{"name","keywords"}`; `keywords` may be omitted
  and defaults to an empty array. `PATCH /categories/:id` accepts either or
  both fields and rejects an empty body.
- Category names and keywords are trimmed. Keyword matching is
  case-insensitive substring matching against merchant and item names.
- Receipt categorization uses the category with the greatest sum of matched
  item `lineTotal` values. A tie is resolved by the lowest category ID. If no
  item matches, a merchant match is used; otherwise the category named
  `Lainnya` is used. The result's `score` is the matched-item total (zero for
  merchant-only or fallback matches), and `matchedKeywords` lists the unique
  matched keywords for the selected category.
- Each matching receipt item receives its matched category. The worker only
  sets an automatic receipt category when no category has already been
  selected.
- `CATEGORY_STRATEGY` accepts `rules`, `model`, or `hybrid` and defaults to
  `rules`. With `model`, the worker asks the internal OCR service to classify
  each item and, only when no item matches, the merchant name. With `hybrid`,
  keyword rules are tried first for each item or merchant, and the model is
  called only when the rules return `Lainnya`. Predictions map only to default
  categories; unavailable (including HTTP 503), invalid, or unmapped
  predictions fall back to the rules result for that text. Existing receipt
  category aggregation and tie-breaking remain unchanged.
- Users may update and delete only their own categories; default categories
  cannot be changed through the API. Deleting a category clears its category
  reference from receipts and items. A category referenced by a budget cannot
  be deleted and returns `409 CATEGORY_IN_USE`.
- Default categories and their editable keyword lists are in
  `api/prisma/seed/categories.ts`. Seeding is idempotent, runs when the API
  starts in development, and can be run with `npm run seed` from `api/`.
- Refresh: no request body

Register and login set `refresh_token` as an HttpOnly, SameSite=Strict cookie and return:

```json
{"user":{},"accessToken":"..."}
```

The refresh cookie is scoped to `Path=/api/v1/auth` and has a Max-Age equal to the refresh-token TTL. It is Secure in production or when `COOKIE_SECURE=true`. Refresh reads only the cookie, rotates it, and returns the same access-token/user JSON shape. Logout is `POST /api/v1/auth/logout`, is idempotent, revokes the cookie token, and clears the cookie.

Refresh and logout require `X-Requested-With: fetch`. If `Origin` is present, it must equal `APP_ORIGIN`.

- Access tokens are JWTs valid for 15 minutes.
- Refresh tokens are random 256-bit values stored only as SHA-256 hashes.
- Refresh tokens are valid for 7 days and rotate on every refresh.
- Reusing a revoked refresh token revokes every refresh token belonging to that user.
- Protected endpoints require `Authorization: Bearer <accessToken>`.
- `GET /auth/me` returns `{"user":{}}`.

Error format:

```json
{
  "requestId": "uuid",
  "error": {
    "code": "ERROR_CODE",
    "message": "Safe public message",
    "details": {}
  }
}
```

The global error handler is the only place that formats errors. It handles `AppError`, Zod validation, Multer upload errors, and Prisma known errors. Unexpected errors produce a generic 500 response and are logged with the request ID.

HTTP hardening:

- Helmet sets security headers and Express disables the `x-powered-by` header.
- JSON request bodies are limited to 100 KB.
- CORS is intentionally disabled. The browser reaches Express through the Vite development proxy or the web-container proxy, keeping the browser and API on one origin.
- Login and registration share a bucket limited to 10 requests per 15 minutes per IP by default. Refresh has a separate bucket with the same default window.
- Limits and the window are configurable through `AUTH_LOGIN_REGISTER_LIMIT`, `AUTH_REFRESH_LIMIT`, and `AUTH_RATE_LIMIT_WINDOW_MS`.
- Auth endpoints return HTTP 429 in the standard error format when limited.
- The default rate-limit store is in-memory and process-local. A shared store is required when multiple API instances run.
- Pino logs HTTP requests and application errors. Authorization and password fields are redacted, and request logs include the request ID.
- `LOG_LEVEL` controls Pino logging.

## FastAPI internal API

FastAPI is reachable only through the internal Docker network and is called by Express.

| Method | Path | Function |
| --- | --- | --- |
| POST | `/ocr/extract` | Extract raw text and fields from an image |
| POST | `/ocr/preprocess` | Debug endpoint for a preprocessed image |
| POST | `/image/phash` | Calculate a perceptual image hash |
| POST | `/category/predict` | Predict a category and score for item text |
| GET | `/health` | Return service health and loaded engines |

The `/ocr/extract` response contract is:

```json
{
  "engine": "tesseract",
  "durationMs": 1840,
  "rawText": "INDOMARET\n...",
  "fields": {
    "merchant": {"value": "INDOMARET", "confidence": 0.93},
    "date": {"value": "2026-11-08", "confidence": 0.88},
    "total": {"value": 47500, "confidence": 0.71},
    "items": [
      {
        "name": "AQUA 600ML",
        "qty": 2,
        "lineTotal": 7000,
        "confidence": 0.80,
        "confidenceCalibrated": false
      }
    ]
  },
  "warnings": ["total_not_equal_item_sum"]
}
```

Tesseract is installed by default. PaddleOCR is optional and is installed only
when the `paddle` Docker Compose profile is enabled; configure `OCR_URL` to
`http://ocr-paddle:8000` to route the API worker to that service. The health
endpoint lists only currently available engines. An unknown engine returns 422,
while a supported but unavailable PaddleOCR engine returns HTTP 503 in the
standard error format.

`POST /category/predict` accepts `{"text":"..."}`
and returns `{"category":"<default category name>","score":0.0}` where `score`
is the predicted class probability. If `ocr/models/category.joblib` is absent,
the endpoint returns HTTP 503 in the standard error format. The model can be
trained in the OCR container with `python -m ml.train_category`; training reads
`/app/data/category_labels.csv`, writes its model to `/app/models/`, and saves
the evaluation report to `/app/eval-results/`. Refresh the keyword baseline
with `npm run export:category-keywords` from `api/` after any intentional seed
keyword change.

## Validation rules

Every receipt that finishes OCR enters `NEEDS_REVIEW` (the status enum has no
`PARSED`). Validation only decides which warnings appear and whether
confirmation is allowed. A warning has the shape
`{code, field, message, severity}`, where `severity` is `error` or `warning`.

- `error` blocks `POST /receipts/:id/confirm`, which replies `422` with the
  list of warnings.
- `warning` is only shown in the review screen.

| Code | Severity | Condition |
| --- | --- | --- |
| `TOTAL_ITEMS_MISMATCH` | error | Item `lineTotal` values do not sum to `totalAmount` within the rounding tolerance. Skipped when the item list is empty or the total is null. |
| `DATE_IN_FUTURE` | error | Purchase date is later than today. A null date is not checked here. |
| `DATE_TOO_OLD` | warning | Purchase date is older than the maximum age (default two years). |
| `TOTAL_NON_POSITIVE` | error | Total is zero or negative. A null total counts as missing and is also reported by this rule (the total is required). |
| `TOTAL_TOO_LARGE` | warning | Total is above the configured upper bound. |
| `MERCHANT_EMPTY` | warning | Merchant name is empty or null. |
| `LOW_CONFIDENCE_FIELD` | warning | A field that has a value has OCR confidence below the threshold. Highlights the field for review. |

Rules:

- Each rule is a pure function with no database access. It receives the data
  and the current time (`now`) as arguments and returns warnings.
- The printed total can legitimately differ from the item sum (discount, PPN,
  service charge, rounding to the nearest 100). The tolerance for
  `TOTAL_ITEMS_MISMATCH` is decided in `docs/NOTES.md`; v1 does not try to
  infer discounts or taxes. The item parser often misses lines, so an empty
  item list never produces this error.
- Warnings are computed on read for `GET /receipts/:id` and by the worker
  after saving; they are not stored.
- Thresholds are named constants in one file,
  `api/src/modules/validation/validation.config.ts`: rounding tolerance,
  maximum age in days, maximum total, and the confidence threshold. The
  confidence threshold is 0.5 for now, configurable, and not yet shown to be
  well calibrated (see `docs/NOTES.md`, per-field confidence). Item
  confidence is not calibrated and must not drive decisions.

The duplicate check compares a perceptual image hash and a combination of merchant similarity, purchase date, and total. Similar receipts are marked, not blocked.
The worker checks for candidates after OCR only when `duplicateReviewedAt` is
null. Candidate lookup is restricted to the same user and uses image-hash,
purchase-date, and trigram-indexed merchant candidates. `decideDuplicate`
flags a pair when the image hash distance is within the strict threshold, or
when merchant similarity, purchase date, and total all match within their
thresholds.

## OCR pipeline

The API worker polls uploaded receipts when `WORKER_ENABLED=true`. It claims one
eligible receipt at a time with a PostgreSQL `FOR UPDATE SKIP LOCKED` statement,
marks it `PROCESSING`, calls the internal OCR service, stores the `OcrRun`,
updates the receipt and items, and then marks it `NEEDS_REVIEW`.

The worker retries failures up to three attempts with configurable exponential
backoff. The default delays are 5 seconds, 20 seconds, and 80 seconds; after
the third failure the receipt is `FAILED`. At startup and every minute, receipts
stuck in `PROCESSING` for more than five minutes are returned to `UPLOADED`.

Worker settings are `WORKER_POLL_MS`, `OCR_URL`, `OCR_DEFAULT_ENGINE`,
`OCR_PREPROCESS_CONFIG`, `WORKER_MAX_ATTEMPTS`, `WORKER_RETRY_BASE_MS`,
`WORKER_RETRY_FACTOR`, `WORKER_RECOVERY_INTERVAL_MS`, and
`WORKER_STUCK_AFTER_MS`. `OCR_PREPROCESS_CONFIG` is a validated JSON object
string, defaults to `{}`, and is recorded as `OcrRun.preprocessConfig`. The
worker sends it with `save_processed=true`; processed PNGs are saved beside
their originals in the shared uploads volume.

Reprocess engine and preprocessing overrides are stored in the nullable
`Receipt.processingOverride` JSON column. The worker applies them while
processing that receipt, keeps them for retries, and clears them after a
successful run.

The preprocessing config has one sub-config per step. Steps default to
disabled and run in this fixed order: resize, grayscale, denoise,
perspective_crop, deskew, and adaptive_threshold. Each step has a real
implementation (OpenCV). The `/ocr/preprocess` debug endpoint returns the
processed PNG. Deskew fills the corners it creates by replicating edge pixels,
not white, because white corners confuse Tesseract's internal binarization.

The OCR service runs these steps for each `/ocr/extract` request:

1. Receive the image bytes, the engine name, the preprocessing config, and the
   `save_processed` flag.
2. Decode the bytes into an image array; reject undecodable input.
3. Validate the preprocessing config with `PreprocessConfig`.
4. Run the enabled preprocessing steps in the fixed order above.
5. Select the OCR engine (`tesseract`, `--psm 6`, languages `ind+eng`; or
   optional PaddleOCR with English recognition).
6. Run the engine on the processed image to get line-grouped raw text, word
   confidences, and overall engine confidence. PaddleOCR lines are ordered
   top-to-bottom and its overall confidence is the mean of line scores.
   `rawText` is exactly the lines joined with newline characters.
7. Measure `durationMs` and keep the processed image for `save_processed`.
8. Parse merchant, purchase date, total, and item rows.
9. Validate fields and calculate warnings.
10. Check duplicate hashes and fuzzy merchant matches.
11. Apply rule-based categorization, with a classification model as a later comparison.

The duplicate evaluation script reads `data/duplicate_pairs.csv`, fetches
perceptual hashes from the OCR service, and writes metrics and a confusion
matrix under `eval-results/`. Run it in the API container with
`docker compose exec -T api npx tsx scripts/eval-duplicates.ts`.

Each preprocessing step can be disabled independently. OCR engines and preprocessing options remain an explicit configuration contract.

Evaluation uses the `ocr` CLI, not HTTP endpoints. It reads
`data/ground_truth.csv` and images from `data/receipts/`; the `test` split
requires explicit `--confirm-test`. Blank merchant, date, or total labels skip
only that field's metric. Merchant comparisons uppercase and normalize
whitespace, then use `difflib` similarity with a configurable threshold.

Run a development evaluation with
`make eval LABEL=baseline ENGINE=tesseract PRESET=none SPLIT=dev`, or on
Windows with `.\scripts\eval.ps1 -Label baseline -Engine tesseract -Preset none -Split dev`.
`PRESET` selects a JSON file in `ocr/configs/`:

- `none`: no preprocessing (`{}`). This is the default, and the API default
  `OCR_PREPROCESS_CONFIG` is also `{}`.
- `p1-resize` through `p6-threshold`: cumulative presets that add one step at a
  time in the fixed order.
- Experiment presets used in the ablation (see `docs/NOTES.md`):
  `x1a-resize-1200` and `x1b-resize-2000` (resize to a different width),
  `x2-p6-no-deskew`, `x3-p6-no-crop`, and `x5-no-resize-no-crop`.

On the dev split no preprocessing preset beat `none`. `none` and `x5` are the
candidates for the single final run on the `test` split.
To evaluate `test`, pass `CONFIRM_TEST=true` to Make or add `-ConfirmTest` to
the PowerShell command.

The CLI reports exact-match accuracy for total and date, thresholded merchant
accuracy, character error rate for labeled full-text rows, median seconds per
receipt, and failures. Each field metric reports its number of labeled rows
used. Markdown and JSON summaries and a wrong-fields CSV are written to
`eval-results/`.
On `dev`, it also reports three-bin confidence calibration per merchant, date,
and total: accuracy by bin and Brier score. This report is omitted on `test`.
Field confidence is the minimum normalized Tesseract word confidence over the
tokens that formed the parsed value; invalid dates, non-positive totals, and
merchant header fallbacks are capped at 0.3. Item confidence uses the minimum
over all contributing item lines and is explicitly marked uncalibrated because
the ground-truth CSV has no item labels.
