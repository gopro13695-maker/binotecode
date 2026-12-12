const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? '' : 'https://binote-api-staging.gopro13695.workers.dev/api/v1')).replace(/\\/+$/, '');
const ACCESS_TOKEN_KEY = 'binote-access-token';

export class ApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string>;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function getAccessToken(): string | null {
  try { return window.sessionStorage.getItem(ACCESS_TOKEN_KEY); } catch { return null; }
}
export function setAccessToken(token: string): void {
  try { window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token); }
  catch { throw new Error('Браузер запретил сохранить сессию. Разрешите хранилище сайта и повторите вход.'); }
}
export function clearAccessToken(): void {
  try { window.sessionStorage.removeItem(ACCESS_TOKEN_KEY); } catch { /* Memory state is also cleared. */ }
}
export async function apiRequest<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_BASE_URL) throw new ApiError(503, 'API_NOT_CONFIGURED', 'Сервер магазина ещё не подключён к этой версии сайта.');
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = getAccessToken();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(API_BASE_URL + path, { ...init, headers, credentials: 'omit' });
  const payload = await response.json().catch(() => ({})) as { error?: { code?: string; message?: string; fields?: Record<string, string> } };
  if (!response.ok) throw new ApiError(response.status, payload.error?.code || 'API_ERROR', payload.error?.message || 'Не удалось выполнить запрос', payload.error?.fields);
  return payload as T;
}
