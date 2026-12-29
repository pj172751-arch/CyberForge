import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import {
  ArrowsClockwise,
  Clock,
  WifiSlash,
} from '@phosphor-icons/react';
import BrandMark from '../components/ui/BrandMark';
import { Button } from '../components/ui/primitives';
import { RouteFeedback } from '../components/ui/RouteFeedback';
import OpsLoginView from './components/OpsLoginView';
import { setUnauthorizedHandler, tryRefreshSession } from '../shared/api/client';
import {
  applyCalmMotionPreference,
  clearUserSessionDrafts,
  getUserPrefs,
  subscribeAuthSync,
} from '../shared/api/sessionSync';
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

const loadAdminWorkspace = () => import('./admin/AdminWorkspace');
const loadModeratorWorkspace = () => import('./moderator/ModeratorWorkspace');

const AdminWorkspace = lazy(loadAdminWorkspace);
const ModeratorWorkspace = lazy(loadModeratorWorkspace);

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
  const navigateRef = useRef(navigate);
  const accessExpiresAtRef = useRef(null);
  const currentUserRef = useRef(null);
  const hiddenAtRef = useRef(null);

  useEffect(() => {
    locationRef.current = `${location.pathname}${location.search}`;
  }, [location.pathname, location.search]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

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
    applyCalmMotionPreference(Boolean(getUserPrefs(currentUser)?.calmMotion));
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
      navigateRef.current(targetLogin, {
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
        navigateRef.current('/login', {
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
  }, [hydrateSession, updateAccessExpiresAt]);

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
    <OpsLoginView
      email={email}
      onEmailChange={setEmail}
      password={password}
      onPasswordChange={setPassword}
      showPassword={showPassword}
      onToggleShowPassword={() => setShowPassword((prev) => !prev)}
      onSubmit={handleSubmit}
      isSubmitting={isSubmitting}
      authError={authError}
      signedOutNotice={signedOutNotice}
      sessionExpiredNotice={sessionExpiredNotice}
      logoutUnconfirmedNotice={logoutUnconfirmedNotice}
    />
  );

  let routedContent = null;
  if (isLoggingOut) {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
          <div className="inline-flex items-center gap-2.5 text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
            <BrandMark size={26} accent="#B45309" />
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
            <BrandMark size={26} accent="#B45309" />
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
            <AdminWorkspace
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
            <ModeratorWorkspace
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
                <BrandMark size={26} accent="#B45309" />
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
