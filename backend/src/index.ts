interface Env {
  /** Comma-separated exact origins allowed to call the API from a browser. */
  CORS_ORIGINS?: string;
}

const API_PREFIX = "/api/v1";
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  const mergedHeaders = new Headers(JSON_HEADERS);
  new Headers(headers).forEach((value, key) => mergedHeaders.set(key, value));
  return new Response(JSON.stringify(data), { status, headers: mergedHeaders });
}

function allowedOrigins(env: Env): Set<string> {
  return new Set(
    (env.CORS_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

function withCors(response: Response, origin: string | null, env: Env): Response {
  const headers = new Headers(response.headers);
  headers.append("Vary", "Origin");
  if (origin && allowedOrigins(env).has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Idempotency-Key, X-Request-Id");
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const requestId = request.headers.get("X-Request-Id") || crypto.randomUUID();
  const requestHeaders = { "X-Request-Id": requestId };

  if (request.method === "OPTIONS") {
    if (origin && !allowedOrigins(env).has(origin)) {
      return json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Origin is not allowed" }, requestId }, 403, requestHeaders);
    }
    return withCors(new Response(null, { status: 204, headers: requestHeaders }), origin, env);
  }

  if (url.pathname === `${API_PREFIX}/health` && (request.method === "GET" || request.method === "HEAD")) {
    const response = request.method === "HEAD"
      ? new Response(null, { status: 200, headers: { ...JSON_HEADERS, ...requestHeaders } })
      : json({ status: "ok", service: "binote-api", version: "v1" }, 200, requestHeaders);
    return withCors(response, origin, env);
  }

  return withCors(
    json({ error: { code: "NOT_FOUND", message: "Endpoint not found" }, requestId }, 404, requestHeaders),
    origin,
    env,
  );
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env).catch(() =>
      json(
        { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } },
        500,
        { "X-Request-Id": request.headers.get("X-Request-Id") || crypto.randomUUID() },
      ),
    );
  },
};
