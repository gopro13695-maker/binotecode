# Binote API (bootstrap)

This directory is an isolated Cloudflare Worker API scaffold. It does not change or replace the Vite frontend.

## Current scope

- `GET /api/v1/health` — liveness endpoint.
- `HEAD /api/v1/health` — lightweight liveness check.
- Exact-origin CORS allowlist through `CORS_ORIGINS` (comma-separated); no wildcard or credentials support.
- Consistent JSON errors, request IDs, and basic response security headers.

## Not enabled yet

Authentication, customer/admin routes, D1 bindings, R2 uploads, payment and delivery integrations are intentionally not exposed until staging resources and provider decisions are confirmed. The health endpoint is not a database-readiness check.

## Local checks

From the repository root:

```sh
npm run backend:typecheck
```

A Cloudflare development/deployment configuration is intentionally not committed in this bootstrap. The project currently has no Cloudflare Worker configuration, so the Cloudflare `cf` CLI workflow should be used when staging resources are provisioned. Do not deploy this Worker to production as part of bootstrap.

## Environment

Set `CORS_ORIGINS` only in the Worker environment, for example to the exact staging frontend origin. Never use `*` for the production allowlist. No credentials or API keys belong in this repository.
