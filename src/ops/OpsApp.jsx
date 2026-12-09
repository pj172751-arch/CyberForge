import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import {
  ArrowsClockwise,
  CheckCircle,
  Clock,
  Eye,
  EyeSlash,
  LockKey,
  ShieldCheck,
  WarningCircle,
  WifiSlash,
} from '@phosphor-icons/react';
import { Button } from '../components/ui/primitives';
import { RouteFeedback } from '../components/ui/RouteFeedback';
import { setUnauthorizedHandler, tryRefreshSession } from '../shared/api/client';
import { clearUserSessionDrafts, subscribeAuthSync } from '../shared/api/sessionSync';
import {
  clearCurrentUser,
  fetchSessionUser,
  loginUser,
  logoutUser,
} from '../utils/authStorage';
import {
  defaultRouteForOpsRole,
  getOpsDocumentTitle,
  sanitizeOpsNextPath,
} from '../utils/opsRoutes';

const loadAdminConsole = () => import('../components/console/AdminConsole');
const loadModeratorConsole = () => import('../components/console/ModeratorConsole');

const AdminConsole = lazy(loadAdminConsole);
const ModeratorConsole = lazy(loadModeratorConsole);

function CyberForgeOpsMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <polygon
        points="14,2 25,8.25 25,19.75 14,26 3,19.75 3,8.25"
        stroke="#111317"
        strokeWidth="1.75"
        fill="#FAF8F3"
      />
      <polygon
        points="14,6 21,10 21,18 14,22 7,18 7,10"
        stroke="#B45309"
        strokeWidth="1.5"
        fill="none"
      />
      <path d="M14 10L17.5 12V16L14 18L10.5 16V12L14 10Z" fill="#B45309" />
    </svg>
  );
}

function parseExpiresAtMs(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return value < 1e12 ? value * 1000 : value;
  }
  const str = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    const num = Number.parseFloat(str);
    return num < 1e12 ? num * 1000 : num;
  }
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function OpsApp() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(`${location.pathname}${location.search}`);
  const accessExpiresAtRef = useRef(null);
  const currentUserRef = useRef(null);
  const hiddenAtRef = useRef(null);

  useEffect(() => {
    locationRef.current = `${location.pathname}${location.search}`;
  }, [location.pathname, location.search]);

  const [currentUser, setCurrentUser] = useState(null);
  const [capabilities, setCapabilities] = useState([]);
  const [sessionStatus, setSessionStatus] = useState('checking'); // 'checking' | 'authenticated' | 'unauthenticated' | 'rate_limited' | 'offline'
  const [sessionRetryAfter, setSessionRetryAfter] = useState(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [suppressNextRedirect, setSuppressNextRedirect] = useState(false);
  const [pendingAuthNotice, setPendingAuthNotice] = useState(null);
  const [accessExpiresAt, setAccessExpiresAt] = useState(null);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const updateAccessExpiresAt = useCallback((value) => {
    accessExpiresAtRef.current = value ?? null;
    setAccessExpiresAt(value ?? null);
  }, []);

  useEffect(() => {
    if (!suppressNextRedirect || currentUser || location.pathname !== '/login') {
      return undefined;
    }
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        setSuppressNextRedirect(false);
      }
    });
    return () => {
      active = false;
    };
  }, [suppressNextRedirect, currentUser, location.pathname]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hydrateSession = useCallback(
    async (opts) => {
      const background = opts?.background === true;
      if (!background) {
        setSessionStatus('checking');
      }
      const res = await fetchSessionUser();
      if (res.status === 'authenticated' && res.user) {
        const userRole = res.user.role;
        if (userRole !== 'admin' && userRole !== 'moderator') {
          clearCurrentUser();
          updateAccessExpiresAt(null);
          setCurrentUser(null);
          setCapabilities([]);
          setSessionRetryAfter(null);
          setSessionStatus('unauthenticated');
          return;
        }
        updateAccessExpiresAt(res.accessExpiresAt ?? null);
        setCurrentUser(res.user);
        setCapabilities(res.capabilities || []);
        setEmail(res.user.email || '');
        setSessionRetryAfter(null);
        setSessionStatus('authenticated');
        return;
      }

      if (res.status === 'rate_limited') {
        if (background && currentUserRef.current) return;
        updateAccessExpiresAt(null);
        setCurrentUser(null);
        setCapabilities([]);
        setSessionRetryAfter(res.retryAfter ?? 30);
        setSessionStatus('rate_limited');
        return;
      }
      if (res.status === 'offline') {
        if (background && currentUserRef.current) return;
        updateAccessExpiresAt(null);
        setCurrentUser(null);
        setCapabilities([]);
        setSessionRetryAfter(null);
        setSessionStatus('offline');
        return;
      }
      updateAccessExpiresAt(null);
      setCurrentUser(null);
      setCapabilities([]);
      setSessionRetryAfter(null);
      setSessionStatus('unauthenticated');
    },
    [updateAccessExpiresAt]
  );

  useEffect(() => {
    let mounted = true;
    setUnauthorizedHandler(() => {
      if (!mounted) return;
      clearCurrentUser();
      updateAccessExpiresAt(null);
      const currentPath = locationRef.current;
      const safeNext = sanitizeOpsNextPath(currentPath);
      setCurrentUser(null);
      setCapabilities([]);
      setSessionStatus('unauthenticated');
      setPendingAuthNotice('session_expired');
      setPassword('');
      const targetLogin = safeNext
        ? `/login?next=${encodeURIComponent(safeNext)}`
        : '/login';
      navigate(targetLogin, {
        replace: true,
        state: { authNotice: 'session_expired' },
      });
    });

    const unsubscribeSync = subscribeAuthSync((event) => {
      if (!mounted || !event) return;
      if (event.type === 'LOGOUT') {
        if (currentUserRef.current) {
          clearUserSessionDrafts(currentUserRef.current);
        }
        clearCurrentUser();
        updateAccessExpiresAt(null);
        setSuppressNextRedirect(true);
        setPendingAuthNotice('signed_out');
        setCurrentUser(null);
        setCapabilities([]);
        setSessionStatus('unauthenticated');
        setAuthError('');
        setEmail('');
        setPassword('');
        navigate('/login', {
          replace: true,
          state: { authNotice: 'signed_out' },
        });
        return;
      }
      if (event.type === 'LOGIN') {
        const activeUser = currentUserRef.current;
        if (!activeUser || event.userId !== activeUser.id || event.role !== activeUser.role) {
          hydrateSession({ background: true });
        }
        return;
      }
      if (event.type === 'REFRESHED' && event.accessExpiresAt) {
        updateAccessExpiresAt(event.accessExpiresAt);
      }
    });

    Promise.resolve().then(() => {
      if (mounted) {
        hydrateSession();
      }
    });

    return () => {
      mounted = false;
      unsubscribeSync();
      setUnauthorizedHandler(null);
    };
  }, [navigate, hydrateSession, updateAccessExpiresAt]);

  useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted) {
        hydrateSession({ background: true });
      }
    };

    const handleVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setIsTabVisible(visible);
      if (!visible) {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenDuration = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
      hiddenAtRef.current = null;
      const expMs = parseExpiresAtMs(accessExpiresAtRef.current);
      const nearExpiry = expMs !== null && expMs - Date.now() <= 90000;
      if (nearExpiry && currentUserRef.current) {
        tryRefreshSession().then((refreshed) => {
          if (refreshed.ok && refreshed.accessExpiresAt) {
            updateAccessExpiresAt(refreshed.accessExpiresAt);
          } else {
            hydrateSession({ background: true });
          }
        });
      } else if (hiddenDuration >= 60000) {
        hydrateSession({ background: true });
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [hydrateSession, updateAccessExpiresAt]);

  useEffect(() => {
    if (sessionStatus !== 'authenticated' || !currentUser || !isTabVisible) {
      return undefined;
    }
    const expMs = parseExpiresAtMs(accessExpiresAt);
    if (expMs === null) return undefined;
    const delayMs = Math.max(5000, expMs - Date.now() - 60000);
    const timerId = window.setTimeout(async () => {
      if (document.visibilityState !== 'visible') return;
      const refreshed = await tryRefreshSession();
      if (refreshed.ok && refreshed.accessExpiresAt) {
        updateAccessExpiresAt(refreshed.accessExpiresAt);
      } else if (refreshed.ok && refreshed.reusedFromSibling) {
        hydrateSession({ background: true });
      }
    }, delayMs);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [sessionStatus, currentUser, isTabVisible, accessExpiresAt, hydrateSession, updateAccessExpiresAt]);

  useEffect(() => {
    if (sessionStatus === 'checking') {
      document.title = 'Verifying Clearance — CyberForge Ops';
      return;
    }
    document.title = getOpsDocumentTitle(location.pathname, currentUser?.role || null);
  }, [sessionStatus, currentUser?.role, location.pathname]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setAuthError('');
    setPendingAuthNotice(null);
    setIsSubmitting(true);

    try {
      const res = await loginUser({ email, password });
      if (!res.success) {
        setAuthError(res.error);
        return;
      }

      const user = res.user;
      if (user.role !== 'admin' && user.role !== 'moderator') {
        clearCurrentUser();
        setAuthError('Invalid username/email or password.');
        return;
      }

      updateAccessExpiresAt(res.accessExpiresAt ?? null);
      setCurrentUser(user);
      setCapabilities(res.capabilities || []);
      setSessionStatus('authenticated');
      setEmail(user.email || '');
      setPassword('');

      const nextParam = new URLSearchParams(location.search).get('next');
      const safeNext = sanitizeOpsNextPath(nextParam, user.role);
      navigate(safeNext || defaultRouteForOpsRole(user.role), { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async (options) => {
    const activeUser = currentUserRef.current || currentUser;
    clearUserSessionDrafts(activeUser);
    setIsLoggingOut(true);
    let logoutConfirmed = true;
    try {
      if (options?.skipServerLogout === true) {
        clearCurrentUser();
      } else {
        const res = await logoutUser();
        logoutConfirmed = res?.confirmed !== false;
      }
    } finally {
      clearCurrentUser();
      updateAccessExpiresAt(null);
      setSuppressNextRedirect(true);
      setPendingAuthNotice(logoutConfirmed ? 'signed_out' : 'logout_unconfirmed');
      setCurrentUser(null);
      setCapabilities([]);
      setSessionStatus('unauthenticated');
      setAuthError('');
      setEmail('');
      setPassword('');
      setIsLoggingOut(false);
      navigate('/login', {
        replace: true,
        state: { authNotice: logoutConfirmed ? 'signed_out' : 'logout_unconfirmed' },
      });
    }
  };

  const activeAuthNotice = location.state?.authNotice || pendingAuthNotice;
  const sessionExpiredNotice = activeAuthNotice === 'session_expired';
  const logoutUnconfirmedNotice = activeAuthNotice === 'logout_unconfirmed';
  const signedOutNotice = activeAuthNotice === 'signed_out';

  const opsLoginElement = (
    <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex flex-col justify-between p-6 sm:p-10 font-sans">
      <header className="w-full max-w-xl mx-auto flex items-center justify-between gap-3 pb-4 border-b border-[#111317]/15">
        <div className="inline-flex items-center gap-2.5">
          <CyberForgeOpsMark />
          <span className="text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
            CyberForge
          </span>
        </div>
        <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#B45309]/10 border border-[#B45309]/35 text-xs font-mono font-semibold text-[#92400E]">
          INTERNAL GOVERNANCE PORTAL · OPS PLANE
        </span>
      </header>

      <main className="my-auto py-8 w-full max-w-xl mx-auto">
        <section className="bg-[#FAF8F3] border border-[#111317]/20 rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-[#111317]/15 bg-[#EAE4D7]/55 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#111317]">
                Governance Console Sign In
              </h1>
              <p className="text-[14px] text-[#4B5260]">
                Restricted to provisioned Administrators and Range Moderators.
              </p>
            </div>
            <div className="w-10 h-10 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 flex items-center justify-center text-[#B45309] shrink-0">
              <LockKey className="w-5 h-5" weight="bold" />
            </div>
          </div>

          <div className="p-6 space-y-4">
            {signedOutNotice && !authError && (
              <div
                role="status"
                className="p-3 rounded-md bg-[#047857]/10 border border-[#047857]/35 text-[#047857] text-sm font-medium flex items-start gap-2.5"
              >
                <CheckCircle className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" weight="bold" />
                <span>Signed out cleanly — session cookies cleared.</span>
              </div>
            )}

            {sessionExpiredNotice && !authError && (
              <div
                role="status"
                className="p-3 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 text-[#92400E] text-sm font-medium flex items-start gap-2.5"
              >
                <Clock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                <span>Your governance session expired. Re-authenticate to continue.</span>
              </div>
            )}

            {logoutUnconfirmedNotice && !authError && (
              <div
                role="status"
                className="p-3 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 text-[#92400E] text-sm font-medium flex items-start gap-2.5"
              >
                <WarningCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" weight="bold" />
                <span>Server sign-out could not be confirmed — close this browser window on shared machines.</span>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-md bg-[#C81E1E]/10 border border-[#C81E1E]/35 text-[#B91C1C] text-sm font-medium flex items-start gap-2.5"
              >
                <WarningCircle className="w-4 h-4 text-[#C81E1E] shrink-0 mt-0.5" weight="bold" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
              <div>
                <label
                  htmlFor="cf-ops-email"
                  className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                >
                  Operator Username or Email
                </label>
                <input
                  id="cf-ops-email"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="admin@cyberforge.dev"
                  autoComplete="username"
                  className="w-full h-11 px-3.5 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#B45309] focus:ring-1 focus:ring-[#B45309] transition-colors placeholder:text-[#4B5260]"
                />
              </div>

              <div>
                <label
                  htmlFor="cf-ops-password"
                  className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="cf-ops-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    maxLength={256}
                    placeholder="Enter governance passphrase"
                    autoComplete="current-password"
                    className="w-full h-11 px-3.5 pr-11 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#B45309] focus:ring-1 focus:ring-[#B45309] transition-colors placeholder:text-[#4B5260]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#4B5260] hover:text-[#111317] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317]"
                  >
                    {showPassword ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11 rounded-md bg-[#B45309] hover:bg-[#92400E] text-[#FAF8F3] font-semibold text-[15px] transition-colors active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3]"
              >
                {isSubmitting ? 'Verifying governance clearance...' : 'Sign In to Ops Plane'}
              </button>
            </form>

            <div className="pt-3 border-t border-[#111317]/15 flex items-center gap-2 text-xs font-mono text-[#4B5260]">
              <ShieldCheck className="w-4 h-4 text-[#B45309] shrink-0" weight="bold" />
              <span>Self-registration is disabled on the internal governance plane.</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-xl mx-auto pt-4 border-t border-[#111317]/15 flex items-center justify-between text-xs font-mono text-[#4B5260]">
        <span>CyberForge Ops BFF</span>
        <span>Signed Plane Verification Active</span>
      </footer>
    </div>
  );

  let routedContent = null;
  if (isLoggingOut) {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
          <div className="inline-flex items-center gap-2.5 text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
            <CyberForgeOpsMark />
            <span>CyberForge Ops</span>
          </div>
          <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
            <span className="w-2 h-2 rounded-full bg-[#B45309] animate-pulse" />
            <span>Signing out...</span>
          </div>
        </div>
      </div>
    );
  } else if (sessionStatus === 'checking') {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
          <div className="inline-flex items-center gap-2.5 text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
            <CyberForgeOpsMark />
            <span>CyberForge Ops</span>
          </div>
          <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
            <span className="w-2 h-2 rounded-full bg-[#B45309] animate-pulse" />
            <span>Verifying governance session...</span>
          </div>
        </div>
      </div>
    );
  } else if (sessionStatus === 'rate_limited') {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <section className="w-full max-w-md bg-[#FAF8F3] border border-[#B45309]/35 rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-[#111317]/15 flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[#B45309]/10 border border-[#B45309]/35 flex items-center justify-center text-[#B45309] shrink-0">
              <Clock className="w-5 h-5" weight="bold" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#111317]">Rate Limit Cooldown</h1>
              <p className="text-xs font-mono text-[#92400E]">
                Retry-After: {sessionRetryAfter ?? 30}s
              </p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-[14px] text-[#1C1F26] leading-relaxed">
              Too many authentication checks were recorded. Wait briefly before retrying.
            </p>
            <Button variant="primary" size="md" onClick={hydrateSession}>
              <ArrowsClockwise className="w-4 h-4" weight="bold" />
              <span>Retry Session Check</span>
            </Button>
          </div>
        </section>
      </div>
    );
  } else if (sessionStatus === 'offline') {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <section className="w-full max-w-md bg-[#FAF8F3] border border-[#C81E1E]/35 rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-[#111317]/15 flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[#C81E1E]/10 border border-[#C81E1E]/35 flex items-center justify-center text-[#C81E1E] shrink-0">
              <WifiSlash className="w-5 h-5" weight="bold" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#111317]">Ops API Unreachable</h1>
              <p className="text-xs font-mono text-[#B91C1C]">Backend telemetry offline</p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-[14px] text-[#1C1F26] leading-relaxed">
              Unable to contact the CyberForge governance API. Ensure FastAPI is running and retry.
            </p>
            <Button variant="primary" size="md" onClick={hydrateSession}>
              <ArrowsClockwise className="w-4 h-4" weight="bold" />
              <span>Retry Connection</span>
            </Button>
          </div>
        </section>
      </div>
    );
  } else if (!currentUser) {
    const requestedTarget = `${location.pathname}${location.search}`;
    const safeNext = suppressNextRedirect ? null : sanitizeOpsNextPath(requestedTarget);
    const loginRedirect = suppressNextRedirect
      ? '/login'
      : safeNext
        ? `/login?next=${encodeURIComponent(safeNext)}`
        : '/login';
    routedContent = (
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={opsLoginElement} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to={loginRedirect} replace />} />
      </Routes>
    );
  } else if (currentUser.role === 'admin') {
    const adminDefault = defaultRouteForOpsRole('admin');
    const nextParam = new URLSearchParams(location.search).get('next');
    const safeAdminNext = sanitizeOpsNextPath(nextParam, 'admin');
    routedContent = (
      <Routes>
        <Route path="/" element={<Navigate to={adminDefault} replace />} />
        <Route path="/login" element={<Navigate to={safeAdminNext || adminDefault} replace />} />
        <Route path="/signup" element={<Navigate to={safeAdminNext || adminDefault} replace />} />
        <Route
          path="/admin/*"
          element={
            <AdminConsole
              user={currentUser}
              capabilities={capabilities}
              onSignOut={handleLogout}
            />
          }
        />
        <Route
          path="/moderator/*"
          element={
            <div className="min-h-[100dvh] flex flex-col">
              <RouteFeedback
                code={403}
                requestedPath={location.pathname}
                primaryLabel="Return to Admin Overview"
                onPrimary={() => navigate(adminDefault, { replace: true })}
              />
            </div>
          }
        />
        <Route
          path="*"
          element={
            <div className="min-h-[100dvh] flex flex-col">
              <RouteFeedback
                code={404}
                requestedPath={location.pathname}
                primaryLabel="Return to Admin Overview"
                onPrimary={() => navigate(adminDefault, { replace: true })}
              />
            </div>
          }
        />
      </Routes>
    );
  } else {
    const modDefault = defaultRouteForOpsRole('moderator');
    const nextParam = new URLSearchParams(location.search).get('next');
    const safeModNext = sanitizeOpsNextPath(nextParam, 'moderator');
    routedContent = (
      <Routes>
        <Route path="/" element={<Navigate to={modDefault} replace />} />
        <Route path="/login" element={<Navigate to={safeModNext || modDefault} replace />} />
        <Route path="/signup" element={<Navigate to={safeModNext || modDefault} replace />} />
        <Route
          path="/moderator/*"
          element={
            <ModeratorConsole
              user={currentUser}
              capabilities={capabilities}
              onSignOut={handleLogout}
            />
          }
        />
        <Route
          path="/admin/*"
          element={
            <div className="min-h-[100dvh] flex flex-col">
              <RouteFeedback
                code={403}
                requestedPath={location.pathname}
                primaryLabel="Return to Moderator Overview"
                onPrimary={() => navigate(modDefault, { replace: true })}
              />
            </div>
          }
        />
        <Route
          path="*"
          element={
            <div className="min-h-[100dvh] flex flex-col">
              <RouteFeedback
                code={404}
                requestedPath={location.pathname}
                primaryLabel="Return to Moderator Overview"
                onPrimary={() => navigate(modDefault, { replace: true })}
              />
            </div>
          }
        />
      </Routes>
    );
  }

  return (
    <div className="min-h-[100dvh]">
      <Suspense
        fallback={
          <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
            <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
              <div className="inline-flex items-center gap-2.5 text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
                <CyberForgeOpsMark />
                <span>CyberForge Ops</span>
              </div>
              <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
                <span className="w-2 h-2 rounded-full bg-[#B45309] animate-pulse" />
                <span>Loading governance console...</span>
              </div>
            </div>
          </div>
        }
      >
        {routedContent}
      </Suspense>
    </div>
  );
}
