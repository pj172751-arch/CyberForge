import { withCrossTabRefreshLock } from './sessionSync';

function resolveApiBase() {
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (envUrl) {
    return envUrl.replace(/\/$/, '');
  }
  return '';
}

export const API_BASE = resolveApiBase();
const ACTIVE_PLANE =
  typeof __CF_PLANE__ !== 'undefined' && __CF_PLANE__ === 'ops' ? 'ops' : 'public';
export const CSRF_COOKIE_NAME =
  ACTIVE_PLANE === 'ops' ? 'cyberforge_ops_csrf' : 'cyberforge_pub_csrf';

const AUTH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/me',
  '/api/auth/logout',
]);

const CREDENTIAL_CHECK_AUTH_PATHS = new Set([
  '/api/auth/password',
  '/api/auth/account',
]);

const CREDENTIAL_ERROR_DETAILS = new Set([
  'current password is incorrect',
  'incorrect password',
]);

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

let inMemoryCsrfToken = '';
let unauthorizedHandler = null;
let inflightRefreshPromise = null;

export function setCsrfToken(token) {
  inMemoryCsrfToken = typeof token === 'string' ? token : '';
}

export function clearCsrfCookie() {
  setCsrfToken('');
  if (typeof document !== 'undefined') {
    const secureFlag =
      typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${CSRF_COOKIE_NAME}=; Max-Age=0; path=/; SameSite=Lax${secureFlag}`;
  }
}

export function getCsrfToken() {
  if (typeof document !== 'undefined' && document.cookie) {
    const prefix = `${CSRF_COOKIE_NAME}=`;
    const cookies = document.cookie.split(';');
    for (const part of cookies) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        const rawValue = trimmed.slice(prefix.length);
        try {
          return decodeURIComponent(rawValue);
        } catch {
          return rawValue;
        }
      }
    }
  }
  return inMemoryCsrfToken || '';
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

export function notifyUnauthorized(reason = 'session_expired') {
  unauthorizedHandler?.(reason);
}

export function buildApiUrl(path) {
  return path.startsWith('http')
    ? path
    : `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

function getUrlPathname(url) {
  try {
    const origin =
      API_BASE ||
      (typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://127.0.0.1');
    return new URL(url, origin).pathname;
  } catch {
    return '';
  }
}

export function parseRetryAfterHeader(response) {
  const raw = response?.headers?.get?.('Retry-After');
  if (!raw) return null;
  const parsed = Number.parseInt(String(raw).trim(), 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return null;
}

function shouldHandleAsSessionExpiry(url, data) {
  const pathname = getUrlPathname(url);
  if (AUTH_PATHS.has(pathname)) {
    return false;
  }
  if (CREDENTIAL_CHECK_AUTH_PATHS.has(pathname)) {
    const detail = typeof data?.detail === 'string' ? data.detail.trim().toLowerCase() : '';
    if (
      CREDENTIAL_ERROR_DETAILS.has(detail) ||
      detail.includes('incorrect password') ||
      detail.includes('current password')
    ) {
      return false;
    }
  }
  return true;
}

export function formatFastApiError(data, status) {
  if (!data) return `Request failed with status ${status}`;
  if (typeof data.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const messages = data.detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (!item || typeof item !== 'object') return null;
        const loc = Array.isArray(item.loc)
          ? item.loc.filter((part) => part !== 'body').join('.')
          : '';
        const msg = item.msg || 'Invalid value';
        return loc ? `${loc}: ${msg}` : msg;
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join('; ');
  }
  if (typeof data.message === 'string' && data.message.trim()) {
    return data.message;
  }
  return `Request failed with status ${status}`;
}

export async function tryRefreshSession() {
  const csrfToken = getCsrfToken();
  if (!csrfToken) {
    return { ok: false, data: null, status: 401, retryAfter: null, accessExpiresAt: null };
  }
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }
  inflightRefreshPromise = withCrossTabRefreshLock(async () => {
    try {
      const latestCsrfToken = getCsrfToken();
      if (!latestCsrfToken) {
        return { ok: false, data: null, status: 401, retryAfter: null, accessExpiresAt: null };
      }
      const res = await fetch(buildApiUrl('/api/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-CyberForge-CSRF': latestCsrfToken,
        },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          ok: false,
          data: null,
          status: res.status,
          retryAfter: parseRetryAfterHeader(res),
          accessExpiresAt: null,
        };
      }
      if (data?.csrf_token) {
        setCsrfToken(data.csrf_token);
      }
      return {
        ok: true,
        data,
        status: res.status,
        retryAfter: null,
        accessExpiresAt: data?.access_expires_at ?? null,
      };
    } catch {
      return { ok: false, data: null, status: 0, retryAfter: null, accessExpiresAt: null };
    }
  }).finally(() => {
    inflightRefreshPromise = null;
  });
  return inflightRefreshPromise;
}

async function performApiFetch(path, options, hasRetried) {
  const { method = 'GET', body, headers = {}, signal } = options;
  const url = buildApiUrl(path);
  const upperMethod = String(method).toUpperCase();

  const requestHeaders = { ...headers };
  let requestBody = body;

  if (body !== undefined && body !== null && typeof body !== 'string' && !(body instanceof FormData)) {
    requestHeaders['Content-Type'] = requestHeaders['Content-Type'] || 'application/json';
    requestBody = JSON.stringify(body);
  }

  if (!SAFE_METHODS.has(upperMethod)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      requestHeaders['X-CyberForge-CSRF'] = csrfToken;
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method: upperMethod,
      headers: requestHeaders,
      body: requestBody,
      credentials: 'include',
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error('Unable to reach CyberForge API. Ensure the backend is running.');
  }

  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => null);

  if (response.status === 401 && shouldHandleAsSessionExpiry(url, data)) {
    if (!hasRetried) {
      const refreshed = await tryRefreshSession();
      if (refreshed.ok) {
        return performApiFetch(path, options, true);
      }
      if (refreshed.status === 0 || refreshed.status === 429 || refreshed.status >= 500) {
        const err = new Error(
          refreshed.status === 429
            ? 'Session refresh rate-limited. Please retry shortly.'
            : refreshed.status === 0
              ? 'Unable to reach CyberForge API to refresh session.'
              : `Session refresh failed temporarily (${refreshed.status}). Please retry.`
        );
        err.status = refreshed.status;
        err.retryAfter = refreshed.retryAfter ?? null;
        throw err;
      }
    }
    clearCsrfCookie();
    notifyUnauthorized('session_expired');
  }

  if (!response.ok) {
    const error = new Error(formatFastApiError(data, response.status));
    error.status = response.status;
    error.data = data;
    error.retryAfter = parseRetryAfterHeader(response);
    throw error;
  }

  return data;
}

export async function apiFetch(path, options = {}) {
  return performApiFetch(path, options, false);
}
