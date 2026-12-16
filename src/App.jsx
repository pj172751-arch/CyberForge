import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import {
  ArrowsClockwise,
  CheckCircle,
  Clock,
  Crosshair,
  Eye,
  EyeSlash,
  ShieldCheck,
  WarningCircle,
  WifiSlash,
} from '@phosphor-icons/react';
import { Button, Modal } from './components/ui/primitives';
import { KineticTypeCurtain } from './components/ui/kinetic';
import { setUnauthorizedHandler, tryRefreshSession } from './shared/api/client';
import {
  applyCalmMotionPreference,
  clearUserSessionDrafts,
  getUserPrefs,
  subscribeAuthSync,
} from './shared/api/sessionSync';
import {
  clearCurrentUser,
  fetchSessionUser,
  loginUser,
  logoutUser,
  registerUser,
} from './utils/authStorage';
import {
  defaultRouteForPublicRole,
  getPublicDocumentTitle,
  sanitizePublicNextPath,
} from './utils/publicRoutes';

const loadFallingPhysics = () => import('./components/FallingPhysics');
const loadRoleLandingPage = () => import('./components/RoleLandingPage');
const loadAttackerConsole = () => import('./components/console/AttackerConsole');
const loadDefenderConsole = () => import('./components/console/DefenderConsole');

const FallingPhysics = lazy(loadFallingPhysics);
const RoleLandingPage = lazy(loadRoleLandingPage);
const AttackerConsole = lazy(loadAttackerConsole);
const DefenderConsole = lazy(loadDefenderConsole);

function CyberForgeAuthMark() {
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
        stroke="#111317"
        strokeWidth="1.25"
        fill="none"
      />
      <path d="M14 10L17.5 12V16L14 18L10.5 16V12L14 10Z" fill="#111317" />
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

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const curtainRef = useRef(null);
  const locationRef = useRef(`${location.pathname}${location.search}`);
  const accessExpiresAtRef = useRef(null);
  const currentUserRef = useRef(null);
  const hiddenAtRef = useRef(null);

  useEffect(() => {
    locationRef.current = `${location.pathname}${location.search}`;
  }, [location.pathname, location.search]);

  const [curtainActive, setCurtainActive] = useState(false);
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

  const isSignUp = location.pathname !== '/login';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('attacker'); // Sign-up role selector: 'attacker' | 'defender'
  const [rememberMe, setRememberMe] = useState(true);
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showEthicsModal, setShowEthicsModal] = useState(false);

  const hydrateSession = useCallback(
    async (opts) => {
      const background = opts?.background === true;
      if (!background) {
        setSessionStatus('checking');
      }
      const res = await fetchSessionUser();
      if (res.status === 'authenticated' && res.user) {
        const userRole = res.user.role;
        if (userRole !== 'attacker' && userRole !== 'defender') {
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
        setFullName(res.user.username || '');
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
      curtainRef.current?.cancel?.();
      clearCurrentUser();
      updateAccessExpiresAt(null);
      const currentPath = locationRef.current;
      const safeNext = sanitizePublicNextPath(currentPath);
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
        curtainRef.current?.cancel?.();
        clearCurrentUser();
        updateAccessExpiresAt(null);
        setSuppressNextRedirect(true);
        setPendingAuthNotice('signed_out');
        setCurrentUser(null);
        setCapabilities([]);
        setSessionStatus('unauthenticated');
        setAuthError('');
        setFullName('');
        setEmail('');
        setPassword('');
        setRole('attacker');
        setRememberMe(true);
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
      document.title = 'Verifying Session — CyberForge';
      return;
    }
    if (!currentUser) {
      document.title = getPublicDocumentTitle(location.pathname, null);
      return;
    }
    if (
      location.pathname === '/home' ||
      location.pathname === '/' ||
      location.pathname === '/login' ||
      location.pathname === '/signup'
    ) {
      document.title = getPublicDocumentTitle(location.pathname, currentUser.role);
    }
  }, [sessionStatus, currentUser, location.pathname]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setAuthError('');
    setPendingAuthNotice(null);
    setIsSubmitting(true);

    try {
      const signupRole = role === 'defender' ? 'defender' : 'attacker';
      const res = isSignUp
        ? await registerUser({ fullName, email, password, role: signupRole, rememberMe })
        : await loginUser({ email, password, rememberMe });

      if (!res.success) {
        setAuthError(res.error);
        return;
      }

      const user = res.user;
      if (user.role !== 'attacker' && user.role !== 'defender') {
        clearCurrentUser();
        setAuthError('Invalid username/email or password.');
        return;
      }

      updateAccessExpiresAt(res.accessExpiresAt ?? null);
      setCurrentUser(user);
      setCapabilities(res.capabilities || []);
      setSessionStatus('authenticated');
      setEmail(user.email);
      setFullName(user.username || '');
      setPassword('');

      const nextParam = new URLSearchParams(location.search).get('next');
      const safeNext = sanitizePublicNextPath(nextParam, user.role);
      const defaultTarget =
        getUserPrefs(user).defaultLanding === 'home'
          ? '/home'
          : defaultRouteForPublicRole(user.role);
      navigate(safeNext || defaultTarget, { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUserUpdated = useCallback((updatedUser) => {
    if (updatedUser && typeof updatedUser === 'object') {
      setCurrentUser((prev) => ({ ...prev, ...updatedUser }));
    }
  }, []);

  const handleLogout = async (options) => {
    curtainRef.current?.cancel?.();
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
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('attacker');
      setRememberMe(true);
      setIsLoggingOut(false);
      navigate('/login', {
        replace: true,
        state: { authNotice: logoutConfirmed ? 'signed_out' : 'logout_unconfirmed' },
      });
    }
  };

  const handleToggleMode = () => {
    setAuthError('');
    setPendingAuthNotice(null);
    setFullName('');
    setEmail('');
    setPassword('');
    setRole('attacker');
    setRememberMe(true);
    const nextSearch = location.search || '';
    navigate(`${isSignUp ? '/login' : '/signup'}${nextSearch}`, { replace: true });
  };

  const triggerKineticTransition = useCallback((options) => {
    if (curtainRef.current?.trigger) {
      curtainRef.current.trigger(options);
    } else {
      options?.onMidpoint?.();
    }
  }, []);

  const handleEnterConsole = useCallback(
    (challenge = null) => {
      const activeRole = currentUser?.role || role;
      if (activeRole === 'defender') {
        loadDefenderConsole();
      } else {
        loadAttackerConsole();
      }
      const targetPath = challenge?.challenge_id
        ? activeRole === 'defender'
          ? `/remediate/${challenge.challenge_id}`
          : `/studio/${challenge.challenge_id}`
        : '/dashboard';
      if (locationRef.current === targetPath) {
        return;
      }
      triggerKineticTransition({
        role: activeRole,
        title: challenge?.title || 'Role Dashboard',
        subtitle: challenge?.vulnerability_type || 'Topic Courses & Live Labs',
        trackLabel: challenge
          ? challenge.dvwa_page_ref || 'DIRECT LAB LAUNCH'
          : 'LEARNING DASHBOARD',
        onMidpoint: () => {
          if (locationRef.current !== targetPath) {
            navigate(targetPath);
          }
        },
      });
    },
    [currentUser?.role, role, triggerKineticTransition, navigate]
  );

  const handleOpenOverview = useCallback(() => {
    const activeRole = currentUser?.role || role;
    loadRoleLandingPage();
    if (locationRef.current === '/home') {
      return;
    }
    triggerKineticTransition({
      role: activeRole,
      title: '3D Mission Hub',
      subtitle: 'Interactive Range Matrix',
      trackLabel: 'RETURN TO HUB',
      onMidpoint: () => {
        if (locationRef.current !== '/home') {
          navigate('/home');
        }
      },
    });
  }, [currentUser?.role, role, triggerKineticTransition, navigate]);

  const isAttackerRole = role === 'attacker';
  const activeAuthNotice = location.state?.authNotice || pendingAuthNotice;
  const sessionExpiredNotice = !isSignUp && activeAuthNotice === 'session_expired';
  const logoutUnconfirmedNotice = !isSignUp && activeAuthNotice === 'logout_unconfirmed';
  const signedOutNotice = !isSignUp && activeAuthNotice === 'signed_out';

  const authElement = (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full bg-[#F3EFE6] text-[#111317] flex flex-col lg:flex-row font-sans selection:bg-[#1E40AF]/15 selection:text-[#111317]">
      {/* LEFT 45% COLUMN: Warm Archival Vellum Operator Dossier */}
      <section className="w-full lg:w-[45%] lg:h-full bg-[#F3EFE6] flex flex-col justify-between px-6 sm:px-10 lg:px-12 py-5 lg:py-6 lg:overflow-y-auto">
        <header className="flex items-center justify-between gap-3 pb-4 border-b border-[#111317]/15 shrink-0">
          <div className="inline-flex items-center gap-2.5">
            <CyberForgeAuthMark />
            <span className="text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
              CyberForge
            </span>
          </div>
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#FAF8F3] border border-[#111317]/15 text-xs font-mono font-medium text-[#111317]">
            <span className="w-2 h-2 rounded-full bg-[#047857]" />
            <span>DVWA :8081 · Modern :8082</span>
          </span>
        </header>

        <main className="my-auto py-4 space-y-4">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-[34px] font-bold tracking-tight text-[#111317] leading-[1.1] text-balance">
              {isSignUp ? 'Enter the Cyber Range' : 'Resume Range Session'}
            </h1>
            <p className="text-[15px] text-[#1C1F26] leading-relaxed text-pretty">
              Train on live PHP and Modern API targets, inspect real HTTP wire traffic, and verify patches in real time.
            </p>
          </div>

          <div className="bg-[#FAF8F3] border border-[#111317]/15 rounded-md px-3.5 py-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-semibold text-[#111317]">
            <span>19 Live Labs</span>
            <span className="text-[#4B5260]" aria-hidden="true">·</span>
            <span>6 Tracks</span>
            <span className="text-[#4B5260]" aria-hidden="true">·</span>
            <span>Web &amp; APIs</span>
          </div>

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
              <span>Your session expired. Sign in again to return to your workspace.</span>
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
              className="p-3 rounded-md bg-[#D92D20]/10 border border-[#D92D20]/35 text-[#B42318] text-sm font-medium flex items-start gap-2.5"
            >
              <WarningCircle className="w-4 h-4 text-[#D92D20] shrink-0 mt-0.5" weight="bold" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3.5">
            <input
              type="text"
              name="fakeusernameremembered"
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="off"
            />
            <input
              type="password"
              name="fakepasswordremembered"
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="off"
            />

            {isSignUp ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cf-full-name"
                    className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                  >
                    Operator Name
                  </label>
                  <input
                    id="cf-full-name"
                    type="text"
                    name="cf_full_name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={50}
                    placeholder="e.g. Alex Rivera"
                    autoComplete="off"
                    className="w-full h-11 px-3.5 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#111317] focus:ring-1 focus:ring-[#111317] transition-colors placeholder:text-[#4B5260]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cf-user-email"
                    className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                  >
                    Email
                  </label>
                  <input
                    id="cf-user-email"
                    type="email"
                    name="cf_user_email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="operator@cyberforge.dev"
                    autoComplete="new-password"
                    className="w-full h-11 px-3.5 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#111317] focus:ring-1 focus:ring-[#111317] transition-colors placeholder:text-[#4B5260]"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="cf-user-email"
                  className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                >
                  Username or Email
                </label>
                <input
                  id="cf-user-email"
                  type="text"
                  name="cf_user_email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="username or operator@cyberforge.dev"
                  autoComplete="new-password"
                  className="w-full h-11 px-3.5 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#111317] focus:ring-1 focus:ring-[#111317] transition-colors placeholder:text-[#4B5260]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="cf-user-password"
                className="block text-[14px] font-semibold text-[#111317] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="cf-user-password"
                  type={showPassword ? 'text' : 'password'}
                  name="cf_user_password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={isSignUp ? 10 : undefined}
                  maxLength={isSignUp ? 72 : 256}
                  placeholder="Enter passphrase"
                  autoComplete="new-password"
                  className="w-full h-11 px-3.5 pr-11 text-[15px] text-[#111317] bg-[#FAF8F3] border border-[#111317]/25 rounded-md focus:outline-none focus:border-[#111317] focus:ring-1 focus:ring-[#111317] transition-colors placeholder:text-[#4B5260]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#4B5260] hover:text-[#111317] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] transition-colors"
                >
                  {showPassword ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {isSignUp && (
                <p className="mt-1 text-[13px] text-[#4B5260]">
                  Use 10–72 characters with letters and numbers or symbols.
                </p>
              )}
            </div>

            {isSignUp && (
              <div>
                <span
                  id="cf-role-label"
                  className="block text-[14px] font-semibold text-[#111317] mb-1.5"
                >
                  Select Training Role
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="cf-role-label"
                  className="grid grid-cols-2 gap-3"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isAttackerRole}
                    onClick={() => setRole('attacker')}
                    className={[
                      'p-3 rounded-md border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20]',
                      isAttackerRole
                        ? 'bg-[#FAF8F3] border-[#D92D20] ring-1 ring-[#D92D20]'
                        : 'bg-[#EAE4D7]/60 border-[#111317]/15 hover:border-[#111317]/35',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#111317]">
                        <Crosshair
                          className={['w-4 h-4', isAttackerRole ? 'text-[#D92D20]' : 'text-[#4B5260]'].join(' ')}
                          weight="bold"
                        />
                        Attacker
                      </span>
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-full border',
                          isAttackerRole
                            ? 'bg-[#D92D20] border-[#D92D20]'
                            : 'border-[#111317]/30 bg-transparent',
                        ].join(' ')}
                      />
                    </div>
                    <p className="text-[13px] text-[#4B5260] leading-snug">
                      Exploit sinks, capture live proofs.
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isAttackerRole}
                    onClick={() => setRole('defender')}
                    className={[
                      'p-3 rounded-md border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]',
                      !isAttackerRole
                        ? 'bg-[#FAF8F3] border-[#1E40AF] ring-1 ring-[#1E40AF]'
                        : 'bg-[#EAE4D7]/60 border-[#111317]/15 hover:border-[#111317]/35',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#111317]">
                        <ShieldCheck
                          className={['w-4 h-4', !isAttackerRole ? 'text-[#1E40AF]' : 'text-[#4B5260]'].join(' ')}
                          weight="bold"
                        />
                        Defender
                      </span>
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-full border',
                          !isAttackerRole
                            ? 'bg-[#1E40AF] border-[#1E40AF]'
                            : 'border-[#111317]/30 bg-transparent',
                        ].join(' ')}
                      />
                    </div>
                    <p className="text-[13px] text-[#4B5260] leading-snug">
                      Patch PHP, block live replays.
                    </p>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-0.5">
              <label
                htmlFor="cf-remember-me"
                className="flex items-start gap-2.5 cursor-pointer select-none"
              >
                <input
                  id="cf-remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[#111317]/30 accent-[#111317] cursor-pointer"
                />
                <span className="flex flex-col">
                  <span className="text-[13px] font-semibold text-[#111317]">
                    Keep me signed in (7 days)
                  </span>
                  <span className="text-xs text-[#4B5260]">
                    Uncheck on shared lab computers for session-only cookies
                  </span>
                </span>
              </label>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className={[
                  'w-full h-11 rounded-md font-semibold text-[15px] text-[#FAF8F3] transition-colors active:scale-[0.99]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3EFE6]',
                  'disabled:opacity-60 disabled:cursor-not-allowed',
                  isSignUp
                    ? isAttackerRole
                      ? 'bg-[#D92D20] hover:bg-[#B42318]'
                      : 'bg-[#1E40AF] hover:bg-[#1E3A8A]'
                    : 'bg-[#111317] hover:bg-[#1C1F26]',
                ].join(' ')}
              >
                {isSubmitting
                  ? isSignUp
                    ? 'Provisioning operator...'
                    : 'Verifying credentials...'
                  : isSignUp
                    ? isAttackerRole
                      ? 'Enter Range as Attacker'
                      : 'Enter Range as Defender'
                    : 'Sign In to CyberForge'}
              </button>
            </div>
          </form>
        </main>

        <footer className="pt-3 border-t border-[#111317]/15 flex flex-wrap items-center justify-between gap-2 text-sm text-[#4B5260] shrink-0">
          <div>
            {isSignUp ? (
              <>
                <span>Already registered? </span>
                <button
                  type="button"
                  onClick={handleToggleMode}
                  className="font-semibold text-[#111317] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] rounded"
                >
                  Log in
                </button>
              </>
            ) : (
              <>
                <span>New operator? </span>
                <button
                  type="button"
                  onClick={handleToggleMode}
                  className="font-semibold text-[#111317] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] rounded"
                >
                  Create account
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowEthicsModal(true)}
            className="text-sm font-medium text-[#4B5260] hover:text-[#111317] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111317] rounded"
          >
            Training Scope &amp; Ethics
          </button>
        </footer>
      </section>

      {/* RIGHT 55% COLUMN: Iconic Matter.js Physics Stage */}
      <section
        aria-label="Interactive security primitives playground"
        className="w-full lg:w-[55%] h-[340px] sm:h-[400px] lg:h-full relative overflow-hidden bg-black border-t lg:border-t-0 lg:border-l border-[#111317] flex flex-col justify-end"
      >
        <Suspense fallback={<div className="w-full h-full bg-[#07080B]" />}>
          <FallingPhysics mode="both" />
        </Suspense>
        <div className="pointer-events-none absolute top-4 right-4 z-20 px-3 py-1.5 rounded bg-black/75 border border-white/15 text-xs font-mono text-zinc-200">
          Interactive Physics Stage · Drag cards
        </div>
      </section>

      <Modal
        open={showEthicsModal}
        onClose={() => setShowEthicsModal(false)}
        title="Training Scope & Ethics"
        description="Authorized rules of engagement for the CyberForge sandbox."
        size="md"
        footer={
          <Button variant="primary" size="md" onClick={() => setShowEthicsModal(false)}>
            Acknowledge Scope
          </Button>
        }
      >
        <div className="space-y-4 text-[14px] text-[#1C1F26] leading-relaxed">
          <div className="p-3.5 rounded-md bg-[#F3EFE6] border border-[#111317]/15">
            <h3 className="text-[14px] font-bold text-[#111317] mb-1">
              1. Isolated Target Boundary
            </h3>
            <p>
              All exploitation payloads and defensive patches execute strictly against the local,
              sandboxed DVWA container (`127.0.0.1:8081`) on an isolated Docker network.
            </p>
          </div>
          <div className="p-3.5 rounded-md bg-[#F3EFE6] border border-[#111317]/15">
            <h3 className="text-[14px] font-bold text-[#111317] mb-1">
              2. Non-Destructive Conduct
            </h3>
            <p>
              Do not apply techniques learned here against external systems without explicit written
              authorization. Automated fuzzing or probing outside challenge endpoints triggers rate
              limits and security strikes.
            </p>
          </div>
          <div className="p-3.5 rounded-md bg-[#F3EFE6] border border-[#111317]/15">
            <h3 className="text-[14px] font-bold text-[#111317] mb-1">
              3. Telemetry &amp; Academic Audit
            </h3>
            <p>
              Every exploit attempt, patch selection, and verification replay is recorded in
              PostgreSQL for progress tracking and instructor review.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );

  let routedContent = null;
  if (isLoggingOut) {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
          <div className="inline-flex items-center gap-2.5 text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
            <CyberForgeAuthMark />
            <span>CyberForge</span>
          </div>
          <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
            <span className="w-2 h-2 rounded-full bg-[#C81E1E] animate-pulse" />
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
            <CyberForgeAuthMark />
            <span>CyberForge</span>
          </div>
          <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
            <span className="w-2 h-2 rounded-full bg-[#1E40AF] animate-pulse" />
            <span>Verifying active session...</span>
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
              Too many session requests were detected from this address. Wait for the cooldown
              window to clear before retrying.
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
              <h1 className="text-lg font-bold text-[#111317]">API Unreachable</h1>
              <p className="text-xs font-mono text-[#B91C1C]">Backend telemetry offline</p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-[14px] text-[#1C1F26] leading-relaxed">
              CyberForge could not reach the FastAPI session endpoint. Verify the backend service is
              running and retry.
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
    const safeNext = suppressNextRedirect ? null : sanitizePublicNextPath(requestedTarget);
    const loginRedirect = suppressNextRedirect
      ? '/login'
      : location.pathname === '/'
        ? '/signup'
        : safeNext
          ? `/login?next=${encodeURIComponent(safeNext)}`
          : '/login';
    routedContent = (
      <Routes>
        <Route path="/" element={<Navigate to="/signup" replace />} />
        <Route path="/login" element={authElement} />
        <Route path="/signup" element={authElement} />
        <Route path="*" element={<Navigate to={loginRedirect} replace />} />
      </Routes>
    );
  } else if (currentUser.role === 'defender') {
    const nextParam = new URLSearchParams(location.search).get('next');
    const safeAuthNext = sanitizePublicNextPath(nextParam, currentUser.role);
    const defaultAuthLanding =
      getUserPrefs(currentUser).defaultLanding === 'home'
        ? '/home'
        : defaultRouteForPublicRole(currentUser.role);
    routedContent = (
      <Routes>
        <Route path="/" element={<Navigate to={defaultAuthLanding} replace />} />
        <Route path="/login" element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />} />
        <Route path="/signup" element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />} />
        <Route
          path="/home"
          element={
            <RoleLandingPage
              user={currentUser}
              role={currentUser.role || role}
              email={currentUser.email || email}
              onSignOut={handleLogout}
              onNavigateToTasks={() => handleEnterConsole(null)}
              onSelectChallenge={(challenge) => handleEnterConsole(challenge)}
            />
          }
        />
        <Route
          path="/*"
          element={
            <DefenderConsole
              user={currentUser}
              capabilities={capabilities}
              onSignOut={handleLogout}
              onOpenOverview={handleOpenOverview}
              onUserUpdated={handleUserUpdated}
              onAccountDeleted={handleLogout}
            />
          }
        />
      </Routes>
    );
  } else {
    const nextParam = new URLSearchParams(location.search).get('next');
    const safeAuthNext = sanitizePublicNextPath(nextParam, currentUser.role);
    const defaultAuthLanding =
      getUserPrefs(currentUser).defaultLanding === 'home'
        ? '/home'
        : defaultRouteForPublicRole(currentUser.role);
    routedContent = (
      <Routes>
        <Route path="/" element={<Navigate to={defaultAuthLanding} replace />} />
        <Route path="/login" element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />} />
        <Route path="/signup" element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />} />
        <Route
          path="/home"
          element={
            <RoleLandingPage
              user={currentUser}
              role={currentUser.role || role}
              email={currentUser.email || email}
              onSignOut={handleLogout}
              onNavigateToTasks={() => handleEnterConsole(null)}
              onSelectChallenge={(challenge) => handleEnterConsole(challenge)}
            />
          }
        />
        <Route
          path="/*"
          element={
            <AttackerConsole
              user={currentUser}
              capabilities={capabilities}
              onSignOut={handleLogout}
              onOpenOverview={handleOpenOverview}
              onUserUpdated={handleUserUpdated}
              onAccountDeleted={handleLogout}
            />
          }
        />
      </Routes>
    );
  }

  return (
    <>
      <div inert={curtainActive} className="min-h-[100dvh]">
        <Suspense
          fallback={
            <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
              <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
                <div className="inline-flex items-center gap-2.5 text-sm font-bold tracking-[0.12em] uppercase text-[#111317]">
                  <CyberForgeAuthMark />
                  <span>CyberForge</span>
                </div>
                <div className="inline-flex items-center gap-2 text-sm font-mono text-[#4B5260]">
                  <span className="w-2 h-2 rounded-full bg-[#1E40AF] animate-pulse" />
                  <span>Loading operational module...</span>
                </div>
              </div>
            </div>
          }
        >
          {routedContent}
        </Suspense>
      </div>
      <KineticTypeCurtain ref={curtainRef} onActiveChange={setCurtainActive} />
    </>
  );
}
