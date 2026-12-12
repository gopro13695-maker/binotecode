# Binote API

Cloudflare Worker API for Binote. The implementation is a modular monolith with versioned routes under `/api/v1`.

## Implemented

### Authentication
- Email/password registration and login.
- Password hashing with PBKDF2-HMAC-SHA-256 (310,000 iterations, random per-user salt).
- Opaque bearer sessions; only SHA-256 token hashes are stored in D1.
- Session expiry after 30 days, logout/revocation, and `GET /auth/me`.\n- One-time super-admin bootstrap protected by the Worker secret `BOOTSTRAP_ADMIN_SECRET`; it fails closed until configured and cannot run after the first super-admin is assigned.
- Generic credential failure responses; passwords are never returned or logged.

### Catalog
- Public active categories and brands.
- Public product listing with text query, category/brand, price range, sorting and pagination.
- Public product detail with images, attributes, SKU variants and calculated available stock.
- Admin product create/update, variant/SKU creation and custom category creation.
- Category-scoped allow/deny rules; explicit deny wins, explicit allow grants the category permission, otherwise global RBAC applies.

### Staff access
- Server-side permission checks on protected routes.
- System roles: customer, admin, super_admin.
- Permission catalogue seeded by migration.
- Admin role creation, permission assignment, staff role assignment.\n- Permission-protected store/delivery settings API; secrets are rejected from D1 settings.
- The super_admin system role is protected from permission edits.
- Audit entries for implemented administrative mutations.

### Inventory
- Admin stock view.
- Receipt, return, write-off and adjustment movements for both legacy single-SKU products and SKU variants.
- Atomic D1 batch update + movement record; negative available stock is rejected.
- Monetary values are integer kopecks.

## API routes

- `POST /api/v1/auth/register`\n- `POST /api/v1/auth/bootstrap/super-admin` (one-time, requires `X-Bootstrap-Secret`)
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`
- `GET /api/v1/catalog/categories`
- `GET /api/v1/catalog/brands`
- `GET /api/v1/products`, `GET /api/v1/search`
- `GET /api/v1/products/:idOrSlug`
- `POST /api/v1/admin/products`, `PATCH /api/v1/admin/products/:id`, `POST /api/v1/admin/products/:id/variants`
- `POST /api/v1/admin/categories`
- `PUT /api/v1/admin/categories/:id/permissions`
- `GET /api/v1/admin/inventory`, `POST /api/v1/admin/inventory/movements`
- `GET/POST /api/v1/admin/roles`
- `GET/PATCH /api/v1/admin/settings`\n- `GET /api/v1/admin/permissions`
- `PUT /api/v1/admin/roles/:id/permissions`
- `POST /api/v1/admin/users/:id/roles`

Authenticated requests use `Authorization: Bearer <accessToken>`. The token should be kept in application memory, not localStorage.

## Explicitly not enabled

- Email verification and password recovery return `503 AUTH_DELIVERY_NOT_CONFIGURED` until a mail delivery provider is connected.
- Yandex ID and VK ID OAuth routes fail closed with `503 OAUTH_NOT_CONFIGURED` until provider applications, callback URLs and Cloudflare secrets are configured.
- Google OAuth is not part of the currently confirmed launch scope.
- Payment-provider sessions/webhooks, refunds, delivery integrations, returns, R2 media upload, email notifications, import/export and analytics are not yet implemented. Orders currently remain `pending_payment` until a payment provider is connected.
- No seed super-admin user is created. Bootstrap the first staff account only through a controlled, one-time administrative procedure; never expose an unauthenticated public super-admin creation endpoint.

## Staging resources

- Worker: `binote-api-staging`
- URL: https://binote-api-staging.gopro13695.workers.dev
- D1: `binote-staging`, UUID `b9181a78-fe5d-4363-b8ef-3239cda9f2b3`, EU jurisdiction, EEUR primary region.
- D1 binding name: `DB`
- Production Worker `binote`, production frontend, and `main` are not modified.

The staging Worker must be deployed from the compiled JavaScript entrypoint corresponding to `backend/src/index.ts`. Set `CORS_ORIGINS` to the exact staging frontend origin only after that origin is known. Do not use wildcard origins.

A clearly labelled test-only warehouse record (`STAGING_MOSCOW`) exists in this staging database to exercise inventory flows; it is not a real warehouse address.\n\n## Migrations

- `0001_initial_schema.sql`: initial relational schema.
- `0002_auth_catalog_permissions.sql`: baseline roles, permission catalogue and indexes.\n- `0003_product_variants.sql`: SKU variants, per-variant balances, movements and reservations.\n- `0004_cart_checkout.sql`: SKU-aware cart lines and variant references on order items.

The staging D1 migration records are maintained in `d1_migrations`. No real customer data is stored there.

## Local checks\n\n`backend/wrangler.toml` points Wrangler at the isolated staging Worker and D1 database. It must not be copied to production unchanged.

From the repository root:

```sh
npm run backend:typecheck
npm run backend:test
```

Node 22.6+ is required for the built-in TypeScript stripping used by tests.
