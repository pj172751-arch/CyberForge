export const PREFS_UPDATED_EVENT = 'cf:prefs-updated';

const ACTIVE_PLANE =
  typeof __CF_PLANE__ !== 'undefined' && __CF_PLANE__ === 'ops' ? 'ops' : 'public';
const AUTH_CHANNEL_NAME = `cf_auth_${ACTIVE_PLANE}`;
const AUTH_STORAGE_KEY = `cf_auth_evt_${ACTIVE_PLANE}`;
const REFRESH_LOCK_NAME = `cf_refresh_${ACTIVE_PLANE}`;
const SIBLING_REFRESH_WINDOW_MS = 5000;
const TAB_ID = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const DEFAULT_PREFS = {
  defaultLanding: 'dashboard',
  compactTables: false,
  autoRefreshActivity: true,
  railCollapsed: false,
  splitRatio: 50,
  codeFontSize: 13,
  codeLineWrap: false,
  calmMotion: false,
  keyboardShortcuts: true,
  rememberDrafts: true,
};

const VALID_CODE_FONT_SIZES = new Set([13, 14, 15]);

function clampSplitRatio(value, fallback = DEFAULT_PREFS.splitRatio) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(68, Math.max(32, value));
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.min(68, Math.max(32, parsed));
    }
  }
  return fallback;
}

function normalizeCodeFontSize(value, fallback = DEFAULT_PREFS.codeFontSize) {
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN;
  return VALID_CODE_FONT_SIZES.has(num) ? num : fallback;
}

function sanitizePrefs(raw, base = DEFAULT_PREFS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const landing = src.defaultLanding ?? base.defaultLanding;
  return {
    defaultLanding: landing === 'home' ? 'home' : 'dashboard',
    compactTables:
      typeof src.compactTables === 'boolean' ? src.compactTables : Boolean(base.compactTables),
    autoRefreshActivity:
      typeof src.autoRefreshActivity === 'boolean'
        ? src.autoRefreshActivity
        : Boolean(base.autoRefreshActivity),
    railCollapsed:
      typeof src.railCollapsed === 'boolean' ? src.railCollapsed : Boolean(base.railCollapsed),
    splitRatio: clampSplitRatio(src.splitRatio, base.splitRatio),
    codeFontSize: normalizeCodeFontSize(src.codeFontSize, base.codeFontSize),
    codeLineWrap:
      typeof src.codeLineWrap === 'boolean' ? src.codeLineWrap : Boolean(base.codeLineWrap),
    calmMotion: typeof src.calmMotion === 'boolean' ? src.calmMotion : Boolean(base.calmMotion),
    keyboardShortcuts:
      typeof src.keyboardShortcuts === 'boolean'
        ? src.keyboardShortcuts
        : Boolean(base.keyboardShortcuts),
    rememberDrafts:
      typeof src.rememberDrafts === 'boolean'
        ? src.rememberDrafts
        : Boolean(base.rememberDrafts),
  };
}

export function applyCalmMotionPreference(calm) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  document.documentElement.dataset.calmMotion = calm ? 'true' : 'false';
}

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
  } else if (payload.type === 'LOGOUT' || payload.type === 'LOGIN') {
    lastSiblingRefreshAt = 0;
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
  return sanitizePrefs(stored, DEFAULT_PREFS);
}

export function saveUserPrefs(user, patch) {
  const current = getUserPrefs(user);
  const next = sanitizePrefs(
    patch && typeof patch === 'object' ? { ...current, ...patch } : current,
    current
  );
  const key = getUserScopedKey('cf_prefs', user);
  if (key && typeof window !== 'undefined') {
    writeJsonStorage(window.localStorage, key, next);
    applyCalmMotionPreference(next.calmMotion);
    if (next.rememberDrafts === false) {
      purgeUserDrafts(user);
    }
    window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT, { detail: next }));
  } else {
    applyCalmMotionPreference(next.calmMotion);
    if (next.rememberDrafts === false) {
      purgeUserDrafts(user);
    }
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

export function purgeUserDrafts(user) {
  if (!user?.id || !user?.role || typeof window === 'undefined' || !window.sessionStorage) {
    return 0;
  }
  const escapeRe = (val) => String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^cf_draft_(?:.*_)?${escapeRe(user.role)}_${escapeRe(user.id)}(_|$)`);
  try {
    const toRemove = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && pattern.test(k)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.sessionStorage.removeItem(k);
    }
    return toRemove.length;
  } catch {
    return 0;
  }
}

export function clearUserSessionDrafts(user) {
  purgeUserDrafts(user);
}

export function readCalibrationDismissed(user) {
  const key = getUserScopedKey('cf_calibration_dismissed', user);
  if (!key || typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '1' || raw === 'true') return true;
    return raw ? Boolean(JSON.parse(raw)) : false;
  } catch {
    return false;
  }
}

export function writeCalibrationDismissed(user, dismissed) {
  const value = Boolean(dismissed);
  const key = getUserScopedKey('cf_calibration_dismissed', user);
  if (key && typeof window !== 'undefined') {
    writeJsonStorage(window.localStorage, key, value);
  }
  return value;
}

function normalizeCompletedUnits(units) {
  if (!Array.isArray(units)) return [];
  const unique = [];
  const seen = new Set();
  for (const item of units) {
    const id = typeof item === 'string' ? item.trim() : '';
    if (id && !seen.has(id)) {
      seen.add(id);
      unique.push(id);
    }
  }
  return unique;
}

export function readCourseUnitProgress(user, courseId) {
  const cleanCourseId = typeof courseId === 'string' ? courseId.trim() : String(courseId || '').trim();
  const base = getUserScopedKey('cf_course_progress', user);
  const calibrationDismissed = readCalibrationDismissed(user);
  if (!base || !cleanCourseId || typeof window === 'undefined') {
    return { completedUnits: [], calibrationDismissed };
  }
  const key = `${base}_${cleanCourseId}`;
  const stored = readJsonStorage(window.localStorage, key);
  if (!stored || typeof stored !== 'object') {
    return { completedUnits: [], calibrationDismissed };
  }
  return {
    completedUnits: normalizeCompletedUnits(stored.completedUnits),
    calibrationDismissed:
      typeof stored.calibrationDismissed === 'boolean'
        ? stored.calibrationDismissed
        : calibrationDismissed,
    ...(typeof stored.updatedAt === 'string' ? { updatedAt: stored.updatedAt } : {}),
  };
}

export function writeCourseUnitProgress(user, courseId, patch) {
  const cleanCourseId = typeof courseId === 'string' ? courseId.trim() : String(courseId || '').trim();
  const current = readCourseUnitProgress(user, cleanCourseId);
  const baseUnits =
    patch && Array.isArray(patch.completedUnits)
      ? normalizeCompletedUnits(patch.completedUnits)
      : current.completedUnits;
  const nextUnits =
    patch && typeof patch.addUnit === 'string' && patch.addUnit.trim()
      ? normalizeCompletedUnits([...baseUnits, patch.addUnit])
      : baseUnits;
  const nextCalibration =
    patch && typeof patch.calibrationDismissed === 'boolean'
      ? writeCalibrationDismissed(user, patch.calibrationDismissed)
      : current.calibrationDismissed;

  const next = {
    completedUnits: nextUnits,
    ...(typeof nextCalibration === 'boolean' ? { calibrationDismissed: nextCalibration } : {}),
    updatedAt: new Date().toISOString(),
  };

  const base = getUserScopedKey('cf_course_progress', user);
  if (base && cleanCourseId && typeof window !== 'undefined') {
    writeJsonStorage(window.localStorage, `${base}_${cleanCourseId}`, next);
  }
  return next;
}
