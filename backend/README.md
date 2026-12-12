# Binote API (bootstrap)

This directory is an isolated Cloudflare Worker API scaffold. It does not change or replace the Vite frontend.

## Current scope

- `GET /api/v1/health` — liveness endpoint.
- `HEAD /api/v1/health` — lightweight liveness check.
- Exact-origin CORS allowlist through `CORS_ORIGINS` (comma-separated); no wildcard or credentials support.
- Consistent JSON errors, request IDs, and basic response security headers.
- Node.js smoke tests for health, CORS, preflight rejection, and 404 handling.
- Initial D1 schema migration in `backend/migrations/0001_initial_schema.sql`.

## Staging database

A dedicated Cloudflare D1 database named `binote-staging` has been created in the EU jurisdiction, with primary region hint EEUR and read replication disabled. Database UUID: `b9181a78-fe5d-4363-b8ef-3239cda9f2b3`.

The initial schema migration has been applied to this empty staging database through the D1 API and recorded in the standard `d1_migrations` bookkeeping table as `0001_initial_schema.sql`. The Worker has not been deployed or bound to this database. Do not put real customer data in staging. Production resources are not modified.

## Schema notes

- The migration is derived from the reviewed initial schema draft.
- D1 manages foreign-key enforcement; the migration intentionally omits connection-level `PRAGMA foreign_keys`.
- `stock_reservations.order_id` remains an opaque reference in v1, matching the design draft.
- Category-specific permissions are stored as role/permission allow-or-deny rules. Authorization precedence still needs to be defined in the application layer before admin APIs are implemented.
- No seed admin, customer, product, or warehouse records are inserted.

## Not enabled yet

Authentication, customer/admin routes, D1 Worker binding, R2 uploads, payment and delivery integrations are intentionally not exposed until their implementation and provider decisions are confirmed. The health endpoint is not a database-readiness check.

## Local checks

From the repository root:

```sh
npm run backend:typecheck
npm run backend:test
```

The smoke-test command uses Node.js built-in TypeScript stripping and therefore requires a recent Node 22 release (22.6+). The type-check uses the repository's existing TypeScript dependency.

A Cloudflare development/deployment configuration is intentionally not committed in this bootstrap. The project currently has no Cloudflare Worker configuration, so the Cloudflare `cf` CLI workflow should be used when staging Worker bindings and deployments are configured. Do not deploy this Worker to production as part of bootstrap.

## Environment

Set `CORS_ORIGINS` only in the Worker environment, for example to the exact staging frontend origin. Never use `*` for the production allowlist. No credentials or API keys belong in this repository.
