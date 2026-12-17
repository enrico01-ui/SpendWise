# Changelog

All notable changes to SpendWise are documented here.

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-17

### Added

- **Sprint 1 — Foundation:** React, Express, FastAPI, and PostgreSQL services;
  account registration and login; receipt uploads; and asynchronous OCR
  processing.
- **Sprint 2 — OCR pipeline:** Merchant, date, total, and item parsing; toggleable
  preprocessing; confidence reporting; and evaluation tooling.
- **Sprint 3 — Review and trust:** Receipt corrections, validation warnings,
  confirmation controls, duplicate detection, and user decisions for suspected
  duplicates.
- **Sprint 4 — Spending features:** Built-in and user-managed categories,
  analytics dashboard, monthly budgets, CSV export, optional PaddleOCR, and
  optional model/hybrid categorization.
- **Sprint 5 — Verification and release:** Isolated end-to-end testing,
  development/test evaluation reports, CI checks, production Compose topology,
  and a demo account with 15 synthetic confirmed receipts.
- Synthetic SVG receipt images and sample budgets for the demo account.

### Security

- Production Compose requires explicit environment configuration, exposes only
  the web service, and marks the refresh cookie secure when deployed behind
  HTTPS.
