export const PREFS_UPDATED_EVENT = 'cf:prefs-updated';

const ACTIVE_PLANE =
  typeof __CF_PLANE__ !== 'undefined' && __CF_PLANE__ === 'ops' ? 'ops' : 'public';
const AUTH_CHANNEL_NAME = `cf_auth_${ACTIVE_PLANE}`;
const AUTH_STORAGE_KEY = `cf_auth_evt_${ACTIVE_PLANE}`;
const REFRESH_LOCK_NAME = `cf_refresh_${ACTIVE_PLANE}`;
const SIBLING_REFRESH_WINDOW_MS = 5000;
const TAB_ID = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const DEFAULT_PREFS = {
  defaultLanding: 'tracks',
  compactTables: false,
  autoRefreshActivity: true,
};

const listeners = new Set();
const seenNonces = new Set();
let authChannel = null;
let syncListenersAttached = false;
let lastSiblingRefreshAt = 0;

function readRecentSiblingRefresh() {
  const now = Date.now();
  if (now - lastSiblingRefreshAt < SIBLING_REFRESH_WINDOW_MS) {
    return true;
  }
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (
      parsed?.type === 'REFRESHED' &&
      parsed?.plane === ACTIVE_PLANE &&
      parsed?.tabId !== TAB_ID &&
      typeof parsed?.ts === 'number' &&
      now - parsed.ts < SIBLING_REFRESH_WINDOW_MS
    ) {
      lastSiblingRefreshAt = parsed.ts;
      return true;
    }
  } catch {
    // Ignore storage access or parse errors
  }
  return false;
}

function dispatchSyncPayload(payload) {
  if (!payload || payload.plane !== ACTIVE_PLANE || payload.tabId === TAB_ID) return;
  if (payload.nonce) {
    if (seenNonces.has(payload.nonce)) return;
    seenNonces.add(payload.nonce);
    if (seenNonces.size > 32) {
      const oldest = seenNonces.values().next().value;
      if (oldest !== undefined) seenNonces.delete(oldest);
    }
  }
  if (payload.type === 'REFRESHED') {
    lastSiblingRefreshAt = typeof payload.ts === 'number' ? payload.ts : Date.now();
  }
  const event = {
    type: payload.type,
    userId: payload.userId ?? null,
    role: payload.role ?? null,
    accessExpiresAt: payload.accessExpiresAt ?? null,
    plane: payload.plane,
  };
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Isolate listener errors
    }
  }
}

function ensureSyncListeners() {
  if (syncListenersAttached || typeof window === 'undefined') return;
  syncListenersAttached = true;

  if (typeof window.BroadcastChannel === 'function') {
    try {
      authChannel = new window.BroadcastChannel(AUTH_CHANNEL_NAME);
      authChannel.onmessage = (msgEvent) => {
        dispatchSyncPayload(msgEvent?.data);
      };
    } catch {
      authChannel = null;
    }
  }

  window.addEventListener('storage', (storageEvent) => {
    if (storageEvent.key !== AUTH_STORAGE_KEY || !storageEvent.newValue) return;
    try {
      dispatchSyncPayload(JSON.parse(storageEvent.newValue));
    } catch {
      // Ignore malformed storage events
    }
  });
}

// ponytail: BroadcastChannel + storage ping coordinates same-origin tabs with zero server/WS infra; ceiling: same-origin tabs only; upgrade: SSE/WebSocket push if needed in V2.
export function broadcastAuthEvent({ type, userId = null, role = null, accessExpiresAt = null }) {
  if (typeof window === 'undefined') return;
  if (type !== 'LOGIN' && type !== 'LOGOUT' && type !== 'REFRESHED') return;
  ensureSyncListeners();

  const payload = {
    type,
    plane: ACTIVE_PLANE,
    userId: userId ?? null,
    role: role ?? null,
    accessExpiresAt: accessExpiresAt ?? null,
    ts: Date.now(),
    tabId: TAB_ID,
    nonce: `${TAB_ID}_${Math.random().toString(36).slice(2, 8)}`,
  };

  if (authChannel) {
    try {
      authChannel.postMessage(payload);
    } catch {
      // Ignore closed channel
    }
  }

  try {
    window.localStorage?.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage access/quota errors
  }
}

export function subscribeAuthSync(listener) {
  if (typeof listener !== 'function') return () => {};
  ensureSyncListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function withCrossTabRefreshLock(refreshFn) {
  ensureSyncListeners();
  const runLocked = async () => {
    if (readRecentSiblingRefresh()) {
      return { ok: true, data: null, status: 200, retryAfter: null, reusedFromSibling: true };
    }
    const result = await refreshFn();
    if (result?.ok) {
      broadcastAuthEvent({
        type: 'REFRESHED',
        userId: result.data?.user?.id ?? null,
        role: result.data?.user?.role ?? null,
        accessExpiresAt: result.accessExpiresAt ?? result.data?.access_expires_at ?? null,
      });
    }
    return result;
  };

  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks.request(REFRESH_LOCK_NAME, runLocked);
  }
  return runLocked();
}

export function getUserScopedKey(prefix, user) {
  if (!user?.id || !user?.role || !prefix) return null;
  return `${prefix}_${user.role}_${user.id}`;
}

function readJsonStorage(storage, key) {
  if (!key || typeof window === 'undefined' || !storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJsonStorage(storage, key, value) {
  if (!key || typeof window === 'undefined' || !storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getUserPrefs(user) {
  const key = getUserScopedKey('cf_prefs', user);
  const stored = readJsonStorage(typeof window !== 'undefined' ? window.localStorage : null, key);
  if (!stored || typeof stored !== 'object') {
    return { ...DEFAULT_PREFS };
  }
  return {
    defaultLanding: stored.defaultLanding === 'home' ? 'home' : 'tracks',
    compactTables: Boolean(stored.compactTables),
    autoRefreshActivity:
      typeof stored.autoRefreshActivity === 'boolean' ? stored.autoRefreshActivity : true,
  };
}

export function saveUserPrefs(user, patch) {
  const current = getUserPrefs(user);
  const next = {
    defaultLanding:
      (patch?.defaultLanding ?? current.defaultLanding) === 'home' ? 'home' : 'tracks',
    compactTables: Boolean(patch?.compactTables ?? current.compactTables),
    autoRefreshActivity:
      typeof patch?.autoRefreshActivity === 'boolean'
        ? patch.autoRefreshActivity
        : current.autoRefreshActivity,
  };
  const key = getUserScopedKey('cf_prefs', user);
  if (key && typeof window !== 'undefined') {
    writeJsonStorage(window.localStorage, key, next);
    window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT, { detail: next }));
  }
  return next;
}

export function getLastLab(user) {
  const key = getUserScopedKey('cf_last_lab', user);
  const stored = readJsonStorage(typeof window !== 'undefined' ? window.localStorage : null, key);
  if (!stored || !stored.challengeId || !stored.path) return null;
  return stored;
}

export function setLastLab(user, { challengeId, title, moduleKey, path }) {
  const key = getUserScopedKey('cf_last_lab', user);
  if (!key || !challengeId || !path || typeof window === 'undefined') return;
  writeJsonStorage(window.localStorage, key, {
    challengeId,
    title: String(title || ''),
    moduleKey: String(moduleKey || ''),
    path: String(path || ''),
    updatedAt: Date.now(),
  });
}

export function getLastCourse(user) {
  const key = getUserScopedKey('cf_last_course', user);
  if (!key || typeof window === 'undefined') return null;
  try {
    return window.localStorage?.getItem(key) || null;
  } catch {
    return null;
  }
}

export function setLastCourse(user, courseId) {
  const key = getUserScopedKey('cf_last_course', user);
  if (!key || !courseId || typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(key, String(courseId));
  } catch {
    // Ignore storage errors
  }
}

function getDraftKey(user, challengeId) {
  if (challengeId === null || challengeId === undefined || challengeId === '') return null;
  const base = getUserScopedKey('cf_draft', user);
  return base ? `${base}_${challengeId}` : null;
}

export function getWorkbenchDraft(user, challengeId) {
  const key = getDraftKey(user, challengeId);
  const stored = readJsonStorage(typeof window !== 'undefined' ? window.sessionStorage : null, key);
  if (!stored || typeof stored !== 'object') return null;
  return {
    payload: typeof stored.payload === 'string' ? stored.payload : '',
    method: typeof stored.method === 'string' ? stored.method : 'GET',
    updatedAt: typeof stored.updatedAt === 'number' ? stored.updatedAt : Date.now(),
  };
}

export function saveWorkbenchDraft(user, challengeId, { payload, method }) {
  const key = getDraftKey(user, challengeId);
  if (!key || typeof window === 'undefined') return;
  writeJsonStorage(window.sessionStorage, key, {
    payload: String(payload ?? ''),
    method: String(method || 'GET').toUpperCase(),
    updatedAt: Date.now(),
  });
}

export function clearWorkbenchDraft(user, challengeId) {
  const key = getDraftKey(user, challengeId);
  if (!key || typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function clearUserSessionDrafts(user) {
  const prefix = getUserScopedKey('cf_draft', user);
  if (!prefix || typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const matchPrefix = `${prefix}_`;
    const toRemove = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(matchPrefix)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}
