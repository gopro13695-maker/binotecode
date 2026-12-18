# Binote API

Cloudflare Worker API for Binote. The implementation is a modular monolith with versioned routes under `/api/v1`.

## Implemented

### Authentication
- Email/password registration and login.
- Password hashing with PBKDF2-HMAC-SHA-256 (310,000 iterations, random per-user salt).
- Opaque bearer sessions; only SHA-256 token hashes are stored in D1.
- Session expiry after 30 days, logout/revocation, and `GET /auth/me`. The account holder can update their name with `PATCH /auth/me` and change their password via `POST /auth/password/change`. Password change verifies the current password, rate-limits attempts and revokes other sessions.
- One-time super-admin bootstrap protected by the Worker secret `BOOTSTRAP_ADMIN_SECRET`; it fails closed until configured and cannot run after the first super-admin is assigned.
- Generic credential failure responses; passwords are never returned or logged.
- Login throttling uses atomic D1 upserts: 8 attempts per normalized email and 40 per Cloudflare client IP per 15-minute window. Bucket identifiers are SHA-256 hashes, not raw email/IP values; expired buckets are cleaned by the scheduled Worker.

### Catalog
- Public active categories and brands.
- Public product listing with text query, category/brand, price range, sorting and pagination.
- Public product detail with images, attributes, SKU variants and calculated available stock. Product photos are stored in the EU-jurisdiction R2 bucket; the Worker serves immutable image URLs and keeps bucket object keys private.
- Admin image manager: upload JPEG/PNG/WebP (max 10 MB), validate file signatures, set the first photo as primary, list and delete images. Upload and deletion require `products.update`.
- Admin product create/update, variant/SKU creation and custom category creation.
- `POST /api/v1/admin/catalog/import` imports up to 100 new products atomically, resolves category/brand by slug or exact name, and records initial stock receipt in the selected warehouse. Existing SKUs/slugs are never overwritten; a conflict aborts the whole batch.
- Admin brand creation and active warehouse lookup for the stock receiving workflow.
- Super-admin category rule editor can create custom categories and configure per-role allow/deny permission rules; explicit deny takes precedence.
- Staging starts with the baseline Moscow category taxonomy and one primary warehouse; no demo products, brands, prices or stock are seeded.
- Category-scoped allow/deny rules; explicit deny wins, explicit allow grants the category permission, otherwise global RBAC applies.

### Staff access
- Server-side permission checks on protected routes.
- System roles: customer, admin, super_admin.
- Permission catalogue seeded by migration.
- Admin role creation, permission assignment, staff role assignment.
- Permission-protected store/delivery settings API; secrets are rejected from D1 settings.
- The super_admin system role is protected from permission edits.
- Audit entries for implemented administrative mutations.

### Inventory
- Admin stock view.
- Receipt, return, write-off and adjustment movements for both legacy single-SKU products and SKU variants.
- Atomic D1 batch update + movement record; negative available stock is rejected.
- Monetary values are integer kopecks.

### Inventory reservation lifecycle
- Unpaid checkout orders reserve stock for 30 minutes. A Cloudflare Cron Trigger runs every five minutes and expires overdue reservations.
- Expiry releases reserved quantities for both product-level and variant SKU inventory, cancels unpaid orders after all their reservations are released, writes order history, and creates an in-app notification.
- Expiry processing is batched in D1; reservation rows are transitioned from active only once, so repeated scheduled invocations do not release the same quantity twice.

### Orders, payments and fulfilment foundations
- The API is authoritative for cart lines and totals. `GET /cart` returns the active cart, `POST /cart/items` adds a product or SKU, and `PATCH`/`DELETE /cart/items/:id` update or remove a line. `DELETE /cart` clears only the authenticated customer's active cart. Retail checkout requires configured online payment; no pay-on-pickup or manual payment flow is exposed. The unauthenticated `GET /api/v1/storefront/capabilities` endpoint returns two booleans, not credentials or proof of a live payment session. Checkout requires valid customer phone and all units in each line to be reservable at one active warehouse. An order saves the customer's comment and only converts an unchanged cart, so concurrent updates or repeated checkout cannot silently consume a stale cart.
- A SKU's product-detail and cart availability is the largest unreserved quantity at any one active warehouse. Model summaries on `/products` and `/search` preserve the combined warehouse stock in `available_quantity` (used by the staff catalog); the storefront uses `orderable_quantity`, the sum of individually orderable SKU quantities. Cart additions and increases reject amounts above orderable stock or the 99-unit line limit without partially applying the request. Putting an item in the cart does not reserve stock; if inventory falls later, the buyer can still reduce or remove the line.
- A YooKassa hosted-checkout adapter is implemented behind Worker secrets: `PAYMENT_PROVIDER=yookassa`, `YOOKASSA_SHOP_ID`, `YOOKASSA_SECRET_KEY`, and `PUBLIC_APP_URL`. Authenticated customers can start payment with `POST /api/v1/orders/:id/payment`; amount and order metadata are read from D1, the redirect URL is returned by YooKassa, and a stable internal idempotency key prevents duplicate provider payments. The adapter fails closed until credentials and an HTTPS public app URL are configured.
- YooKassa notifications are not trusted as signed HMAC payloads: the handler reads the notification object ID, fetches the authoritative payment from YooKassa API using merchant credentials, verifies order metadata, amount and currency, then delegates to the atomic payment state/stock transaction. Configure `payment.succeeded`, `payment.canceled`, `refund.succeeded`, and `refund.canceled` notifications in the YooKassa merchant cabinet to `/api/v1/payments/webhook/yookassa`.
- Admin order list and guarded status transitions: confirmed → processing → shipped → delivered.
- A shipment record is created when an order is marked shipped; carrier/tracking values are optional metadata only, not a courier integration.
- Payment webhook contract is provider-neutral and fails closed unless PAYMENT_WEBHOOK_PROVIDER and a 32+ character PAYMENT_WEBHOOK_SECRET are configured. It verifies HMAC-SHA-256 over the exact raw request body (X-Binote-Signature: sha256=<hex>), checks amount/currency, deduplicates provider event IDs, and applies idempotent payment state changes.
- Order-status changes and return review/receipt use compare-and-set state transitions; history, notifications, shipments and inventory ledger rows are gated on the successful transition in the same D1 batch. A repeated return-receipt request cannot increase stock twice.
- A successful payment event consumes reserved stock and records sale movements in one guarded D1 batch. Every inventory decrement, reservation transition and ledger write is chained to the preceding successful write; a failed guard deliberately aborts the batch so payment state, event deduplication and stock changes roll back together. Duplicate provider event IDs are acknowledged without reprocessing.
- YooKassa hosted checkout and administrator-initiated refunds are implemented but remain disabled until merchant credentials are configured. Refund creation requires `orders.refund`, an `Idempotency-Key`, and a positive amount in kopecks; active and completed refunds are reserved against the captured payment total. `refund.succeeded` and `refund.canceled` notifications are verified against the authoritative YooKassa Refund API before updating order payment state. Partial and full refunds update `partially_refunded`/`refunded`; warehouse restocking remains a separate approved-return receipt action. SBP availability depends on the merchant contract and payment methods enabled in the YooKassa cabinet. Fiscal receipt/54-ФЗ integration and reconciliation remain unimplemented.
- Customers can request returns for delivered order items; staff can approve/reject and separately receive approved goods back into warehouse inventory. Review and receipt transitions use conditional state updates inside the same D1 batch; repeated or concurrent receipt requests cannot add the same returned quantity twice. Refunds are not triggered automatically by a return: an administrator must separately initiate a provider refund through the guarded YooKassa refund endpoint.
- In-app notifications are available to customers for payment, order and return events.

## API routes

- `POST /api/v1/auth/register`
- `POST /api/v1/orders/:id/payment` (YooKassa hosted checkout; disabled until provider secrets are configured)
- `POST /api/v1/payments/webhook/yookassa` (authoritative payment and refund API verification)
- `POST /api/v1/admin/payments/:paymentId/refunds` (permission `orders.refund`; requires `Idempotency-Key`, body `{ amountKopecks, reason? }`)
- `POST /api/v1/auth/bootstrap/super-admin` (one-time, requires `X-Bootstrap-Secret`)
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET/PATCH /api/v1/auth/me`
- `POST /api/v1/auth/password/change`
- `GET/DELETE /api/v1/cart`, `POST /api/v1/cart/items`, `PATCH/DELETE /api/v1/cart/items/:id`
- `GET /api/v1/storefront/capabilities`, `POST /api/v1/checkout/quote`, `POST /api/v1/checkout/orders` (new checkout attempts require the quoted cart ID `expectedCartId`, version `expectedCartVersion`, and total in kopecks `expectedTotalKopecks`; changes require a new confirmation before stock is reserved)
- `GET /api/v1/account/orders`, `GET /api/v1/account/orders/:id`, `POST /api/v1/orders/:id/cancel`
- `GET /api/v1/admin/orders`, `GET /api/v1/admin/orders/:id` and `PATCH /api/v1/admin/orders/:id/status` (staff permissions required)
- `GET /api/v1/catalog/categories`
- `GET /api/v1/catalog/brands`
- `GET /api/v1/products`, `GET /api/v1/search`
- `GET /api/v1/products/:idOrSlug`
- `POST /api/v1/admin/products`, `PATCH /api/v1/admin/products/:id`, `POST /api/v1/admin/products/:id/variants`
- `GET/POST /api/v1/admin/products/:id/images`, `DELETE /api/v1/admin/products/:id/images/:imageId` (R2-backed; requires `products.update`)
- `GET /api/v1/media/:imageId` (public immutable image delivery)
- `POST /api/v1/admin/brands`, `GET /api/v1/admin/warehouses`
- `POST /api/v1/admin/categories`
- `GET/PUT /api/v1/admin/categories/:id/permissions`
- `GET /api/v1/admin/inventory`, `POST /api/v1/admin/inventory/movements`
- `GET/POST /api/v1/admin/roles`
- `GET/PATCH /api/v1/admin/settings`
- `GET /api/v1/admin/permissions`
- `PUT /api/v1/admin/roles/:id/permissions`
- `POST /api/v1/admin/users/:id/roles`

Authenticated requests use `Authorization: Bearer <accessToken>`. The frontend currently keeps the opaque token in `sessionStorage` (not persistent `localStorage`); API requests attach it as a bearer token.

## Enabling YooKassa in a controlled environment

1. Obtain an active YooKassa merchant account and enable the required payment methods in the merchant cabinet.
2. Add Worker secrets/vars without sharing them in source control or chat: `PAYMENT_PROVIDER=yookassa`, secret `YOOKASSA_SHOP_ID`, secret `YOOKASSA_SECRET_KEY`, and `PUBLIC_APP_URL=https://<your-frontend-host>`.
3. Configure HTTPS notifications in the YooKassa merchant cabinet for `payment.succeeded` and `payment.canceled`, pointing to `https://<worker-host>/api/v1/payments/webhook/yookassa`.
4. Run a test payment in the provider's test mode and verify the provider dashboard, Binote order state, and inventory ledger before enabling live credentials.

The adapter does not trust browser return redirects as proof of payment. Only a provider notification followed by a server-to-server GET of the authoritative payment object can confirm the order. The current staging environment intentionally has no YooKassa credentials and therefore cannot accept real payments.

## Explicitly not enabled

- Email verification and password recovery return `503 AUTH_DELIVERY_NOT_CONFIGURED` until a mail delivery provider is connected.
- Yandex ID and VK ID OAuth routes fail closed with `503 OAUTH_NOT_CONFIGURED` until provider applications, callback URLs and Cloudflare secrets are configured.
- Google OAuth is not part of the currently confirmed launch scope.
- YooKassa hosted checkout and administrator-initiated partial/full refunds are implemented but disabled until merchant credentials are configured. Refund state is verified against the authoritative YooKassa API; returns intake and warehouse receipt remain separate from financial refunds. Fiscal receipts/54-ФЗ, payment reconciliation, courier integrations and email delivery are not implemented.
- R2 media upload and delivery are implemented in code but require the account's R2 service to be enabled and the `binote-product-media` bucket to exist before the Worker binding can be deployed. CSV/XLSX export and analytics are not yet implemented.
- No seed super-admin user is created. Bootstrap the first staff account only through a controlled, one-time administrative procedure; never expose an unauthenticated public super-admin creation endpoint.

## Staging resources

- Worker: `binote-api-staging`
- URL: https://binote-api-staging.gopro13695.workers.dev
- D1: `binote-staging`, UUID `b9181a78-fe5d-4363-b8ef-3239cda9f2b3`, EU jurisdiction, EEUR primary region.
- D1 binding name: `DB`
- Production Worker `binote`, production frontend, and `main` are not modified.

The staging Worker must be deployed from the compiled JavaScript entrypoint corresponding to `backend/src/index.ts`. Set `CORS_ORIGINS` to the exact staging frontend origin only after that origin is known. Do not use wildcard origins.

A clearly labelled test-only warehouse record (`STAGING_MOSCOW`) exists in this staging database to exercise inventory flows; it is not a real warehouse address.

## Migrations

- `0001_initial_schema.sql`: initial relational schema.
- `0002_auth_catalog_permissions.sql`: baseline roles, permission catalogue and indexes.
- `0003_product_variants.sql`: SKU variants, per-variant balances, movements and reservations.
- `0004_cart_checkout.sql`: SKU-aware cart lines and variant references on order items.
- `0005_payments_returns_notifications.sql`: return requests/items and in-app notifications.
- `0006_backfill_reservation_expiry.sql`: assigns expiry timestamps to legacy active reservations.
- `0007_yookassa_payment_sessions.sql`: payment redirect metadata, one active payment per order, and provider refund ledger.
- `0008_yookassa_refunds_indexes.sql`: indexes supporting provider refund lookup and idempotent refund accounting.
- `0009_auth_rate_limits.sql`: hashed login rate-limit buckets and cleanup index.
- `0009_initial_catalog_and_warehouse.sql`: baseline Moscow catalog taxonomy and initial warehouse.
- Product image metadata reuses the `product_images` table from the initial schema; no additional D1 migration is required.

The staging D1 migration records are maintained in `d1_migrations`. No real customer data is stored there.

## Product media

- Product media uses the `PRODUCT_MEDIA` R2 binding and the EU bucket `binote-product-media`.
- Uploads are restricted to JPEG, PNG and WebP, with a 10 MiB limit and server-side file signature checks. Public image URLs resolve through the API Worker; raw R2 object keys are not exposed.

## Local checks

`backend/wrangler.toml` points Wrangler at the isolated staging Worker and D1 database. It must not be copied to production unchanged.

From the repository root:

```sh
npm run backend:typecheck
npm run backend:test
```

Use Node 22.13+ for built-in TypeScript stripping and SQLite. The real-SQL functional tests apply all migrations to a database in memory and make no live payment or deployment requests.
