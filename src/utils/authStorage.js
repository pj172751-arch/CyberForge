import {
  API_BASE,
  clearCsrfCookie,
  formatFastApiError,
  getCsrfToken,
  parseRetryAfterHeader,
  setCsrfToken,
  tryRefreshSession,
} from '../shared/api/client';
import { broadcastAuthEvent } from '../shared/api/sessionSync';

const CURRENT_USER_KEY = 'cyberforge_current_user';
const LEGACY_USERS_KEY = 'cyberforge_users';

function purgeLegacyStorage() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(LEGACY_USERS_KEY);
    window.localStorage?.removeItem(CURRENT_USER_KEY);
  } catch {
    // Ignore storage access errors
  }
  try {
    window.sessionStorage?.removeItem(CURRENT_USER_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function parseAuthErrorMessage(res, data, fallback) {
  if (res.status === 429) {
    const retryAfter = parseRetryAfterHeader(res);
    const detail = formatFastApiError(data, 429);
    const base =
      detail && detail !== 'Request failed with status 429'
        ? detail
        : 'Too many requests. Please wait before trying again.';
    return retryAfter && !base.includes(String(retryAfter))
      ? `${base} (Retry after ${retryAfter}s)`
      : base;
  }
  if (!data) return fallback;
  return formatFastApiError(data, res.status) || fallback;
}

async function postAuth(path, payload, fallbackError) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers['X-CyberForge-CSRF'] = csrfToken;
    }

    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.user) {
      return {
        success: false,
        error: parseAuthErrorMessage(res, data, fallbackError),
        status: res.status,
        retryAfter: parseRetryAfterHeader(res),
      };
    }
    purgeLegacyStorage();
    setCsrfToken(data?.csrf_token || '');
    broadcastAuthEvent({
      type: 'LOGIN',
      userId: data.user.id,
      role: data.user.role,
      accessExpiresAt: data.access_expires_at ?? null,
    });
    return {
      success: true,
      user: data.user,
      capabilities: Array.isArray(data.capabilities) ? data.capabilities : [],
      plane: data.plane || null,
      allowedRoutes: Array.isArray(data.allowed_routes) ? data.allowed_routes : [],
      accessExpiresAt: data.access_expires_at ?? null,
      persistent: data.persistent ?? true,
    };
  } catch {
    return {
      success: false,
      error: 'Unable to reach CyberForge API. Ensure the backend is running.',
      status: 0,
      retryAfter: null,
    };
  }
}

function unauthenticatedResult(retryAfter = null) {
  return {
    status: 'unauthenticated',
    user: null,
    capabilities: [],
    plane: null,
    allowedRoutes: [],
    accessExpiresAt: null,
    persistent: true,
    retryAfter,
  };
}

function authenticatedResult(data) {
  if (data.csrf_token) {
    setCsrfToken(data.csrf_token);
  }
  return {
    status: 'authenticated',
    user: data.user,
    capabilities: Array.isArray(data.capabilities) ? data.capabilities : [],
    plane: data.plane || null,
    allowedRoutes: Array.isArray(data.allowed_routes) ? data.allowed_routes : [],
    accessExpiresAt: data.access_expires_at ?? null,
    persistent: data.persistent ?? true,
    retryAfter: null,
  };
}

export async function fetchSessionUser() {
  purgeLegacyStorage();
  try {
    let res = await fetch(`${API_BASE}/api/auth/me`, {
      method: 'GET',
      credentials: 'include',
    });

    if (res.status === 401) {
      if (!getCsrfToken()) {
        clearCsrfCookie();
        return unauthenticatedResult();
      }
      const refreshed = await tryRefreshSession();
      if (!refreshed.ok) {
        if (refreshed.status === 429) {
          return {
            status: 'rate_limited',
            user: null,
            capabilities: [],
            plane: null,
            allowedRoutes: [],
            accessExpiresAt: null,
            persistent: true,
            retryAfter: refreshed.retryAfter ?? 30,
          };
        }
        if (refreshed.status === 0 || refreshed.status >= 500) {
          return {
            status: 'offline',
            user: null,
            capabilities: [],
            plane: null,
            allowedRoutes: [],
            accessExpiresAt: null,
            persistent: true,
            retryAfter: null,
          };
        }
        clearCsrfCookie();
        return unauthenticatedResult();
      }
      if (!refreshed.reusedFromSibling && refreshed.data?.user) {
        return authenticatedResult(refreshed.data);
      }
      res = await fetch(`${API_BASE}/api/auth/me`, {
        method: 'GET',
        credentials: 'include',
      });
    }

    if (res.status === 429) {
      return {
        status: 'rate_limited',
        user: null,
        capabilities: [],
        plane: null,
        allowedRoutes: [],
        accessExpiresAt: null,
        persistent: true,
        retryAfter: parseRetryAfterHeader(res) ?? 30,
      };
    }

    if (res.status >= 500) {
      return {
        status: 'offline',
        user: null,
        capabilities: [],
        plane: null,
        allowedRoutes: [],
        accessExpiresAt: null,
        persistent: true,
        retryAfter: null,
      };
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        clearCsrfCookie();
      }
      return unauthenticatedResult();
    }

    const data = await res.json().catch(() => null);
    if (!data?.user) {
      return unauthenticatedResult();
    }
    return authenticatedResult(data);
  } catch {
    return {
      status: 'offline',
      user: null,
      capabilities: [],
      plane: null,
      allowedRoutes: [],
      accessExpiresAt: null,
      persistent: true,
      retryAfter: null,
    };
  }
}

export async function registerUser({
  fullName,
  age,
  email,
  password,
  role,
  rememberMe = true,
  acceptedTerms = false,
}) {
  const username = (fullName || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!username || !cleanEmail || !password) {
    return {
      success: false,
      error: 'Username, email, and password are required.',
      status: 400,
      retryAfter: null,
    };
  }
  const rawAge = typeof age === 'string' ? age.trim() : String(age ?? '');
  if (!/^\d+$/.test(rawAge)) {
    return {
      success: false,
      error: 'Please enter a valid whole-number age between 13 and 120.',
      status: 400,
      retryAfter: null,
    };
  }
  const parsedAge = Number.parseInt(rawAge, 10);
  if (!Number.isInteger(parsedAge) || parsedAge < 13 || parsedAge > 120) {
    return {
      success: false,
      error: 'Age must be between 13 and 120 to register.',
      status: 400,
      retryAfter: null,
    };
  }
  if (acceptedTerms !== true) {
    return {
      success: false,
      error:
        'Please accept the Terms of Service, Privacy Policy, and Acceptable Use Policy to create an account.',
      status: 400,
      retryAfter: null,
    };
  }
  return postAuth(
    '/api/auth/register',
    {
      username,
      age: parsedAge,
      email: cleanEmail,
      password,
      role: role || 'attacker',
      remember_me: Boolean(rememberMe),
      accepted_terms: true,
    },
    'Registration failed.'
  );
}

export async function loginUser({ email, password, rememberMe = true }) {
  const credential = (email || '').trim();
  if (!credential || !password) {
    return {
      success: false,
      error: 'Email and password are required.',
      status: 400,
      retryAfter: null,
    };
  }
  return postAuth(
    '/api/auth/login',
    {
      username_or_email: credential,
      password,
      remember_me: Boolean(rememberMe),
    },
    'Invalid email or password.'
  );
}

export async function logoutUser() {
  let confirmed = false;
  const sendLogout = async () => {
    const headers = {};
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers['X-CyberForge-CSRF'] = csrfToken;
    }
    return fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  };

  try {
    let res = await sendLogout();
    if (res.status === 403) {
      const meRes = await fetch(`${API_BASE}/api/auth/me`, {
        method: 'GET',
        credentials: 'include',
      });
      if (meRes.ok) {
        const meData = await meRes.json().catch(() => null);
        if (meData?.csrf_token) {
          setCsrfToken(meData.csrf_token);
        }
        res = await sendLogout();
      }
    }
    confirmed = res.ok;
  } catch {
    confirmed = false;
  } finally {
    clearCsrfCookie();
    purgeLegacyStorage();
    broadcastAuthEvent({ type: 'LOGOUT' });
  }
  return { confirmed };
}

export function clearCurrentUser() {
  clearCsrfCookie();
  purgeLegacyStorage();
}
