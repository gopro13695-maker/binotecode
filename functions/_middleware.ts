export async function onRequest(context: {
  request: Request;
  next: () => Promise<Response>;
}): Promise<Response> {
  const { request, next } = context;
  const response = await next();
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const knownRoutes = new Set([
    '/', '/catalog', '/products', '/cart', '/checkout', '/order-success',
    '/login', '/login/password', '/login/email', '/login/code', '/register',
    '/recover-password', '/favorites', '/compare', '/account', '/search',
    '/contacts', '/warranty', '/privacy', '/admin', '/admin-preview',
  ]);
  const isKnownRoute = knownRoutes.has(path)
    || /^\/product\/(?:[1-9]|[12]\d|30)$/.test(path)
    || path.startsWith('/admin/')
    || path.startsWith('/admin-preview/');
  const isHtmlNavigation = request.method === 'GET'
    && (request.headers.get('accept') || '').includes('text/html');
  const isNotFoundRoute = isHtmlNavigation && (!isKnownRoute || path === '/404');

  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Strict-Transport-Security', 'max-age=31536000');
  headers.set('Content-Security-Policy', "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'");

  if (isNotFoundRoute) {
    headers.set('X-Robots-Tag', 'noindex');
    return new Response(response.body, {
      status: 404,
      statusText: 'Not Found',
      headers,
    });
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
