// shared/store-details.ts
var PICKUP = {
  city: "\u041C\u043E\u0441\u043A\u0432\u0430",
  address: "\u0433. \u041C\u043E\u0441\u043A\u0432\u0430, \u041F\u044F\u0442\u043D\u0438\u0446\u043A\u043E\u0435 \u0448\u043E\u0441\u0441\u0435, \u0434. 18",
  location: "\u041F\u0430\u0432\u0438\u043B\u044C\u043E\u043D 525, 2-\u0439 \u044D\u0442\u0430\u0436, \u043B\u0438\u043D\u0438\u044F \xAB\u0416\xBB",
  hours: "\u0415\u0436\u0435\u0434\u043D\u0435\u0432\u043D\u043E, 10:00\u201319:00"
};
var CHECKOUT_PHONE_ERROR = "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0442\u0435\u043B\u0435\u0444\u043E\u043D \u0441 \u043A\u043E\u0434\u043E\u043C \u0441\u0442\u0440\u0430\u043D\u044B \u0431\u0435\u0437 \u0434\u043E\u0431\u0430\u0432\u043E\u0447\u043D\u043E\u0433\u043E \u043D\u043E\u043C\u0435\u0440\u0430.";
function normalizeCheckoutPhone(value) {
  const phone = value.trim();
  if (!phone || phone.length > 32 || !/^\+?[0-9\s().-]+$/.test(phone)) return null;
  const digits = phone.replace(/\D/g, "");
  if (!phone.startsWith("+")) {
    return /^[78]\d{10}$/.test(digits) ? "+7" + digits.slice(1) : null;
  }
  if (digits.startsWith("7")) return /^7\d{10}$/.test(digits) ? "+" + digits : null;
  return /^[1-9]\d{7,14}$/.test(digits) ? "+" + digits : null;
}

// backend/src/index.ts
var HttpError = class extends Error {
  status;
  code;
  fields;
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
};
var API_PREFIX = "/api/v1";
var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
var RESERVATION_TTL_MS = 30 * 60 * 1e3;
var PBKDF2_ITERATIONS = 31e4;
var JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};
var json = (data, status = 200, headers = {}) => {
  const merged = new Headers(JSON_HEADERS);
  new Headers(headers).forEach((value, key) => merged.set(key, value));
  return new Response(JSON.stringify(data), { status, headers: merged });
};
var now = () => Date.now();
var id = () => crypto.randomUUID();
var asString = (value) => typeof value === "string" ? value.trim() : "";
var isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
var b64 = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
var unb64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
var hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
var randomToken = (size = 32) => {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};
async function sha256(value) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
async function passwordHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}
async function verifyPassword(password, stored) {
  const [algorithm, iterationsText, saltText, expectedText] = stored.split("$");
  if (algorithm !== "pbkdf2" || !iterationsText || !saltText || !expectedText) return false;
  const iterations = Number(iterationsText);
  if (!Number.isInteger(iterations) || iterations < 1e5 || iterations > 1e6) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(saltText), iterations }, key, 256);
  const actual = new Uint8Array(bits), expected = unb64(expectedText);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}
async function consumeAuthRateLimit(ctx, bucket, limit, windowMs = 15 * 60 * 1e3) {
  const timestamp = now(), bucketHash = await sha256("binote-auth:" + bucket);
  const blocked = await ctx.env.DB.prepare(`
    INSERT INTO auth_rate_limits (bucket_hash, window_started_at, attempts, blocked_until)
    VALUES (?, ?, 1, NULL)
    ON CONFLICT(bucket_hash) DO UPDATE SET
      attempts = CASE WHEN auth_rate_limits.window_started_at <= ? THEN 1 ELSE auth_rate_limits.attempts + 1 END,
      window_started_at = CASE WHEN auth_rate_limits.window_started_at <= ? THEN ? ELSE auth_rate_limits.window_started_at END,
      blocked_until = CASE
        WHEN auth_rate_limits.window_started_at <= ? THEN NULL
        WHEN auth_rate_limits.blocked_until > ? THEN auth_rate_limits.blocked_until
        WHEN auth_rate_limits.attempts + 1 >= ? THEN ? ELSE auth_rate_limits.blocked_until END
    RETURNING attempts, blocked_until
  `).bind(
    bucketHash,
    timestamp,
    timestamp - windowMs,
    timestamp - windowMs,
    timestamp,
    timestamp - windowMs,
    timestamp,
    limit,
    timestamp + windowMs
  ).first();
  if (blocked?.blocked_until && blocked.blocked_until > timestamp) {
    throw new HttpError(429, "AUTH_RATE_LIMITED", "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u043D\u043E\u0433\u043E \u043F\u043E\u043F\u044B\u0442\u043E\u043A. \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u043E\u0437\u0436\u0435.");
  }
}
async function bodyJson(request) {
  const type = request.headers.get("Content-Type") ?? "";
  if (!type.toLowerCase().includes("application/json")) throw new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "\u041E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F JSON");
  let value;
  try {
    value = await request.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "INVALID_BODY", "\u0422\u0435\u043B\u043E \u0437\u0430\u043F\u0440\u043E\u0441\u0430 \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C \u043E\u0431\u044A\u0435\u043A\u0442\u043E\u043C");
  return value;
}
async function all(db, sql, ...args) {
  const result = await db.prepare(sql).bind(...args).all();
  if (!result.success) throw new Error("Database query failed");
  return result.results ?? [];
}
async function first(db, sql, ...args) {
  return db.prepare(sql).bind(...args).first();
}
async function run(db, sql, ...args) {
  const result = await db.prepare(sql).bind(...args).run();
  if (!result.success) throw new Error("Database command failed");
  return result;
}
async function expireReservations(env, timestamp = now()) {
  const statements = [
    env.DB.prepare(`UPDATE stock_reservations AS r SET status='expired',released_at=?
      WHERE r.status='active' AND r.expires_at IS NOT NULL AND r.expires_at<=?
      AND EXISTS (
        SELECT 1 FROM inventory i
        WHERE i.warehouse_id=r.warehouse_id AND i.product_id=r.product_id
        AND i.quantity_reserved >= (
          SELECT COALESCE(SUM(r2.quantity),0) FROM stock_reservations r2
          WHERE r2.warehouse_id=r.warehouse_id AND r2.product_id=r.product_id
          AND r2.status='active' AND r2.expires_at IS NOT NULL AND r2.expires_at<=?
        )
      )`).bind(timestamp, timestamp, timestamp),
    env.DB.prepare(`UPDATE variant_stock_reservations AS r SET status='expired',released_at=?
      WHERE r.status='active' AND r.expires_at IS NOT NULL AND r.expires_at<=?
      AND EXISTS (
        SELECT 1 FROM variant_inventory vi
        WHERE vi.warehouse_id=r.warehouse_id AND vi.variant_id=r.variant_id
        AND vi.quantity_reserved >= (
          SELECT COALESCE(SUM(r2.quantity),0) FROM variant_stock_reservations r2
          WHERE r2.warehouse_id=r.warehouse_id AND r2.variant_id=r.variant_id
          AND r2.status='active' AND r2.expires_at IS NOT NULL AND r2.expires_at<=?
        )
      )`).bind(timestamp, timestamp, timestamp),
    env.DB.prepare(`UPDATE inventory SET quantity_reserved=quantity_reserved-(
      SELECT COALESCE(SUM(r.quantity),0) FROM stock_reservations r
      WHERE r.warehouse_id=inventory.warehouse_id AND r.product_id=inventory.product_id
      AND r.status='expired' AND r.released_at=?
    ),updated_at=? WHERE EXISTS (
      SELECT 1 FROM stock_reservations r WHERE r.warehouse_id=inventory.warehouse_id
      AND r.product_id=inventory.product_id AND r.status='expired' AND r.released_at=?
    )`).bind(timestamp, timestamp, timestamp),
    env.DB.prepare(`UPDATE variant_inventory SET quantity_reserved=quantity_reserved-(
      SELECT COALESCE(SUM(r.quantity),0) FROM variant_stock_reservations r
      WHERE r.warehouse_id=variant_inventory.warehouse_id AND r.variant_id=variant_inventory.variant_id
      AND r.status='expired' AND r.released_at=?
    ),updated_at=? WHERE EXISTS (
      SELECT 1 FROM variant_stock_reservations r WHERE r.warehouse_id=variant_inventory.warehouse_id
      AND r.variant_id=variant_inventory.variant_id AND r.status='expired' AND r.released_at=?
    )`).bind(timestamp, timestamp, timestamp),
    env.DB.prepare(`UPDATE orders SET status='cancelled',updated_at=?
      WHERE status='pending_payment'
      AND NOT EXISTS (
        SELECT 1 FROM stock_reservations r WHERE r.order_id=orders.id AND r.status='active'
        UNION ALL
        SELECT 1 FROM variant_stock_reservations r WHERE r.order_id=orders.id AND r.status='active'
      )
      AND (
        EXISTS (SELECT 1 FROM stock_reservations r WHERE r.order_id=orders.id AND r.status='expired' AND r.released_at=?)
        OR EXISTS (SELECT 1 FROM variant_stock_reservations r WHERE r.order_id=orders.id AND r.status='expired' AND r.released_at=?)
      )`).bind(timestamp, timestamp, timestamp),
    env.DB.prepare(`INSERT INTO order_status_history (id,order_id,old_status,new_status,comment,created_at)
      SELECT lower(hex(randomblob(16))),o.id,'pending_payment','cancelled','\u0418\u0441\u0442\u0451\u043A \u0441\u0440\u043E\u043A \u0440\u0435\u0437\u0435\u0440\u0432\u0430 \u043D\u0435\u043E\u043F\u043B\u0430\u0447\u0435\u043D\u043D\u043E\u0433\u043E \u0437\u0430\u043A\u0430\u0437\u0430',?
      FROM orders o WHERE o.status='cancelled' AND o.updated_at=?
      AND (
        EXISTS (SELECT 1 FROM stock_reservations r WHERE r.order_id=o.id AND r.status='expired' AND r.released_at=?)
        OR EXISTS (SELECT 1 FROM variant_stock_reservations r WHERE r.order_id=o.id AND r.status='expired' AND r.released_at=?)
      )`).bind(timestamp, timestamp, timestamp, timestamp),
    env.DB.prepare(`INSERT INTO notifications (id,user_id,type,title,body,entity_type,entity_id,created_at)
      SELECT lower(hex(randomblob(16))),o.user_id,'order.expired','\u0417\u0430\u043A\u0430\u0437 \u043E\u0442\u043C\u0435\u043D\u0451\u043D','\u0412\u0440\u0435\u043C\u044F \u043E\u043F\u043B\u0430\u0442\u044B \u0438\u0441\u0442\u0435\u043A\u043B\u043E, \u0442\u043E\u0432\u0430\u0440 \u0441\u043D\u043E\u0432\u0430 \u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0434\u043B\u044F \u043F\u043E\u043A\u0443\u043F\u043A\u0438','order',o.id,?
      FROM orders o WHERE o.status='cancelled' AND o.updated_at=?
      AND (
        EXISTS (SELECT 1 FROM stock_reservations r WHERE r.order_id=o.id AND r.status='expired' AND r.released_at=?)
        OR EXISTS (SELECT 1 FROM variant_stock_reservations r WHERE r.order_id=o.id AND r.status='expired' AND r.released_at=?)
      )`).bind(timestamp, timestamp, timestamp, timestamp),
    env.DB.prepare("DELETE FROM idempotency_keys WHERE expires_at<=?").bind(timestamp),
    env.DB.prepare("DELETE FROM auth_rate_limits WHERE window_started_at<? AND (blocked_until IS NULL OR blocked_until<?)").bind(timestamp - 24 * 60 * 60 * 1e3, timestamp)
  ];
  await env.DB.batch(statements);
}
async function audit(ctx, action, entityType, entityId, after) {
  await run(
    ctx.env.DB,
    "INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, after_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id(),
    ctx.user?.id ?? null,
    action,
    entityType,
    entityId,
    after === void 0 ? null : JSON.stringify(after),
    now()
  );
}
function allowedOrigins(env) {
  return new Set((env.CORS_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean));
}
function withCors(response, origin, env) {
  const headers = new Headers(response.headers);
  headers.append("Vary", "Origin");
  if (origin && allowedOrigins(env).has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Idempotency-Key, X-Request-Id, X-Image-Alt");
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
async function authenticate(ctx) {
  const header = ctx.request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+([A-Za-z0-9_-]{32,})$/i.exec(header);
  if (!match) throw new HttpError(401, "UNAUTHORIZED", "\u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044F");
  const tokenHash = await sha256(match[1]);
  const user = await first(
    ctx.env.DB,
    `SELECT u.id, u.email, u.full_name, u.status
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND u.status = 'active'`,
    tokenHash,
    now()
  );
  if (!user) throw new HttpError(401, "INVALID_SESSION", "\u0421\u0435\u0441\u0441\u0438\u044F \u043D\u0435\u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0442\u0435\u043B\u044C\u043D\u0430 \u0438\u043B\u0438 \u0438\u0441\u0442\u0435\u043A\u043B\u0430");
  ctx.user = user;
  const rows = await all(
    ctx.env.DB,
    `SELECT DISTINCT p.code FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     JOIN role_permissions rp ON rp.role_id = r.id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = ? AND (r.code <> 'super_admin' OR r.is_system = 1)`,
    user.id
  );
  ctx.permissions = new Set(rows.map((row) => row.code));
  const superAdmin = await first(
    ctx.env.DB,
    "SELECT 1 AS ok FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.code='super_admin' AND r.is_system=1 LIMIT 1",
    user.id
  );
  if (superAdmin) ctx.permissions.add("*");
  await run(ctx.env.DB, "UPDATE sessions SET last_seen_at=? WHERE id_hash=?", now(), tokenHash);
}
function requirePermission(ctx, permission) {
  if (!ctx.permissions?.has("*") && !ctx.permissions?.has(permission)) throw new HttpError(403, "FORBIDDEN", "\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043F\u0440\u0430\u0432");
}
async function requireCategoryPermission(ctx, categoryId, permission) {
  if (!categoryId || ctx.permissions?.has("*")) return requirePermission(ctx, permission);
  const rules = await all(
    ctx.env.DB,
    `SELECT cp.effect FROM category_permissions cp
     JOIN user_roles ur ON ur.role_id=cp.role_id
     JOIN permissions p ON p.id=cp.permission_id
     WHERE ur.user_id=? AND cp.category_id=? AND p.code=?`,
    ctx.user.id,
    categoryId,
    permission
  );
  if (rules.some((rule) => rule.effect === "deny")) throw new HttpError(403, "CATEGORY_FORBIDDEN", "\u0414\u043E\u0441\u0442\u0443\u043F \u043A \u044D\u0442\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 \u0437\u0430\u043F\u0440\u0435\u0449\u0451\u043D");
  if (rules.some((rule) => rule.effect === "allow")) return;
  requirePermission(ctx, permission);
}
async function createSession(ctx, userId) {
  const token = randomToken(32), timestamp = now();
  await run(
    ctx.env.DB,
    "INSERT INTO sessions (id_hash,user_id,expires_at,created_at,last_seen_at) VALUES (?,?,?,?,?)",
    await sha256(token),
    userId,
    timestamp + SESSION_TTL_MS,
    timestamp,
    timestamp
  );
  return token;
}
async function register(ctx) {
  const body = await bodyJson(ctx.request);
  const email = asString(body.email).toLowerCase();
  const fullName = asString(body.fullName);
  const password = typeof body.password === "string" ? body.password : "";
  const fields = {};
  if (!isEmail(email)) fields.email = "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 email";
  if (fullName.length < 2 || fullName.length > 120) fields.fullName = "\u0418\u043C\u044F \u0434\u043E\u043B\u0436\u043D\u043E \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 2 \u0434\u043E 120 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432";
  if (password.length < 12 || password.length > 128) fields.password = "\u041F\u0430\u0440\u043E\u043B\u044C \u0434\u043E\u043B\u0436\u0435\u043D \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 12 \u0434\u043E 128 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432";
  if (Object.keys(fields).length) throw new HttpError(422, "VALIDATION_ERROR", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u0432\u0435\u0434\u0451\u043D\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435", fields);
  const existing = await first(ctx.env.DB, "SELECT id FROM users WHERE email_normalized=?", email);
  if (existing) throw new HttpError(409, "EMAIL_ALREADY_EXISTS", "\u0410\u043A\u043A\u0430\u0443\u043D\u0442 \u0441 \u0442\u0430\u043A\u0438\u043C email \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442", { email: "Email \u0443\u0436\u0435 \u0437\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u043D" });
  const userId = id(), timestamp = now(), hash = await passwordHash(password);
  try {
    await ctx.env.DB.batch([
      ctx.env.DB.prepare("INSERT INTO users (id,email,email_normalized,full_name,status,created_at,updated_at) VALUES (?,?,?,?, 'active',?,?)").bind(userId, email, email, fullName, timestamp, timestamp),
      ctx.env.DB.prepare("INSERT INTO user_credentials (user_id,password_hash,password_changed_at) VALUES (?,?,?)").bind(userId, hash, timestamp),
      ctx.env.DB.prepare("INSERT INTO user_preferences (user_id,updated_at) VALUES (?,?)").bind(userId, timestamp),
      ctx.env.DB.prepare("INSERT INTO user_roles (user_id,role_id,created_at) SELECT ?,id,? FROM roles WHERE code='customer'").bind(userId, timestamp)
    ]);
  } catch {
    throw new HttpError(409, "REGISTRATION_CONFLICT", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0437\u0434\u0430\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 email \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u043E\u043F\u044B\u0442\u043A\u0443");
  }
  const token = await createSession(ctx, userId);
  return json({ user: { id: userId, email, fullName }, accessToken: token, tokenType: "Bearer", expiresIn: SESSION_TTL_MS / 1e3 }, 201);
}
async function login(ctx) {
  const body = await bodyJson(ctx.request);
  const email = asString(body.email).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!isEmail(email) || !password) throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 email \u0438 \u043F\u0430\u0440\u043E\u043B\u044C", { email: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 email" });
  const ip = ctx.request.headers.get("CF-Connecting-IP") || "unknown";
  await consumeAuthRateLimit(ctx, "identity:" + email, 8);
  await consumeAuthRateLimit(ctx, "ip:" + ip, 40);
  const row = await first(
    ctx.env.DB,
    "SELECT u.id,u.email,u.full_name,u.status,c.password_hash FROM users u JOIN user_credentials c ON c.user_id=u.id WHERE u.email_normalized=?",
    email
  );
  if (!row || row.status !== "active" || !await verifyPassword(password, row.password_hash)) throw new HttpError(401, "INVALID_CREDENTIALS", "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 email \u0438\u043B\u0438 \u043F\u0430\u0440\u043E\u043B\u044C");
  await run(ctx.env.DB, "DELETE FROM auth_rate_limits WHERE bucket_hash=?", await sha256("binote-auth:identity:" + email));
  const token = await createSession(ctx, row.id);
  return json({ user: { id: row.id, email: row.email, fullName: row.full_name }, accessToken: token, tokenType: "Bearer", expiresIn: SESSION_TTL_MS / 1e3 });
}
async function me(ctx) {
  if (!ctx.user) await authenticate(ctx);
  return json({ user: { id: ctx.user.id, email: ctx.user.email, fullName: ctx.user.full_name }, permissions: Array.from(ctx.permissions ?? []) });
}
async function updateProfile(ctx) {
  await authenticate(ctx);
  const body = await bodyJson(ctx.request);
  const fullName = asString(body.fullName);
  if (fullName.length < 2 || fullName.length > 120) throw new HttpError(422, "VALIDATION_ERROR", "\u0418\u043C\u044F \u0434\u043E\u043B\u0436\u043D\u043E \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 2 \u0434\u043E 120 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432");
  await run(ctx.env.DB, "UPDATE users SET full_name=?,updated_at=? WHERE id=?", fullName, now(), ctx.user.id);
  return json({ user: { id: ctx.user.id, email: ctx.user.email, fullName } });
}
async function changePassword(ctx) {
  await authenticate(ctx);
  const body = await bodyJson(ctx.request);
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword || currentPassword.length > 128 || newPassword.length < 12 || newPassword.length > 128 || currentPassword === newPassword)
    throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0430\u0440\u043E\u043B\u044C \u0438 \u043D\u043E\u0432\u044B\u0439 \u043F\u0430\u0440\u043E\u043B\u044C \u0438\u0437 12\u2013128 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432. \u041F\u0430\u0440\u043E\u043B\u0438 \u0434\u043E\u043B\u0436\u043D\u044B \u043E\u0442\u043B\u0438\u0447\u0430\u0442\u044C\u0441\u044F.");
  const userId = ctx.user.id;
  await consumeAuthRateLimit(ctx, "change-password:" + userId, 8);
  const credential = await first(ctx.env.DB, "SELECT password_hash FROM user_credentials WHERE user_id=?", userId);
  if (!credential || !await verifyPassword(currentPassword, credential.password_hash)) throw new HttpError(403, "INVALID_CURRENT_PASSWORD", "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0430\u0440\u043E\u043B\u044C \u043D\u0435\u0432\u0435\u0440\u0435\u043D");
  const timestamp = now();
  const currentSession = await sha256(ctx.request.headers.get("Authorization").split(/\s+/)[1]);
  const results = await ctx.env.DB.batch([
    ctx.env.DB.prepare("UPDATE user_credentials SET password_hash=?,password_changed_at=? WHERE user_id=? AND password_hash=? AND EXISTS (SELECT 1 FROM sessions WHERE id_hash=? AND user_id=? AND revoked_at IS NULL AND expires_at>?)").bind(await passwordHash(newPassword), timestamp, userId, credential.password_hash, currentSession, userId, timestamp),
    ctx.env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE user_id=? AND id_hash<>? AND revoked_at IS NULL AND changes()=1").bind(timestamp, userId, currentSession)
  ]);
  if ((results[0]?.meta?.changes ?? 0) !== 1) throw new HttpError(409, "PASSWORD_CHANGE_CONFLICT", "\u041F\u0430\u0440\u043E\u043B\u044C \u0443\u0436\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u0412\u043E\u0439\u0434\u0438\u0442\u0435 \u0437\u0430\u043D\u043E\u0432\u043E.");
  return json({ success: true });
}
async function bootstrapSuperAdmin(ctx) {
  const secret = ctx.env.BOOTSTRAP_ADMIN_SECRET ?? "";
  if (secret.length < 32) throw new HttpError(503, "BOOTSTRAP_NOT_CONFIGURED", "\u041F\u0435\u0440\u0432\u0438\u0447\u043D\u0430\u044F \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430 \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430 \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u0430");
  const supplied = ctx.request.headers.get("X-Bootstrap-Secret") ?? "";
  const expectedHash = await sha256(secret), suppliedHash = await sha256(supplied);
  let mismatch = 0;
  for (let i = 0; i < expectedHash.length; i++) mismatch |= expectedHash.charCodeAt(i) ^ suppliedHash.charCodeAt(i);
  if (mismatch !== 0) throw new HttpError(403, "INVALID_BOOTSTRAP_SECRET", "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u043A\u043B\u044E\u0447 \u043F\u0435\u0440\u0432\u0438\u0447\u043D\u043E\u0439 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438");
  const count = await first(
    ctx.env.DB,
    "SELECT COUNT(*) AS total FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE r.code='super_admin' AND r.is_system=1"
  );
  if ((count?.total ?? 0) > 0) throw new HttpError(409, "BOOTSTRAP_ALREADY_COMPLETED", "\u0421\u0443\u043F\u0435\u0440\u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440 \u0443\u0436\u0435 \u0441\u043E\u0437\u0434\u0430\u043D");
  const body = await bodyJson(ctx.request), email = asString(body.email).toLowerCase();
  if (!isEmail(email)) throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 email \u0437\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u043E\u0433\u043E \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430", { email: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 email" });
  const user = await first(ctx.env.DB, "SELECT id,status FROM users WHERE email_normalized=?", email);
  if (!user || user.status !== "active") throw new HttpError(404, "USER_NOT_FOUND", "\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0437\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u0443\u0439\u0442\u0435 \u0430\u043A\u043A\u0430\u0443\u043D\u0442 \u0441 \u044D\u0442\u0438\u043C email");
  const timestamp = now();
  try {
    await ctx.env.DB.batch([
      ctx.env.DB.prepare("INSERT INTO site_settings (key,value_json,updated_by,updated_at) VALUES ('system.bootstrap.completed','true',?,?)").bind(user.id, timestamp),
      ctx.env.DB.prepare("INSERT INTO user_roles (user_id,role_id,granted_by,created_at) SELECT ?,id,?,? FROM roles WHERE code='super_admin' AND is_system=1").bind(user.id, user.id, timestamp),
      ctx.env.DB.prepare(`INSERT INTO audit_logs (id,actor_user_id,action,entity_type,entity_id,after_json,created_at) VALUES (?,?,'system.bootstrap','user',?,'{"role":"super_admin"}',?)`).bind(id(), user.id, user.id, timestamp)
    ]);
  } catch {
    throw new HttpError(409, "BOOTSTRAP_ALREADY_COMPLETED", "\u041F\u0435\u0440\u0432\u0438\u0447\u043D\u0430\u044F \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430 \u0443\u0436\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0430 \u0438\u043B\u0438 \u043A\u043E\u043D\u0444\u043B\u0438\u043A\u0442\u0443\u0435\u0442 \u0441 \u0434\u0440\u0443\u0433\u0438\u043C \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u043C");
  }
  return json({ success: true, userId: user.id, role: "super_admin" });
}
async function logout(ctx) {
  await authenticate(ctx);
  const token = /^Bearer\s+(.+)$/i.exec(ctx.request.headers.get("Authorization") ?? "")?.[1] ?? "";
  await run(ctx.env.DB, "UPDATE sessions SET revoked_at=? WHERE id_hash=? AND revoked_at IS NULL", now(), await sha256(token));
  return json({ success: true });
}
async function categories(ctx) {
  const rows = await all(
    ctx.env.DB,
    "SELECT id,parent_id,name,slug,description,image_key,sort_order,is_custom FROM categories WHERE is_active=1 ORDER BY sort_order,name"
  );
  return json({ items: rows });
}
async function brands(ctx) {
  const rows = await all(ctx.env.DB, "SELECT id,name,slug,logo_key FROM brands WHERE is_active=1 ORDER BY name");
  return json({ items: rows });
}
async function adminCreateBrand(ctx) {
  await requireAdmin(ctx, "brands.manage");
  const body = await bodyJson(ctx.request);
  const name = asString(body.name), slug = asString(body.slug).toLowerCase();
  if (name.length < 2 || name.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 slug \u0431\u0440\u0435\u043D\u0434\u0430");
  const brandId = id(), timestamp = now();
  try {
    await run(ctx.env.DB, "INSERT INTO brands (id,name,slug,is_active,created_at,updated_at) VALUES (?,?,?,1,?,?)", brandId, name, slug, timestamp, timestamp);
  } catch {
    throw new HttpError(409, "BRAND_CONFLICT", "\u0411\u0440\u0435\u043D\u0434 \u0441 \u0442\u0430\u043A\u0438\u043C \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435\u043C \u0438\u043B\u0438 slug \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442");
  }
  await audit(ctx, "brands.create", "brand", brandId, { name, slug });
  return json({ id: brandId, name, slug }, 201);
}
async function adminWarehouses(ctx) {
  await requireAdmin(ctx, "inventory.view");
  return json({ items: await all(ctx.env.DB, "SELECT id,name,code,address FROM warehouses WHERE is_active=1 ORDER BY name") });
}
function intParam(value, fallback, min, max) {
  const parsed = value === null ? fallback : Number(value);
  return Number.isInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}
function orderableStockSql(table, key) {
  const column = table === "inventory" ? "product_id" : "variant_id";
  return `COALESCE((SELECT MAX(stock.quantity_on_hand-stock.quantity_reserved) FROM ${table} stock
    JOIN warehouses wh ON wh.id=stock.warehouse_id WHERE stock.${column}=${key} AND wh.is_active=1),0)`;
}
async function products(ctx) {
  const url = new URL(ctx.request.url);
  const page = intParam(url.searchParams.get("page"), 1, 1, 1e5), limit = intParam(url.searchParams.get("limit"), 24, 1, 100);
  const clauses = ["p.status='active'"], args = [];
  const q = asString(url.searchParams.get("q"));
  if (q) {
    const pattern = `%${q.slice(0, 100)}%`;
    clauses.push("(p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ? OR EXISTS(SELECT 1 FROM product_variants v WHERE v.product_id=p.id AND v.status='active' AND v.sku LIKE ?))");
    args.push(pattern, pattern, pattern, pattern);
  }
  const category = url.searchParams.get("category");
  if (category) {
    clauses.push("(p.category_id=? OR p.category_id IN (SELECT id FROM categories WHERE parent_id=? AND is_active=1))");
    args.push(category, category);
  }
  const brand = url.searchParams.get("brand");
  if (brand) {
    clauses.push("p.brand_id=?");
    args.push(brand);
  }
  const min = url.searchParams.get("minPrice");
  if (min !== null && /^\d+$/.test(min)) {
    clauses.push("COALESCE((SELECT MIN(v.price_kopecks) FROM product_variants v WHERE v.product_id=p.id AND v.status='active'),p.price_kopecks)>=?");
    args.push(Number(min));
  }
  const max = url.searchParams.get("maxPrice");
  if (max !== null && /^\d+$/.test(max)) {
    clauses.push("COALESCE((SELECT MIN(v.price_kopecks) FROM product_variants v WHERE v.product_id=p.id AND v.status='active'),p.price_kopecks)<=?");
    args.push(Number(max));
  }
  const sort = url.searchParams.get("sort");
  const effectivePrice = "COALESCE((SELECT MIN(v.price_kopecks) FROM product_variants v WHERE v.product_id=p.id AND v.status='active'),p.price_kopecks)";
  const order = sort === "price_asc" ? effectivePrice + " ASC" : sort === "price_desc" ? effectivePrice + " DESC" : sort === "name" ? "p.name COLLATE NOCASE ASC" : "p.created_at DESC";
  const where = clauses.join(" AND ");
  const count = await first(ctx.env.DB, `SELECT COUNT(*) AS total FROM products p WHERE ${where}`, ...args);
  const items = await all(
    ctx.env.DB,
    `SELECT p.id,p.sku,p.name,p.slug,p.description,p.brand_id,b.name AS brand_name,p.category_id,c.name AS category_name,COALESCE((SELECT MIN(v.price_kopecks) FROM product_variants v WHERE v.product_id=p.id AND v.status='active'),p.price_kopecks) AS price_kopecks,COALESCE((SELECT MIN(v.old_price_kopecks) FROM product_variants v WHERE v.product_id=p.id AND v.status='active'),p.old_price_kopecks) AS old_price_kopecks,
      (SELECT json_group_array(v.sku) FROM product_variants v WHERE v.product_id=p.id AND v.status='active') AS variant_skus_json,
      COALESCE((SELECT MAX(v.price_kopecks) > MIN(v.price_kopecks) FROM product_variants v WHERE v.product_id=p.id AND v.status='active'),0) AS price_from,
      (SELECT i.id FROM product_images i WHERE i.product_id=p.id ORDER BY i.is_primary DESC,i.sort_order LIMIT 1) AS image_id,
      CASE WHEN EXISTS(SELECT 1 FROM product_variants v WHERE v.product_id=p.id AND v.status='active')
        THEN COALESCE((SELECT SUM(vi.quantity_on_hand-vi.quantity_reserved) FROM variant_inventory vi JOIN warehouses w ON w.id=vi.warehouse_id JOIN product_variants v ON v.id=vi.variant_id WHERE v.product_id=p.id AND v.status='active' AND w.is_active=1),0)
        ELSE COALESCE((SELECT SUM(i.quantity_on_hand-i.quantity_reserved) FROM inventory i JOIN warehouses w ON w.id=i.warehouse_id WHERE i.product_id=p.id AND w.is_active=1),0) END AS available_quantity,
      CASE WHEN EXISTS(SELECT 1 FROM product_variants v WHERE v.product_id=p.id AND v.status='active')
        THEN (SELECT COALESCE(SUM(${orderableStockSql("variant_inventory", "v.id")}),0) FROM product_variants v WHERE v.product_id=p.id AND v.status='active')
        ELSE ${orderableStockSql("inventory", "p.id")} END AS orderable_quantity
     FROM products p LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories c ON c.id=p.category_id
     WHERE ${where} ORDER BY ${order},p.id LIMIT ? OFFSET ?`,
    ...args,
    limit,
    (page - 1) * limit
  );
  return json({ items: items.map((item) => ({ ...item, image_url: item.image_id ? new URL(ctx.request.url).origin + API_PREFIX + "/media/" + encodeURIComponent(String(item.image_id)) : null })), page, limit, total: count?.total ?? 0, pages: Math.ceil((count?.total ?? 0) / limit) });
}
async function productDetail(ctx, productKey) {
  const product = await first(
    ctx.env.DB,
    `SELECT p.id,p.sku,p.name,p.slug,p.description,p.brand_id,b.name AS brand_name,p.category_id,c.name AS category_name,p.price_kopecks,p.old_price_kopecks,p.is_featured
     FROM products p LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories c ON c.id=p.category_id
     WHERE p.status='active' AND (p.id=? OR p.slug=?)`,
    productKey,
    productKey
  );
  if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND", "\u0422\u043E\u0432\u0430\u0440 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const [images, attributes, variants, legacyStock] = await Promise.all([
    all(ctx.env.DB, "SELECT id,alt,sort_order,is_primary,created_at FROM product_images WHERE product_id=? ORDER BY is_primary DESC,sort_order", product.id).then((rows) => rows.map((item) => ({ ...item, url: new URL(ctx.request.url).origin + API_PREFIX + "/media/" + encodeURIComponent(String(item.id)) }))),
    all(ctx.env.DB, "SELECT id,name,value,unit,sort_order FROM product_attributes WHERE product_id=? ORDER BY sort_order,name", product.id),
    all(
      ctx.env.DB,
      `SELECT v.id,v.sku,v.barcode,v.name,v.attributes_json,v.price_kopecks,v.old_price_kopecks,v.status,
        ${orderableStockSql("variant_inventory", "v.id")} AS available_quantity
       FROM product_variants v WHERE v.product_id=? AND v.status='active' ORDER BY v.sort_order,v.name`,
      product.id
    ),
    first(ctx.env.DB, `SELECT ${orderableStockSql("inventory", "?")} AS available_quantity`, product.id)
  ]);
  const availableQuantity = variants.length ? variants.reduce((sum, v) => sum + Number(v.available_quantity ?? 0), 0) : legacyStock?.available_quantity ?? 0;
  return json({ product, images, attributes, variants, availableQuantity });
}
var MAX_PRODUCT_IMAGE_BYTES = 10 * 1024 * 1024;
var PRODUCT_IMAGE_TYPES = {
  "image/jpeg": { extension: "jpg", signature: (b) => b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255 },
  "image/png": { extension: "png", signature: (b) => b.length >= 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71 && b[4] === 13 && b[5] === 10 && b[6] === 26 && b[7] === 10 },
  "image/webp": { extension: "webp", signature: (b) => b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP" }
};
function requireProductMedia(ctx) {
  if (!ctx.env.PRODUCT_MEDIA) throw new HttpError(503, "MEDIA_STORAGE_NOT_CONFIGURED", "\u0425\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043E");
  return ctx.env.PRODUCT_MEDIA;
}
async function adminProductImages(ctx, productId) {
  await requireAdmin(ctx, "products.update");
  if (!await first(ctx.env.DB, "SELECT id FROM products WHERE id=?", productId)) throw new HttpError(404, "PRODUCT_NOT_FOUND", "\u0422\u043E\u0432\u0430\u0440 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const items = await all(ctx.env.DB, "SELECT id,alt,sort_order,is_primary,created_at FROM product_images WHERE product_id=? ORDER BY is_primary DESC,sort_order,created_at", productId);
  return json({ items: items.map((item) => ({ ...item, url: new URL(ctx.request.url).origin + API_PREFIX + "/media/" + encodeURIComponent(String(item.id)) })) });
}
async function adminUploadProductImage(ctx, productId) {
  await requireAdmin(ctx, "products.update");
  const bucket = requireProductMedia(ctx), product = await first(ctx.env.DB, "SELECT id,name FROM products WHERE id=?", productId);
  if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND", "\u0422\u043E\u0432\u0430\u0440 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const contentType = (ctx.request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase(), format = PRODUCT_IMAGE_TYPES[contentType];
  if (!format) throw new HttpError(415, "UNSUPPORTED_IMAGE_TYPE", "\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u044E\u0442\u0441\u044F \u0442\u043E\u043B\u044C\u043A\u043E JPEG, PNG \u0438 WebP");
  const declared = Number(ctx.request.headers.get("Content-Length") || 0);
  if (declared > MAX_PRODUCT_IMAGE_BYTES) throw new HttpError(413, "IMAGE_TOO_LARGE", "\u0420\u0430\u0437\u043C\u0435\u0440 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F \u043D\u0435 \u0434\u043E\u043B\u0436\u0435\u043D \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0442\u044C 10 \u041C\u0411");
  const bytes = new Uint8Array(await ctx.request.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_PRODUCT_IMAGE_BYTES) throw new HttpError(413, "IMAGE_TOO_LARGE", "\u0424\u0430\u0439\u043B \u043F\u0443\u0441\u0442\u043E\u0439 \u0438\u043B\u0438 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 10 \u041C\u0411");
  if (!format.signature(bytes)) throw new HttpError(415, "IMAGE_SIGNATURE_MISMATCH", "\u0421\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 \u0444\u0430\u0439\u043B\u0430 \u043D\u0435 \u0441\u043E\u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0443\u0435\u0442 \u0444\u043E\u0440\u043C\u0430\u0442\u0443 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F");
  const imageId = id(), timestamp = now(), objectKey = "products/" + productId + "/" + imageId + "." + format.extension;
  const alt = asString(ctx.request.headers.get("X-Image-Alt")).slice(0, 240) || product.name;
  const current = await first(ctx.env.DB, "SELECT COUNT(*) AS total FROM product_images WHERE product_id=?", productId), primary = (current?.total ?? 0) === 0 ? 1 : 0;
  await bucket.put(objectKey, bytes, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" }, customMetadata: { productId, imageId } });
  try {
    await run(ctx.env.DB, "INSERT INTO product_images (id,product_id,object_key,alt,sort_order,is_primary,created_at) VALUES (?,?,?,?,?,?,?)", imageId, productId, objectKey, alt, current?.total ?? 0, primary, timestamp);
  } catch {
    await bucket.delete(objectKey).catch(() => void 0);
    throw new HttpError(500, "IMAGE_METADATA_SAVE_FAILED", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u0442\u043E\u0432\u0430\u0440\u0430");
  }
  await audit(ctx, "products.image.upload", "product_image", imageId, { productId, contentType, bytes: bytes.length, isPrimary: !!primary });
  return json({ id: imageId, url: new URL(ctx.request.url).origin + API_PREFIX + "/media/" + encodeURIComponent(imageId), alt, isPrimary: !!primary }, 201);
}
async function adminDeleteProductImage(ctx, productId, imageId) {
  await requireAdmin(ctx, "products.update");
  const bucket = requireProductMedia(ctx);
  const image = await first(ctx.env.DB, "SELECT id,object_key,is_primary FROM product_images WHERE id=? AND product_id=?", imageId, productId);
  if (!image) throw new HttpError(404, "IMAGE_NOT_FOUND", "\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E");
  await run(ctx.env.DB, "DELETE FROM product_images WHERE id=? AND product_id=?", imageId, productId);
  await bucket.delete(image.object_key);
  if (image.is_primary) {
    const next = await first(ctx.env.DB, "SELECT id FROM product_images WHERE product_id=? ORDER BY sort_order,created_at LIMIT 1", productId);
    if (next) await run(ctx.env.DB, "UPDATE product_images SET is_primary=1 WHERE id=?", next.id);
  }
  await audit(ctx, "products.image.delete", "product_image", imageId, { productId });
  return json({ success: true });
}
async function serveProductImage(ctx, imageId) {
  const bucket = requireProductMedia(ctx), image = await first(ctx.env.DB, "SELECT i.object_key FROM product_images i JOIN products p ON p.id=i.product_id WHERE i.id=? AND p.status='active'", imageId);
  if (!image) throw new HttpError(404, "IMAGE_NOT_FOUND", "\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E");
  const object = await bucket.get(image.object_key);
  if (!object) throw new HttpError(404, "IMAGE_OBJECT_NOT_FOUND", "\u0424\u0430\u0439\u043B \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  return new Response(object.body, { status: 200, headers: { "Content-Type": object.httpMetadata?.contentType || "application/octet-stream", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "ETag": object.httpEtag, "Content-Disposition": 'inline; filename="product-image"' } });
}
async function requireAdmin(ctx, permission) {
  await authenticate(ctx);
  requirePermission(ctx, permission);
}
function rubToKopecks(value, field, row) {
  const raw = String(value ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) throw new HttpError(422, "IMPORT_VALIDATION_ERROR", "\u0421\u0442\u0440\u043E\u043A\u0430 " + row + ": \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u043F\u043E\u043B\u0435 \xAB" + field + "\xBB");
  const amount = Math.round(Number(raw) * 100);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new HttpError(422, "IMPORT_VALIDATION_ERROR", "\u0421\u0442\u0440\u043E\u043A\u0430 " + row + ": \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0446\u0435\u043D\u0430");
  return amount;
}
async function adminImportCatalog(ctx) {
  await requireAdmin(ctx, "products.create");
  requirePermission(ctx, "inventory.receive");
  const body = await bodyJson(ctx.request);
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const warehouseId = asString(body.warehouseId);
  if (!warehouseId || !await first(ctx.env.DB, "SELECT id FROM warehouses WHERE id=? AND is_active=1", warehouseId))
    throw new HttpError(422, "IMPORT_WAREHOUSE_REQUIRED", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0430\u043A\u0442\u0438\u0432\u043D\u044B\u0439 \u0441\u043A\u043B\u0430\u0434 \u0434\u043B\u044F \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0445 \u043E\u0441\u0442\u0430\u0442\u043A\u043E\u0432");
  if (!rows.length || rows.length > 100) throw new HttpError(422, "IMPORT_ROW_COUNT", "\u0418\u043C\u043F\u043E\u0440\u0442 \u0434\u043E\u043B\u0436\u0435\u043D \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 1 \u0434\u043E 100 \u0441\u0442\u0440\u043E\u043A");
  const seenSkus = /* @__PURE__ */ new Set(), seenSlugs = /* @__PURE__ */ new Set(), prepared = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index], line = index + 2;
    if (!row || typeof row !== "object") throw new HttpError(422, "IMPORT_VALIDATION_ERROR", "\u0421\u0442\u0440\u043E\u043A\u0430 " + line + ": \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C \u0442\u043E\u0432\u0430\u0440\u0430");
    const name = asString(row.name).trim(), sku = asString(row.sku).trim().toUpperCase();
    const categorySlug = asString(row.categorySlug).trim().toLowerCase(), brandSlug = asString(row.brandSlug).trim().toLowerCase();
    const stock = Number(row.stock), price = rubToKopecks(row.priceRub, "\u0426\u0435\u043D\u0430", line);
    const oldPriceRaw = String(row.oldPriceRub ?? "").trim();
    const oldPrice = oldPriceRaw ? rubToKopecks(oldPriceRaw, "\u0421\u0442\u0430\u0440\u0430\u044F \u0446\u0435\u043D\u0430", line) : null;
    const slug = sku.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (name.length < 2 || name.length > 240 || !/^[A-Z0-9._-]{2,64}$/.test(sku) || !slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(categorySlug) || !Number.isSafeInteger(stock) || stock < 0 || stock > 1e6 || asString(row.description).length > 1e4)
      throw new HttpError(422, "IMPORT_VALIDATION_ERROR", "\u0421\u0442\u0440\u043E\u043A\u0430 " + line + ": \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435, SKU, \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E \u0438 \u043E\u0441\u0442\u0430\u0442\u043E\u043A");
    if (seenSkus.has(sku) || seenSlugs.has(slug)) throw new HttpError(422, "IMPORT_DUPLICATE_IN_FILE", "\u0421\u0442\u0440\u043E\u043A\u0430 " + line + ": \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u0435\u0442\u0441\u044F SKU \u0438\u043B\u0438 slug");
    seenSkus.add(sku);
    seenSlugs.add(slug);
    const category = await first(ctx.env.DB, "SELECT id FROM categories WHERE (slug=? OR name=? COLLATE NOCASE) AND is_active=1", categorySlug, categorySlug);
    if (!category) throw new HttpError(422, "IMPORT_CATEGORY_NOT_FOUND", "\u0421\u0442\u0440\u043E\u043A\u0430 " + line + ": \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \xAB" + categorySlug + "\xBB \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
    await requireCategoryPermission(ctx, category.id, "products.create");
    const brand = brandSlug ? await first(ctx.env.DB, "SELECT id FROM brands WHERE (slug=? OR name=? COLLATE NOCASE) AND is_active=1", brandSlug, brandSlug) : null;
    if (brandSlug && !brand) throw new HttpError(422, "IMPORT_BRAND_NOT_FOUND", "\u0421\u0442\u0440\u043E\u043A\u0430 " + line + ": \u0431\u0440\u0435\u043D\u0434 \xAB" + brandSlug + "\xBB \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D. \u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0435\u0433\u043E \u0432 \u0430\u0434\u043C\u0438\u043D-\u043F\u0430\u043D\u0435\u043B\u0438.");
    prepared.push({ id: id(), sku, name, slug, description: asString(row.description).trim(), categoryId: category.id, brandId: brand?.id ?? null, price, oldPrice, stock });
  }
  const placeholders = prepared.map(() => "?").join(",");
  const existing = await all(ctx.env.DB, "SELECT sku FROM products WHERE sku IN (" + placeholders + ")", ...prepared.map((x) => x.sku));
  if (existing.length) throw new HttpError(409, "IMPORT_EXISTING_SKU", "\u0412 \u0431\u0430\u0437\u0435 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C SKU: " + existing.map((x) => x.sku).join(", ") + ". \u0418\u043C\u043F\u043E\u0440\u0442 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u043B.");
  const slugExisting = await all(ctx.env.DB, "SELECT slug FROM products WHERE slug IN (" + placeholders + ")", ...prepared.map((x) => x.slug));
  if (slugExisting.length) throw new HttpError(409, "IMPORT_EXISTING_SLUG", "\u0412 \u0431\u0430\u0437\u0435 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C slug: " + slugExisting.map((x) => x.slug).join(", ") + ". \u0418\u043C\u043F\u043E\u0440\u0442 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u043B.");
  const timestamp = now(), statements = [];
  for (const item of prepared) {
    statements.push(ctx.env.DB.prepare("INSERT INTO products (id,sku,name,slug,description,brand_id,category_id,price_kopecks,old_price_kopecks,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,'active',?,?)").bind(item.id, item.sku, item.name, item.slug, item.description, item.brandId, item.categoryId, item.price, item.oldPrice, timestamp, timestamp));
    if (item.stock > 0) {
      const movementId = id();
      statements.push(ctx.env.DB.prepare("INSERT INTO inventory (warehouse_id,product_id,quantity_on_hand,quantity_reserved,updated_at) VALUES (?,?,?,0,?)").bind(warehouseId, item.id, item.stock, timestamp));
      statements.push(ctx.env.DB.prepare("INSERT INTO inventory_movements (id,warehouse_id,product_id,movement_type,quantity_delta,reference_type,reference_id,actor_user_id,comment,created_at) VALUES (?,?,?,'receipt',?,'catalog_import',?,?,?,?)").bind(movementId, warehouseId, item.id, item.stock, movementId, ctx.user.id, "\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u0430\u044F \u043F\u0440\u0438\u0451\u043C\u043A\u0430 \u043F\u0440\u0438 \u0438\u043C\u043F\u043E\u0440\u0442\u0435 \u043A\u0430\u0442\u0430\u043B\u043E\u0433\u0430", timestamp));
    }
  }
  try {
    await ctx.env.DB.batch(statements);
  } catch {
    throw new HttpError(409, "IMPORT_BATCH_CONFLICT", "\u0418\u043C\u043F\u043E\u0440\u0442 \u043E\u0442\u043C\u0435\u043D\u0451\u043D \u0446\u0435\u043B\u0438\u043A\u043E\u043C: \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0443\u043D\u0438\u043A\u0430\u043B\u044C\u043D\u043E\u0441\u0442\u044C SKU, slug \u0438 \u043E\u0441\u0442\u0430\u0442\u043A\u0438. \u041D\u0438 \u043E\u0434\u043D\u0430 \u0441\u0442\u0440\u043E\u043A\u0430 \u043D\u0435 \u0431\u044B\u043B\u0430 \u043F\u0440\u0438\u043C\u0435\u043D\u0435\u043D\u0430.");
  }
  for (const item of prepared) await audit(ctx, "catalog.import.create", "product", item.id, { sku: item.sku, name: item.name, price_kopecks: item.price, initial_stock: item.stock, warehouse_id: warehouseId });
  return json({ imported: prepared.length, stocked: prepared.filter((x) => x.stock > 0).length, warehouseId, items: prepared.map((x) => ({ id: x.id, sku: x.sku, name: x.name })) }, 201);
}
async function adminCreateProduct(ctx) {
  await requireAdmin(ctx, "products.create");
  const body = await bodyJson(ctx.request);
  const name = asString(body.name), sku = asString(body.sku).toUpperCase(), slug = asString(body.slug).toLowerCase();
  const price = Number(body.priceKopecks), description = asString(body.description), categoryId = asString(body.categoryId) || null, brandId = asString(body.brandId) || null;
  const fields = {};
  if (name.length < 2 || name.length > 240) fields.name = "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u043B\u0436\u043D\u043E \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 2 \u0434\u043E 240 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432";
  if (!/^[A-Z0-9._-]{2,64}$/.test(sku)) fields.sku = "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0430\u0440\u0442\u0438\u043A\u0443\u043B";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fields.slug = "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 slug";
  if (!Number.isSafeInteger(price) || price < 0) fields.priceKopecks = "\u0426\u0435\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0446\u0435\u043B\u044B\u043C \u0447\u0438\u0441\u043B\u043E\u043C \u043A\u043E\u043F\u0435\u0435\u043A";
  if (Object.keys(fields).length) throw new HttpError(422, "VALIDATION_ERROR", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0442\u043E\u0432\u0430\u0440", fields);
  await requireCategoryPermission(ctx, categoryId, "products.create");
  const productId = id(), timestamp = now();
  try {
    await run(
      ctx.env.DB,
      "INSERT INTO products (id,sku,name,slug,description,brand_id,category_id,price_kopecks,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      productId,
      sku,
      name,
      slug,
      description,
      brandId,
      categoryId,
      price,
      body.status === "active" ? "active" : "draft",
      timestamp,
      timestamp
    );
  } catch {
    throw new HttpError(409, "PRODUCT_CONFLICT", "\u0410\u0440\u0442\u0438\u043A\u0443\u043B, slug \u0438\u043B\u0438 \u0441\u0432\u044F\u0437\u0430\u043D\u043D\u0430\u044F \u0441\u0443\u0449\u043D\u043E\u0441\u0442\u044C \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0442");
  }
  await audit(ctx, "products.create", "product", productId, { sku, name, price_kopecks: price });
  return json({ id: productId, sku, name, slug, priceKopecks: price, status: body.status === "active" ? "active" : "draft" }, 201);
}
async function adminCreateVariant(ctx, productId) {
  await requireAdmin(ctx, "products.update");
  const body = await bodyJson(ctx.request);
  const product = await first(ctx.env.DB, "SELECT id,category_id FROM products WHERE id=?", productId);
  if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND", "\u0422\u043E\u0432\u0430\u0440 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  await requireCategoryPermission(ctx, product.category_id, "products.update");
  const sku = asString(body.sku).toUpperCase(), name = asString(body.name), barcode = asString(body.barcode) || null;
  const price = body.priceKopecks;
  if (!/^[A-Z0-9._-]{2,64}$/.test(sku) || typeof price !== "number" || !Number.isSafeInteger(price) || price < 0 || name.length > 120)
    throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0435 SKU, \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 \u0446\u0435\u043D\u0443 \u0432 \u043A\u043E\u043F\u0435\u0439\u043A\u0430\u0445");
  const attributes = body.attributes && typeof body.attributes === "object" && !Array.isArray(body.attributes) ? body.attributes : {};
  const variantId = id(), timestamp = now();
  try {
    await run(
      ctx.env.DB,
      "INSERT INTO product_variants (id,product_id,sku,barcode,name,attributes_json,price_kopecks,old_price_kopecks,status,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      variantId,
      productId,
      sku,
      barcode,
      name,
      JSON.stringify(attributes),
      price,
      typeof body.oldPriceKopecks === "number" && Number.isSafeInteger(body.oldPriceKopecks) && body.oldPriceKopecks >= 0 ? body.oldPriceKopecks : null,
      body.status === "archived" ? "archived" : "active",
      typeof body.sortOrder === "number" && Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
      timestamp,
      timestamp
    );
  } catch {
    throw new HttpError(409, "VARIANT_CONFLICT", "\u0422\u0430\u043A\u043E\u0439 SKU \u0438\u043B\u0438 \u0448\u0442\u0440\u0438\u0445\u043A\u043E\u0434 \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442");
  }
  await audit(ctx, "products.variant.create", "product_variant", variantId, { productId, sku, price_kopecks: price });
  return json({ id: variantId, productId, sku, barcode, name, priceKopecks: price }, 201);
}
async function adminUpdateProduct(ctx, productId) {
  await requireAdmin(ctx, "products.update");
  const body = await bodyJson(ctx.request);
  const existing = await first(ctx.env.DB, "SELECT id,category_id FROM products WHERE id=?", productId);
  if (!existing) throw new HttpError(404, "PRODUCT_NOT_FOUND", "\u0422\u043E\u0432\u0430\u0440 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const nextCategory = body.categoryId === void 0 ? existing.category_id : asString(body.categoryId) || null;
  await requireCategoryPermission(ctx, nextCategory, "products.update");
  const allowed = /* @__PURE__ */ new Set(["name", "slug", "description", "brandId", "categoryId", "priceKopecks", "oldPriceKopecks", "status", "isFeatured"]);
  const fields = Object.keys(body).filter((k) => allowed.has(k));
  if (!fields.length) throw new HttpError(422, "EMPTY_UPDATE", "\u041D\u0435\u0442 \u043F\u043E\u043B\u0435\u0439 \u0434\u043B\u044F \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F");
  const map = { name: "name", slug: "slug", description: "description", brandId: "brand_id", categoryId: "category_id", priceKopecks: "price_kopecks", oldPriceKopecks: "old_price_kopecks", status: "status", isFeatured: "is_featured" };
  const sets = [], values = [];
  for (const key of fields) {
    let value = body[key];
    if (key === "priceKopecks" || key === "oldPriceKopecks") {
      if (value !== null && (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)) throw new HttpError(422, "VALIDATION_ERROR", "\u0426\u0435\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0446\u0435\u043B\u044B\u043C \u0447\u0438\u0441\u043B\u043E\u043C \u043A\u043E\u043F\u0435\u0435\u043A");
    }
    if (key === "status" && !["draft", "active", "archived"].includes(String(value))) throw new HttpError(422, "VALIDATION_ERROR", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441");
    if (key === "isFeatured") value = value ? 1 : 0;
    if (key === "brandId" || key === "categoryId") value = asString(value) || null;
    sets.push(`${map[key]}=?`);
    values.push(value);
  }
  sets.push("updated_at=?");
  values.push(now(), productId);
  try {
    await run(ctx.env.DB, `UPDATE products SET ${sets.join(",")} WHERE id=?`, ...values);
  } catch {
    throw new HttpError(409, "PRODUCT_CONFLICT", "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043A\u043E\u043D\u0444\u043B\u0438\u043A\u0442\u0443\u0435\u0442 \u0441 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u043C\u0438 \u0434\u0430\u043D\u043D\u044B\u043C\u0438");
  }
  await audit(ctx, "products.update", "product", productId, { fields });
  return json({ success: true });
}
async function adminCreateCategory(ctx) {
  await requireAdmin(ctx, "categories.create");
  const body = await bodyJson(ctx.request), name = asString(body.name), slug = asString(body.slug).toLowerCase();
  if (name.length < 2 || name.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new HttpError(422, "VALIDATION_ERROR", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 slug \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438");
  const categoryId = id(), timestamp = now(), parentId = asString(body.parentId) || null;
  if (parentId && !await first(ctx.env.DB, "SELECT id FROM categories WHERE id=?", parentId)) throw new HttpError(422, "INVALID_PARENT", "\u0420\u043E\u0434\u0438\u0442\u0435\u043B\u044C\u0441\u043A\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
  try {
    await run(
      ctx.env.DB,
      "INSERT INTO categories (id,parent_id,name,slug,description,sort_order,is_active,is_custom,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,1,1,?,?,?)",
      categoryId,
      parentId,
      name,
      slug,
      asString(body.description),
      typeof body.sortOrder === "number" && Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
      ctx.user.id,
      timestamp,
      timestamp
    );
  } catch {
    throw new HttpError(409, "CATEGORY_CONFLICT", "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u0441 \u0442\u0430\u043A\u0438\u043C slug \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442");
  }
  await audit(ctx, "categories.create", "category", categoryId, { name, slug, parentId });
  return json({ id: categoryId, name, slug, parentId, isCustom: true }, 201);
}
async function adminGetCategoryPermissions(ctx, categoryId) {
  await requireAdmin(ctx, "categories.permissions.manage");
  if (!await first(ctx.env.DB, "SELECT id FROM categories WHERE id=?", categoryId)) throw new HttpError(404, "CATEGORY_NOT_FOUND", "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
  const items = await all(ctx.env.DB, "SELECT cp.permission_id,p.code AS permission,cp.role_id,r.name AS role_name,cp.effect FROM category_permissions cp JOIN permissions p ON p.id=cp.permission_id JOIN roles r ON r.id=cp.role_id WHERE cp.category_id=? ORDER BY r.name,p.code", categoryId);
  return json({ items });
}
async function adminSetCategoryPermissions(ctx, categoryId) {
  await requireAdmin(ctx, "categories.permissions.manage");
  const body = await bodyJson(ctx.request), rules = Array.isArray(body.rules) ? body.rules : [];
  if (rules.length > 200) throw new HttpError(422, "TOO_MANY_RULES", "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u043D\u043E\u0433\u043E \u043F\u0440\u0430\u0432\u0438\u043B");
  if (!await first(ctx.env.DB, "SELECT id FROM categories WHERE id=?", categoryId)) throw new HttpError(404, "CATEGORY_NOT_FOUND", "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
  const valid = await all(ctx.env.DB, "SELECT id,code FROM permissions");
  const roles = await all(ctx.env.DB, "SELECT id FROM roles");
  const permissionMap = new Map(valid.map((x) => [x.code, x.id])), roleIds = new Set(roles.map((x) => x.id));
  const statements = [ctx.env.DB.prepare("DELETE FROM category_permissions WHERE category_id=?").bind(categoryId)];
  for (const rule of rules) {
    const permissionId = permissionMap.get(asString(rule.permission));
    const roleId = asString(rule.roleId);
    if (!permissionId || !roleIds.has(roleId) || !["allow", "deny"].includes(String(rule.effect))) throw new HttpError(422, "INVALID_CATEGORY_RULE", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u043F\u0440\u0430\u0432\u0438\u043B\u043E \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438");
    statements.push(ctx.env.DB.prepare("INSERT INTO category_permissions (category_id,permission_id,role_id,effect) VALUES (?,?,?,?)").bind(categoryId, permissionId, roleId, rule.effect));
  }
  await ctx.env.DB.batch(statements);
  await audit(ctx, "categories.permissions.update", "category", categoryId, { rules: rules.length });
  return json({ success: true, rules: rules.length });
}
async function adminInventory(ctx) {
  await requireAdmin(ctx, "inventory.view");
  const url = new URL(ctx.request.url), productId = url.searchParams.get("productId"), warehouseId = url.searchParams.get("warehouseId");
  const where = [], args = [];
  if (productId) {
    where.push("stock.product_id=?");
    args.push(productId);
  }
  if (warehouseId) {
    where.push("stock.warehouse_id=?");
    args.push(warehouseId);
  }
  const rows = await all(
    ctx.env.DB,
    `SELECT * FROM (
       SELECT i.warehouse_id,w.name AS warehouse_name,i.product_id,NULL AS variant_id,p.sku,p.name AS product_name,i.quantity_on_hand,i.quantity_reserved,(i.quantity_on_hand-i.quantity_reserved) AS available_quantity,i.updated_at
       FROM inventory i JOIN warehouses w ON w.id=i.warehouse_id JOIN products p ON p.id=i.product_id
       UNION ALL
       SELECT vi.warehouse_id,w.name AS warehouse_name,v.product_id,v.id AS variant_id,v.sku,CASE WHEN v.name='' THEN p.name ELSE p.name||' \u2014 '||v.name END AS product_name,vi.quantity_on_hand,vi.quantity_reserved,(vi.quantity_on_hand-vi.quantity_reserved) AS available_quantity,vi.updated_at
       FROM variant_inventory vi JOIN warehouses w ON w.id=vi.warehouse_id JOIN product_variants v ON v.id=vi.variant_id JOIN products p ON p.id=v.product_id
     ) stock
     ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY warehouse_name,product_name LIMIT 500`,
    ...args
  );
  return json({ items: rows });
}
async function adminInventoryMovement(ctx) {
  await authenticate(ctx);
  const body = await bodyJson(ctx.request), type = asString(body.type), productId = asString(body.productId), variantId = asString(body.variantId), warehouseId = asString(body.warehouseId), quantity = Number(body.quantity);
  const permission = type === "receipt" || type === "return" ? "inventory.receive" : type === "write_off" ? "inventory.write_off" : "inventory.adjust";
  requirePermission(ctx, permission);
  if (!["receipt", "return", "write_off", "adjustment"].includes(type) || !productId && !variantId || productId && variantId || !warehouseId || !Number.isSafeInteger(quantity) || quantity === 0)
    throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043E\u0434\u0438\u043D \u0442\u043E\u0432\u0430\u0440 \u0438\u043B\u0438 \u0432\u0430\u0440\u0438\u0430\u043D\u0442 SKU, \u0441\u043A\u043B\u0430\u0434, \u0442\u0438\u043F \u0434\u0432\u0438\u0436\u0435\u043D\u0438\u044F \u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E");
  const delta = type === "write_off" ? -Math.abs(quantity) : type === "adjustment" ? quantity : Math.abs(quantity);
  const movementId = id(), timestamp = now(), comment = asString(body.comment).slice(0, 500);
  const table = variantId ? "variant_inventory" : "inventory";
  const key = variantId ? "variant_id" : "product_id";
  const ledger = variantId ? "variant_inventory_movements" : "inventory_movements";
  const itemId = variantId || productId;
  const adjust = delta < 0 ? ctx.env.DB.prepare(`UPDATE ${table} SET quantity_on_hand=quantity_on_hand+?,updated_at=?
        WHERE warehouse_id=? AND ${key}=? AND quantity_on_hand+?>=quantity_reserved
        AND EXISTS(SELECT 1 FROM warehouses WHERE id=? AND is_active=1)`).bind(delta, timestamp, warehouseId, itemId, delta, warehouseId) : ctx.env.DB.prepare(`INSERT INTO ${table} (warehouse_id,${key},quantity_on_hand,quantity_reserved,updated_at)
        SELECT ?,?,?,0,? WHERE EXISTS(SELECT 1 FROM warehouses WHERE id=? AND is_active=1)
        ON CONFLICT(warehouse_id,${key}) DO UPDATE SET quantity_on_hand=${table}.quantity_on_hand+excluded.quantity_on_hand,updated_at=excluded.updated_at`).bind(warehouseId, itemId, delta, timestamp, warehouseId);
  const results = await ctx.env.DB.batch([
    adjust,
    ctx.env.DB.prepare(`INSERT INTO ${ledger} (id,warehouse_id,${key},movement_type,quantity_delta,reference_type,reference_id,actor_user_id,comment,created_at)
      SELECT ?,?,?,?,?,'manual',?,?,?,? WHERE changes()=1`).bind(movementId, warehouseId, itemId, type, delta, movementId, ctx.user.id, comment, timestamp)
  ]);
  if ((results[0]?.meta?.changes ?? 0) !== 1 || (results[1]?.meta?.changes ?? 0) !== 1) throw new HttpError(409, "INVENTORY_CONFLICT", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043E\u0441\u0442\u0430\u0442\u043E\u043A: \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043A\u043B\u0430\u0434, SKU \u0438 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0435 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E");
  await audit(ctx, "inventory.movement.create", variantId ? "variant_inventory_movement" : "inventory_movement", movementId, { warehouseId, productId: productId || null, variantId: variantId || null, type, delta });
  return json({ id: movementId, warehouseId, productId: productId || null, variantId: variantId || null, type, quantityDelta: delta }, 201);
}
async function ensureActiveCart(ctx) {
  const found = await first(ctx.env.DB, "SELECT id FROM carts WHERE user_id=? AND status='active'", ctx.user.id);
  if (found) return found.id;
  const cartId = id(), timestamp = now();
  try {
    await run(ctx.env.DB, "INSERT INTO carts (id,user_id,status,created_at,updated_at) VALUES (?,?,'active',?,?)", cartId, ctx.user.id, timestamp, timestamp);
    return cartId;
  } catch {
    const raced = await first(ctx.env.DB, "SELECT id FROM carts WHERE user_id=? AND status='active'", ctx.user.id);
    if (raced) return raced.id;
    throw new HttpError(500, "CART_CREATE_FAILED", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0437\u0434\u0430\u0442\u044C \u043A\u043E\u0440\u0437\u0438\u043D\u0443");
  }
}
async function cartLines(ctx, cartId) {
  return all(
    ctx.env.DB,
    `SELECT cl.id AS cart_line_id,cl.product_id,cl.variant_id,cl.quantity,p.name AS product_name,v.name AS variant_name,
      CASE WHEN cl.variant_id IS NULL THEN p.sku ELSE v.sku END AS sku,
      CASE WHEN cl.variant_id IS NULL THEN p.price_kopecks ELSE v.price_kopecks END AS price_kopecks,
      CASE WHEN cl.variant_id IS NULL THEN p.old_price_kopecks ELSE v.old_price_kopecks END AS old_price_kopecks,
      p.category_id,
      CASE WHEN cl.variant_id IS NULL
        THEN ${orderableStockSql("inventory", "p.id")}
        ELSE ${orderableStockSql("variant_inventory", "v.id")}
      END AS available_quantity
     FROM cart_lines cl JOIN products p ON p.id=cl.product_id
     LEFT JOIN product_variants v ON v.id=cl.variant_id
     WHERE cl.cart_id=? AND p.status='active' AND (cl.variant_id IS NULL OR v.status='active')
     ORDER BY cl.created_at`,
    cartId
  );
}
async function cartResponse(ctx) {
  if (!ctx.user) await authenticate(ctx);
  const cartId = await ensureActiveCart(ctx), items = await cartLines(ctx, cartId);
  const subtotal = items.reduce((sum, item) => sum + Number(item.price_kopecks) * Number(item.quantity), 0);
  return json({ cartId, items, subtotalKopecks: subtotal, currency: "RUB" });
}
async function cartAddItem(ctx) {
  await authenticate(ctx);
  const body = await bodyJson(ctx.request), productId = asString(body.productId), variantId = asString(body.variantId) || null;
  const quantity = body.quantity === void 0 ? 1 : Number(body.quantity);
  if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0442\u043E\u0432\u0430\u0440 \u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043E\u0442 1 \u0434\u043E 99");
  const product = await first(ctx.env.DB, "SELECT id,status FROM products WHERE id=?", productId);
  if (!product || product.status !== "active") throw new HttpError(404, "PRODUCT_NOT_AVAILABLE", "\u0422\u043E\u0432\u0430\u0440 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D");
  if (variantId && !await first(ctx.env.DB, "SELECT id FROM product_variants WHERE id=? AND product_id=? AND status='active'", variantId, productId))
    throw new HttpError(422, "INVALID_VARIANT", "\u0412\u0430\u0440\u0438\u0430\u043D\u0442 \u0442\u043E\u0432\u0430\u0440\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const hasVariants = await first(ctx.env.DB, "SELECT id FROM product_variants WHERE product_id=? AND status='active' LIMIT 1", productId);
  if (hasVariants && !variantId) throw new HttpError(422, "VARIANT_REQUIRED", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0432\u0430\u0440\u0438\u0430\u043D\u0442 \u0442\u043E\u0432\u0430\u0440\u0430");
  const cartId = await ensureActiveCart(ctx), timestamp = now();
  const available = variantId ? orderableStockSql("variant_inventory", "?4") : orderableStockSql("inventory", "?3");
  const match = variantId ? "variant_id=?4" : "product_id=?3 AND variant_id IS NULL";
  const conflict = variantId ? "(cart_id,variant_id) WHERE variant_id IS NOT NULL" : "(cart_id,product_id) WHERE variant_id IS NULL";
  const changes = ctx.env.DB.prepare(`INSERT INTO cart_lines (id,cart_id,product_id,variant_id,quantity,created_at,updated_at)
    SELECT ?1,?2,?3,?4,?5,?6,?6 WHERE EXISTS(SELECT 1 FROM carts WHERE id=?2 AND status='active')
      AND ?5+COALESCE((SELECT quantity FROM cart_lines WHERE cart_id=?2 AND ${match}),0)<=MIN(99,${available})
    ON CONFLICT${conflict} DO UPDATE SET quantity=cart_lines.quantity+excluded.quantity,updated_at=excluded.updated_at`).bind(id(), cartId, productId, variantId, quantity, timestamp);
  if (!await applyCartChange(ctx, cartId, changes)) {
    if (!await first(ctx.env.DB, "SELECT id FROM carts WHERE id=? AND status='active'", cartId))
      throw new HttpError(409, "CART_CHANGED", "\u041A\u043E\u0440\u0437\u0438\u043D\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0435\u0451 \u0438 \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0441\u043D\u043E\u0432\u0430.");
    throw cartQuantityError();
  }
  return cartResponse(ctx);
}
async function cartUpdateItem(ctx, lineId) {
  await authenticate(ctx);
  const body = await bodyJson(ctx.request), quantity = Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new HttpError(422, "VALIDATION_ERROR", "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C \u043E\u0442 1 \u0434\u043E 99");
  const cart = await first(ctx.env.DB, "SELECT id FROM carts WHERE user_id=? AND status='active'", ctx.user.id);
  if (!cart) throw new HttpError(404, "CART_NOT_FOUND", "\u041A\u043E\u0440\u0437\u0438\u043D\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
  const changes = ctx.env.DB.prepare(`UPDATE cart_lines SET quantity=?1,updated_at=?2 WHERE id=?3 AND cart_id=?4
    AND EXISTS(SELECT 1 FROM carts WHERE id=?4 AND status='active')
    AND (?1<=quantity OR ?1<=CASE WHEN variant_id IS NULL THEN ${orderableStockSql("inventory", "cart_lines.product_id")}
      ELSE ${orderableStockSql("variant_inventory", "cart_lines.variant_id")} END)`).bind(quantity, now(), lineId, cart.id);
  if (!await applyCartChange(ctx, cart.id, changes)) {
    if (!await first(ctx.env.DB, "SELECT cl.id FROM cart_lines cl JOIN carts c ON c.id=cl.cart_id WHERE cl.id=? AND c.id=? AND c.status='active'", lineId, cart.id))
      throw new HttpError(409, "CART_LINE_NOT_FOUND", "\u041A\u043E\u0440\u0437\u0438\u043D\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0435\u0451 \u0438 \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0441\u043D\u043E\u0432\u0430.");
    throw cartQuantityError();
  }
  return cartResponse(ctx);
}
async function cartDeleteItem(ctx, lineId) {
  await authenticate(ctx);
  const cart = await first(ctx.env.DB, "SELECT id FROM carts WHERE user_id=? AND status='active'", ctx.user.id);
  if (!cart) throw new HttpError(404, "CART_NOT_FOUND", "\u041A\u043E\u0440\u0437\u0438\u043D\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
  await applyCartChange(ctx, cart.id, ctx.env.DB.prepare("DELETE FROM cart_lines WHERE id=? AND cart_id=? AND EXISTS(SELECT 1 FROM carts WHERE id=? AND status='active')").bind(lineId, cart.id, cart.id));
  return cartResponse(ctx);
}
function cartQuantityError() {
  return new HttpError(409, "CART_QUANTITY_UNAVAILABLE", "\u041D\u0435\u043B\u044C\u0437\u044F \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0441\u0442\u043E\u043B\u044C\u043A\u043E \u0435\u0434\u0438\u043D\u0438\u0446 \u0442\u043E\u0432\u0430\u0440\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043E\u0441\u0442\u0430\u0442\u043E\u043A \u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0432 \u043A\u043E\u0440\u0437\u0438\u043D\u0435.");
}
async function applyCartChange(ctx, cartId, change) {
  const [result] = await ctx.env.DB.batch([
    change,
    ctx.env.DB.prepare("UPDATE carts SET updated_at=MAX(updated_at+1,?) WHERE id=? AND status='active' AND changes() > 0").bind(now(), cartId)
  ]);
  return (result.meta?.changes ?? 0) > 0;
}
async function clearCart(ctx) {
  await authenticate(ctx);
  const cart = await first(ctx.env.DB, "SELECT id FROM carts WHERE user_id=? AND status='active'", ctx.user.id);
  if (cart) await applyCartChange(ctx, cart.id, ctx.env.DB.prepare("DELETE FROM cart_lines WHERE cart_id=? AND EXISTS(SELECT 1 FROM carts WHERE id=? AND status='active')").bind(cart.id, cart.id));
  return cartResponse(ctx);
}
async function settingValue(ctx, key) {
  const row = await first(ctx.env.DB, "SELECT value_json FROM site_settings WHERE key=?", key);
  if (!row) return null;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return null;
  }
}
async function buildCheckoutQuote(ctx, body) {
  const cart = await first(ctx.env.DB, "SELECT id,updated_at FROM carts WHERE user_id=? AND status='active'", ctx.user.id);
  if (!cart) throw new HttpError(409, "CART_EMPTY", "\u041A\u043E\u0440\u0437\u0438\u043D\u0430 \u043F\u0443\u0441\u0442\u0430");
  const items = await cartLines(ctx, cart.id);
  if (!items.length) throw new HttpError(409, "CART_EMPTY", "\u041A\u043E\u0440\u0437\u0438\u043D\u0430 \u043F\u0443\u0441\u0442\u0430");
  for (const item of items) {
    if (Number(item.available_quantity) < Number(item.quantity)) throw new HttpError(409, "INSUFFICIENT_STOCK", `\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043E\u0441\u0442\u0430\u0442\u043A\u0430 \u0442\u043E\u0432\u0430\u0440\u0430 \xAB${item.product_name}\xBB`);
  }
  const subtotal = items.reduce((sum, item) => sum + Number(item.price_kopecks) * Number(item.quantity), 0);
  const method = asString(body.deliveryMethod) || "pickup";
  let delivery = 0, deliverySnapshot;
  if (method === "pickup") {
    const enabled = await settingValue(ctx, "delivery.pickup.enabled");
    if (enabled === false) throw new HttpError(422, "DELIVERY_METHOD_DISABLED", "\u0421\u0430\u043C\u043E\u0432\u044B\u0432\u043E\u0437 \u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D");
    deliverySnapshot = { method: "pickup", ...PICKUP };
  } else if (method === "courier") {
    const enabled = await settingValue(ctx, "delivery.courier.enabled");
    const configuredPrice = await settingValue(ctx, "delivery.courier.price_kopecks");
    if (enabled !== true || typeof configuredPrice !== "number" || !Number.isSafeInteger(configuredPrice) || configuredPrice < 0)
      throw new HttpError(503, "DELIVERY_NOT_CONFIGURED", "\u0422\u0430\u0440\u0438\u0444 \u043A\u0443\u0440\u044C\u0435\u0440\u0441\u043A\u043E\u0439 \u0434\u043E\u0441\u0442\u0430\u0432\u043A\u0438 \u0435\u0449\u0451 \u043D\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u043E\u043C");
    const address = body.address && typeof body.address === "object" && !Array.isArray(body.address) ? body.address : {};
    const city = asString(address.city) || "\u041C\u043E\u0441\u043A\u0432\u0430";
    if (city.toLowerCase() !== "\u043C\u043E\u0441\u043A\u0432\u0430") throw new HttpError(422, "DELIVERY_OUTSIDE_MOSCOW", "\u0414\u043E\u0441\u0442\u0430\u0432\u043A\u0430 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u0442\u043E\u043B\u044C\u043A\u043E \u043F\u043E \u041C\u043E\u0441\u043A\u0432\u0435");
    const street = asString(address.street), building = asString(address.building), recipient = asString(address.recipient), phone = asString(address.phone);
    if (!street || !building || !recipient || !phone) throw new HttpError(422, "INVALID_DELIVERY_ADDRESS", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0443\u043B\u0438\u0446\u0443, \u0434\u043E\u043C, \u043F\u043E\u043B\u0443\u0447\u0430\u0442\u0435\u043B\u044F \u0438 \u0442\u0435\u043B\u0435\u0444\u043E\u043D");
    const freeThreshold = await settingValue(ctx, "delivery.free_threshold_kopecks");
    delivery = typeof freeThreshold === "number" && subtotal >= freeThreshold ? 0 : configuredPrice;
    deliverySnapshot = { method: "courier", city: "\u041C\u043E\u0441\u043A\u0432\u0430", street, building, apartment: asString(address.apartment), entrance: asString(address.entrance), comment: asString(address.comment), recipient, phone };
  } else throw new HttpError(422, "INVALID_DELIVERY_METHOD", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B\u0439 \u0441\u043F\u043E\u0441\u043E\u0431 \u0434\u043E\u0441\u0442\u0430\u0432\u043A\u0438");
  return { cartId: cart.id, cartVersion: cart.updated_at, items, subtotal, delivery, total: subtotal + delivery, deliverySnapshot };
}
async function checkoutQuote(ctx) {
  await authenticate(ctx);
  const body = await bodyJson(ctx.request), quote = await buildCheckoutQuote(ctx, body);
  return json({ cartId: quote.cartId, cartVersion: quote.cartVersion, items: quote.items, subtotalKopecks: quote.subtotal, deliveryKopecks: quote.delivery, totalKopecks: quote.total, currency: "RUB", delivery: quote.deliverySnapshot });
}
async function checkoutCreateOrder(ctx) {
  await authenticate(ctx);
  const key = ctx.request.headers.get("Idempotency-Key") || "";
  if (key.length < 16 || key.length > 128) throw new HttpError(400, "IDEMPOTENCY_KEY_REQUIRED", "\u041F\u0435\u0440\u0435\u0434\u0430\u0439\u0442\u0435 Idempotency-Key \u0434\u043B\u0438\u043D\u043E\u0439 \u043E\u0442 16 \u0434\u043E 128 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432");
  const routeKey = "POST:/api/v1/checkout/orders", keyHash = await sha256(ctx.user.id + ":" + routeKey + ":" + key);
  const existing = await first(ctx.env.DB, "SELECT response_json,response_code,expires_at FROM idempotency_keys WHERE key_hash=?", keyHash);
  if (existing && existing.expires_at > now()) {
    if (existing.response_json) return new Response(existing.response_json, { status: existing.response_code ?? 201, headers: JSON_HEADERS });
    throw new HttpError(409, "REQUEST_IN_PROGRESS", "\u0417\u0430\u043F\u0440\u043E\u0441 \u0441 \u0442\u0430\u043A\u0438\u043C \u043A\u043B\u044E\u0447\u043E\u043C \u0443\u0436\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F");
  }
  if (existing) await run(ctx.env.DB, "DELETE FROM idempotency_keys WHERE key_hash=? AND expires_at<=?", keyHash, now());
  const body = await bodyJson(ctx.request), phone = normalizeCheckoutPhone(asString(body.phone)), comment = asString(body.comment).slice(0, 1e3);
  if (!phone) throw new HttpError(422, "VALIDATION_ERROR", "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u043D\u0442\u0430\u043A\u0442\u043D\u044B\u0439 \u0442\u0435\u043B\u0435\u0444\u043E\u043D", { phone: CHECKOUT_PHONE_ERROR });
  if (!onlinePaymentAvailable(ctx)) throw new HttpError(503, "CHECKOUT_PAYMENT_UNAVAILABLE", "\u041E\u043D\u043B\u0430\u0439\u043D-\u043E\u043F\u043B\u0430\u0442\u0430 \u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430. \u0422\u043E\u0432\u0430\u0440\u044B \u043E\u0441\u0442\u0430\u044E\u0442\u0441\u044F \u0432 \u043A\u043E\u0440\u0437\u0438\u043D\u0435.");
  const quote = await buildCheckoutQuote(ctx, body);
  if (typeof body.expectedCartId !== "string" || !Number.isSafeInteger(body.expectedCartVersion) || !Number.isSafeInteger(body.expectedTotalKopecks))
    throw new HttpError(409, "CHECKOUT_QUOTE_REQUIRED", "\u041F\u0435\u0440\u0435\u0434 \u043E\u0444\u043E\u0440\u043C\u043B\u0435\u043D\u0438\u0435\u043C \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u0443\u044E \u043A\u043E\u0440\u0437\u0438\u043D\u0443 \u0438 \u0441\u0443\u043C\u043C\u0443 \u0437\u0430\u043A\u0430\u0437\u0430.");
  if (body.expectedCartId !== quote.cartId || body.expectedCartVersion !== quote.cartVersion)
    throw new HttpError(409, "CHECKOUT_CART_CHANGED", "\u041A\u043E\u0440\u0437\u0438\u043D\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D\u043D\u044B\u0439 \u0437\u0430\u043A\u0430\u0437 \u043F\u0435\u0440\u0435\u0434 \u043E\u0444\u043E\u0440\u043C\u043B\u0435\u043D\u0438\u0435\u043C.");
  if (body.expectedTotalKopecks !== quote.total)
    throw new HttpError(409, "CHECKOUT_TOTAL_CHANGED", "\u0426\u0435\u043D\u0430 \u0437\u0430\u043A\u0430\u0437\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D\u043D\u044B\u0439 \u0438\u0442\u043E\u0433 \u043F\u0435\u0440\u0435\u0434 \u043E\u0444\u043E\u0440\u043C\u043B\u0435\u043D\u0438\u0435\u043C.");
  if (quote.total <= 0) throw new HttpError(422, "ORDER_AMOUNT_INVALID", "\u0414\u043B\u044F \u043E\u043D\u043B\u0430\u0439\u043D-\u043E\u043F\u043B\u0430\u0442\u044B \u0441\u0443\u043C\u043C\u0430 \u0437\u0430\u043A\u0430\u0437\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0443\u043B\u044F.");
  const orderId = id(), timestamp = now(), orderNumber = `BN-${timestamp}-${randomToken(4).toUpperCase()}`;
  const customerSnapshot = { userId: ctx.user.id, email: ctx.user.email, fullName: ctx.user.full_name, phone };
  const deliverySnapshot = { ...quote.deliverySnapshot, deliveryKopecks: quote.delivery };
  const responseBody = { orderId, orderNumber, status: "pending_payment", paymentStatus: "pending", subtotalKopecks: quote.subtotal, deliveryKopecks: quote.delivery, totalKopecks: quote.total, currency: "RUB" };
  const responseJson = JSON.stringify(responseBody);
  const statements = [
    ctx.env.DB.prepare("INSERT INTO idempotency_keys (key_hash,user_id,route,response_code,response_json,expires_at,created_at) VALUES (?,?,?,?,?,?,?)").bind(keyHash, ctx.user.id, routeKey, 201, responseJson, timestamp + 24 * 60 * 60 * 1e3, timestamp),
    ctx.env.DB.prepare("INSERT INTO orders (id,order_number,user_id,status,payment_status,delivery_status,subtotal_kopecks,discount_kopecks,delivery_kopecks,total_kopecks,currency,customer_snapshot_json,delivery_snapshot_json,comment,created_at,updated_at) VALUES (?,?,?,'pending_payment','pending','pending',?,0,?,?,'RUB',?,?,?,?,?)").bind(orderId, orderNumber, ctx.user.id, quote.subtotal, quote.delivery, quote.total, JSON.stringify(customerSnapshot), JSON.stringify(deliverySnapshot), comment, timestamp, timestamp)
  ];
  for (const item of quote.items) {
    const warehouse = item.variant_id ? await first(ctx.env.DB, "SELECT vi.warehouse_id FROM variant_inventory vi JOIN warehouses w ON w.id=vi.warehouse_id WHERE vi.variant_id=? AND w.is_active=1 AND vi.quantity_on_hand-vi.quantity_reserved>=? ORDER BY vi.warehouse_id LIMIT 1", item.variant_id, item.quantity) : await first(ctx.env.DB, "SELECT i.warehouse_id FROM inventory i JOIN warehouses w ON w.id=i.warehouse_id WHERE i.product_id=? AND w.is_active=1 AND i.quantity_on_hand-i.quantity_reserved>=? ORDER BY i.warehouse_id LIMIT 1", item.product_id, item.quantity);
    if (!warehouse) throw new HttpError(409, "INSUFFICIENT_STOCK", `\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043E\u0441\u0442\u0430\u0442\u043A\u0430 \u0442\u043E\u0432\u0430\u0440\u0430 \xAB${item.product_name}\xBB`);
    const reservationId = id();
    if (item.variant_id) {
      statements.push(ctx.env.DB.prepare("UPDATE variant_inventory SET quantity_reserved=quantity_reserved+?,updated_at=? WHERE warehouse_id=? AND variant_id=? AND quantity_on_hand-quantity_reserved>=?").bind(item.quantity, timestamp, warehouse.warehouse_id, item.variant_id, item.quantity));
      statements.push(ctx.env.DB.prepare("INSERT INTO variant_stock_reservations (id,warehouse_id,variant_id,order_id,quantity,status,expires_at,created_at) VALUES (?,?,?,?,CASE WHEN changes()=1 THEN ? ELSE 0 END,'active',?,?)").bind(reservationId, warehouse.warehouse_id, item.variant_id, orderId, item.quantity, timestamp + RESERVATION_TTL_MS, timestamp));
    } else {
      statements.push(ctx.env.DB.prepare("UPDATE inventory SET quantity_reserved=quantity_reserved+?,updated_at=? WHERE warehouse_id=? AND product_id=? AND quantity_on_hand-quantity_reserved>=?").bind(item.quantity, timestamp, warehouse.warehouse_id, item.product_id, item.quantity));
      statements.push(ctx.env.DB.prepare("INSERT INTO stock_reservations (id,warehouse_id,product_id,order_id,quantity,status,expires_at,created_at) VALUES (?,?,?,?,CASE WHEN changes()=1 THEN ? ELSE 0 END,'active',?,?)").bind(reservationId, warehouse.warehouse_id, item.product_id, orderId, item.quantity, timestamp + RESERVATION_TTL_MS, timestamp));
    }
    const snapshot = { productId: item.product_id, variantId: item.variant_id, sku: item.sku, name: item.product_name, priceKopecks: item.price_kopecks, quantity: item.quantity };
    statements.push(ctx.env.DB.prepare("INSERT INTO order_items (id,order_id,product_id,variant_id,sku_snapshot,name_snapshot,price_kopecks,quantity,line_total_kopecks,product_snapshot_json) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(id(), orderId, item.product_id, item.variant_id, item.sku, item.product_name, item.price_kopecks, item.quantity, item.price_kopecks * item.quantity, JSON.stringify(snapshot)));
  }
  statements.push(ctx.env.DB.prepare("INSERT INTO order_status_history (id,order_id,old_status,new_status,changed_by,comment,created_at) VALUES (?, ?, NULL, 'pending_payment', ?, '\u0417\u0430\u043A\u0430\u0437 \u0441\u043E\u0437\u0434\u0430\u043D', ?)").bind(id(), orderId, ctx.user.id, timestamp));
  statements.push(ctx.env.DB.prepare("UPDATE carts SET status=CASE WHEN status='active' AND updated_at=? THEN 'converted' ELSE 'invalid' END,updated_at=? WHERE id=?").bind(quote.cartVersion, timestamp, quote.cartId));
  statements.push(ctx.env.DB.prepare("INSERT INTO audit_logs (id,actor_user_id,action,entity_type,entity_id,after_json,created_at) VALUES (?,?,?,'order',?,?,?)").bind(id(), ctx.user.id, "orders.create", orderId, JSON.stringify(responseBody), timestamp));
  try {
    await ctx.env.DB.batch(statements);
  } catch {
    const raced = await first(ctx.env.DB, "SELECT response_json,response_code FROM idempotency_keys WHERE key_hash=? AND expires_at>?", keyHash, now());
    if (raced?.response_json) return new Response(raced.response_json, { status: raced.response_code ?? 201, headers: JSON_HEADERS });
    throw new HttpError(409, "CHECKOUT_CONFLICT", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0444\u043E\u0440\u043C\u0438\u0442\u044C \u0437\u0430\u043A\u0430\u0437: \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u0440\u0437\u0438\u043D\u0443 \u0438 \u043E\u0441\u0442\u0430\u0442\u043A\u0438, \u0437\u0430\u0442\u0435\u043C \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u043E\u043F\u044B\u0442\u043A\u0443");
  }
  return json(responseBody, 201);
}
async function accountOrders(ctx) {
  await authenticate(ctx);
  const rows = await all(ctx.env.DB, "SELECT id,order_number,status,payment_status,delivery_status,total_kopecks,currency,created_at,updated_at FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 100", ctx.user.id);
  return json({ items: rows });
}
async function orderDetails(ctx, orderId, userId) {
  const order = await first(ctx.env.DB, "SELECT id,order_number,status,payment_status,delivery_status,subtotal_kopecks,delivery_kopecks,total_kopecks,currency,customer_snapshot_json,delivery_snapshot_json,comment,created_at,updated_at FROM orders WHERE id=? AND (? IS NULL OR user_id=?)", orderId, userId, userId);
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "\u0417\u0430\u043A\u0430\u0437 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const [items, history] = await Promise.all([
    all(ctx.env.DB, "SELECT id,sku_snapshot,name_snapshot,price_kopecks,quantity,line_total_kopecks,product_snapshot_json FROM order_items WHERE order_id=?", orderId),
    all(ctx.env.DB, "SELECT old_status,new_status,comment,created_at FROM order_status_history WHERE order_id=? ORDER BY created_at", orderId)
  ]);
  return json({ order, items, history });
}
async function accountOrderDetail(ctx, orderId) {
  await authenticate(ctx);
  return orderDetails(ctx, orderId, ctx.user.id);
}
async function adminOrderDetail(ctx, orderId) {
  await requireAdmin(ctx, "orders.view");
  return orderDetails(ctx, orderId, null);
}
async function cancelOwnOrder(ctx, orderId) {
  await authenticate(ctx);
  const order = await first(ctx.env.DB, "SELECT id,status FROM orders WHERE id=? AND user_id=?", orderId, ctx.user.id);
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "\u0417\u0430\u043A\u0430\u0437 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (order.status !== "pending_payment") throw new HttpError(409, "ORDER_CANNOT_BE_CANCELLED", "\u042D\u0442\u043E\u0442 \u0437\u0430\u043A\u0430\u0437 \u0443\u0436\u0435 \u043D\u0435\u043B\u044C\u0437\u044F \u043E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0447\u0435\u0440\u0435\u0437 \u043B\u0438\u0447\u043D\u044B\u0439 \u043A\u0430\u0431\u0438\u043D\u0435\u0442");
  const reservations = await all(
    ctx.env.DB,
    "SELECT id,warehouse_id,product_id,NULL AS variant_id,quantity FROM stock_reservations WHERE order_id=? AND status='active' UNION ALL SELECT id,warehouse_id,NULL AS product_id,variant_id,quantity FROM variant_stock_reservations WHERE order_id=? AND status='active'",
    orderId,
    orderId
  );
  const timestamp = now(), statements = [];
  for (const reservation of reservations) {
    if (reservation.variant_id) {
      statements.push(ctx.env.DB.prepare("UPDATE variant_inventory SET quantity_reserved=quantity_reserved-?,updated_at=? WHERE warehouse_id=? AND variant_id=? AND quantity_reserved>=?").bind(reservation.quantity, timestamp, reservation.warehouse_id, reservation.variant_id, reservation.quantity));
      statements.push(ctx.env.DB.prepare("UPDATE variant_stock_reservations SET status=CASE WHEN changes()=1 THEN 'released' ELSE 'invalid' END,released_at=? WHERE id=? AND status='active'").bind(timestamp, reservation.id));
    } else {
      statements.push(ctx.env.DB.prepare("UPDATE inventory SET quantity_reserved=quantity_reserved-?,updated_at=? WHERE warehouse_id=? AND product_id=? AND quantity_reserved>=?").bind(reservation.quantity, timestamp, reservation.warehouse_id, reservation.product_id, reservation.quantity));
      statements.push(ctx.env.DB.prepare("UPDATE stock_reservations SET status=CASE WHEN changes()=1 THEN 'released' ELSE 'invalid' END,released_at=? WHERE id=? AND status='active'").bind(timestamp, reservation.id));
    }
  }
  statements.push(ctx.env.DB.prepare("UPDATE orders SET status=CASE WHEN status='pending_payment' THEN 'cancelled' ELSE 'invalid' END,updated_at=? WHERE id=?").bind(timestamp, orderId));
  statements.push(ctx.env.DB.prepare("INSERT INTO order_status_history (id,order_id,old_status,new_status,changed_by,comment,created_at) VALUES (?,?,?,'cancelled',?,'\u041E\u0442\u043C\u0435\u043D\u0451\u043D \u043F\u043E\u043A\u0443\u043F\u0430\u0442\u0435\u043B\u0435\u043C',?)").bind(id(), orderId, "pending_payment", ctx.user.id, timestamp));
  statements.push(ctx.env.DB.prepare("INSERT INTO audit_logs (id,actor_user_id,action,entity_type,entity_id,created_at) VALUES (?,?,?,'order',?,?)").bind(id(), ctx.user.id, "orders.cancel", orderId, timestamp));
  await ctx.env.DB.batch(statements);
  return json({ success: true, status: "cancelled" });
}
async function applyPaymentEvent(ctx, provider, eventId, paymentId, status, amountKopecks, currency) {
  const payment = await first(
    ctx.env.DB,
    "SELECT id,order_id,status,amount_kopecks,currency FROM payments WHERE id=? AND provider=?",
    paymentId,
    provider
  );
  if (!payment) throw new HttpError(404, "PAYMENT_NOT_FOUND", "\u041F\u043B\u0430\u0442\u0451\u0436 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (amountKopecks !== payment.amount_kopecks || currency !== payment.currency)
    throw new HttpError(409, "PAYMENT_AMOUNT_MISMATCH", "\u0421\u0443\u043C\u043C\u0430 \u0438\u043B\u0438 \u0432\u0430\u043B\u044E\u0442\u0430 \u043F\u043B\u0430\u0442\u0435\u0436\u0430 \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442 \u0441 \u0437\u0430\u043A\u0430\u0437\u043E\u043C");
  if (payment.status === "succeeded") return json({ success: true, duplicateOrFinal: true });
  const seen = await first(
    ctx.env.DB,
    "SELECT event_id FROM payment_events WHERE provider=? AND event_id=?",
    provider,
    eventId
  );
  if (seen) return json({ success: true, duplicate: true });
  const timestamp = now();
  const statements = [
    ctx.env.DB.prepare("INSERT OR IGNORE INTO payment_events (id,provider,event_id,payload_json,created_at) VALUES (?,?,?,?,?)").bind(id(), provider, eventId, JSON.stringify({ eventId, paymentId, status, amountKopecks, currency }), timestamp),
    ctx.env.DB.prepare("UPDATE payments SET status=?,updated_at=? WHERE id=? AND status IN ('created','pending') AND changes()=1").bind(status, timestamp, paymentId),
    // A failing assertion aborts the D1 batch, rolling back the event and every state change.
    ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0")
  ];
  if (status === "succeeded") {
    const order = await first(
      ctx.env.DB,
      "SELECT id,status,payment_status FROM orders WHERE id=?",
      payment.order_id
    );
    if (!order || order.payment_status !== "pending")
      throw new HttpError(409, "ORDER_PAYMENT_STATE_CONFLICT", "\u041D\u0435\u0432\u043E\u0437\u043C\u043E\u0436\u043D\u043E \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u043E\u043F\u043B\u0430\u0442\u0443 \u0432 \u0442\u0435\u043A\u0443\u0449\u0435\u043C \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0438 \u0437\u0430\u043A\u0430\u0437\u0430");
    const reservations = await all(
      ctx.env.DB,
      "SELECT id,warehouse_id,product_id,NULL AS variant_id,quantity FROM stock_reservations WHERE order_id=? AND status='active' UNION ALL SELECT id,warehouse_id,NULL AS product_id,variant_id,quantity FROM variant_stock_reservations WHERE order_id=? AND status='active'",
      payment.order_id,
      payment.order_id
    );
    if (reservations.length === 0) throw new HttpError(409, "ORDER_RESERVATION_MISSING", "\u0423 \u0437\u0430\u043A\u0430\u0437\u0430 \u043D\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0433\u043E \u0440\u0435\u0437\u0435\u0440\u0432\u0430 \u0442\u043E\u0432\u0430\u0440\u0430");
    statements.push(ctx.env.DB.prepare("UPDATE orders SET payment_status='paid',status=CASE WHEN status='pending_payment' THEN 'confirmed' ELSE status END,updated_at=? WHERE id=? AND payment_status='pending' AND changes()=1").bind(timestamp, payment.order_id));
    statements.push(ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"));
    for (const reservation of reservations) {
      if (reservation.variant_id) {
        statements.push(ctx.env.DB.prepare("UPDATE variant_inventory SET quantity_on_hand=quantity_on_hand-?,quantity_reserved=quantity_reserved-?,updated_at=? WHERE warehouse_id=? AND variant_id=? AND quantity_on_hand>=? AND quantity_reserved>=? AND changes()=1").bind(reservation.quantity, reservation.quantity, timestamp, reservation.warehouse_id, reservation.variant_id, reservation.quantity, reservation.quantity));
        statements.push(ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"));
        statements.push(ctx.env.DB.prepare("UPDATE variant_stock_reservations SET status='consumed',released_at=? WHERE id=? AND status='active' AND changes()=1").bind(timestamp, reservation.id));
        statements.push(ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"));
        statements.push(ctx.env.DB.prepare("INSERT INTO variant_inventory_movements (id,warehouse_id,variant_id,movement_type,quantity_delta,reference_type,reference_id,comment,created_at) SELECT ?,?,?,'sale',?,'order',?,'\u041E\u043F\u043B\u0430\u0442\u0430 \u0437\u0430\u043A\u0430\u0437\u0430',? WHERE changes()=1").bind(id(), reservation.warehouse_id, reservation.variant_id, -reservation.quantity, payment.order_id, timestamp));
      } else {
        statements.push(ctx.env.DB.prepare("UPDATE inventory SET quantity_on_hand=quantity_on_hand-?,quantity_reserved=quantity_reserved-?,updated_at=? WHERE warehouse_id=? AND product_id=? AND quantity_on_hand>=? AND quantity_reserved>=? AND changes()=1").bind(reservation.quantity, reservation.quantity, timestamp, reservation.warehouse_id, reservation.product_id, reservation.quantity, reservation.quantity));
        statements.push(ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"));
        statements.push(ctx.env.DB.prepare("UPDATE stock_reservations SET status='consumed',released_at=? WHERE id=? AND status='active' AND changes()=1").bind(timestamp, reservation.id));
        statements.push(ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"));
        statements.push(ctx.env.DB.prepare("INSERT INTO inventory_movements (id,warehouse_id,product_id,movement_type,quantity_delta,reference_type,reference_id,comment,created_at) SELECT ?,?,?,'sale',?,'order',?,'\u041E\u043F\u043B\u0430\u0442\u0430 \u0437\u0430\u043A\u0430\u0437\u0430',? WHERE changes()=1").bind(id(), reservation.warehouse_id, reservation.product_id, -reservation.quantity, payment.order_id, timestamp));
      }
    }
    statements.push(ctx.env.DB.prepare("INSERT INTO order_status_history (id,order_id,old_status,new_status,comment,created_at) VALUES (?,?,'pending_payment','confirmed','\u041E\u043F\u043B\u0430\u0442\u0430 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0430',?)").bind(id(), payment.order_id, timestamp));
    statements.push(ctx.env.DB.prepare("INSERT INTO notifications (id,user_id,type,title,body,entity_type,entity_id,created_at) SELECT ?,user_id,'order.paid','\u041E\u043F\u043B\u0430\u0442\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0430','\u041E\u043F\u043B\u0430\u0442\u0430 \u0437\u0430\u043A\u0430\u0437\u0430 \u0443\u0441\u043F\u0435\u0448\u043D\u043E \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0430','order',id,? FROM orders WHERE id=?").bind(id(), timestamp, payment.order_id));
  } else {
    statements.push(ctx.env.DB.prepare("UPDATE orders SET payment_status='failed',updated_at=? WHERE id=? AND payment_status='pending' AND changes()=1").bind(timestamp, payment.order_id));
    statements.push(ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"));
  }
  statements.push(ctx.env.DB.prepare("UPDATE payment_events SET processed_at=? WHERE provider=? AND event_id=?").bind(timestamp, provider, eventId));
  try {
    await ctx.env.DB.batch(statements);
  } catch {
    throw new HttpError(409, "PAYMENT_PROCESSING_CONFLICT", "\u0421\u043E\u0431\u044B\u0442\u0438\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0430 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u0446\u0435\u043B\u0438\u043A\u043E\u043C; \u043E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u0435\u043B\u044C \u043C\u043E\u0436\u0435\u0442 \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C webhook");
  }
  return json({ success: true, processed: true });
}
function yookassaAmount(kopecks) {
  return (kopecks / 100).toFixed(2);
}
function yookassaConfigured(ctx) {
  const shopId = ctx.env.YOOKASSA_SHOP_ID?.trim() ?? "", secret = ctx.env.YOOKASSA_SECRET_KEY?.trim() ?? "", appUrl = ctx.env.PUBLIC_APP_URL?.trim() ?? "";
  if (ctx.env.PAYMENT_PROVIDER !== "yookassa" || !shopId || !secret || !appUrl)
    throw new HttpError(503, "PAYMENT_PROVIDER_NOT_CONFIGURED", "\u041F\u043B\u0430\u0442\u0451\u0436\u043D\u044B\u0439 \u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440 \u043D\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D");
  let url;
  try {
    url = new URL(appUrl);
  } catch {
    throw new HttpError(503, "PAYMENT_RETURN_URL_INVALID", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u0435\u043D \u0430\u0434\u0440\u0435\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u043F\u043E\u0441\u043B\u0435 \u043E\u043F\u043B\u0430\u0442\u044B");
  }
  if (url.protocol !== "https:") throw new HttpError(503, "PAYMENT_RETURN_URL_INVALID", "\u0410\u0434\u0440\u0435\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u0434\u043E\u043B\u0436\u0435\u043D \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C HTTPS");
  return { shopId, secret, appUrl: url.origin };
}
function onlinePaymentAvailable(ctx) {
  try {
    yookassaConfigured(ctx);
    return true;
  } catch (error) {
    if (error instanceof HttpError) return false;
    throw error;
  }
}
async function storefrontCapabilities(ctx) {
  return json({
    onlinePaymentAvailable: onlinePaymentAvailable(ctx),
    pickupAvailable: await settingValue(ctx, "delivery.pickup.enabled") !== false
  });
}
async function yookassaRequest(ctx, path, options = {}) {
  const { shopId, secret } = yookassaConfigured(ctx);
  const headers = new Headers({ Authorization: "Basic " + btoa(shopId + ":" + secret), Accept: "application/json" });
  if (options.body !== void 0) headers.set("Content-Type", "application/json");
  if (options.idempotenceKey) headers.set("Idempotence-Key", options.idempotenceKey);
  let response;
  try {
    response = await fetch("https://api.yookassa.ru/v3" + path, { method: options.method ?? "GET", headers, body: options.body === void 0 ? void 0 : JSON.stringify(options.body) });
  } catch {
    throw new HttpError(502, "PAYMENT_PROVIDER_UNAVAILABLE", "\u041F\u043B\u0430\u0442\u0451\u0436\u043D\u044B\u0439 \u0441\u0435\u0440\u0432\u0438\u0441 \u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D");
  }
  const text = await response.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
  }
  if (!response.ok) throw new HttpError(response.status === 429 ? 503 : 502, "PAYMENT_PROVIDER_ERROR", "\u041F\u043B\u0430\u0442\u0451\u0436\u043D\u044B\u0439 \u0441\u0435\u0440\u0432\u0438\u0441 \u043E\u0442\u043A\u043B\u043E\u043D\u0438\u043B \u0437\u0430\u043F\u0440\u043E\u0441");
  return data;
}
async function createOrderPayment(ctx, orderId) {
  await authenticate(ctx);
  const { appUrl } = yookassaConfigured(ctx);
  const order = await first(
    ctx.env.DB,
    "SELECT id,order_number,status,payment_status,total_kopecks,currency FROM orders WHERE id=? AND user_id=?",
    orderId,
    ctx.user.id
  );
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "\u0417\u0430\u043A\u0430\u0437 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (order.status !== "pending_payment" || order.payment_status !== "pending") throw new HttpError(409, "ORDER_NOT_PAYABLE", "\u0417\u0430\u043A\u0430\u0437 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u043E\u0436\u0438\u0434\u0430\u0435\u0442 \u043E\u043F\u043B\u0430\u0442\u044B");
  if (order.total_kopecks <= 0 || order.currency !== "RUB") throw new HttpError(409, "ORDER_AMOUNT_INVALID", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430 \u0437\u0430\u043A\u0430\u0437\u0430");
  const existing = await first(
    ctx.env.DB,
    "SELECT id,provider_payment_id,confirmation_url,status,amount_kopecks,currency FROM payments WHERE order_id=? AND provider='yookassa' AND status IN ('created','pending') ORDER BY created_at DESC LIMIT 1",
    orderId
  );
  if (existing?.confirmation_url && existing.provider_payment_id)
    return json({ paymentId: existing.id, status: existing.status, confirmationUrl: existing.confirmation_url, amountKopecks: existing.amount_kopecks, currency: existing.currency });
  const paymentId = existing?.id ?? id(), idempotenceKey = paymentId, timestamp = now();
  if (!existing) {
    try {
      await run(ctx.env.DB, "INSERT INTO payments (id,order_id,provider,status,amount_kopecks,currency,idempotency_key,created_at,updated_at) VALUES (?,?,'yookassa','created',?,'RUB',?,?,?)", paymentId, orderId, order.total_kopecks, idempotenceKey, timestamp, timestamp);
    } catch {
      throw new HttpError(409, "PAYMENT_ALREADY_STARTED", "\u0421\u043E\u0437\u0434\u0430\u043D\u0438\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0430 \u0443\u0436\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F; \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u0437\u0430\u043F\u0440\u043E\u0441 \u0447\u0435\u0440\u0435\u0437 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0441\u0435\u043A\u0443\u043D\u0434");
    }
  }
  const providerPayment = await yookassaRequest(ctx, "/payments", { method: "POST", idempotenceKey, body: {
    amount: { value: yookassaAmount(order.total_kopecks), currency: "RUB" },
    capture: true,
    confirmation: { type: "redirect", return_url: appUrl + "/account/orders/" + encodeURIComponent(orderId) + "?payment=return" },
    description: "\u041E\u043F\u043B\u0430\u0442\u0430 \u0437\u0430\u043A\u0430\u0437\u0430 " + order.order_number,
    metadata: { order_id: orderId, binote_payment_id: paymentId }
  } });
  const providerId = asString(providerPayment.id), status = asString(providerPayment.status), confirmation = providerPayment.confirmation;
  const confirmationUrl = asString(confirmation?.confirmation_url), amount = providerPayment.amount;
  if (!providerId || !confirmationUrl || !confirmationUrl.startsWith("https://") || amount?.value !== yookassaAmount(order.total_kopecks) || amount?.currency !== "RUB" || !["pending", "succeeded"].includes(status))
    throw new HttpError(502, "PAYMENT_PROVIDER_RESPONSE_INVALID", "\u041F\u043B\u0430\u0442\u0451\u0436\u043D\u044B\u0439 \u0441\u0435\u0440\u0432\u0438\u0441 \u0432\u0435\u0440\u043D\u0443\u043B \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043E\u0442\u0432\u0435\u0442");
  await run(
    ctx.env.DB,
    "UPDATE payments SET provider_payment_id=?,provider_status=?,confirmation_url=?,status=?,updated_at=? WHERE id=? AND status='created'",
    providerId,
    status,
    confirmationUrl,
    status === "succeeded" ? "pending" : "pending",
    now(),
    paymentId
  );
  if (status === "succeeded") return applyPaymentEvent(ctx, "yookassa", "payment.succeeded:" + providerId, paymentId, "succeeded", order.total_kopecks, "RUB");
  return json({ paymentId, status: "pending", confirmationUrl, amountKopecks: order.total_kopecks, currency: "RUB" });
}
async function applyYooKassaRefundEvent(ctx, providerRefundId) {
  const refund = await first(
    ctx.env.DB,
    "SELECT id,payment_id,provider,provider_refund_id,status,amount_kopecks,currency FROM payment_refunds WHERE provider='yookassa' AND provider_refund_id=?",
    providerRefundId
  );
  if (!refund) throw new HttpError(404, "REFUND_NOT_FOUND", "\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (refund.status === "succeeded" || refund.status === "failed" || refund.status === "cancelled") return json({ success: true, duplicateOrFinal: true, status: refund.status });
  const verified = await yookassaRequest(ctx, "/refunds/" + encodeURIComponent(providerRefundId));
  const amount = verified.amount, metadata = verified.metadata;
  const paymentId = asString(verified.payment_id), providerStatus = asString(verified.status);
  const payment = await first(ctx.env.DB, "SELECT order_id,amount_kopecks,currency FROM payments WHERE id=? AND provider='yookassa'", refund.payment_id);
  if (!payment || verified.id !== providerRefundId || paymentId !== asString((await first(ctx.env.DB, "SELECT provider_payment_id FROM payments WHERE id=?", refund.payment_id))?.provider_payment_id) || metadata?.binote_refund_id !== refund.id || metadata?.binote_payment_id !== refund.payment_id || metadata?.order_id !== payment.order_id || !amount || !/^[0-9]+\.[0-9]{2}$/.test(String(amount.value)) || amount.currency !== refund.currency || Math.round(Number(amount.value) * 100) !== refund.amount_kopecks)
    throw new HttpError(409, "REFUND_PROVIDER_MISMATCH", "\u0414\u0430\u043D\u043D\u044B\u0435 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u0432 \u042EKassa \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u044E\u0442 \u0441 Binote");
  if (!["succeeded", "canceled"].includes(providerStatus)) return json({ success: true, ignored: true, status: providerStatus });
  const next = providerStatus === "succeeded" ? "succeeded" : "cancelled", timestamp = now();
  const statements = [
    ctx.env.DB.prepare("UPDATE payment_refunds SET status=?,updated_at=? WHERE id=? AND status IN ('created','pending')").bind(next, timestamp, refund.id),
    ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0")
  ];
  if (next === "succeeded") {
    statements.push(ctx.env.DB.prepare(`UPDATE orders SET payment_status=CASE
      WHEN (SELECT COALESCE(SUM(amount_kopecks),0) FROM payment_refunds WHERE payment_id=? AND status='succeeded') >=
           (SELECT amount_kopecks FROM payments WHERE id=?) THEN 'refunded' ELSE 'partially_refunded' END,
      updated_at=? WHERE id=? AND payment_status IN ('paid','partially_refunded','refunded') AND changes()=1`).bind(refund.payment_id, refund.payment_id, timestamp, payment.order_id));
    statements.push(ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"));
    statements.push(ctx.env.DB.prepare("INSERT INTO notifications (id,user_id,type,title,body,entity_type,entity_id,created_at) SELECT ?,o.user_id,'payment.refunded','\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u0441\u0440\u0435\u0434\u0441\u0442\u0432 \u043E\u0444\u043E\u0440\u043C\u043B\u0435\u043D',?,'order',o.id,? FROM orders o WHERE o.id=? AND changes()=1").bind(id(), `\u0412\u043E\u0437\u0432\u0440\u0430\u0449\u0435\u043D\u043E ${yookassaAmount(refund.amount_kopecks)} \u20BD. \u0421\u0440\u0435\u0434\u0441\u0442\u0432\u0430 \u043F\u043E\u0441\u0442\u0443\u043F\u044F\u0442 \u0441\u043E\u0433\u043B\u0430\u0441\u043D\u043E \u043F\u0440\u0430\u0432\u0438\u043B\u0430\u043C \u0431\u0430\u043D\u043A\u0430.`, timestamp, payment.order_id));
    statements.push(ctx.env.DB.prepare(`UPDATE payments SET status='refunded',updated_at=? WHERE id=? AND status='succeeded'
      AND (SELECT COALESCE(SUM(amount_kopecks),0) FROM payment_refunds WHERE payment_id=? AND status='succeeded') >= amount_kopecks AND changes()=1`).bind(timestamp, refund.payment_id, refund.payment_id));
  }
  try {
    await ctx.env.DB.batch(statements);
  } catch {
    throw new HttpError(409, "REFUND_PROCESSING_CONFLICT", "\u0421\u043E\u0431\u044B\u0442\u0438\u0435 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u0446\u0435\u043B\u0438\u043A\u043E\u043C; \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u0435 \u043C\u043E\u0436\u043D\u043E \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C");
  }
  return json({ success: true, processed: true, status: next });
}
async function createAdminYooKassaRefund(ctx, paymentId) {
  await requireAdmin(ctx, "orders.refund");
  yookassaConfigured(ctx);
  const body = await bodyJson(ctx.request), amountKopecks = body.amountKopecks, reason = asString(body.reason).slice(0, 250);
  if (!Number.isSafeInteger(amountKopecks) || Number(amountKopecks) <= 0) throw new HttpError(422, "INVALID_REFUND_AMOUNT", "\u0421\u0443\u043C\u043C\u0430 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u043C \u0446\u0435\u043B\u044B\u043C \u0447\u0438\u0441\u043B\u043E\u043C \u043A\u043E\u043F\u0435\u0435\u043A");
  const requestKey = ctx.request.headers.get("Idempotency-Key") ?? "";
  if (requestKey.length < 8 || requestKey.length > 128) throw new HttpError(400, "IDEMPOTENCY_KEY_REQUIRED", "\u041F\u0435\u0440\u0435\u0434\u0430\u0439\u0442\u0435 Idempotency-Key \u0434\u043B\u0438\u043D\u043E\u0439 \u043E\u0442 8 \u0434\u043E 128 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432");
  const keyHash = await sha256(requestKey);
  const payment = await first(
    ctx.env.DB,
    "SELECT id,order_id,provider_payment_id,status,amount_kopecks,currency FROM payments WHERE id=? AND provider='yookassa'",
    paymentId
  );
  if (!payment) throw new HttpError(404, "PAYMENT_NOT_FOUND", "\u041F\u043B\u0430\u0442\u0451\u0436 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (payment.status !== "succeeded" || !payment.provider_payment_id || payment.currency !== "RUB") throw new HttpError(409, "PAYMENT_NOT_REFUNDABLE", "\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0442\u043E\u043B\u044C\u043A\u043E \u043F\u043E \u0443\u0441\u043F\u0435\u0448\u043D\u043E \u043E\u043F\u043B\u0430\u0447\u0435\u043D\u043D\u043E\u043C\u0443 \u043F\u043B\u0430\u0442\u0435\u0436\u0443 \u042EKassa");
  const existing = await first(
    ctx.env.DB,
    "SELECT id,payment_id,amount_kopecks,status,provider_refund_id FROM payment_refunds WHERE idempotency_key=?",
    keyHash
  );
  if (existing && (existing.payment_id !== paymentId || existing.amount_kopecks !== amountKopecks)) throw new HttpError(409, "IDEMPOTENCY_KEY_REUSED", "\u042D\u0442\u043E\u0442 Idempotency-Key \u0443\u0436\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D \u0434\u043B\u044F \u0434\u0440\u0443\u0433\u043E\u0439 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438");
  if (existing?.provider_refund_id) return json({ refundId: existing.id, status: existing.status, providerRefundId: existing.provider_refund_id, amountKopecks: existing.amount_kopecks });
  if (["failed", "cancelled", "succeeded"].includes(existing?.status ?? "")) throw new HttpError(409, "REFUND_FINAL", "\u041E\u043F\u0435\u0440\u0430\u0446\u0438\u044F \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u0443\u0436\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430");
  const refundId = existing?.id ?? id(), timestamp = now();
  if (!existing) {
    try {
      const inserted = await run(
        ctx.env.DB,
        `INSERT INTO payment_refunds (id,payment_id,provider,status,amount_kopecks,currency,reason,idempotency_key,created_by,created_at,updated_at)
        SELECT ?,?,'yookassa','created',?,'RUB',?,?,?,?,?
        WHERE (SELECT COALESCE(SUM(amount_kopecks),0) FROM payment_refunds WHERE payment_id=? AND status IN ('created','pending','succeeded')) + ?
          <= (SELECT amount_kopecks FROM payments WHERE id=? AND status='succeeded')`,
        refundId,
        paymentId,
        Number(amountKopecks),
        reason,
        keyHash,
        ctx.user.id,
        timestamp,
        timestamp,
        paymentId,
        Number(amountKopecks),
        paymentId
      );
      if ((inserted.meta?.changes ?? 0) !== 1) throw new HttpError(409, "REFUND_EXCEEDS_PAYMENT", "\u0421\u0443\u043C\u043C\u0430 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 \u0435\u0449\u0451 \u043D\u0435 \u0432\u043E\u0437\u0432\u0440\u0430\u0449\u0451\u043D\u043D\u0443\u044E \u0441\u0443\u043C\u043C\u0443 \u043F\u043B\u0430\u0442\u0435\u0436\u0430");
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(409, "REFUND_CONFLICT", "\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u0441 \u0442\u0430\u043A\u0438\u043C\u0438 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u0430\u043C\u0438 \u0443\u0436\u0435 \u0441\u043E\u0437\u0434\u0430\u0451\u0442\u0441\u044F; \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u0437\u0430\u043F\u0440\u043E\u0441 \u0441 \u0442\u0435\u043C \u0436\u0435 Idempotency-Key");
    }
  }
  const providerRefund = await yookassaRequest(ctx, "/refunds", { method: "POST", idempotenceKey: keyHash, body: {
    payment_id: payment.provider_payment_id,
    amount: { value: yookassaAmount(Number(amountKopecks)), currency: "RUB" },
    ...reason ? { description: reason.slice(0, 128) } : {},
    metadata: { order_id: payment.order_id, binote_payment_id: paymentId, binote_refund_id: refundId }
  } });
  const providerId = asString(providerRefund.id), status = asString(providerRefund.status), providerAmount = providerRefund.amount;
  if (!providerId || !["pending", "succeeded"].includes(status) || !providerAmount || providerAmount.value !== yookassaAmount(Number(amountKopecks)) || providerAmount.currency !== "RUB" || providerRefund.payment_id !== payment.provider_payment_id)
    throw new HttpError(502, "REFUND_PROVIDER_RESPONSE_INVALID", "\u042EKassa \u0432\u0435\u0440\u043D\u0443\u043B\u0430 \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043E\u0442\u0432\u0435\u0442 \u043D\u0430 \u0437\u0430\u043F\u0440\u043E\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430");
  await run(
    ctx.env.DB,
    "UPDATE payment_refunds SET provider_refund_id=?,status='pending',updated_at=? WHERE id=? AND status='created'",
    providerId,
    now(),
    refundId
  );
  if (status === "succeeded") return applyYooKassaRefundEvent(ctx, providerId);
  return json({ refundId, status: "pending", providerRefundId: providerId, amountKopecks: Number(amountKopecks) }, 201);
}
async function yookassaWebhook(ctx) {
  yookassaConfigured(ctx);
  const raw = await ctx.request.text();
  if (raw.length > 65536) throw new HttpError(413, "WEBHOOK_TOO_LARGE", "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0439 webhook");
  let notification;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    notification = parsed;
  } catch {
    throw new HttpError(400, "INVALID_WEBHOOK_BODY", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u0435 \u042EKassa");
  }
  const event = asString(notification.event), object = notification.object;
  const providerPaymentId = asString(object?.id);
  if (notification.type !== "notification") throw new HttpError(422, "INVALID_WEBHOOK_EVENT", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0442\u0438\u043F \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u044F \u042EKassa");
  const providerRefundId = asString(object?.id);
  if (["refund.succeeded", "refund.canceled"].includes(event)) {
    if (!providerRefundId) throw new HttpError(422, "INVALID_WEBHOOK_EVENT", "\u0412 \u0443\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u0438 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442 ID \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430");
    return applyYooKassaRefundEvent(ctx, providerRefundId);
  }
  if (!providerPaymentId || !["payment.succeeded", "payment.canceled"].includes(event))
    throw new HttpError(422, "INVALID_WEBHOOK_EVENT", "\u041D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u043E\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u0435 \u042EKassa");
  const payment = await first(
    ctx.env.DB,
    "SELECT id,order_id,provider_payment_id FROM payments WHERE provider='yookassa' AND provider_payment_id=?",
    providerPaymentId
  );
  if (!payment) throw new HttpError(404, "PAYMENT_NOT_FOUND", "\u041F\u043B\u0430\u0442\u0451\u0436 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const verified = await yookassaRequest(ctx, "/payments/" + encodeURIComponent(providerPaymentId));
  const amount = verified.amount, metadata = verified.metadata;
  const status = asString(verified.status);
  if (verified.id !== providerPaymentId || metadata?.order_id !== payment.order_id || metadata?.binote_payment_id !== payment.id || !amount || !/^\d+\.\d{2}$/.test(String(amount.value)) || amount.currency !== "RUB")
    throw new HttpError(409, "PAYMENT_PROVIDER_MISMATCH", "\u0414\u0430\u043D\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0430 \u0432 \u042EKassa \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u044E\u0442 \u0441 Binote");
  const amountKopecks = Math.round(Number(amount.value) * 100);
  if (!Number.isSafeInteger(amountKopecks)) throw new HttpError(409, "PAYMENT_AMOUNT_MISMATCH", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F");
  const mapped = status === "succeeded" ? "succeeded" : status === "canceled" ? "cancelled" : null;
  if (!mapped) return json({ success: true, ignored: true, status });
  return applyPaymentEvent(ctx, "yookassa", event + ":" + providerPaymentId, payment.id, mapped, amountKopecks, "RUB");
}
async function paymentWebhook(ctx, provider) {
  const configuredProvider = ctx.env.PAYMENT_WEBHOOK_PROVIDER ?? "";
  const secret = ctx.env.PAYMENT_WEBHOOK_SECRET ?? "";
  if (!configuredProvider || provider !== configuredProvider || secret.length < 32)
    throw new HttpError(503, "PAYMENT_WEBHOOK_NOT_CONFIGURED", "\u041F\u043B\u0430\u0442\u0451\u0436\u043D\u044B\u0439 webhook \u043D\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D");
  const raw = await ctx.request.text();
  if (raw.length > 65536) throw new HttpError(413, "WEBHOOK_TOO_LARGE", "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0439 webhook");
  const signature = (ctx.request.headers.get("X-Binote-Signature") ?? "").toLowerCase().replace(/^sha256=/, "");
  if (!/^[a-f0-9]{64}$/.test(signature)) throw new HttpError(401, "INVALID_WEBHOOK_SIGNATURE", "\u041F\u043E\u0434\u043F\u0438\u0441\u044C webhook \u043D\u0435\u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0442\u0435\u043B\u044C\u043D\u0430");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw))));
  let mismatch = 0;
  for (let i = 0; i < 64; i++) mismatch |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (mismatch !== 0) throw new HttpError(401, "INVALID_WEBHOOK_SIGNATURE", "\u041F\u043E\u0434\u043F\u0438\u0441\u044C webhook \u043D\u0435\u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0442\u0435\u043B\u044C\u043D\u0430");
  let body;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch {
    throw new HttpError(400, "INVALID_WEBHOOK_BODY", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0442\u0435\u043B\u043E webhook");
  }
  const eventId = asString(body.eventId), paymentId = asString(body.paymentId), status = asString(body.status);
  if (!eventId || eventId.length > 200 || !paymentId || !["succeeded", "failed", "cancelled"].includes(status))
    throw new HttpError(422, "INVALID_WEBHOOK_EVENT", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0430");
  if (!Number.isSafeInteger(body.amountKopecks) || typeof body.currency !== "string")
    throw new HttpError(422, "INVALID_WEBHOOK_EVENT", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430 \u0438\u043B\u0438 \u0432\u0430\u043B\u044E\u0442\u0430");
  return applyPaymentEvent(ctx, provider, eventId, paymentId, status, body.amountKopecks, body.currency);
}
async function adminOrders(ctx) {
  await requireAdmin(ctx, "orders.view");
  const url = new URL(ctx.request.url), status = url.searchParams.get("status"), limit = intParam(url.searchParams.get("limit"), 50, 1, 100);
  const rows = await all(
    ctx.env.DB,
    "SELECT id,order_number,user_id,status,payment_status,delivery_status,total_kopecks,currency,created_at,updated_at FROM orders WHERE (? IS NULL OR status=?) ORDER BY created_at DESC LIMIT ?",
    status,
    status,
    limit
  );
  return json({ items: rows });
}
async function adminUpdateOrderStatus(ctx, orderId) {
  await requireAdmin(ctx, "orders.update_status");
  const body = await bodyJson(ctx.request), next = asString(body.status), comment = asString(body.comment).slice(0, 500);
  if (!["processing", "shipped", "delivered", "cancelled"].includes(next)) throw new HttpError(422, "INVALID_ORDER_STATUS", "\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441 \u0437\u0430\u043A\u0430\u0437\u0430");
  const order = await first(
    ctx.env.DB,
    "SELECT id,user_id,status,payment_status FROM orders WHERE id=?",
    orderId
  );
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "\u0417\u0430\u043A\u0430\u0437 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  const allowed = { confirmed: ["processing"], processing: ["shipped"], shipped: ["delivered"] };
  if (next === "cancelled") {
    requirePermission(ctx, "orders.cancel");
    if (order.status !== "pending_payment" || order.payment_status === "paid") throw new HttpError(409, "ORDER_CANNOT_BE_CANCELLED", "\u041E\u043F\u043B\u0430\u0447\u0435\u043D\u043D\u044B\u0439 \u0438\u043B\u0438 \u0443\u0436\u0435 \u043E\u0431\u0440\u0430\u0431\u0430\u0442\u044B\u0432\u0430\u0435\u043C\u044B\u0439 \u0437\u0430\u043A\u0430\u0437 \u043D\u0435\u043B\u044C\u0437\u044F \u043E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u044D\u0442\u0438\u043C \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435\u043C");
    throw new HttpError(409, "USE_CUSTOMER_CANCELLATION", "\u0414\u043B\u044F \u043E\u0442\u043C\u0435\u043D\u044B \u043D\u0435\u043E\u043F\u043B\u0430\u0447\u0435\u043D\u043D\u043E\u0433\u043E \u0437\u0430\u043A\u0430\u0437\u0430 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u0443\u044E \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u044E \u043E\u0442\u043C\u0435\u043D\u044B \u0441 \u043E\u0441\u0432\u043E\u0431\u043E\u0436\u0434\u0435\u043D\u0438\u0435\u043C \u0440\u0435\u0437\u0435\u0440\u0432\u0430");
  }
  if (!(allowed[order.status] ?? []).includes(next)) throw new HttpError(409, "INVALID_ORDER_TRANSITION", `\u041D\u0435\u043B\u044C\u0437\u044F \u043F\u0435\u0440\u0435\u0432\u0435\u0441\u0442\u0438 \u0437\u0430\u043A\u0430\u0437 \u0438\u0437 \xAB${order.status}\xBB \u0432 \xAB${next}\xBB`);
  const timestamp = now(), deliveryStatus = next === "shipped" ? "shipped" : next === "delivered" ? "delivered" : null;
  const statements = [
    ctx.env.DB.prepare("UPDATE orders SET status=?,delivery_status=COALESCE(?,delivery_status),updated_at=? WHERE id=? AND status=?").bind(next, deliveryStatus, timestamp, orderId, order.status),
    ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"),
    ctx.env.DB.prepare("INSERT INTO order_status_history (id,order_id,old_status,new_status,changed_by,comment,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(id(), orderId, order.status, next, ctx.user.id, comment, timestamp),
    ctx.env.DB.prepare("INSERT INTO notifications (id,user_id,type,title,body,entity_type,entity_id,created_at) SELECT ?,?,?,?,?, 'order',?,? FROM orders WHERE id=? AND changes()=1").bind(id(), order.user_id, "order." + next, "\u041E\u0431\u043D\u043E\u0432\u043B\u0451\u043D \u0441\u0442\u0430\u0442\u0443\u0441 \u0437\u0430\u043A\u0430\u0437\u0430", `\u0417\u0430\u043A\u0430\u0437 \u043F\u0435\u0440\u0435\u0432\u0435\u0434\u0451\u043D \u0432 \u0441\u0442\u0430\u0442\u0443\u0441: ${next}`, orderId, timestamp, orderId)
  ];
  if (next === "shipped") {
    const shipmentId = id();
    statements.push(ctx.env.DB.prepare("INSERT INTO shipments (id,order_id,provider,tracking_number,status,address_snapshot_json,shipped_at,created_at) SELECT ?,id,?,?, 'shipped',COALESCE(delivery_snapshot_json,'{}'),?,? FROM orders WHERE id=? AND changes()=1 AND NOT EXISTS(SELECT 1 FROM shipments WHERE order_id=?)").bind(shipmentId, asString(body.provider).slice(0, 100) || null, asString(body.trackingNumber).slice(0, 160) || null, timestamp, timestamp, orderId, orderId));
  } else if (next === "delivered") {
    statements.push(ctx.env.DB.prepare("UPDATE shipments SET status='delivered',delivered_at=? WHERE order_id=? AND status='shipped' AND changes()=1").bind(timestamp, orderId));
  }
  try {
    await ctx.env.DB.batch(statements);
  } catch {
    throw new HttpError(409, "ORDER_STATUS_CONFLICT", "\u0421\u0442\u0430\u0442\u0443\u0441 \u0437\u0430\u043A\u0430\u0437\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F \u043F\u0430\u0440\u0430\u043B\u043B\u0435\u043B\u044C\u043D\u043E; \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435");
  }
  await audit(ctx, "orders.status.update", "order", orderId, { from: order.status, to: next });
  return json({ success: true, status: next });
}
async function createReturnRequest(ctx) {
  await authenticate(ctx);
  const body = await bodyJson(ctx.request), orderId = asString(body.orderId), reason = asString(body.reason), comment = asString(body.comment).slice(0, 1e3);
  const order = await first(ctx.env.DB, "SELECT id,status FROM orders WHERE id=? AND user_id=?", orderId, ctx.user.id);
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "\u0417\u0430\u043A\u0430\u0437 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (order.status !== "delivered") throw new HttpError(409, "RETURN_NOT_AVAILABLE", "\u0417\u0430\u043F\u0440\u043E\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0442\u043E\u043B\u044C\u043A\u043E \u0434\u043B\u044F \u0434\u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u043D\u043E\u0433\u043E \u0437\u0430\u043A\u0430\u0437\u0430");
  if (reason.length < 2 || reason.length > 120) throw new HttpError(422, "INVALID_RETURN_REASON", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043F\u0440\u0438\u0447\u0438\u043D\u0443 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430");
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) throw new HttpError(422, "INVALID_RETURN_ITEMS", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0442\u043E\u0432\u0430\u0440\u044B \u0434\u043B\u044F \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430");
  const requestId = id(), timestamp = now(), statements = [
    ctx.env.DB.prepare("INSERT INTO return_requests (id,order_id,user_id,status,reason,customer_comment,created_at,updated_at) VALUES (?,?,?,'requested',?,?,?,?)").bind(requestId, orderId, ctx.user.id, reason, comment, timestamp, timestamp)
  ];
  for (const entry of body.items) {
    const item = entry, orderItemId = asString(item.orderItemId), quantity = Number(item.quantity);
    const orderItem = await first(ctx.env.DB, "SELECT quantity FROM order_items WHERE id=? AND order_id=?", orderItemId, orderId);
    if (!orderItem || !Number.isInteger(quantity) || quantity < 1 || quantity > orderItem.quantity) throw new HttpError(422, "INVALID_RETURN_ITEM", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0442\u043E\u0432\u0430\u0440 \u0438\u043B\u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u043B\u044F \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430");
    const already = await first(
      ctx.env.DB,
      "SELECT COALESCE(SUM(ri.quantity),0) AS quantity FROM return_request_items ri JOIN return_requests rr ON rr.id=ri.return_request_id WHERE ri.order_item_id=? AND rr.status IN ('requested','approved','received','refunded')",
      orderItemId
    );
    if (Number(already?.quantity ?? 0) + quantity > orderItem.quantity) throw new HttpError(409, "RETURN_QUANTITY_EXCEEDED", "\u0414\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0442\u043E\u0432\u0430\u0440\u0430 \u0443\u0436\u0435 \u0437\u0430\u043F\u0440\u043E\u0448\u0435\u043D \u0432\u043E\u0437\u0432\u0440\u0430\u0442 \u0432\u0441\u0435\u0433\u043E \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0433\u043E \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u0430");
    statements.push(ctx.env.DB.prepare("INSERT INTO return_request_items (id,return_request_id,order_item_id,quantity) VALUES (?,?,?,?)").bind(id(), requestId, orderItemId, quantity));
  }
  statements.push(ctx.env.DB.prepare("INSERT INTO notifications (id,user_id,type,title,body,entity_type,entity_id,created_at) VALUES (?,?, 'return.requested','\u0417\u0430\u043F\u0440\u043E\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u043F\u0440\u0438\u043D\u044F\u0442','\u041C\u044B \u0440\u0430\u0441\u0441\u043C\u043E\u0442\u0440\u0438\u043C \u0432\u0430\u0448 \u0437\u0430\u043F\u0440\u043E\u0441','return',?,?)").bind(id(), ctx.user.id, requestId, timestamp));
  await ctx.env.DB.batch(statements);
  return json({ id: requestId, status: "requested" }, 201);
}
async function accountReturns(ctx) {
  await authenticate(ctx);
  return json({ items: await all(ctx.env.DB, "SELECT id,order_id,status,reason,customer_comment,created_at,updated_at FROM return_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 100", ctx.user.id) });
}
async function adminReturns(ctx) {
  await requireAdmin(ctx, "orders.view");
  return json({ items: await all(ctx.env.DB, "SELECT rr.*,o.order_number FROM return_requests rr JOIN orders o ON o.id=rr.order_id ORDER BY rr.created_at DESC LIMIT 100") });
}
async function reviewReturn(ctx, returnId) {
  await requireAdmin(ctx, "orders.update_status");
  const body = await bodyJson(ctx.request), decision = asString(body.decision), comment = asString(body.comment).slice(0, 500);
  if (!["approved", "rejected"].includes(decision)) throw new HttpError(422, "INVALID_RETURN_DECISION", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 approved \u0438\u043B\u0438 rejected");
  const request = await first(ctx.env.DB, "SELECT id,user_id,status FROM return_requests WHERE id=?", returnId);
  if (!request) throw new HttpError(404, "RETURN_NOT_FOUND", "\u0417\u0430\u043F\u0440\u043E\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (request.status !== "requested") throw new HttpError(409, "RETURN_ALREADY_REVIEWED", "\u0417\u0430\u043F\u0440\u043E\u0441 \u0443\u0436\u0435 \u0440\u0430\u0441\u0441\u043C\u043E\u0442\u0440\u0435\u043D");
  const timestamp = now();
  try {
    await ctx.env.DB.batch([
      ctx.env.DB.prepare("UPDATE return_requests SET status=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=? AND status='requested'").bind(decision, ctx.user.id, timestamp, timestamp, returnId),
      ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0"),
      ctx.env.DB.prepare("INSERT INTO notifications (id,user_id,type,title,body,entity_type,entity_id,created_at) SELECT ?,?,?,?,?, 'return',?,? WHERE changes()=1").bind(id(), request.user_id, "return." + decision, decision === "approved" ? "\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u043E\u0434\u043E\u0431\u0440\u0435\u043D" : "\u0412 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0435 \u043E\u0442\u043A\u0430\u0437\u0430\u043D\u043E", comment || (decision === "approved" ? "\u041F\u0435\u0440\u0435\u0434\u0430\u0439\u0442\u0435 \u0442\u043E\u0432\u0430\u0440 \u0432 \u043C\u0430\u0433\u0430\u0437\u0438\u043D \u0434\u043B\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438" : "\u041E\u0431\u0440\u0430\u0442\u0438\u0442\u0435\u0441\u044C \u0432 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u043A\u0443 \u0437\u0430 \u043F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u044F\u043C\u0438"), returnId, timestamp)
    ]);
  } catch {
    throw new HttpError(409, "RETURN_REVIEW_CONFLICT", "\u0417\u0430\u043F\u0440\u043E\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u0443\u0436\u0435 \u0431\u044B\u043B \u043E\u0431\u0440\u0430\u0431\u043E\u0442\u0430\u043D; \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435");
  }
  await audit(ctx, "returns.review", "return", returnId, { decision });
  return json({ success: true, status: decision });
}
async function receiveReturn(ctx, returnId) {
  await requireAdmin(ctx, "inventory.receive");
  const request = await first(ctx.env.DB, "SELECT id,order_id,user_id,status FROM return_requests WHERE id=?", returnId);
  if (!request) throw new HttpError(404, "RETURN_NOT_FOUND", "\u0417\u0430\u043F\u0440\u043E\u0441 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  if (request.status !== "approved") throw new HttpError(409, "RETURN_NOT_APPROVED", "\u041F\u0440\u0438\u043D\u044F\u0442\u044C \u043D\u0430 \u0441\u043A\u043B\u0430\u0434 \u043C\u043E\u0436\u043D\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u043E\u0434\u043E\u0431\u0440\u0435\u043D\u043D\u044B\u0439 \u0432\u043E\u0437\u0432\u0440\u0430\u0442");
  const items = await all(
    ctx.env.DB,
    "SELECT ri.order_item_id,ri.quantity,oi.product_id,oi.variant_id,oi.sku_snapshot FROM return_request_items ri JOIN order_items oi ON oi.id=ri.order_item_id WHERE ri.return_request_id=?",
    returnId
  );
  if (items.length === 0) throw new HttpError(409, "RETURN_ITEMS_MISSING", "\u0412 \u0437\u0430\u043F\u0440\u043E\u0441\u0435 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u043D\u0435\u0442 \u0442\u043E\u0432\u0430\u0440\u043E\u0432");
  const warehouse = await first(ctx.env.DB, "SELECT id FROM warehouses WHERE is_active=1 ORDER BY created_at,id LIMIT 1");
  if (!warehouse) throw new HttpError(503, "WAREHOUSE_NOT_CONFIGURED", "\u041D\u0435\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0433\u043E \u0441\u043A\u043B\u0430\u0434\u0430 \u0434\u043B\u044F \u043F\u0440\u0438\u0451\u043C\u043A\u0438 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430");
  const timestamp = now(), statements = [
    ctx.env.DB.prepare("UPDATE return_requests SET status='received',received_by=?,received_at=?,updated_at=? WHERE id=? AND status='approved'").bind(ctx.user.id, timestamp, timestamp, returnId),
    ctx.env.DB.prepare("SELECT json('!') WHERE changes()=0")
  ];
  for (const item of items) {
    if (item.variant_id) {
      statements.push(ctx.env.DB.prepare("INSERT INTO variant_inventory (warehouse_id,variant_id,quantity_on_hand,quantity_reserved,updated_at) SELECT ?,?,?,0,? WHERE changes()=1 ON CONFLICT(warehouse_id,variant_id) DO UPDATE SET quantity_on_hand=variant_inventory.quantity_on_hand+excluded.quantity_on_hand,updated_at=excluded.updated_at").bind(warehouse.id, item.variant_id, item.quantity, timestamp));
      statements.push(ctx.env.DB.prepare("INSERT INTO variant_inventory_movements (id,warehouse_id,variant_id,movement_type,quantity_delta,reference_type,reference_id,actor_user_id,comment,created_at) SELECT ?,?,?, 'return',?,'return',?,?,?,? WHERE changes()=1").bind(id(), warehouse.id, item.variant_id, item.quantity, returnId, ctx.user.id, "\u041F\u0440\u0438\u0451\u043C\u043A\u0430 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430", timestamp));
    } else if (item.product_id) {
      statements.push(ctx.env.DB.prepare("INSERT INTO inventory (warehouse_id,product_id,quantity_on_hand,quantity_reserved,updated_at) SELECT ?,?,?,0,? WHERE changes()=1 ON CONFLICT(warehouse_id,product_id) DO UPDATE SET quantity_on_hand=inventory.quantity_on_hand+excluded.quantity_on_hand,updated_at=excluded.updated_at").bind(warehouse.id, item.product_id, item.quantity, timestamp));
      statements.push(ctx.env.DB.prepare("INSERT INTO inventory_movements (id,warehouse_id,product_id,movement_type,quantity_delta,reference_type,reference_id,actor_user_id,comment,created_at) SELECT ?,?,?, 'return',?,'return',?,?,?,? WHERE changes()=1").bind(id(), warehouse.id, item.product_id, item.quantity, returnId, ctx.user.id, "\u041F\u0440\u0438\u0451\u043C\u043A\u0430 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430", timestamp));
    }
  }
  statements.push(ctx.env.DB.prepare("INSERT INTO notifications (id,user_id,type,title,body,entity_type,entity_id,created_at) SELECT ?,?,'return.received','\u0422\u043E\u0432\u0430\u0440 \u043F\u0440\u0438\u043D\u044F\u0442 \u043D\u0430 \u0441\u043A\u043B\u0430\u0434','\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u043F\u0440\u0438\u043D\u044F\u0442 \u043D\u0430 \u0441\u043A\u043B\u0430\u0434. \u0412\u043E\u0437\u043C\u0435\u0449\u0435\u043D\u0438\u0435 \u0441\u0440\u0435\u0434\u0441\u0442\u0432 \u043E\u0444\u043E\u0440\u043C\u043B\u044F\u0435\u0442\u0441\u044F \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E.','return',?,? WHERE changes()=1").bind(id(), request.user_id, returnId, timestamp));
  try {
    await ctx.env.DB.batch(statements);
  } catch {
    throw new HttpError(409, "RETURN_RECEIVE_CONFLICT", "\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u0443\u0436\u0435 \u043F\u0440\u0438\u043D\u044F\u0442 \u0438\u043B\u0438 \u0441\u043A\u043B\u0430\u0434\u0441\u043A\u0430\u044F \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u044F \u043D\u0435 \u043F\u0440\u043E\u0448\u043B\u0430; \u043E\u0441\u0442\u0430\u0442\u043A\u0438 \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u044B");
  }
  await audit(ctx, "returns.receive", "return", returnId, { items: items.length, warehouseId: warehouse.id });
  return json({ success: true, status: "received", refundStatus: "not_started" });
}
async function accountNotifications(ctx) {
  await authenticate(ctx);
  const rows = await all(ctx.env.DB, "SELECT id,type,title,body,entity_type,entity_id,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100", ctx.user.id);
  return json({ items: rows, unreadCount: rows.filter((row) => row.read_at === null).length });
}
async function markNotificationRead(ctx, notificationId) {
  await authenticate(ctx);
  const result = await run(ctx.env.DB, "UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?", now(), notificationId, ctx.user.id);
  if ((result.meta?.changes ?? 0) !== 1) throw new HttpError(404, "NOTIFICATION_NOT_FOUND", "\u0423\u0432\u0435\u0434\u043E\u043C\u043B\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E");
  return json({ success: true });
}
async function adminSettings(ctx, write) {
  await requireAdmin(ctx, write ? "settings.manage" : "settings.view");
  if (!write) {
    const rows = await all(ctx.env.DB, "SELECT key,value_json,updated_at FROM site_settings ORDER BY key");
    return json({ settings: rows.map((row) => ({ key: row.key, value: (() => {
      try {
        return JSON.parse(row.value_json);
      } catch {
        return null;
      }
    })(), updatedAt: row.updated_at })) });
  }
  const body = await bodyJson(ctx.request), settings = body.settings;
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw new HttpError(422, "INVALID_SETTINGS", "\u041F\u0435\u0440\u0435\u0434\u0430\u0439\u0442\u0435 \u043E\u0431\u044A\u0435\u043A\u0442 settings");
  const entries = Object.entries(settings);
  if (!entries.length || entries.length > 100) throw new HttpError(422, "INVALID_SETTINGS", "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043A \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C \u043E\u0442 1 \u0434\u043E 100");
  const allowed = /^(delivery\.(pickup\.enabled|courier\.enabled|courier\.price_kopecks|free_threshold_kopecks)|payment\.cash_on_delivery\.enabled|store\.[a-z0-9_.-]{1,80})$/;
  const statements = [];
  const timestamp = now();
  for (const [key, value] of entries) {
    if (!allowed.test(key) || /secret|token|password|api[_-]?key/i.test(key)) throw new HttpError(422, "SETTING_NOT_ALLOWED", `\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0439 \u043A\u043B\u044E\u0447 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438: ${key}`);
    const serialized = JSON.stringify(value);
    if (serialized === void 0 || serialized.length > 1e4) throw new HttpError(422, "INVALID_SETTING_VALUE", `\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438: ${key}`);
    if (key.endsWith("price_kopecks") || key.endsWith("threshold_kopecks")) {
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new HttpError(422, "INVALID_SETTING_VALUE", `\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435 ${key} \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C \u0446\u0435\u043B\u044B\u043C \u0447\u0438\u0441\u043B\u043E\u043C \u043A\u043E\u043F\u0435\u0435\u043A`);
    }
    if (key.endsWith(".enabled") && typeof value !== "boolean") throw new HttpError(422, "INVALID_SETTING_VALUE", `\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435 ${key} \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C boolean`);
    statements.push(ctx.env.DB.prepare("INSERT INTO site_settings (key,value_json,updated_by,updated_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(key, serialized, ctx.user.id, timestamp));
  }
  await ctx.env.DB.batch(statements);
  await audit(ctx, "settings.update", "site_settings", null, { keys: entries.map(([key]) => key) });
  return json({ success: true, updated: entries.length });
}
async function rolesList(ctx) {
  await requireAdmin(ctx, "roles.view");
  const rows = await all(
    ctx.env.DB,
    `SELECT r.id,r.code,r.name,r.is_system,COUNT(rp.permission_id) AS permission_count
     FROM roles r LEFT JOIN role_permissions rp ON rp.role_id=r.id GROUP BY r.id ORDER BY r.is_system DESC,r.name`
  );
  return json({ items: rows });
}
async function permissionsList(ctx) {
  await requireAdmin(ctx, "roles.view");
  return json({ items: await all(ctx.env.DB, "SELECT id,code,description FROM permissions ORDER BY code") });
}
async function createRole(ctx) {
  await requireAdmin(ctx, "roles.manage");
  const body = await bodyJson(ctx.request), name = asString(body.name), code = asString(body.code).toLowerCase();
  if (name.length < 2 || name.length > 100 || !/^[a-z][a-z0-9_]{1,63}$/.test(code)) throw new HttpError(422, "VALIDATION_ERROR", "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 \u043A\u043E\u0434 \u0440\u043E\u043B\u0438");
  const roleId = id();
  try {
    await run(ctx.env.DB, "INSERT INTO roles (id,code,name,is_system,created_at) VALUES (?,?,?,0,?)", roleId, code, name, now());
  } catch {
    throw new HttpError(409, "ROLE_CONFLICT", "\u0420\u043E\u043B\u044C \u0441 \u0442\u0430\u043A\u0438\u043C \u043A\u043E\u0434\u043E\u043C \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442");
  }
  await audit(ctx, "roles.create", "role", roleId, { code, name });
  return json({ id: roleId, code, name, isSystem: false }, 201);
}
async function setRolePermissions(ctx, roleId) {
  await requireAdmin(ctx, "roles.manage");
  const role = await first(ctx.env.DB, "SELECT id,is_system,code FROM roles WHERE id=?", roleId);
  if (!role) throw new HttpError(404, "ROLE_NOT_FOUND", "\u0420\u043E\u043B\u044C \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
  if (role.code === "super_admin") throw new HttpError(409, "SYSTEM_ROLE_PROTECTED", "\u041F\u0440\u0430\u0432\u0430 \u0441\u0443\u043F\u0435\u0440\u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430 \u043D\u0435\u043B\u044C\u0437\u044F \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C");
  const body = await bodyJson(ctx.request), codes = Array.isArray(body.permissions) ? body.permissions.map(asString) : [];
  if (codes.length > 300 || new Set(codes).size !== codes.length) throw new HttpError(422, "INVALID_PERMISSIONS", "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0441\u043F\u0438\u0441\u043E\u043A \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0439");
  const permissionRows = await all(ctx.env.DB, "SELECT id,code FROM permissions");
  const map = new Map(permissionRows.map((p) => [p.code, p.id]));
  if (codes.some((code) => !map.has(code))) throw new HttpError(422, "UNKNOWN_PERMISSION", "\u0421\u043F\u0438\u0441\u043E\u043A \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u0442 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u043E\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0435");
  const statements = [ctx.env.DB.prepare("DELETE FROM role_permissions WHERE role_id=?").bind(roleId)];
  for (const code of codes) statements.push(ctx.env.DB.prepare("INSERT INTO role_permissions (role_id,permission_id) VALUES (?,?)").bind(roleId, map.get(code)));
  await ctx.env.DB.batch(statements);
  await audit(ctx, "roles.permissions.update", "role", roleId, { permissions: codes });
  return json({ success: true, permissions: codes });
}
async function assignUserRole(ctx, userId) {
  await requireAdmin(ctx, "staff.manage");
  const body = await bodyJson(ctx.request), roleId = asString(body.roleId);
  const target = await first(ctx.env.DB, "SELECT id,status FROM users WHERE id=?", userId);
  const role = await first(ctx.env.DB, "SELECT id,code FROM roles WHERE id=?", roleId);
  if (!target || !role) throw new HttpError(404, "USER_OR_ROLE_NOT_FOUND", "\u041F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C \u0438\u043B\u0438 \u0440\u043E\u043B\u044C \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B");
  if (role.code === "super_admin" && !ctx.permissions?.has("*")) throw new HttpError(403, "SUPER_ADMIN_ASSIGNMENT_FORBIDDEN", "\u041D\u0430\u0437\u043D\u0430\u0447\u0438\u0442\u044C \u0441\u0443\u043F\u0435\u0440\u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430 \u043C\u043E\u0436\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u0441\u0443\u043F\u0435\u0440\u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440");
  await run(ctx.env.DB, "INSERT OR IGNORE INTO user_roles (user_id,role_id,granted_by,created_at) VALUES (?,?,?,?)", userId, roleId, ctx.user.id, now());
  await audit(ctx, "staff.role.assign", "user", userId, { roleId });
  return json({ success: true });
}
async function route(ctx) {
  const { request } = ctx, method = request.method, url = new URL(request.url), path = url.pathname.slice(API_PREFIX.length) || "/";
  if (path === "/health" && (method === "GET" || method === "HEAD")) {
    const dbCheck = await first(ctx.env.DB, "SELECT 1 AS ok");
    if (dbCheck?.ok !== 1) throw new HttpError(503, "DATABASE_UNAVAILABLE", "Database health check failed");
    return method === "HEAD" ? new Response(null, { status: 200, headers: JSON_HEADERS }) : json({ status: "ok", service: "binote-api", version: "v1", database: "ok" });
  }
  if (path === "/auth/register" && method === "POST") return register(ctx);
  if (path === "/auth/login" && method === "POST") return login(ctx);
  if (path === "/auth/bootstrap/super-admin" && method === "POST") return bootstrapSuperAdmin(ctx);
  if (path === "/auth/me" && method === "GET") return me(ctx);
  if (path === "/auth/me" && method === "PATCH") return updateProfile(ctx);
  if (path === "/auth/password/change" && method === "POST") return changePassword(ctx);
  if (path === "/auth/logout" && method === "POST") return logout(ctx);
  if (["/auth/oauth/yandex/start", "/auth/oauth/yandex/callback", "/auth/oauth/vk/start", "/auth/oauth/vk/callback"].includes(path)) throw new HttpError(503, "OAUTH_NOT_CONFIGURED", "OAuth-\u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440 \u0431\u0443\u0434\u0435\u0442 \u0432\u043A\u043B\u044E\u0447\u0451\u043D \u043F\u043E\u0441\u043B\u0435 \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0438\u044F Client ID \u0438 \u0441\u0435\u043A\u0440\u0435\u0442\u043E\u0432 \u0432 Cloudflare");
  if (path === "/auth/verification/send" || path === "/auth/verification/confirm" || path === "/auth/password/forgot" || path === "/auth/password/reset") {
    throw new HttpError(503, "AUTH_DELIVERY_NOT_CONFIGURED", "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435 email \u0438 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043F\u0430\u0440\u043E\u043B\u044F \u0431\u0443\u0434\u0443\u0442 \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u043F\u043E\u0441\u043B\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F \u043F\u043E\u0447\u0442\u043E\u0432\u043E\u0433\u043E \u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440\u0430");
  }
  if (path === "/catalog/categories" && method === "GET") return categories(ctx);
  if (path === "/catalog/brands" && method === "GET") return brands(ctx);
  if (path === "/admin/brands" && method === "POST") return adminCreateBrand(ctx);
  if (path === "/admin/warehouses" && method === "GET") return adminWarehouses(ctx);
  if (path === "/products" && method === "GET") return products(ctx);
  if (path === "/search" && method === "GET") return products(ctx);
  const productMatch = /^\/products\/([^/]+)$/.exec(path);
  if (productMatch && method === "GET") return productDetail(ctx, decodeURIComponent(productMatch[1]));
  const mediaMatch = /^\/media\/([^/]+)$/.exec(path);
  if (mediaMatch && method === "GET") return serveProductImage(ctx, decodeURIComponent(mediaMatch[1]));
  const adminImagesMatch = /^\/admin\/products\/([^/]+)\/images$/.exec(path);
  if (adminImagesMatch && method === "GET") return adminProductImages(ctx, decodeURIComponent(adminImagesMatch[1]));
  if (adminImagesMatch && method === "POST") return adminUploadProductImage(ctx, decodeURIComponent(adminImagesMatch[1]));
  const adminImageDeleteMatch = /^\/admin\/products\/([^/]+)\/images\/([^/]+)$/.exec(path);
  if (adminImageDeleteMatch && method === "DELETE") return adminDeleteProductImage(ctx, decodeURIComponent(adminImageDeleteMatch[1]), decodeURIComponent(adminImageDeleteMatch[2]));
  if (path === "/admin/catalog/import" && method === "POST") return adminImportCatalog(ctx);
  if (path === "/admin/products" && method === "POST") return adminCreateProduct(ctx);
  const variantMatch = new RegExp("^/admin/products/([^/]+)/variants$").exec(path);
  if (variantMatch && method === "POST") return adminCreateVariant(ctx, decodeURIComponent(variantMatch[1]));
  const adminProductMatch = /^\/admin\/products\/([^/]+)$/.exec(path);
  if (adminProductMatch && method === "PATCH") return adminUpdateProduct(ctx, decodeURIComponent(adminProductMatch[1]));
  if (path === "/admin/categories" && method === "POST") return adminCreateCategory(ctx);
  const categoryPermissionMatch = /^\/admin\/categories\/([^/]+)\/permissions$/.exec(path);
  if (categoryPermissionMatch && method === "GET") return adminGetCategoryPermissions(ctx, decodeURIComponent(categoryPermissionMatch[1]));
  if (categoryPermissionMatch && method === "PUT") return adminSetCategoryPermissions(ctx, decodeURIComponent(categoryPermissionMatch[1]));
  if (path === "/admin/settings" && method === "GET") return adminSettings(ctx, false);
  if (path === "/admin/settings" && method === "PATCH") return adminSettings(ctx, true);
  if (path === "/admin/inventory" && method === "GET") return adminInventory(ctx);
  if (path === "/admin/inventory/movements" && method === "POST") return adminInventoryMovement(ctx);
  if (path === "/cart" && method === "GET") return cartResponse(ctx);
  if (path === "/cart" && method === "DELETE") return clearCart(ctx);
  if (path === "/cart/items" && method === "POST") return cartAddItem(ctx);
  const cartItemMatch = new RegExp("^/cart/items/([^/]+)$").exec(path);
  if (cartItemMatch && method === "PATCH") return cartUpdateItem(ctx, decodeURIComponent(cartItemMatch[1]));
  if (cartItemMatch && method === "DELETE") return cartDeleteItem(ctx, decodeURIComponent(cartItemMatch[1]));
  if (path === "/storefront/capabilities" && method === "GET") return storefrontCapabilities(ctx);
  if (path === "/checkout/quote" && method === "POST") return checkoutQuote(ctx);
  if (path === "/checkout/orders" && method === "POST") return checkoutCreateOrder(ctx);
  const paymentStartMatch = /^\/orders\/([^/]+)\/payment$/.exec(path);
  if (paymentStartMatch && method === "POST") return createOrderPayment(ctx, decodeURIComponent(paymentStartMatch[1]));
  const refundMatch = /^\/admin\/payments\/([^/]+)\/refunds$/.exec(path);
  if (refundMatch && method === "POST") return createAdminYooKassaRefund(ctx, decodeURIComponent(refundMatch[1]));
  if (path === "/payments/webhook/yookassa" && method === "POST") return yookassaWebhook(ctx);
  const webhookMatch = /^\/payments\/webhook\/([a-z0-9_-]+)$/.exec(path);
  if (webhookMatch && method === "POST") return paymentWebhook(ctx, webhookMatch[1]);
  if (path === "/account/orders" && method === "GET") return accountOrders(ctx);
  if (path === "/account/returns" && method === "GET") return accountReturns(ctx);
  if (path === "/account/returns" && method === "POST") return createReturnRequest(ctx);
  if (path === "/account/notifications" && method === "GET") return accountNotifications(ctx);
  const notificationMatch = /^\/account\/notifications\/([^/]+)\/read$/.exec(path);
  if (notificationMatch && method === "POST") return markNotificationRead(ctx, decodeURIComponent(notificationMatch[1]));
  if (path === "/admin/orders" && method === "GET") return adminOrders(ctx);
  const adminOrderMatch = /^\/admin\/orders\/([^/]+)$/.exec(path);
  if (adminOrderMatch && method === "GET") return adminOrderDetail(ctx, decodeURIComponent(adminOrderMatch[1]));
  const adminOrderStatusMatch = /^\/admin\/orders\/([^/]+)\/status$/.exec(path);
  if (adminOrderStatusMatch && method === "PATCH") return adminUpdateOrderStatus(ctx, decodeURIComponent(adminOrderStatusMatch[1]));
  if (path === "/admin/returns" && method === "GET") return adminReturns(ctx);
  const returnReviewMatch = /^\/admin\/returns\/([^/]+)\/review$/.exec(path);
  if (returnReviewMatch && method === "POST") return reviewReturn(ctx, decodeURIComponent(returnReviewMatch[1]));
  const returnReceiveMatch = /^\/admin\/returns\/([^/]+)\/receive$/.exec(path);
  if (returnReceiveMatch && method === "POST") return receiveReturn(ctx, decodeURIComponent(returnReceiveMatch[1]));
  const accountOrderMatch = new RegExp("^/(?:account/)?orders/([^/]+)$").exec(path);
  if (accountOrderMatch && method === "GET") return accountOrderDetail(ctx, decodeURIComponent(accountOrderMatch[1]));
  const cancelOrderMatch = new RegExp("^/orders/([^/]+)/cancel$").exec(path);
  if (cancelOrderMatch && method === "POST") return cancelOwnOrder(ctx, decodeURIComponent(cancelOrderMatch[1]));
  if (path === "/admin/roles" && method === "GET") return rolesList(ctx);
  if (path === "/admin/roles" && method === "POST") return createRole(ctx);
  if (path === "/admin/permissions" && method === "GET") return permissionsList(ctx);
  const rolePermissionsMatch = /^\/admin\/roles\/([^/]+)\/permissions$/.exec(path);
  if (rolePermissionsMatch && method === "PUT") return setRolePermissions(ctx, decodeURIComponent(rolePermissionsMatch[1]));
  const userRolesMatch = /^\/admin\/users\/([^/]+)\/roles$/.exec(path);
  if (userRolesMatch && method === "POST") return assignUserRole(ctx, decodeURIComponent(userRolesMatch[1]));
  throw new HttpError(404, "NOT_FOUND", "Endpoint not found");
}
async function handle(request, env) {
  const url = new URL(request.url), origin = request.headers.get("Origin"), requestId = request.headers.get("X-Request-Id") || id();
  const headers = { "X-Request-Id": requestId };
  if (request.method === "OPTIONS") {
    if (origin && !allowedOrigins(env).has(origin)) return json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Origin is not allowed" }, requestId }, 403, headers);
    return withCors(new Response(null, { status: 204, headers }), origin, env);
  }
  if (!url.pathname.startsWith(API_PREFIX + "/")) return withCors(json({ error: { code: "NOT_FOUND", message: "Endpoint not found" }, requestId }, 404, headers), origin, env);
  if (!env.DB) return withCors(json({ error: { code: "DATABASE_UNAVAILABLE", message: "Database is not configured" }, requestId }, 503, headers), origin, env);
  const ctx = { request, env, requestId };
  try {
    const response = await route(ctx);
    const responseHeaders = new Headers(response.headers);
    responseHeaders.set("X-Request-Id", requestId);
    return withCors(new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders }), origin, env);
  } catch (error) {
    const http = error instanceof HttpError ? error : null;
    if (!http) console.error(JSON.stringify({ event: "api_error", requestId, message: error instanceof Error ? error.message : "unknown" }));
    return withCors(json({ error: { code: http?.code ?? "INTERNAL_ERROR", message: http?.message ?? "An unexpected error occurred", ...http?.fields ? { fields: http.fields } : {} }, requestId }, http?.status ?? 500, headers), origin, env);
  }
}
var index_default = {
  fetch(request, env) {
    return handle(request, env);
  },
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(expireReservations(env).catch((error) => {
      console.error(JSON.stringify({ event: "reservation_expiry_failed", message: error instanceof Error ? error.message : "unknown" }));
      throw error;
    }));
  }
};
export {
  index_default as default
};
