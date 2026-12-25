import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import {
  ArrowsClockwise,
  ArrowLeft,
  CheckCircle,
  Clock,
  Eye,
  EyeSlash,
  WarningCircle,
  WifiSlash,
  X,
} from '@phosphor-icons/react';
import BrandMark from './components/ui/BrandMark';
import { Button } from './components/ui/primitives';
import CyberForgeWordmark from './public/site/CyberForgeWordmark';
import { RogueDroneSprite, ShieldWardSprite } from './public/site/CyberSprites';
import { ensurePublicSiteFonts } from './public/site/fontLoader';
import './public/site/site.css';
import { getCsrfToken, setUnauthorizedHandler, tryRefreshSession } from './shared/api/client';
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
  describePublicNextPath,
  getPublicDocumentTitle,
  isPublicMarketingPath,
  sanitizePublicNextPath,
} from './utils/publicRoutes';

const loadPublicHomePage = () => import('./public/site/PublicHomePage');
const loadRangesPage = () => import('./public/site/RangesPage');
const loadCurriculumPage = () => import('./public/site/CurriculumPage');
const loadLegalPage = () => import('./public/site/LegalPage');
const loadKineticTypeCurtain = () =>
  import('./components/ui/kinetic').then((m) => ({ default: m.KineticTypeCurtain }));
const loadFallingPhysics = () => import('./components/FallingPhysics');
const loadRoleLandingPage = () => import('./components/RoleLandingPage');
const loadAttackerConsole = () => import('./components/console/AttackerConsole');
const loadDefenderConsole = () => import('./components/console/DefenderConsole');

const PublicHomePage = lazy(loadPublicHomePage);
const RangesPage = lazy(loadRangesPage);
const CurriculumPage = lazy(loadCurriculumPage);
const LegalPage = lazy(loadLegalPage);
const KineticTypeCurtain = lazy(loadKineticTypeCurtain);
const FallingPhysics = lazy(loadFallingPhysics);
const RoleLandingPage = lazy(loadRoleLandingPage);
const AttackerConsole = lazy(loadAttackerConsole);
const DefenderConsole = lazy(loadDefenderConsole);

const ALLOWED_SIGNUP_ROLES = new Set(['attacker', 'defender']);

function readSignupRoleFromSearch(search) {
  const raw = String(new URLSearchParams(search || '').get('role') || '')
    .trim()
    .toLowerCase();
  return ALLOWED_SIGNUP_ROLES.has(raw) ? raw : null;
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
  const [sessionStatus, setSessionStatus] = useState(() =>
    typeof window !== 'undefined' && isPublicMarketingPath(window.location.pathname)
      ? 'unauthenticated'
      : 'checking'
  ); // 'checking' | 'authenticated' | 'unauthenticated' | 'rate_limited' | 'offline'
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
  const [roleChoice, setRoleChoice] = useState({
    search: location.search,
    role: readSignupRoleFromSearch(location.search) || 'attacker',
  }); // Sign-up role selector: 'attacker' | 'defender'
  const urlSignupRole = !currentUser && isSignUp ? readSignupRoleFromSearch(location.search) : null;
  const role =
    roleChoice.search === location.search ? roleChoice.role : urlSignupRole || 'attacker';
  const setRole = useCallback(
    (nextRole) => setRoleChoice({ search: location.search, role: nextRole }),
    [location.search]
  );
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (
      location.pathname === '/login' ||
      location.pathname === '/signup' ||
      isPublicMarketingPath(location.pathname)
    ) {
      ensurePublicSiteFonts();
    }
  }, [location.pathname]);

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
        setRoleChoice({ search: null, role: 'attacker' });
        setRememberMe(true);
        setAcceptedTerms(false);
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
      if (!mounted) return;
      const isPublicSite = isPublicMarketingPath(window.location.pathname);
      if (isPublicSite && !getCsrfToken()) {
        return;
      }
      hydrateSession({ background: isPublicSite });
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
      document.title = 'Verifying Session | CyberForge';
      return;
    }
    if (!currentUser) {
      document.title = getPublicDocumentTitle(location.pathname, null);
      return;
    }
    if (
      location.pathname === '/home' ||
      isPublicMarketingPath(location.pathname) ||
      location.pathname === '/login' ||
      location.pathname === '/signup'
    ) {
      document.title = getPublicDocumentTitle(location.pathname, currentUser.role);
    }
  }, [sessionStatus, currentUser, location.pathname]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (isSignUp && !acceptedTerms) {
      setAuthError(
        'Please accept the Terms of Service, Privacy Policy, and Acceptable Use Policy to create an account.'
      );
      return;
    }
    setAuthError('');
    setPendingAuthNotice(null);
    setIsSubmitting(true);

    try {
      const signupRole = role === 'defender' ? 'defender' : 'attacker';
      const res = isSignUp
        ? await registerUser({
            fullName,
            email,
            password,
            role: signupRole,
            rememberMe,
            acceptedTerms,
          })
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
      setAcceptedTerms(false);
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
    const preservedRole = readSignupRoleFromSearch(location.search);
    setRole(preservedRole || 'attacker');
    setRememberMe(true);
    setAcceptedTerms(false);
    const nextSearch = location.search || '';
    navigate(`${isSignUp ? '/login' : '/signup'}${nextSearch}`, { replace: true });
  };

  const handlePrefetchApp = useCallback(() => {
    loadFallingPhysics();
    loadKineticTypeCurtain();
    if (currentUserRef.current?.role === 'defender') {
      loadDefenderConsole();
    } else if (currentUserRef.current?.role === 'attacker') {
      loadAttackerConsole();
    }
  }, []);

  const handleClearNextParam = useCallback(() => {
    const params = new URLSearchParams(location.search);
    params.delete('next');
    const qs = params.toString();
    navigate(`${location.pathname}${qs ? `?${qs}` : ''}`, { replace: true });
  }, [location.pathname, location.search, navigate]);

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

  const nextParamRaw = new URLSearchParams(location.search).get('next');
  const activeSafeNext = sanitizePublicNextPath(nextParamRaw);
  const activeNextLabel = activeSafeNext ? describePublicNextPath(activeSafeNext) : null;

  const authElement = (
    <div className="cf-site-surface min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full flex flex-col lg:flex-row">
      {/* LEFT 46% COLUMN: Retro-Futuristic Editorial Operator Desk */}
      <section className="w-full lg:w-[46%] lg:h-full cf-riso-paper flex flex-col justify-between px-6 sm:px-10 lg:px-12 py-5 lg:py-6 lg:overflow-y-auto">
        <header className="flex items-center justify-between gap-3 pb-4 border-b border-[#004437]/20 shrink-0">
          <Link
            to="/"
            className="inline-flex items-center gap-3 group rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]"
          >
            <CyberForgeWordmark size={32} surface="light" />
            <span className="inline-flex items-center gap-1 cf-mono text-[12px] text-[#2D5148] group-hover:text-[#004437] transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" weight="bold" />
              <span>Site</span>
            </span>
          </Link>
          <span className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1 border border-[#004437]/25 bg-[#FFF3E6] cf-mono text-[12px] font-medium text-[#004437]">
            <span className="w-2 h-2 rounded-full bg-[#004437]" aria-hidden="true" />
            <span>0 Egress · 3 Engines</span>
          </span>
        </header>

        <main className="my-auto py-4 space-y-4">
          <div className="space-y-2">
            <h1 className="cf-display text-[34px] sm:text-[40px] text-[#004437] leading-[1.06] text-balance">
              {isSignUp ? 'Enter the Cyber Range' : 'Resume Range Session'}
            </h1>
            <p className="text-[15px] text-[#2D5148] leading-relaxed text-pretty">
              Train on live PHP, modern API, and AI/MCP targets, inspect real HTTP traffic, and verify patches in real time.
            </p>
          </div>

          <div className="bg-[#004437] text-[#FFF3E6] border border-[#381932] px-3.5 py-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 cf-mono text-[12px] font-semibold">
            <span>24 Live Labs</span>
            <span className="text-[#B7F2E0]" aria-hidden="true">·</span>
            <span>96 Code States</span>
            <span className="text-[#B7F2E0]" aria-hidden="true">·</span>
            <span>27 Courses</span>
          </div>

          {activeNextLabel && (
            <div
              role="status"
              className="px-3.5 py-2 bg-[#FFF3E6] border-2 border-[#004437] cf-mono text-[12px] text-[#004437] flex items-center justify-between gap-2"
            >
              <span className="truncate">
                After {isSignUp ? 'sign-up' : 'sign-in'} you&apos;ll open: <strong>{activeNextLabel}</strong>
              </span>
              <button
                type="button"
                onClick={handleClearNextParam}
                aria-label="Clear destination redirect"
                className="p-0.5 rounded hover:bg-[#004437]/10 text-[#004437] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]"
              >
                <X className="w-3.5 h-3.5" weight="bold" />
              </button>
            </div>
          )}

          {signedOutNotice && !authError && (
            <div
              role="status"
              className="p-3 bg-[#004437]/10 border border-[#004437]/40 text-[#004437] text-sm font-medium flex items-start gap-2.5"
            >
              <CheckCircle className="w-4 h-4 text-[#004437] shrink-0 mt-0.5" weight="bold" />
              <span>Signed out cleanly. Session cookies cleared.</span>
            </div>
          )}

          {sessionExpiredNotice && !authError && (
            <div
              role="status"
              className="p-3 bg-[#381932]/10 border border-[#381932]/40 text-[#381932] text-sm font-medium flex items-start gap-2.5"
            >
              <Clock className="w-4 h-4 text-[#381932] shrink-0 mt-0.5" weight="bold" />
              <span>Your session expired. Sign in again to return to your workspace.</span>
            </div>
          )}

          {logoutUnconfirmedNotice && !authError && (
            <div
              role="status"
              className="p-3 bg-[#381932]/10 border border-[#381932]/40 text-[#381932] text-sm font-medium flex items-start gap-2.5"
            >
              <WarningCircle className="w-4 h-4 text-[#381932] shrink-0 mt-0.5" weight="bold" />
              <span>Server sign-out could not be confirmed. Close this browser window on shared machines.</span>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-3 bg-[#381932] border-2 border-[#381932] text-[#FFF3E6] text-sm font-medium flex items-start gap-2.5"
            >
              <WarningCircle className="w-4 h-4 text-[#B7F2E0] shrink-0 mt-0.5" weight="bold" />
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
                    className="block text-[14px] font-semibold text-[#0B2620] mb-1.5"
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
                    className="w-full h-11 px-3.5 text-[15px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cf-user-email"
                    className="block text-[14px] font-semibold text-[#0B2620] mb-1.5"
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
                    className="w-full h-11 px-3.5 text-[15px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="cf-user-email"
                  className="block text-[14px] font-semibold text-[#0B2620] mb-1.5"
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
                  className="w-full h-11 px-3.5 text-[15px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="cf-user-password"
                className="block text-[14px] font-semibold text-[#0B2620] mb-1.5"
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
                  className="w-full h-11 px-3.5 pr-11 text-[15px] text-[#0B2620] bg-[#FFF3E6] border-2 border-[#004437]/30 rounded-sm focus:outline-none focus:border-[#004437] transition-colors placeholder:text-[#2D5148]/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded text-[#2D5148] hover:text-[#004437] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] transition-colors"
                >
                  {showPassword ? <EyeSlash className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {isSignUp && (
                <p className="mt-1 text-[13px] text-[#2D5148]">
                  Use 10–72 characters with letters and numbers or symbols.
                </p>
              )}
            </div>

            {isSignUp && (
              <div>
                <span
                  id="cf-role-label"
                  className="block text-[14px] font-semibold text-[#0B2620] mb-1.5"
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
                      'group p-3 border-2 text-left transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#381932]',
                      isAttackerRole
                        ? 'bg-[#381932] text-[#FFF3E6] border-[#381932] shadow-[3px_3px_0_#004437]'
                        : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#381932]',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-2 text-[14px] font-bold">
                        <RogueDroneSprite size={22} />
                        Attacker
                      </span>
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-full border',
                          isAttackerRole
                            ? 'bg-[#B7F2E0] border-[#B7F2E0]'
                            : 'border-[#004437]/40 bg-transparent',
                        ].join(' ')}
                      />
                    </div>
                    <p
                      className={[
                        'text-[13px] leading-snug',
                        isAttackerRole ? 'text-[#B7F2E0]' : 'text-[#2D5148]',
                      ].join(' ')}
                    >
                      Exploit sinks, capture live proofs.
                    </p>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isAttackerRole}
                    onClick={() => setRole('defender')}
                    className={[
                      'group p-3 border-2 text-left transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437]',
                      !isAttackerRole
                        ? 'bg-[#004437] text-[#FFF3E6] border-[#004437] shadow-[3px_3px_0_#381932]'
                        : 'bg-[#FFF3E6] text-[#0B2620] border-[#004437]/25 hover:border-[#004437]',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-2 text-[14px] font-bold">
                        <ShieldWardSprite size={22} />
                        Defender
                      </span>
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-full border',
                          !isAttackerRole
                            ? 'bg-[#B7F2E0] border-[#B7F2E0]'
                            : 'border-[#004437]/40 bg-transparent',
                        ].join(' ')}
                      />
                    </div>
                    <p
                      className={[
                        'text-[13px] leading-snug',
                        !isAttackerRole ? 'text-[#B7F2E0]' : 'text-[#2D5148]',
                      ].join(' ')}
                    >
                      Patch code, block live replays.
                    </p>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-0.5 space-y-2.5">
              <label
                htmlFor="cf-remember-me"
                className="flex items-start gap-2.5 cursor-pointer select-none"
              >
                <input
                  id="cf-remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[#004437]/40 accent-[#004437] cursor-pointer"
                />
                <span className="flex flex-col">
                  <span className="text-[13px] font-semibold text-[#0B2620]">
                    Keep me signed in (7 days)
                  </span>
                  <span className="text-[12px] text-[#2D5148]">
                    Uncheck on shared lab computers for session-only cookies
                  </span>
                </span>
              </label>

              {isSignUp && (
                <label
                  htmlFor="cf-accept-terms"
                  className="flex items-start gap-2.5 cursor-pointer select-none p-2.5 border border-[#004437]/25 bg-[#F5E5D4] rounded-sm"
                >
                  <input
                    id="cf-accept-terms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => {
                      setAcceptedTerms(e.target.checked);
                      if (e.target.checked && authError) setAuthError('');
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-[#004437]/50 accent-[#004437] cursor-pointer shrink-0"
                  />
                  <span className="text-[13px] leading-snug text-[#0B2620]">
                    I agree to the{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#004437] underline underline-offset-2"
                    >
                      Terms of Service
                    </a>
                    ,{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#004437] underline underline-offset-2"
                    >
                      Privacy Policy
                    </a>
                    , and{' '}
                    <a
                      href="/acceptable-use"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#004437] underline underline-offset-2"
                    >
                      Acceptable Use Policy
                    </a>{' '}
                    (isolated local sandbox scope only).
                  </span>
                </label>
              )}
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={isSubmitting || (isSignUp && !acceptedTerms)}
                className={[
                  'w-full h-11 rounded-sm font-semibold text-[15px] cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF3E6]',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
                  isSignUp && isAttackerRole ? 'cf-btn-secondary !bg-[#381932] !text-[#FFF3E6] !border-[#381932]' : 'cf-btn-primary',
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

        <footer className="pt-3 border-t border-[#004437]/20 flex flex-wrap items-center justify-between gap-2 text-sm text-[#2D5148] shrink-0">
          <div>
            {isSignUp ? (
              <>
                <span>Already registered? </span>
                <button
                  type="button"
                  onClick={handleToggleMode}
                  className="font-semibold text-[#004437] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] rounded"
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
                  className="font-semibold text-[#004437] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] rounded"
                >
                  Create account
                </button>
              </>
            )}
          </div>
          <Link
            to="/acceptable-use"
            className="text-[13px] font-medium text-[#2D5148] hover:text-[#004437] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004437] rounded"
          >
            Training Scope &amp; Ethics
          </Link>
        </footer>
      </section>

      {/* RIGHT 54% COLUMN: Interactive Matter.js Physics Stage */}
      <section
        aria-label="Interactive security primitives playground"
        className="w-full lg:w-[54%] h-[340px] sm:h-[400px] lg:h-full relative overflow-hidden bg-[#250F21] border-t-2 lg:border-t-0 lg:border-l-2 border-[#004437] flex flex-col justify-end"
      >
        <Suspense fallback={<div className="w-full h-full bg-[#250F21]" />}>
          <FallingPhysics mode="both" />
        </Suspense>
        <div className="pointer-events-none absolute top-4 right-4 z-20 px-3 py-1.5 bg-[#004437]/90 border border-[#B7F2E0]/40 cf-mono text-[12px] text-[#B7F2E0]">
          Interactive Physics Stage · Drag cards
        </div>
      </section>
    </div>
  );

  let routedContent = null;
  if (isLoggingOut) {
    routedContent = (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-[#FAF8F3] border border-[#111317]/15">
          <BrandMark size={24} showWordmark surface="light" />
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
          <BrandMark size={24} showWordmark surface="light" />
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
  } else {
    const publicSiteRoutes = (user, landingPath) => {
      const siteProps = {
        currentUser: user,
        defaultAuthLanding: landingPath,
        onPrefetchApp: handlePrefetchApp,
      };
      return (
        <>
          <Route path="/" element={<PublicHomePage {...siteProps} />} />
          <Route path="/ranges" element={<RangesPage {...siteProps} />} />
          <Route path="/curriculum" element={<CurriculumPage {...siteProps} />} />
          <Route path="/terms" element={<LegalPage docType="terms" {...siteProps} />} />
          <Route path="/privacy" element={<LegalPage docType="privacy" {...siteProps} />} />
          <Route
            path="/acceptable-use"
            element={<LegalPage docType="acceptable-use" {...siteProps} />}
          />
        </>
      );
    };

    if (!currentUser) {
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
          {publicSiteRoutes(null, '/dashboard')}
          <Route path="/login" element={authElement} />
          <Route path="/signup" element={authElement} />
          <Route path="*" element={<Navigate to={loginRedirect} replace />} />
        </Routes>
      );
    } else {
      const nextParam = new URLSearchParams(location.search).get('next');
      const safeAuthNext = sanitizePublicNextPath(nextParam, currentUser.role);
      const defaultAuthLanding =
        getUserPrefs(currentUser).defaultLanding === 'home'
          ? '/home'
          : defaultRouteForPublicRole(currentUser.role);
      const RoleConsole = currentUser.role === 'defender' ? DefenderConsole : AttackerConsole;
      routedContent = (
        <Routes>
          {publicSiteRoutes(currentUser, defaultAuthLanding)}
          <Route
            path="/login"
            element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />}
          />
          <Route
            path="/signup"
            element={<Navigate to={safeAuthNext || defaultAuthLanding} replace />}
          />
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
              <RoleConsole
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
  }

  return (
    <>
      <div inert={curtainActive} className="min-h-[100dvh]">
        <Suspense
          fallback={
            <div className="min-h-[100dvh] w-full bg-[#F7F8F5] text-[#0F1614] flex items-center justify-center p-6 font-sans">
              <div className="flex flex-col items-center gap-3 px-6 py-5 rounded-lg bg-white border border-[#0F1614]/12 cf-ao-card">
                <BrandMark size={24} showWordmark surface="light" />
                <div className="inline-flex items-center gap-2 text-sm font-mono text-[#434E4B]">
                  <span className="w-2 h-2 rounded-full bg-[#1D4ED8] animate-pulse" />
                  <span>Loading module...</span>
                </div>
              </div>
            </div>
          }
        >
          {routedContent}
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <KineticTypeCurtain ref={curtainRef} onActiveChange={setCurtainActive} />
      </Suspense>
    </>
  );
}
