# SpendWise

SpendWise turns receipt photos into validated, categorized expense data.

## Run with Docker Compose

1. Copy `.env.example` to `.env`.
2. Start the services:

   ```sh
   docker compose up --build
   ```

3. Check the service health endpoints:

   - API: <http://localhost:3000/health>
   - OCR: <http://localhost:8000/health>
   - Web: <http://localhost:5173>

For a separate image build followed by background startup:

```sh
docker compose build
docker compose up -d
docker compose ps
```

The API and OCR health checks should return HTTP 200 with `{"status":"ok"}`.

The API applies the Prisma migrations when its container starts. PostgreSQL data is
stored in the `postgres_data` volume and receipt uploads are shared by the API and
OCR services through the `uploads` volume.

To use the optional PaddleOCR engine, set `OCR_URL=http://ocr-paddle:8000` in
`.env` and start the Paddle profile:

```sh
docker compose --profile paddle up --build
```

The default OCR image does not install PaddleOCR.

## Continuous integration

GitHub Actions runs on every push and pull request. The workflow tests the API
against PostgreSQL 16, applies the Prisma migration, builds the web application,
runs the OCR pytest suite, and builds and smoke-tests the complete Docker Compose
stack, including the API and OCR health endpoints.

## End-to-end API test

From `api/`, run the real registration-to-confirmation flow against an isolated
Docker Compose stack:

```sh
npm run test:e2e
```

Docker Compose and the API's installed npm dependencies are required. The test
stack uses a separate database, temporary host ports, and fast worker retries;
the runner prints its container logs on failure and removes its isolated
containers and volumes afterward. The committed receipt image contains only
synthetic text. To regenerate it, install Python OpenCV and run
`python scripts/generate-e2e-fixture.py` from `api/`.

## Local development

See the individual `api/`, `ocr/`, and `web/` directories for their package and
environment setup. The project source of truth is [docs/SPEC.md](docs/SPEC.md).

